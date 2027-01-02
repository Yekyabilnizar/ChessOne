import type { AddressInfo } from 'node:net'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { maskEmail } from '../src/server/admin'
import { openStore, type Store } from '../src/server/db'

let store: Store, app: ReturnType<typeof createApp>, fake: Server, base = '', boss: { token: string; id: string }, n = 0
const paid = new Map<string, number>(), port = (s: Server) => `http://localhost:${(s.address() as AddressInfo).port}`
beforeAll(async () => {
  fake = createServer((req, res) => {
    const id = /v2\/(.+)\/status/.exec(req.url!)?.[1] ?? '', price = paid.get(id)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(price ? { status_code: '200', order_id: id, gross_amount: `${price}.00`, currency: 'IDR', transaction_status: 'settlement' } : { status_code: '404' }))
  })
  await new Promise<void>((r) => fake.listen(0, r))
  store = await openStore(undefined, 'memory://', { pay: 'live' })
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null, admins: [' Bos@Contoh.id ', ''], midtrans: { serverKey: 'kunci', live: true, apiUrl: port(fake), snapUrl: port(fake) } })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = port(app.server)
  boss = await saved('bos@contoh.id')
}, 30000)
afterAll(async () => { await app.close(); await store.close(); fake.close() })

const saved = async (email: string, name = 'Pecatur') => { const r = await store.email(email, null); await store.edit(r.profile.id, (p) => ({ ...p, name })); return { token: r.token, id: r.profile.id } }
const call = async (path: string, token: string, body?: object) => { const r = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
const ref = () => `admin-ref-${++n}`
const coin = async (id: string) => (await store.bank.wallet((await store.get(id))!)).coin

it('hanya akun di ADMIN_EMAIL yang bisa masuk', async () => {
  const a = await saved('ani@contoh.id'), g = await store.guest('Bos')
  const paths: [string, object?][] = [['summary'], ['players'], [`player?id=${a.id}`], [`ledger?id=${a.id}`], ['orders'], ['log'], ['email', { id: a.id }], ['adjust', { id: a.id, coin: 100, reason: 'mau coin', ref: ref() }], ['order', { id: a.id }]]
  for (const [p, b] of paths) for (const t of [a.token, g.token, 'salah']) expect((await call(`admin/${p}`, t, b)).status).toBe(404)
  expect((await call('admin/me', a.token)).body).toEqual({ admin: false }); expect((await call('admin/me', boss.token)).body).toEqual({ admin: true })
  // Alamat email tidak bisa dipasang sendiri lewat pengaturan profil.
  await fetch(`${base}/api/me`, { method: 'PATCH', headers: { authorization: `Bearer ${a.token}` }, body: JSON.stringify({ email: 'bos@contoh.id' }) })
  expect((await call('admin/summary', a.token)).status).toBe(404); expect(await coin(a.id)).toBe(0)
})
it('perubahan saldo tercatat sekali beserta alasannya, dan alasannya tidak sampai ke pemain', async () => {
  const a = await saved('budi@contoh.id', 'Budi'), once = { id: a.id, coin: 300, token: 50, reason: '  Top up  tidak masuk ', ref: ref() }
  const out = await Promise.all([call('admin/adjust', boss.token, once), call('admin/adjust', boss.token, once)])
  expect(out.map((r) => r.status)).toEqual([200, 200]); expect(await coin(a.id)).toBe(300)
  const less = (v: object) => call('admin/adjust', boss.token, { id: a.id, reason: 'Salah memberi coin', ref: ref(), ...v })
  expect((await less({ coin: -100 })).body).toMatchObject({ coin: 200, token: 50, sum: { coin: 200, token: 50 } })
  for (const bad of [{ coin: -201 }, { coin: 0 }, { coin: 1.5 }, { coin: 'x' }, { coin: 20_001 }, { coin: 5, reason: 'ok' }]) expect((await less(bad)).status).toBe(400)
  expect((await call('admin/ledger?id=' + a.id, boss.token)).body.rows.map((r: any) => [r.coin, r.reason])).toEqual([[-100, 'Salah memberi coin'], [300, 'Top up tidak masuk']])
  const mine = (await call('ledger', a.token)).body
  expect(mine[0]).toMatchObject({ kind: 'admin', coin: -100 }); expect(JSON.stringify(mine)).not.toContain('Salah')
  // Yang gagal tidak meninggalkan catatan.
  const log = (await call('admin/log', boss.token)).body.rows.filter((r: any) => r.user === a.id)
  expect(log).toHaveLength(2); expect(log[0]).toMatchObject({ action: 'saldo', name: 'Budi', coin: -100, reason: 'Salah memberi coin' })
})
it('email disamarkan, dan membukanya tercatat', async () => {
  const a = await saved('citra.dewi@contoh.id', 'Citra')
  const found = (await call('admin/players?q=citra.dewi@contoh.id', boss.token)).body.rows
  expect(found).toMatchObject([{ id: a.id, email: 'ci•••@contoh.id' }])
  expect((await call('admin/players?q=citra.dewi', boss.token)).body.rows).toEqual([])
  expect((await call('admin/players?q=CIT', boss.token)).body.rows).toHaveLength(1)
  expect((await call('admin/email', boss.token, { id: a.id })).body.email).toBe('citra.dewi@contoh.id')
  expect((await call('admin/log', boss.token)).body.rows[0]).toMatchObject({ action: 'email', user: a.id })
  expect(['a@b.id', 'ab@b.id', 'abc@b.id'].map(maskEmail)).toEqual(['a•••@b.id', 'a•••@b.id', 'ab•••@b.id'])
})
it('pesanan diperiksa ke Midtrans, dan pendapatan hanya menghitung uang asli yang lunas', async () => {
  const a = await saved('dodi@contoh.id', 'Dodi'), x = await store.bank.order(a.id, 'c300'), y = await store.bank.order(a.id, 'c100')
  await store.sql('update orders set live = false where id = $1', [y.id]); await store.bank.settleOrder(y.id)
  expect((await call('admin/order', boss.token, { id: x.id })).body).toEqual({ status: 'menunggu', fresh: false }); expect(await coin(a.id)).toBe(100)
  paid.set(x.id, x.price)
  expect((await call('admin/order', boss.token, { id: x.id })).body).toEqual({ status: 'lunas', fresh: true })
  expect((await call('admin/order', boss.token, { id: x.id })).body).toEqual({ status: 'lunas', fresh: false }); expect(await coin(a.id)).toBe(415)
  expect((await call(`admin/players?q=${x.id}`, boss.token)).body.rows).toMatchObject([{ id: a.id }])
  expect((await call('admin/orders?status=lunas', boss.token)).body.rows.map((r: any) => r.live).sort()).toEqual([false, true])
  expect((await call('admin/summary', boss.token)).body).toMatchObject({ income: { month: 45000, total: 45000, orders: 1 }, waiting: 0, broken: 0, pay: 'live' })
  await store.sql('update wallets set coin = coin + 1 where user_id = $1', [a.id])
  expect((await call('admin/summary', boss.token)).body.broken).toBe(1)
})
it('catatan admin tetap ada setelah akun pemainnya dihapus', async () => {
  const a = await saved('eka@contoh.id', 'Eka')
  await call('admin/adjust', boss.token, { id: a.id, token: 10, reason: 'Hadiah lomba', ref: ref() })
  await store.sql('delete from users where id = $1', [a.id])
  expect((await call('admin/log', boss.token)).body.rows[0]).toMatchObject({ user: null, name: null, token: 10, reason: 'Hadiah lomba' })
})
