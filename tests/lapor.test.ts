import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { createInspector, createJudge, type Judge } from '../src/server/inspector'
import { inspect } from '../src/shared/fair'
import type { Color, GameRecord } from '../src/shared/progress'

let store: Store, app: ReturnType<typeof createApp>, base = '', boss = '', n = 0
beforeAll(async () => {
  store = await openStore(undefined, 'memory://')
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null, admins: ['bos@contoh.id'] })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
  boss = (await store.email('bos@contoh.id', null)).token
}, 30000)
afterAll(async () => { await app.close(); await store.close() })

const call = async (path: string, token: string, body?: object) => { const r = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
const player = async (name: string) => { const r = await store.guest(name); return { token: r.token, id: r.profile.id, name } }
type P = Awaited<ReturnType<typeof player>>
const ITALIA = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 a2a4 c5a7 h2h3 h7h6 b1d2 f8e8'.split(' ')
const play = async (w: P, b: P, moves = ITALIA) => {
  const id = `lapor-${++n}-${'x'.repeat(8)}`
  for (const [me, foe, color] of [[w, b, 'w'], [b, w, 'b']] as const) await store.settle(me.id, { id, mode: 'ranked', versus: 'player', color, result: 'draw', reason: 'agreement', opponent: { name: foe.name, cp: 0 }, moves, at: new Date().toISOString() } satisfies GameRecord, false)
  return id
}
const cases = async (verdict = '') => (await call(`admin/fair?verdict=${verdict}`, boss)).body.rows as any[]
const trace = (lost: number, slips = 0) => ({ n: 20, same: 9, lost, slips, times: [4000, 5000, 90000] })

it('laporan hanya untuk lawan sungguhan, dan melapor ulang tidak menambah pelapor', async () => {
  const [a, b, c] = [await player('Ani'), await player('Budi'), await player('Cici')], id = await play(a, b)
  expect((await call('report', a.token, { game: id, reason: 'mesin', note: ' Terlalu  kuat ' })).status).toBe(200)
  expect((await call('report', a.token, { game: id, reason: 'mesin', note: 'Terlalu kuat' })).status).toBe(200)
  expect((await call('report', c.token, { game: id, reason: 'mesin' })).status).toBe(404)
  expect((await call('report', a.token, { id: a.id, reason: 'nama' })).status).toBe(400)
  expect((await call('report', a.token, { id: b.id, reason: 'apa saja' })).status).toBe(400)
  expect((await call('report', a.token, { id: 'tidak-ada-orangnya', reason: 'nama' })).status).toBe(404)
  expect((await call('report', 'salah', { id: b.id, reason: 'nama' })).status).toBe(401)
  const [x] = await cases()
  expect(x).toMatchObject({ id: b.id, flagged: false, people: 1, verdict: null, reports: [{ by: 'Ani', reason: 'mesin', note: 'Terlalu kuat', game: id }] })
  for (const t of [a.token, b.token]) { expect((await call('admin/fair', t)).status).toBe(404); expect((await call('admin/fair', t, { id: b.id, verdict: 'curang' })).status).toBe(404) }
  // Yang dilaporkan mesin diperiksa lebih dulu.
  await store.fair.add('antre-biasa-1', true, [])
  expect((await store.fair.next())?.id).toBe(id)
})
it('akun ditandai setelah beberapa pertandingan mirip mesin, lalu hilang dari daftar setelah diputuskan', async () => {
  const [a, b] = [await player('Dodi'), await player('Eka')], mark = async (w: number, bl: number, slips = 0) => {
    const id = await play(a, b)
    await store.fair.save({ id, at: new Date().toISOString(), moves: ITALIA, times: [], players: { w: a.id, b: b.id } }, { w: trace(w, slips), b: trace(bl) })
  }
  const flagged = async () => (await cases()).filter((c) => c.flagged).map((c) => c.id)
  await mark(4, 90); expect(await flagged()).toEqual([]) // Satu pertandingan belum cukup.
  await mark(6, 80); expect(await flagged()).toEqual([a.id])
  expect((await cases())[0]).toMatchObject({ name: 'Dodi', people: 0, checks: [{ foe: 'Eka', lost: 0.3, clean: true, pace: 5000 }, { lost: 0.2 }] })
  expect((await call('admin/fair', boss, { id: a.id, verdict: 'curang', note: 'Cek lagi' })).status).toBe(200)
  expect(await flagged()).toEqual([])
  expect(await cases('curang')).toMatchObject([{ id: a.id, verdict: { verdict: 'curang', note: 'Cek lagi' } }])
  expect((await call('admin/log', boss)).body.rows[0]).toMatchObject({ action: 'tinjau', user: a.id, reason: 'curang: Cek lagi' })
  expect((await store.get(a.id))!.cp).toBeGreaterThan(0) // Keputusan tidak menyentuh akunnya.
  await mark(70, 90); expect(await flagged()).toEqual([]) // Petunjuk baru yang wajar tidak memunculkannya lagi.
  // Menghapus akun ikut menghapus semuanya, dan pemeriksaan lawannya tetap jalan.
  await store.sql('delete from users where id = $1', [a.id])
  for (const t of ['fair_checks', 'fair_verdicts']) expect(await store.sql(`select 1 from ${t} where user_id = $1`, [a.id])).toEqual([])
})
it('pemeriksa mengosongkan antrean, berhenti saat bukan pemegang, dan melewati pertandingan yang terus gagal', async () => {
  await store.sql('delete from fair_queue')
  const [a, b] = [await player('Fani'), await player('Gani')], id = await play(a, b)
  await store.fair.add(id, true, ITALIA.map(() => 3000))
  let leading = false, opened = 0, broken = true
  const judge = (): Judge => { opened++; return { ask: async () => { if (broken) throw new Error('uji coba'); return { best: 'a1a1', score: 0 } }, close: () => {} } }
  const ins = createInspector(store, { judge, leading: () => leading, busy: () => false }), settle = () => new Promise((r) => setTimeout(r, 150))
  ins.tick(); await settle(); expect(opened).toBe(0)
  leading = true
  const log = console.error; console.error = () => {}
  for (let i = 0; i < 7; i++) { ins.tick(); await settle() }
  console.error = log
  expect(opened).toBe(5)
  await store.sql('update fair_queue set tries = 0'); broken = false
  ins.add(); ins.tick(); await settle()
  expect(await store.sql('select user_id, n, lost, pace from fair_checks where game_id = $1 order by user_id', [id])).toEqual([a.id, b.id].sort().map((user_id) => ({ user_id, n: 4, lost: 0, pace: 3000 })))
  expect(await store.sql('select 1 from fair_queue')).toEqual([])
  await ins.stop()
})
it('mesin sungguhan membedakan langkah terbaik dari blunder', async () => {
  const judge = createJudge(new URL('../src/server/fair-engine.ts', import.meta.url))
  try {
    expect((await judge.ask(['f2f3', 'e7e5', 'g2g4'])).best).toBe('d8h4')
    expect((await judge.ask(['f2f3', 'e7e5', 'g2g4'])).score).toBe(10000)
    // Putih menaruh kudanya di petak yang dijaga pion.
    const t = (await inspect([...ITALIA.slice(0, 18), 'f3g5', 'h6g5'], ['w', 'b'] as Color[], [], judge.ask))
    expect(t.w!.slips).toBeGreaterThan(0); expect(t.w!.lost / t.w!.n).toBeGreaterThan(3); expect(t.b!.slips).toBe(0)
  } finally { judge.close() }
}, 30000)
