import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import type { HubOptions } from '../src/server/hub'
import type { ClientMsg, GameView, ServerMsg, TableView } from '../src/shared/protocol'

/** Pertandingan harus tetap berjalan saat server dimulai ulang, dan saat server lama dan baru hidup bersamaan di tengah rilis. */
type App = ReturnType<typeof createApp> & { base: string }
let store: Store
const apps = new Set<App>()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function boot(hub: HubOptions = {}): Promise<App> {
  const app = Object.assign(createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null, hub: { awayMs: 5000, resumeMs: 600, leadMs: 50, botAfterMs: 0, botDelayMs: 0, table: { pace: 0, turnMs: 3000, graceMs: 1000 }, ...hub } }), { base: '' })
  await new Promise<void>((r) => app.server.listen(0, r))
  app.base = `http://localhost:${(app.server.address() as AddressInfo).port}`
  apps.add(app)
  return app
}
const stop = async (app: App) => { apps.delete(app); await app.close() }
/** Memundurkan kabar terakhir, seolah servernya sudah lama mati. */
const age = (ms: number) => store.sql('update server_lead set beat = beat - $1', [ms])
beforeAll(async () => { store = await openStore(undefined, 'memory://') }, 30000)
afterAll(async () => { for (const a of apps) await a.close(); await store.close() })

class Player {
  log: ServerMsg[] = []; ws: WebSocket; closed: Promise<number>
  constructor(app: App, public token: string, public id: string) {
    this.ws = new WebSocket(app.base.replace('http', 'ws') + '/ws')
    this.ws.on('open', () => this.send({ t: 'auth', token })); this.ws.on('message', (d) => this.log.push(JSON.parse(String(d)))); this.ws.on('error', () => {})
    this.closed = new Promise((r) => this.ws.on('close', r))
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)) }
  async until<T extends ServerMsg['t']>(t: T, ok: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true): Promise<Extract<ServerMsg, { t: T }>> {
    for (const end = Date.now() + 6000; Date.now() < end; await wait(10)) { const m = this.log.find((x) => x.t === t && ok(x as any)); if (m) return m as any }
    throw new Error(`Tidak menerima ${t}`)
  }
  game = (ok: (g: GameView) => boolean = () => true) => this.until('game', (m) => ok(m.game)).then((m) => m.game)
  back = (app: App) => new Player(app, this.token, this.id)
}
const seat = async (app: App, name: string) => { const g = await store.guest(name), p = new Player(app, g.token, g.profile.id); await p.until('ready'); return p }
const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
/** Memainkan langkah ke-`from` sampai sebelum ke-`to`. */
async function play(w: Player, b: Player, id: string, from: number, to: number) {
  for (let i = from; i < to; i++) {
    const p = i % 2 ? b : w
    await p.game((g) => g.id === id && g.moves.length === i && !g.paused)
    p.send({ t: 'move', id, uci: MATE[i] })
  }
  if (to < 4) for (const p of [w, b]) await p.game((g) => g.id === id && g.moves.length === to)
}
async function ranked(app: App): Promise<[Player, Player, string]> {
  const a = await seat(app, 'Putra'), b = await seat(app, 'Wayan')
  a.send({ t: 'queue', mode: 'ranked' }); await a.until('queued'); b.send({ t: 'queue', mode: 'ranked' })
  const g = await a.game()
  return g.you === 'w' ? [a, b, g.id] : [b, a, g.id]
}
const rows = (id: string) => store.sql('select user_id from games where id = $1', [id])
const saved = async () => (await store.sql('select id from live_matches')).map((r) => r.id)

describe('catur', () => {
  it('ranked dilanjutkan setelah server dimulai ulang; waktu mati tidak dihitung dan hasilnya tercatat sekali', async () => {
    const one = await boot(), [w, b, id] = await ranked(one)
    await play(w, b, id, 0, 2)
    await stop(one)
    await age(5 * 60e3) // seolah servernya mati lima menit
    await store.sql(`update live_matches set state = jsonb_set(state, '{since}', to_jsonb((state->>'since')::bigint - 300000)) where id = $1`, [id])
    const two = await boot(), b2 = b.back(two)
    expect((await b2.until('ready')).game).toBe(id)
    const held = await b2.game()
    expect(held).toMatchObject({ moves: MATE.slice(0, 2), paused: true, opponentAway: true })
    await wait(150)
    const w2 = w.back(two), g = await w2.game()
    expect(g.paused).toBeUndefined()
    expect(g.clocks.w).toBeGreaterThan(30 * 60e3 - 3000)
    expect(Math.abs(g.clocks.w - held.clocks.w)).toBeLessThan(50) // jam berhenti selama menunggu
    await play(w2, b2, id, 2, 4)
    expect((await b2.until('result')).gain).toMatchObject({ cp: 45, xp: 100 })
    await w2.until('result')
    await stop(two)
    const three = await boot(), b3 = b.back(three)
    expect((await b3.until('ready')).game).toBeNull()
    expect(await rows(id)).toHaveLength(2)
    expect(await store.get(b.id)).toMatchObject({ cp: 45, xp: 100 })
    expect(await saved()).not.toContain(id)
    await stop(three)
  })

  it('saat rilis, server baru mengambil alih dari server lama yang masih hidup', async () => {
    const old = await boot({ leadMs: 60e3 }), [w, b, id] = await ranked(old) // server lama lambat menyadari
    await play(w, b, id, 0, 3)
    const fresh = await boot(), w2 = w.back(fresh)
    expect((await w2.game()).moves).toHaveLength(3)
    // Hitam masih di server lama dan melakukan skakmat: ditolak, lalu dipindahkan dan dikirim lagi.
    b.send({ t: 'move', id, uci: MATE[3] })
    expect(await b.closed).toBe(1012)
    expect(b.log.some((m) => m.t === 'result' || (m.t === 'game' && m.game.over))).toBe(false)
    expect(await rows(id)).toHaveLength(0)
    const b2 = b.back(fresh)
    await play(w2, b2, id, 3, 4)
    await b2.until('result')
    await stop(old)
    expect(await rows(id)).toHaveLength(2)
    expect((await store.get(b.id))!.cp).toBe(45)
    await stop(fresh)
  })

  it('server lama memindahkan pemain yang sedang diam', async () => {
    const old = await boot(), [w, b] = await ranked(old), fresh = await boot()
    await fetch(`${fresh.base}/api/config`)
    expect(await Promise.all([w.closed, b.closed])).toEqual([1012, 1012])
    const [w2, b2] = [w.back(fresh), b.back(fresh)]
    await w2.game(); await b2.game()
    w2.send({ t: 'resign' }); await b2.until('result')
    await stop(old); await stop(fresh)
  })

  it('hanya satu yang kembali: dia menang. Tidak ada yang kembali, atau server mati terlalu lama: tanpa hasil', async () => {
    const one = await boot(), [w, b, id] = await ranked(one), [w2, b2, none] = await ranked(one)
    await play(w, b, id, 0, 2); await play(w2, b2, none, 0, 2)
    await stop(one)
    const two = await boot(), back = b.back(two)
    expect((await back.game((g) => !!g.over)).over).toEqual({ winner: 'b', reason: 'abandon' })
    await back.until('result')
    await wait(200)
    expect(await rows(none)).toHaveLength(0)
    expect(await saved()).toEqual([])
    const [, c, old] = await ranked(two)
    await stop(two); await age(11 * 60e3)
    const three = await boot()
    expect((await c.back(three).until('ready')).game).toBeNull()
    expect(await rows(old)).toHaveLength(0)
    await stop(three)
  })

  it('hasil turnamen yang belum sempat dicatat dilengkapi dari hasil pertandingannya', async () => {
    const one = await boot(), ps = [await seat(one, 'Satu'), await seat(one, 'Dua'), await seat(one, 'Tiga')]
    const rules = { name: 'Piala Rilis', blurb: '', format: 'liga', minutes: 10, window: 60, size: 4, rounds: 3, access: 'umum', startAt: null } as const
    const cup = await one.cups.create(ps[0].id, rules, null)
    for (const p of ps.slice(1)) await one.cups.join(cup, p.id, null)
    await one.cups.start(cup, ps[0].id)
    const m = (await store.cup(cup))!.state.rounds[0].matches.find((x) => x.b)!, [w, b] = [m.w, m.b].map((id) => ps.find((p) => p.id === id)!)
    await one.cups.ready(cup, w.id, true); await one.cups.ready(cup, b.id, true)
    const { id } = await w.game()
    await play(w, b, id, 0, 2)
    await stop(one)
    const two = await boot(), [w2, b2] = [w.back(two), b.back(two)]
    await w2.game(); await b2.game()
    await two.cups.tick()
    const now = async () => (await store.cup(cup))!.state.rounds[0].matches.find((x) => x.w === w.id)!
    expect(await now()).toMatchObject({ live: id, win: null })
    await play(w2, b2, id, 2, 4)
    await b2.until('cup')
    expect(await now()).toMatchObject({ live: null, win: b.id })
    // Mundurkan catatan turnamennya seolah server mati tepat di antaranya.
    await store.editCup(cup, (s) => { const x = s.rounds[0].matches.find((y) => y.w === w.id)!; s.rounds.length = 1; s.status = 'jalan'; s.champion = null; x.live = id; x.win = null; x.how = null; x.games = [] })
    await two.cups.tick()
    expect(await now()).toMatchObject({ live: null, win: b.id, games: [id] })
    await stop(two)
  })

  it('ranked lawan bot juga dilanjutkan', async () => {
    const one = await boot()
    // Mesin catur tidak tersedia di pengujian, jadi cari papan yang giliran pertamanya milik pemain.
    let a: Player, g: GameView
    do { a = await seat(one, 'Sendiri'); a.send({ t: 'queue', mode: 'ranked' }); await a.until('queued'); a.send({ t: 'botfill' }); g = await a.game() } while (g.you !== 'w')
    const { id } = g
    await stop(one)
    const two = await boot(), a2 = a.back(two)
    expect(await a2.game()).toMatchObject({ id })
    a2.send({ t: 'resign' })
    expect((await a2.game((g) => !!g.over)).over!.reason).toBe('resign')
    await stop(two)
  })
})

describe('meja Ludo dan Ular Tangga', () => {
  const table = (p: Player, ok: (t: TableView) => boolean = () => true) => p.until('table', (m) => !!m.table && ok(m.table)).then((m) => m.table!)
  it('permainan dan kode meja dilanjutkan, dan pemain yang belum kembali ditunggu sebentar', async () => {
    const one = await boot(), [a, b, c] = [await seat(one, 'Ani'), await seat(one, 'Budi'), await seat(one, 'Cici')]
    a.send({ t: 'table', kind: 'ular', size: 2, pawns: 1, open: false })
    b.send({ t: 'sit', code: (await table(a)).code })
    const t = await table(a, (x) => !!x.match), first = t.you === 0 ? a : b, second = first === a ? b : a
    c.send({ t: 'table', kind: 'ludo', size: 3, pawns: 2, open: false })
    const { code } = await table(c)
    await table(b, (x) => !!x.match)
    await stop(one)
    const two = await boot(), s2 = second.back(two), seen = await table(s2)
    expect(seen).toMatchObject({ code: t.code, round: 1 })
    expect(seen.match!.at).toEqual(t.match!.at)
    await wait(200)
    expect(s2.log.some((m) => m.t === 'table' && m.table!.match!.n > t.match!.n)).toBe(false) // komputer belum menggantikan
    const f2 = first.back(two)
    await table(f2); f2.send({ t: 'roll', n: t.match!.n })
    await table(s2, (x) => x.match!.n > t.match!.n && !x.seats[x.match!.last!.seat].away)
    const c2 = c.back(two), d = await seat(two, 'Dodi')
    await table(c2); d.send({ t: 'sit', code })
    expect((await table(d)).seats.map((s) => s.name)).toEqual(['Cici', 'Dodi'])
    await stop(two)
  })
})
