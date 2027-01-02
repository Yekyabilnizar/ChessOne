import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { CHAT_PAGE, cleanChat } from '../src/server/chat'
import { openStore, type Store } from '../src/server/db'
import { NEWS } from '../src/server/news'
import { createPush, type Device, type Message } from '../src/server/push'
import { SYSTEM, type ChatView, type Inbox, type ServerMsg } from '../src/shared/protocol'

let store: Store, app: ReturnType<typeof createApp>, base = ''
const sent: { d: Device; m: Message }[] = []
beforeAll(async () => {
  store = await openStore(undefined, 'memory://')
  const push = await createPush(store.devices, { subject: 'https://catur.test', deliver: async (d, m) => { sent.push({ d, m }); return 'ok' } })
  app = createApp({ store, push, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close() })

type Who = Awaited<ReturnType<Store['guest']>>
const api = async <T = any>(path: string, who: Who, body?: unknown) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${who.token}` }, ...(body !== undefined && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as T } }
const inbox = async (who: Who) => (await api<Inbox>('/api/inbox', who)).body
const chat = async (who: Who, other: Who, q = '') => (await api<ChatView>(`/api/chat?id=${other.profile.id}${q}`, who)).body
const say = (who: Who, to: Who, text: string) => api('/api/chat', who, { to: to.profile.id, text })
const friends = async (a: string, b: string) => { const x = await store.guest(a), y = await store.guest(b); await store.addFriend(x.profile.id, y.profile.id); await store.addFriend(y.profile.id, x.profile.id); return [x, y] }
const until = async (ok: () => unknown) => { for (const end = Date.now() + 4000; !ok();) { if (Date.now() > end) throw new Error('Terlalu lama'); await new Promise((r) => setTimeout(r, 20)) } }

it('pesan sampai langsung, dihitung belum dibaca, lalu terbaca', async () => {
  const [a, b] = await friends('Ayu', 'Bayu'), log: ServerMsg[] = [], ws = new WebSocket(base.replace('http', 'ws') + '/ws')
  ws.on('open', () => ws.send(JSON.stringify({ t: 'auth', token: b.token }))); ws.on('message', (d) => log.push(JSON.parse(String(d))))
  await until(() => log.some((m) => m.t === 'ready'))
  await api('/api/push', b, { kind: 'fcm', address: 'x'.repeat(40), lang: 'id', prefs: { chat: true } })
  expect((await say(a, b, '  Halo!\n\n\n\nMain yuk ')).body).toMatchObject({ mine: true, text: 'Halo!\n\nMain yuk' })
  await until(() => log.some((m) => m.t === 'chat') && sent.length)
  expect(log.find((m) => m.t === 'chat')).toMatchObject({ from: a.profile.id, name: 'Ayu' })
  expect(sent[0].m).toMatchObject({ title: 'Ayu', url: `/#pesan=${a.profile.id}`, channel: 'chat' })
  const first = (await chat(b, a)).lines[0]
  await say(a, b, 'Kedua')
  expect((await inbox(b)).chats).toMatchObject([{ card: { name: 'Ayu' }, last: { text: 'Kedua', mine: false }, unread: 2 }])
  expect((await inbox(a)).chats).toMatchObject([{ card: { name: 'Bayu', status: 'online' }, unread: 0 }])
  await api('/api/chat/seen', b, { id: a.profile.id, upTo: first.id })
  expect((await inbox(b)).chats[0].unread).toBe(1)
  ws.close()
})
it('hanya teman atau anggota satu klub, dan isinya diperiksa', async () => {
  const [a, b] = await friends('Citra', 'Dodi'), c = await store.guest('Eka')
  expect((await say(a, c, 'Halo')).status).toBe(403)
  expect((await say(a, a, 'Halo')).status).toBe(403)
  expect((await chat(a, c)).open).toBe(false)
  for (const bad of ['', ' \n ', 'x'.repeat(501)]) expect((await say(a, b, bad)).status).toBe(400)
  const club = await store.createClub(a.profile.id, { name: 'Klub Pesan', blurb: '', crest: 'jati-wn' })
  await store.joinClub(c.profile.id, club!)
  expect((await say(a, c, 'Halo klub')).status).toBe(200)
  expect((await api(`/api/player?id=${c.profile.id}`, a)).body.chat).toBe(true)
  // Percakapan orang lain tidak terlihat.
  expect((await chat(b, c)).lines).toEqual([])
  expect(cleanChat('a\u202eb\u0000c 👨‍👩‍👧 <3', 50)).toBe('abc 👨‍👩‍👧 <3')
  expect(cleanChat('\u200d', 50)).toBeNull()
})
it('memblokir menghentikan pesan, tantangan, dan pertemanan dari dua arah', async () => {
  const [a, b] = await friends('Fitri', 'Gita')
  await say(a, b, 'Halo')
  expect((await api('/api/chat/block', b, { id: a.profile.id, on: true })).status).toBe(200)
  expect((await say(a, b, 'Lagi')).status).toBe(403); expect((await say(b, a, 'Lagi')).status).toBe(403)
  expect(await store.mayChallenge(a.profile.id, b.profile.id)).toBe(false)
  expect((await api('/api/friends', a, { id: b.profile.id })).status).toBe(403)
  expect(await chat(a, b)).toMatchObject({ open: false, blocked: false }); expect(await chat(b, a)).toMatchObject({ open: false, blocked: true })
  expect(await inbox(b)).toMatchObject({ chats: [], blocked: [{ name: 'Fitri' }] })
  await api('/api/chat/block', b, { id: a.profile.id, on: false })
  expect((await api('/api/friends', a, { id: b.profile.id })).status).toBe(200)
})
it('percakapan panjang dimuat per halaman', async () => {
  const [a, b] = await friends('Hadi', 'Indra')
  for (let i = 1; i <= CHAT_PAGE + 5; i++) await store.chats.send(a.profile.id, b.profile.id, `${i}`)
  const now = await chat(b, a), old = await chat(b, a, `&before=${now.lines[0].id}`)
  expect([now.lines[0].text, now.lines.at(-1)!.text, now.more]).toEqual(['6', `${CHAT_PAGE + 5}`, true])
  expect([old.lines.map((l) => l.text), old.more]).toEqual([['1', '2', '3', '4', '5'], false])
})
it('kabar sistem tersimpan, pembaruan terbit sekali, dan pemain baru tidak menerima yang lama', async () => {
  const a = await store.guest('Joko'), b = await store.guest('Kiki')
  await api('/api/friends', a, { id: b.profile.id }); await api('/api/friends', a, { id: b.profile.id })
  let box = await inbox(b)
  expect(box.notices.filter((n) => n.body === 'Joko ingin berteman')).toMatchObject([{ url: '#teman', title: null }])
  expect(box.notices.some((n) => n.title?.id === NEWS[0].title.id)).toBe(true)
  expect(box.unread).toBe(1)
  await api('/api/chat/seen', b, { id: SYSTEM })
  expect((await inbox(b)).unread).toBe(0)
  const text = { id: 'Baru', en: 'New' }
  await store.chats.publish([{ id: 'uji', title: text, body: text }]); await store.chats.publish([{ id: 'uji', title: text, body: text }])
  box = await inbox(b)
  expect([box.unread, box.notices[0].title]).toEqual([1, text])
  expect((await inbox(await store.guest('Lala'))).unread).toBe(0)
})
it('pesan lama dibersihkan, dan semuanya hilang bersama akunnya', async () => {
  const [a, b] = await friends('Maya', 'Nanda')
  await say(a, b, 'Lama'); await say(a, b, 'Baru')
  await store.sql(`update chats set created_at = now() - interval '181 days' where body = 'Lama'`)
  await store.chats.sweep()
  expect((await chat(b, a)).lines.map((l) => l.text)).toEqual(['Baru'])
  // Kabar yang menyebut nama pemain itu juga ikut hilang.
  const c = await store.guest('Oki')
  await api('/api/friends', c, { id: b.profile.id })
  expect((await inbox(b)).notices.some((n) => n.body === 'Oki ingin berteman')).toBe(true)
  await store.erase(a.profile.id); await store.erase(c.profile.id)
  const left = await inbox(b)
  expect(left.chats).toEqual([]); expect(left.notices.some((n) => String(n.body).includes('Oki'))).toBe(false)
  expect(await store.sql('select 1 from chats where sender = $1 or receiver = $1', [a.profile.id])).toEqual([])
})
