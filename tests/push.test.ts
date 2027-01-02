import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { createPush, parseDevice, readFcm, type Device, type Message, type Push } from '../src/server/push'
import { NOTIFS, type Notif, type ServerMsg } from '../src/shared/protocol'

let store: Store, app: ReturnType<typeof createApp>, push: Push, base = '', answer: 'ok' | 'gone' = 'ok'
const sent: { d: Device; m: Message }[] = []
beforeAll(async () => {
  store = await openStore(undefined, 'memory://')
  push = await createPush(store.devices, { subject: 'https://catur.test', deliver: async (d, m) => { sent.push({ d, m }); return answer } })
  app = createApp({ store, push, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close() })
beforeEach(() => { sent.length = 0; answer = 'ok' })

const api = async (path: string, token: string, body?: unknown) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body !== undefined && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
const ecdh = createECDH('prime256v1'); ecdh.generateKeys()
const keys = { p256dh: ecdh.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') }
let n = 0
const browser = (on: readonly Notif[] = NOTIFS, lang = 'id') => ({ kind: 'web', address: `https://fcm.googleapis.com/fcm/send/${++n}`, keys, lang, prefs: Object.fromEntries(on.map((k) => [k, true])) })
const until = async (ok: () => unknown) => { for (const end = Date.now() + 4000; !ok();) { if (Date.now() > end) throw new Error('Terlalu lama'); await new Promise((r) => setTimeout(r, 20)) } }
const pause = () => new Promise((r) => setTimeout(r, 150))
async function online(token: string) {
  const ws = new WebSocket(base.replace('http', 'ws') + '/ws'), log: ServerMsg[] = []
  ws.on('open', () => ws.send(JSON.stringify({ t: 'auth', token }))); ws.on('message', (d) => log.push(JSON.parse(String(d))))
  const got = <T extends ServerMsg['t']>(t: T) => log.find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined
  await until(() => got('ready'))
  return { log, got, send: (m: object) => ws.send(JSON.stringify(m)), close: () => ws.close() }
}
const friends = async (a: string, b: string) => { const [x, y] = [await store.guest(a), await store.guest(b)]; await store.addFriend(x.profile.id, y.profile.id); await store.addFriend(y.profile.id, x.profile.id); return [x, y] }

it('hanya menerima alamat layanan notifikasi resmi', () => {
  const at = (address: string) => parseDevice({ ...browser(), address })
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-sg2p.notify.windows.com/w/?token=x']) expect(at(ok), ok).toBeTruthy()
  for (const no of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/', 'https://fcm.googleapis.com.jahat.id/x', 'https://fcm.googleapis.com:8080/x', 'https://x@jahat.id/fcm.googleapis.com', 'bukan']) expect(at(no), no).toBeNull()
  expect(parseDevice({ ...browser(), keys: { p256dh: 'pendek', auth: 'x' } })).toBeNull()
})
it('tantangan sampai ke HP teman yang tidak online dan menunggunya kembali', async () => {
  const [a, b] = await friends('Ayu', 'Bayu'), pa = await online(a.token)
  pa.send({ t: 'challenge', to: b.profile.id, minutes: 10 })
  await until(() => pa.got('error'))
  expect((await api('/api/push', b.token, browser(['challenge'], 'en'))).status).toBe(200)
  expect((await api('/api/friends', a.token)).body.friends[0]).toMatchObject({ status: 'offline', reach: true })
  pa.send({ t: 'challenge', to: b.profile.id, minutes: 10 })
  await until(() => pa.got('challenging') && sent.length)
  expect(pa.got('challenging')).toMatchObject({ name: 'Bayu', away: true })
  expect(sent[0].m).toMatchObject({ title: 'Ayu challenges you', url: '/#teman', channel: 'challenge' })
  const pb = await online(b.token)
  await until(() => pb.got('challenged'))
  pb.send({ t: 'answer', from: a.profile.id, ok: true })
  await until(() => pa.got('game') && pb.got('game'))
  pa.close(); pb.close()
})
it('jenis yang dimatikan tidak dikirim, dan keluar akun menghapus perangkat', async () => {
  const [a, b] = await friends('Citra', 'Dodi'), d = browser(['daily'])
  await api('/api/push', b.token, d)
  expect(await push.challenge(b.profile.id, { id: a.profile.id, name: 'Citra' }, 10)).toBe(false)
  await api('/api/push', b.token, { ...d, prefs: { challenge: true } })
  expect(await push.challenge(b.profile.id, { id: a.profile.id, name: 'Citra' }, 10)).toBe(true)
  await push.challenge(b.profile.id, { id: a.profile.id, name: 'Citra' }, 10)
  await pause()
  expect(sent.length).toBe(1) // yang kedua terlalu cepat
  await api('/api/auth/logout', b.token, {})
  expect(await store.devices.of(b.profile.id, 'challenge')).toEqual([])
})
it('perangkat yang sudah tidak berlaku dihapus, dan contoh hanya ke perangkat sendiri', async () => {
  const a = await store.guest('Eka'), b = await store.guest('Fitri'), d = browser()
  await api('/api/push', a.token, d)
  expect((await api('/api/push/test', b.token, { address: d.address })).status).toBe(404)
  answer = 'gone'
  expect((await api('/api/push/test', a.token, { address: d.address })).status).toBe(200)
  expect(await store.devices.one(a.profile.id, d.address)).toBeUndefined()
})
it('giliran turnamen: ronde baru dan lawan yang siap', async () => {
  const all = await Promise.all(['Gita', 'Hadi', 'Indra'].map((x) => store.guest(x))), [host] = all
  for (const p of all) await api('/api/push', p.token, browser(['cup']))
  const cup = (await api('/api/cups', host.token, { name: 'Piala Uji', format: 'gugur', minutes: 10, window: 1440, size: 4, rounds: 3, access: 'umum' })).body
  for (const p of all.slice(1)) await api('/api/cups/join', p.token, { id: cup.id })
  const on = (await api('/api/cups/start', host.token, { id: cup.id })).body, m = on.rounds[0].matches.find((x: any) => x.b)
  await until(() => sent.length >= 2); await pause()
  // Yang lolos tanpa lawan tidak dikabari.
  expect(sent.map((s) => s.d.user).sort()).toEqual([m.w, m.b].sort())
  expect(sent[0].m).toMatchObject({ title: 'Giliranmu main di Piala Uji', url: `/#turnamen=${cup.id}` })
  expect(sent[0].m.body).toMatch(/^Ronde 1 melawan \w+\. Batas waktunya 1 hari\.$/)
  sent.length = 0
  await api('/api/cups/ready', all.find((p) => p.profile.id === m.w)!.token, { id: cup.id, on: true })
  await until(() => sent.length)
  expect(sent[0].d.user).toBe(m.b); expect(sent[0].m.title).toMatch(/sudah siap$/)
  expect(await app.cups.soon(25 * 3600e3)).toBe(true); expect(await app.cups.soon(3600e3)).toBe(false)
})
it('misi harian dikabarkan sekali tiap pergantian hari, hanya ke yang menyalakan', async () => {
  const a = await store.guest('Joko'), b = await store.guest('Kiki'), d = browser(['daily'])
  await api('/api/push', a.token, d); await api('/api/push', b.token, browser(['cup']))
  const mine = () => sent.filter((s) => s.d.user === a.profile.id || s.d.user === b.profile.id)
  await push.tick(new Date('2030-01-01T05:00:00Z')); expect(mine()).toEqual([]) // baru dipasang
  await push.tick(new Date('2030-01-01T23:59:00Z')); expect(mine()).toEqual([])
  await push.tick(new Date('2030-01-02T00:01:00Z')); await push.tick(new Date('2030-01-02T00:02:00Z'))
  expect(mine().map((s) => s.d.address)).toEqual([d.address])
  await push.tick(new Date('2030-01-03T15:00:00Z')); expect(mine().length).toBe(1) // sudah malam
})
it('kunci pengirim tetap sama setelah server dimulai ulang, dan akun layanan Firebase terbaca', async () => {
  expect((await store.devices.vapid()).publicKey).toBe(push.key)
  const raw = JSON.stringify({ project_id: 'p', client_email: 'a@b', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) })
  expect(readFcm(raw)?.project_id).toBe('p'); expect(readFcm(Buffer.from(raw).toString('base64'))?.project_id).toBe('p'); expect(readFcm('')).toBeNull()
})
it('kabar error hanya sampai ke perangkat admin', async () => {
  const boss = await store.guest('Bos'), other = await store.guest('Lain')
  await api('/api/push', boss.token, browser([])); await api('/api/push', other.token, browser())
  await push.alert([boss.profile.id], 2)
  expect(sent.map((s) => [s.d.user, s.m.title, s.m.url])).toEqual([[boss.profile.id, '2 error baru di ChessOne', '/#admin=error']])
})
