import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { INVITE } from '../src/shared/economy'
import type { GameRecord } from '../src/shared/progress'

/** Database di balik store, supaya tanggal pertandingan dan akun bisa dimundurkan. */
const raw = vi.hoisted(() => ({ db: null as any }))
vi.mock('@electric-sql/pglite', async (load) => {
  const m = await load<typeof import('@electric-sql/pglite')>()
  return { ...m, PGlite: class extends m.PGlite { constructor(dir: string) { super(dir); raw.db = this } } }
})
const sql = (s: string, p: unknown[] = []) => raw.db.query(s, p)

let store: Store, app: ReturnType<typeof createApp>, base = '', n = 0
beforeAll(async () => {
  store = await openStore(undefined, 'memory://')
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close() })

const call = async (path: string, token: string, body?: object) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
const saved = async (name: string, email = `${name.toLowerCase()}@contoh.id`) => { const { token, profile } = await store.email(email, null); await store.edit(profile.id, (p) => ({ ...p, name })); return { token, id: profile.id } }
/** Pengundang yang sudah lama terdaftar. */
const host = async (name: string) => { const h = await saved(name); await sql(`update users set created_at = now() - interval '60 days' where id = $1`, [h.id]); return h }
const tokens = async (id: string) => (await store.bank.wallet((await store.get(id))!)).token

/** Mencatat satu pertandingan online untuk tiap pemain di `ids`, `ago` hari yang lalu. */
async function play(ids: string[], ago = 0, plies: number = INVITE.plies, offline = false) {
  const id = `uji-ajak-${++n}`
  for (const [i, who] of ids.entries()) {
    await store.settle(who, { id, mode: 'ranked', versus: ids.length > 1 ? 'player' : 'bot', botLevel: 1, color: i ? 'b' : 'w', result: 'draw', reason: 'agreement', opponent: { name: 'X', cp: 0 }, moves: Array(plies).fill('e2e4'), at: new Date().toISOString() } as GameRecord, offline)
    await sql(`update games set created_at = now() - make_interval(days => $3::int) where id = $1 and user_id = $2`, [id, who, ago])
  }
}
/** Ajakan yang sudah berjalan beberapa hari. */
const aged = async (friend: string, h: string, days = 3) => { expect(await store.bank.invite(friend, h)).toBe(true); await sql(`update invites set created_at = now() - make_interval(days => $2::int) where friend = $1`, [friend, days]) }
const finish = async (id: string) => { for (let i = 0; i < INVITE.games; i++) await play([id], i % 2) }

describe('ajak teman', () => {
  it('membayar keduanya sekali setelah pertandingan dan harinya cukup', async () => {
    const h = await host('Ayu'), f = await saved('Bima')
    await aged(f.id, h.id)
    for (let i = 0; i < INVITE.games; i++) await play([f.id])
    expect(await store.bank.settleInvite(f.id)).toBeNull() // semuanya di hari yang sama
    await play([f.id], 1)
    const paid = await Promise.all([1, 2, 3].map(() => store.bank.settleInvite(f.id)))
    expect(paid.filter(Boolean)).toEqual([{ host: h.id, name: 'Bima', hostPaid: true }])
    expect([await tokens(h.id), await tokens(f.id)]).toEqual([INVITE.token, INVITE.token])
    expect((await store.bank.ledger(h.id))[0]).toMatchObject({ kind: 'ajak', token: INVITE.token, note: 'Bima' })
    expect((await store.bank.invites(h.id))).toMatchObject({ left: INVITE.monthly - 1, list: [{ name: 'Bima', state: 'lunas', paid: true }] })
  })
  it('hanya pertandingan yang sah yang dihitung', async () => {
    const h = await host('Citra'), a = await saved('Dodi'), b = await saved('Eka'), other = await saved('Fani')
    await aged(a.id, h.id); await aged(b.id, h.id)
    await play([a.id, h.id]); await play([a.id, b.id]) // pengundang dan sesama undangannya
    await play([a.id], 0, INVITE.plies - 1); await play([a.id], 0, INVITE.plies, true) // terlalu pendek, lalu offline
    await play([a.id], 5) // sebelum diajak
    expect((await store.bank.invites(a.id)).mine).toMatchObject({ name: 'Citra', games: 0, days: 0, state: 'jalan' })
    await play([a.id, other.id]); await play([a.id])
    expect((await store.bank.invites(a.id)).mine).toMatchObject({ games: 2, days: 1 })
  })
  it('akun lama, akun tamu sebagai pengundang, dan ajakan berputar ditolak', async () => {
    const h = await host('Gita'), old = await host('Hadi'), f = await saved('Indra'), guest = (await store.guest('Tamu')).profile
    expect(await store.bank.invite(old.id, h.id)).toBe(false)
    expect(await store.bank.invite(f.id, guest.id)).toBe(false)
    expect(await store.bank.invite(f.id, f.id)).toBe(false)
    expect(await store.bank.invite(f.id, h.id)).toBe(true)
    expect(await store.bank.invite(f.id, old.id)).toBe(false) // sudah diajak orang lain
    expect(await store.bank.invite(h.id, f.id)).toBe(false)
  })
  it('tamu baru dibayar setelah menyimpan akun, dan ajakan yang lewat waktu tidak dibayar', async () => {
    const h = await host('Joko'), g = (await store.guest('Kiki')).profile, late = await saved('Lala')
    await aged(g.id, h.id); await finish(g.id)
    expect(await store.bank.settleInvite(g.id)).toBeNull()
    expect((await store.bank.invites(h.id)).list[0]).toMatchObject({ state: 'simpan' })
    await store.email('kiki@contoh.id', g)
    expect(await store.bank.settleInvite(g.id)).toMatchObject({ hostPaid: true })
    await aged(late.id, h.id, INVITE.within + 1); await finish(late.id)
    expect(await store.bank.settleInvite(late.id)).toBeNull()
    expect((await store.bank.invites(late.id)).mine).toMatchObject({ state: 'lewat' })
  })
  it('alamat email yang sama dengan titik atau tanda tambah bukan pemain baru', async () => {
    const h = await saved('Mira', 'mira.ayu@gmail.com'), f = await saved('Nana', 'm.iraayu+dua@gmail.com'), k = await saved('Oki', 'oki.a@contoh.id'), l = await saved('Oka', 'okia@contoh.id')
    for (const x of [f, l]) { await aged(x.id, h.id); await finish(x.id) }
    expect(await store.bank.settleInvite(f.id)).toBeNull()
    expect((await store.bank.invites(f.id)).mine).toMatchObject({ state: 'batal' })
    expect(await tokens(h.id)).toBe(0)
    // Di luar Gmail, titik membuat alamat yang berbeda.
    expect(k.id).not.toBe(l.id); expect(await store.bank.settleInvite(l.id)).toMatchObject({ hostPaid: true })
  })
  it('setelah batas bulanan, hanya temannya yang dibayar', async () => {
    const h = await host('Putri')
    for (let i = 0; i <= INVITE.monthly; i++) {
      const f = await saved(`Q${i}`)
      await aged(f.id, h.id); await finish(f.id)
      expect(await store.bank.settleInvite(f.id)).toMatchObject({ hostPaid: i < INVITE.monthly })
      expect(await tokens(f.id)).toBe(INVITE.token)
    }
    expect(await tokens(h.id)).toBe(INVITE.token * INVITE.monthly)
  }, 20000)
  it('tautan dan kode teman mencatat ajakan dan mengirim permintaan berteman', async () => {
    const h = await host('Raka'), f = await saved('Sita'), g = await saved('Tono'), code = (await call('/api/friends', h.token)).body.code
    for (let i = 0; i < 2; i++) expect((await call('/api/invites', f.token, { code })).body).toEqual({ counted: true, name: 'Raka' })
    expect((await call('/api/friends', g.token, { code })).status).toBe(200)
    expect((await call('/api/friends', h.token)).body.incoming).toHaveLength(2)
    expect((await call('/api/invites', h.token)).body.list.map((r: any) => r.name).sort()).toEqual(['Sita', 'Tono'])
    expect((await call('/api/invites', h.token, { code })).status).toBe(400)
    expect((await call('/api/invites', f.token, { code: 'XXXXXX' })).status).toBe(404)
  })
  it('pertandingan online sungguhan langsung membayar dan mengabari keduanya', async () => {
    const h = await host('Umar'), f = await saved('Vina'), foe = await saved('Wira')
    await aged(f.id, h.id)
    for (let i = 1; i < INVITE.games; i++) await play([f.id], i % 2)
    const news: Record<string, string[]> = {}, moves = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 b1d2 a7a6 a2a4 h7h6 h2h3 c8e6 b2b3 d8d7 d1c2 a8d8'.split(' ')
    const open = (who: { id: string; token: string }, seek: boolean) => new Promise<WebSocket>((done) => {
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws'), say = (m: object) => ws.send(JSON.stringify(m))
      ws.on('open', () => say({ t: 'auth', token: who.token }))
      ws.on('message', (d) => {
        const m = JSON.parse(String(d))
        if (m.t === 'ready') { say({ t: 'queue', mode: 'classic', minutes: 10 }); done(ws) }
        if (m.t === 'wallet') (news[who.id] ??= []).push(m.text)
        if (m.t !== 'game' || m.game.over) return
        const at = m.game.moves.length
        if ((at % 2 ? 'b' : 'w') !== m.game.you) return
        if (at < moves.length) say({ t: 'move', id: m.game.id, uci: moves[at] }); else say({ t: 'resign' })
      })
      if (!seek) ws.removeAllListeners('message').on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'ready') done(ws); if (m.t === 'wallet') (news[who.id] ??= []).push(m.text) })
    })
    await open(h, false); await open(f, true); await open(foe, true)
    await vi.waitFor(() => expect([news[f.id], news[h.id]]).toEqual([['Syarat ajakan selesai. 100 Token One masuk ke saldomu.'], ['Vina menyelesaikan syarat ajakanmu. 100 Token One masuk ke saldomu.']]), 5000)
    expect([await tokens(h.id), await tokens(f.id)]).toEqual([INVITE.token, INVITE.token])
  }, 10000)
})
