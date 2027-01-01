import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'

/** Midtrans tiruan: mencatat permintaan halaman bayar dan menjawab status yang dipasang tes. */
let store: Store, app: ReturnType<typeof createApp>, fake: Server, base = '', down = false
const made: { auth?: string; notify?: string; body: any }[] = [], state = new Map<string, object>()
const port = (s: Server) => `http://localhost:${(s.address() as AddressInfo).port}`
beforeAll(async () => {
  fake = createServer(async (req, res) => {
    const send = (code: number, v: object) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) }
    if (down) return send(500, {})
    if (req.url === '/snap/v1/transactions') {
      let s = ''; for await (const c of req) s += c
      made.push({ auth: req.headers.authorization, notify: req.headers['x-override-notification'] as string, body: JSON.parse(s) })
      return send(201, { token: 't', redirect_url: `https://bayar.test/${made.length}` })
    }
    const id = req.url!.split('/')[2]
    send(200, state.get(id) ?? { status_code: '404', status_message: "Transaction doesn't exist." })
  })
  await new Promise<void>((r) => fake.listen(0, r))
  store = await openStore(undefined, 'memory://', { pay: 'sandbox', trial: (p) => p.name.startsWith('Uji') })
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null, midtrans: { serverKey: 'kunci', live: false, snapUrl: port(fake), apiUrl: port(fake) } })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = port(app.server)
}, 30000)
afterAll(async () => { await app.close(); await store.close(); fake.close() })

const call = async (path: string, token: string, body: object) => { const r = await fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as any } }
const player = async (name: string) => { const g = await store.guest(name); await store.edit(g.profile.id, (p) => ({ ...p, guest: false })); return { token: g.token, id: g.profile.id, coin: async () => (await store.bank.wallet((await store.get(g.profile.id))!)).coin } }
const notify = (order_id: string, more = {}) => call('/api/midtrans', '', { order_id, transaction_status: 'settlement', status_code: '200', ...more })
const paid = (id: string, more = {}) => state.set(id, { status_code: '200', order_id: id, gross_amount: '45000.00', currency: 'IDR', transaction_status: 'settlement', fraud_status: 'accept', ...more })

it('sandbox hanya untuk penguji, dan halaman bayarnya sesuai paket', async () => {
  const a = await player('Budi'), t = await player('Uji Sari')
  expect((await call('/api/shop/topup', a.token, { pack: 'c300' })).status).toBe(503)
  const r = await call('/api/shop/topup', t.token, { pack: 'c300' })
  expect(r.body.url).toMatch(/^https:\/\/bayar\.test/)
  expect(made.at(-1)).toMatchObject({ auth: `Basic ${Buffer.from('kunci:').toString('base64')}`, notify: 'http://web.test/api/midtrans', body: { transaction_details: { order_id: r.body.order, gross_amount: 45000 }, callbacks: { finish: 'http://web.test/auth/bayar' } } })
  expect(await t.coin()).toBe(0)
})
it('coin masuk sekali, dan hanya setelah Midtrans sendiri menyatakan lunas', async () => {
  const t = await player('Uji Dodi'), { order } = (await call('/api/shop/topup', t.token, { pack: 'c300' })).body
  // Notifikasi palsu: Midtrans belum mencatat pembayaran.
  expect((await notify(order)).status).toBe(200); expect(await t.coin()).toBe(0)
  for (const bad of [{ transaction_status: 'pending' }, { transaction_status: 'deny' }, { transaction_status: 'capture', fraud_status: 'challenge' }, { gross_amount: '15000.00' }, { order_id: 'lain' }]) { paid(order, bad); await notify(order); expect(await t.coin()).toBe(0) }
  paid(order)
  await Promise.all([notify(order), notify(order), call('/api/shop/check', t.token, { order })]); await notify(order)
  expect(await t.coin()).toBe(315)
  expect((await call('/api/shop/check', t.token, { order })).body).toMatchObject({ status: 'lunas', coin: 315, wallet: { coin: 315 } })
})
it('tanpa notifikasi pun coin masuk saat pemain kembali ke Shop, termasuk pesanan sebelumnya', async () => {
  const t = await player('Uji Eka'), x = await player('Uji Lain')
  const first = (await call('/api/shop/topup', t.token, { pack: 'c300' })).body.order, second = (await call('/api/shop/topup', t.token, { pack: 'c300' })).body.order
  expect((await call('/api/shop/check', x.token, { order: second })).status).toBe(404)
  paid(first)
  expect((await call('/api/shop/check', t.token, { order: second })).body).toMatchObject({ status: 'menunggu', wallet: { coin: 315 } })
})
it('pesanan kedaluwarsa dibatalkan, dan gangguan Midtrans meminta notifikasi dikirim ulang', async () => {
  const t = await player('Uji Fani'), { order } = (await call('/api/shop/topup', t.token, { pack: 'c300' })).body
  down = true
  expect((await notify(order)).status).toBe(503); expect((await call('/api/shop/topup', t.token, { pack: 'c300' })).status).toBe(503)
  down = false
  state.set(order, { status_code: '407', order_id: order, transaction_status: 'expire' })
  expect((await call('/api/shop/check', t.token, { order })).body.status).toBe('batal'); expect(await t.coin()).toBe(0)
  expect((await notify('payment_notif_test_123')).status).toBe(200)
})
it('halaman bayar kembali ke Shop di website dan di aplikasi', async () => {
  const to = async (p: string) => (await fetch(base + p, { redirect: 'manual' })).headers.get('location')
  expect(await to('/auth/bayar?order_id=x&transaction_status=settlement')).toBe('http://web.test/#shop'); expect(await to('/auth/bayar/app')).toBe('chessone://auth?bayar=1')
})
