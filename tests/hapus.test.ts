import type { AddressInfo } from 'node:net'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { legalPage } from '../src/server/legal'
import { INVITE } from '../src/shared/economy'
import { GONE, type GameRecord } from '../src/shared/progress'

let store: Store, app: ReturnType<typeof createApp>, fake: Server, base = '', n = 0
const paid = new Set<string>()
beforeAll(async () => {
  // Midtrans tiruan: pesanan di `paid` sudah lunas.
  fake = createServer((req, res) => {
    const id = req.url!.split('/')[2], snap = req.url!.startsWith('/snap')
    res.writeHead(snap ? 201 : 200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(snap ? { redirect_url: 'https://bayar.test/1' } : paid.has(id) ? { status_code: '200', order_id: id, gross_amount: '15000.00', transaction_status: 'settlement' } : { status_code: '404' }))
  })
  await new Promise<void>((r) => fake.listen(0, r))
  const pay = `http://localhost:${(fake.address() as AddressInfo).port}`
  store = await openStore(undefined, 'memory://', { pay: 'sandbox', trial: () => true })
  // Tabel Neon Auth, seperti di database aslinya.
  await store.sql('create schema neon_auth')
  await store.sql('create table neon_auth."user" (id text, email text)')
  await store.sql('create table neon_auth.verification (identifier text)')
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null, midtrans: { serverKey: 'k', live: false, snapUrl: pay, apiUrl: pay } })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close(); fake.close() })

const call = async (path: string, token: string, body?: object) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
type P = { token: string; id: string; email: string }
const player = async (name: string, email = `${name.toLowerCase()}@contoh.id`): Promise<P> => { const { token, profile } = await store.email(email, null); await store.edit(profile.id, (p) => ({ ...p, name })); return { token, id: profile.id, email } }
const erase = (p: P, more = {}) => call('/api/me/delete', p.token, { id: p.id, confirm: 'HAPUS', ...more })
const count = async (sql: string, p: unknown[] = []) => (await store.sql(`select count(*)::int as n from ${sql}`, p))[0].n
async function duel(a: P, b: P, names: [string, string]) {
  const id = `uji-hapus-${++n}`
  for (const [me, foe, color] of [[a, names[1], 'w'], [b, names[0], 'b']] as const) await store.settle(me.id, { id, mode: 'classic', versus: 'player', color, result: 'draw', reason: 'agreement', opponent: { name: foe, cp: 0 }, moves: Array(30).fill('e2e4'), at: new Date().toISOString() } as GameRecord, false)
  return id
}

describe('hapus akun', () => {
  it('butuh konfirmasi untuk akun yang sama, lalu menghapus semuanya termasuk sesi dan login email', async () => {
    const a = await player('Ayu'), b = await player('Bima')
    await store.sql(`insert into neon_auth."user" values ('1', $1), ('2', $2)`, [a.email, b.email])
    await store.sql(`insert into neon_auth.verification values ($1), ($2)`, [`sign-in-otp-${a.email}`, `sign-in-otp-x${a.email}`])
    const game = await duel(a, b, ['Ayu', 'Bima'])
    expect((await erase(a, { confirm: '' })).status).toBe(400); expect((await erase(a, { id: b.id })).status).toBe(400)
    expect((await erase(a)).status).toBe(200)
    expect((await call('/api/me', a.token)).status).toBe(401); expect(await store.get(a.id)).toBeNull()
    expect(await count('games where user_id = $1', [a.id])).toBe(0)
    expect((await store.sql('select email from neon_auth."user"')).map((r) => r.email)).toEqual([b.email])
    expect(await count('neon_auth.verification')).toBe(1)
    // Namanya hilang juga dari riwayat lawan.
    const left = (await store.get(b.id))!
    expect(left.history[0].opponent).toBe(GONE); expect(left.history).toHaveLength(1)
    expect(await store.game(game, b.id)).toMatchObject({ white: GONE, black: 'Bima' })
    // Email yang sama mulai dari awal.
    expect((await store.email(a.email, null)).fresh).toBe(true)
  })
  it('riwayat lawan bot dan pemain lain tidak ikut berubah', async () => {
    const a = await player('Cici'), b = await player('Dodi'), c = await player('Eka')
    await duel(b, c, ['Dodi', 'Eka']); await duel(a, b, ['Cici', 'Dodi'])
    await erase(a)
    expect((await store.get(b.id))!.history.map((h) => h.opponent)).toEqual([GONE, 'Eka'])
    expect((await store.get(c.id))!.history.map((h) => h.opponent)).toEqual(['Dodi'])
  })
  it('catatan pembayaran tetap ada tanpa pemilik, dan pembayaran terlambat tidak menggagalkan notifikasi', async () => {
    const a = await player('Fani'), order = async () => (await call('/api/shop/topup', a.token, { pack: 'c100' })).body.order as string
    const done = await order(), late = await order(), dead = await order()
    paid.add(done); await call('/api/shop/check', a.token, { order: done }); await store.bank.dropOrder(dead)
    expect((await erase(a)).status).toBe(200)
    expect(await store.sql('select user_id, status, url from orders where id = $1', [done])).toEqual([{ user_id: null, status: 'lunas', url: null }])
    expect(await store.bank.findOrder(dead)).toBeNull()
    paid.add(late)
    expect((await call('/api/midtrans', '', { order_id: late })).status).toBe(200)
    expect((await store.bank.findOrder(late))!.status).toBe('lunas')
  })
  it('pembayaran yang baru masuk menahan penghapusan sekali, supaya pemain melihat saldonya', async () => {
    const a = await player('Gilang'), { order } = (await call('/api/shop/topup', a.token, { pack: 'c100' })).body
    paid.add(order)
    expect((await erase(a)).status).toBe(409); expect((await store.bank.wallet((await store.get(a.id))!)).coin).toBe(100)
    expect((await erase(a)).status).toBe(200)
  })
  it('turnamen: yang belum mulai dibatalkan, yang berjalan diteruskan peserta lain', async () => {
    const a = await player('Hana'), b = await player('Indra'), c = await player('Joko'), rules = { blurb: '', format: 'liga', minutes: 5, window: 60, size: 4, rounds: 3, access: 'umum' }
    const run = (await call('/api/cups', a.token, { ...rules, name: 'Jalan' })).body.id, open = (await call('/api/cups', a.token, { ...rules, name: 'Buka' })).body.id
    for (const p of [b, c]) await call('/api/cups/join', p.token, { id: run })
    expect((await call('/api/cups/start', a.token, { id: run })).body.status).toBe('jalan')
    expect((await erase(a)).status).toBe(200)
    expect(await store.cup(open)).toBeNull()
    const cup = (await store.cup(run))!
    expect([b.id, c.id]).toContain(cup.owner); expect(cup.state.gone).toEqual([a.id])
    expect((await call(`/api/cup?id=${run}`, b.token)).status).toBe(200)
  })
  it('klub diteruskan ke anggota lain', async () => {
    const a = await player('Kiki'), b = await player('Lala'), club = (await call('/api/clubs', a.token, { name: 'Klub Hapus' })).body.id
    await call('/api/clubs/join', b.token, { id: club }); await erase(a)
    expect(await store.club(club)).toMatchObject({ owner: b.id, members: 1 })
  })
  it('mendaftar lagi tidak memberi hadiah ajakan kedua, dan batas bulanan pengundang tidak kembali', async () => {
    const h = await player('Maya'), other = await player('Tamu')
    await store.sql(`update users set created_at = now() - interval '60 days' where id = $1`, [h.id])
    const invited = async () => {
      const f = await player('Nino', 'nino@contoh.id')
      expect(await store.bank.invite(f.id, h.id)).toBe(true)
      await store.sql(`update invites set created_at = now() - interval '5 days' where friend = $1`, [f.id])
      for (let i = 0; i < INVITE.games; i++) { const g = await duel(f, other, ['Nino', 'Tamu']); if (i % 2) await store.sql(`update games set created_at = now() - interval '1 day' where id = $1`, [g]) }
      return f
    }
    const first = await invited()
    expect(await store.bank.settleInvite(first.id)).toMatchObject({ hostPaid: true })
    const left = (await store.bank.invites(h.id)).left
    await erase(first)
    expect((await store.bank.invites(h.id))).toMatchObject({ left, list: [] })
    expect((await store.bank.ledger(h.id))[0]).toMatchObject({ kind: 'ajak', note: GONE })
    expect(await store.bank.settleInvite((await invited()).id)).toBeNull()
  })
  it('ditolak di tengah pertandingan, dan sambungannya diputus setelah terhapus', async () => {
    const sit = async (p: P) => { const ws = new WebSocket(base.replace('http', 'ws') + '/ws'), log: any[] = []; ws.on('message', (d) => log.push(JSON.parse(String(d)))); await new Promise((r) => ws.on('open', r)); ws.send(JSON.stringify({ t: 'auth', token: p.token })); await expect.poll(() => log.some((m) => m.t === 'ready')).toBe(true); return { ws, log } }
    const a = await player('Oki'), b = await player('Putri'), x = await sit(a), y = await sit(b)
    for (const s of [x, y]) s.ws.send(JSON.stringify({ t: 'queue', mode: 'classic', minutes: 10 }))
    await expect.poll(() => [x, y].every((s) => s.log.some((m) => m.t === 'game')), { timeout: 5000 }).toBe(true)
    expect((await erase(a)).status).toBe(409); expect(await store.get(a.id)).not.toBeNull()
    x.ws.send(JSON.stringify({ t: 'resign' }))
    await expect.poll(() => x.log.some((m) => m.t === 'result'), { timeout: 5000 }).toBe(true)
    const closed = new Promise((r) => x.ws.on('close', r))
    expect((await erase(a)).status).toBe(200); expect(await closed).toBe(4001)
    y.ws.close()
  })
  it('catatan tak bertuan dibersihkan setelah masa simpannya', async () => {
    await store.sql(`insert into rewarded (key, at) values ('lama', now() - interval '13 months'), ('baru', now())`)
    await store.sql(`insert into orders (id, pack, coin, price, status, created_at) values ('o-lama', 'c100', 1, 1, 'menunggu', now() - interval '8 days'), ('o-lunas', 'c100', 1, 1, 'lunas', now() - interval '900 days')`)
    await store.sweep()
    expect(await count(`rewarded where key in ('lama', 'baru')`)).toBe(1); expect(await count(`orders where id in ('o-lama', 'o-lunas')`)).toBe(1)
  })
})

describe('halaman kebijakan', () => {
  const pages = ['/privasi', '/privacy', '/syarat', '/terms', '/hapus-akun', '/delete-account']
  it('bisa dibuka tanpa masuk, dengan kontak dan tautan yang semuanya ada', async () => {
    for (const p of pages) {
      const r = await fetch(base + p), html = await r.text()
      expect(r.status).toBe(200); expect(r.headers.get('content-type')).toContain('text/html'); expect(html).toMatch(/mailto:[^"]+@/)
      for (const [, to] of html.matchAll(/href="(\/[a-z-]+)"/g)) expect(pages).toContain(to)
    }
    expect(legalPage('/privasi/', 'x')).toBeTruthy(); expect(legalPage('/', 'x')).toBeNull(); expect(legalPage('/constructor', 'x')).toBeNull()
  })
  it('kedua bahasa punya jumlah bagian yang sama', () => {
    const parts = (p: string) => legalPage(p, 'x')!.match(/<h2>|<li>/g)!.length
    for (let i = 0; i < pages.length; i += 2) expect(parts(pages[i])).toBe(parts(pages[i + 1]))
  })
})
