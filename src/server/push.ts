import { createSign } from 'node:crypto'
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push'
import { MISSIONS } from '../shared/economy'
import { dayNumber } from '../shared/progress'
import { NOTIFS, type DeviceForm, type Notif } from '../shared/protocol'
import { CUP_WINDOWS } from '../shared/tourney'
import type { Db } from './db'

/** Perangkat terikat ke sesi loginnya, jadi keluar dari akun langsung menghentikan notifikasinya. */
export const PUSH_SCHEMA = [
  `create table if not exists push_devices (
     address text primary key, session text not null references sessions(token_hash) on delete cascade,
     user_id text not null references users(id) on delete cascade, kind text not null, keys jsonb not null,
     lang text not null, prefs jsonb not null, seen_at timestamptz not null default now())`,
  `create index if not exists push_devices_user on push_devices (user_id)`,
  `create table if not exists push_state (name text primary key, value jsonb not null)`,
]
export interface Device { address: string; user: string; kind: 'web' | 'fcm'; keys: { p256dh: string; auth: string } | null; lang: 'id' | 'en' }
const DEVICE = 'address, user_id as "user", kind, keys, lang'
const DEVICE_LIMIT = 10
/** Pemain yang sudah lama tidak membuka game tidak terus diingatkan soal misi harian. */
const QUIET_DAYS = 14

/** Alamat kiriman datang dari browser, jadi hanya layanan notifikasi resmi yang boleh dihubungi server. */
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|[\w-]+\.push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/
export function parseDevice(b: Record<string, any>): DeviceForm | null {
  const prefs = Object.fromEntries(NOTIFS.map((n) => [n, b.prefs?.[n] === true])) as Record<Notif, boolean>, lang = b.lang === 'en' ? 'en' : 'id'
  if (b.kind === 'fcm') return typeof b.address === 'string' && /^[\w:-]{20,4096}$/.test(b.address) ? { kind: 'fcm', address: b.address, keys: null, lang, prefs } : null
  if (b.kind !== 'web' || typeof b.address !== 'string' || b.address.length > 2048 || !URL.canParse(b.address)) return null
  const u = new URL(b.address), { p256dh, auth } = b.keys ?? {}
  if (u.protocol !== 'https:' || u.port || !HOSTS.test(u.hostname) || typeof p256dh !== 'string' || typeof auth !== 'string') return null
  if (Buffer.from(p256dh, 'base64url').length !== 65 || Buffer.from(auth, 'base64url').length < 16 || p256dh.length + auth.length > 200) return null
  return { kind: 'web', address: b.address, keys: { p256dh, auth }, lang, prefs }
}

export function createDevices(db: Db) {
  return {
    save: (session: string, user: string, d: DeviceForm) => db.tx(async (q) => {
      await q(`insert into push_devices (address, session, user_id, kind, keys, lang, prefs) values ($1, $2, $3, $4, $5, $6, $7)
        on conflict (address) do update set session = excluded.session, user_id = excluded.user_id, kind = excluded.kind, keys = excluded.keys, lang = excluded.lang, prefs = excluded.prefs, seen_at = now()`,
      [d.address, session, user, d.kind, JSON.stringify(d.keys), d.lang, JSON.stringify(d.prefs)])
      await q(`delete from push_devices where user_id = $1 and address not in (select address from push_devices where user_id = $1 order by seen_at desc limit ${DEVICE_LIMIT})`, [user])
    }),
    drop: (address: string) => db.query('delete from push_devices where address = $1', [address]),
    forget: (user: string, address: string) => db.query('delete from push_devices where user_id = $1 and address = $2', [user, address]),
    one: async (user: string, address: string) => (await db.query(`select ${DEVICE} from push_devices where user_id = $1 and address = $2`, [user, address]))[0] as Device | undefined,
    of: (user: string, pref: Notif) => db.query(`select ${DEVICE} from push_devices where user_id = $1 and (prefs->>$2)::boolean`, [user, pref]) as Promise<Device[]>,
    /** Semua perangkat pemain-pemain ini, apa pun pilihan notifikasinya. */
    all: (users: string[]) => db.query(`select ${DEVICE} from push_devices where user_id = any($1)`, [users]) as Promise<Device[]>,
    /** Pemain yang bisa dihubungi walau sedang tidak membuka game. */
    async reachable(users: string[], pref: Notif): Promise<Set<string>> {
      return new Set(users.length ? (await db.query('select distinct user_id from push_devices where user_id = any($1) and (prefs->>$2)::boolean', [users, pref])).map((r) => r.user_id) : [])
    },
    /** Aplikasi Android menjadwalkan pengingat hariannya sendiri, jadi hanya browser yang dikirimi dari sini. */
    daily: () => db.query(`select ${DEVICE} from push_devices where kind = 'web' and (prefs->>'daily')::boolean and seen_at > now() - interval '${QUIET_DAYS} days'`) as Promise<Device[]>,
    /** True hanya untuk yang pertama meminta hari itu, jadi server yang dimulai ulang tidak mengirim dua kali. */
    async claimDay(day: number): Promise<boolean> {
      const fresh = await db.query(`insert into push_state (name, value) values ('daily', $1) on conflict do nothing returning name`, [JSON.stringify(day)])
      if (fresh.length) return false // Baru dipasang: mulai dari pergantian berikutnya.
      return (await db.query(`update push_state set value = $1 where name = 'daily' and (value#>>'{}')::int < $2 returning name`, [JSON.stringify(day), day])).length > 0
    },
    /** Kunci pengirim notifikasi browser. Dibuat sekali, lalu disimpan di database supaya langganan pemain tetap berlaku. */
    async vapid(): Promise<{ publicKey: string; privateKey: string }> {
      await db.query(`insert into push_state (name, value) values ('vapid', $1) on conflict do nothing`, [JSON.stringify(generateVAPIDKeys())])
      return (await db.query(`select value from push_state where name = 'vapid'`))[0].value
    },
  }
}
export type Devices = ReturnType<typeof createDevices>

/* ---------- Isi notifikasi ---------- */
const WINDOW_EN: Record<number, string> = { 15: '15 minutes', 60: '1 hour', 1440: '1 day', 4320: '3 days', 10080: '7 days' }
const windowOf = (lang: string, n: number) => (lang === 'en' ? WINDOW_EN[n] : CUP_WINDOWS.find((w) => w[0] === n)?.[1]) ?? `${n}`
const TEXT = {
  challenge: { id: (name: string, min: number) => [`${name} menantangmu`, `Classic ${min} menit. Buka ChessOne untuk menerima.`], en: (name: string, min: number) => [`${name} challenges you`, `Classic, ${min} minutes. Open ChessOne to accept.`] },
  room: { id: (name: string) => [`${name} menunggumu di room`, 'Buka ChessOne dan papannya langsung dimulai.'], en: (name: string) => [`${name} is waiting in your room`, 'Open ChessOne and the board starts right away.'] },
  round: {
    id: (cup: string, round: number, foe: string, win: number) => [`Giliranmu main di ${cup}`, `Ronde ${round} melawan ${foe}. Batas waktunya ${windowOf('id', win)}.`],
    en: (cup: string, round: number, foe: string, win: number) => [`Your turn to play in ${cup}`, `Round ${round} against ${foe}. You have ${windowOf('en', win)}.`],
  },
  chat: { id: (name: string, text: string) => [name, text], en: (name: string, text: string) => [name, text] },
  ready: { id: (cup: string, foe: string) => [`${foe} sudah siap`, `Lawanmu di ${cup} menunggu. Buka ChessOne lalu tekan Aku siap.`], en: (cup: string, foe: string) => [`${foe} is ready`, `Your opponent in ${cup} is waiting. Open ChessOne and tap I'm ready.`] },
  daily: { id: () => ['Misi harian baru sudah siap', `${MISSIONS.length} misi dan satu teka-teki baru menunggumu.`], en: () => ['New daily missions are ready', `${MISSIONS.length} missions and a new puzzle are waiting for you.`] },
  alert: { id: (n: number) => [`${n} error baru di ChessOne`, 'Buka halaman admin untuk melihat di mana masalahnya.'], en: (n: number) => [n === 1 ? '1 new error in ChessOne' : `${n} new errors in ChessOne`, 'Open the admin page to see where it happened.'] },
  test: { id: () => ['Notifikasi sudah menyala', 'Kabar dari ChessOne akan muncul seperti ini.'], en: () => ['Notifications are on', 'News from ChessOne will look like this.'] },
} satisfies Record<string, Record<'id' | 'en', (...a: any[]) => string[]>>
type Kind = keyof typeof TEXT
type Args<K extends Kind> = Parameters<(typeof TEXT)[K]['id']>
export interface Message { title: string; body: string; /** Halaman yang dibuka saat ditekan. */ url: string; /** Kabar baru dengan tanda yang sama menggantikan yang lama. */ tag: string; /** Setelah sekian detik tidak perlu lagi disampaikan. */ ttl: number; channel: Notif }
export type Deliver = (d: Device, m: Message) => Promise<'ok' | 'gone' | 'fail'>

/* ---------- Pengiriman ---------- */
export interface FcmAccount { project_id: string; client_email: string; private_key: string }
/** Isi berkas akun layanan Firebase, apa adanya atau dalam base64. */
export function readFcm(raw: string | undefined): FcmAccount | null {
  if (!raw?.trim()) return null
  try {
    const a = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString())
    if (a.project_id && a.client_email && a.private_key) return a
  } catch { /* di bawah */ }
  console.error('FCM_SERVICE_ACCOUNT tidak terbaca. Isi dengan seluruh isi berkas JSON akun layanan Firebase.')
  return null
}
function createFcm(a: FcmAccount): Deliver {
  let token = '', until = 0
  const access = async () => {
    if (Date.now() < until) return token
    const now = Math.floor(Date.now() / 1000), part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const head = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${createSign('RSA-SHA256').update(head).sign(a.private_key, 'base64url')}` }), signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error(`Google menolak akun layanan Firebase (${r.status})`)
    const t = (await r.json()) as { access_token: string; expires_in: number }
    until = Date.now() + (t.expires_in - 120) * 1000
    return (token = t.access_token)
  }
  return async (d, m) => {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: 'POST', headers: { authorization: `Bearer ${await access()}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ message: { token: d.address, notification: { title: m.title, body: m.body }, data: { url: m.url }, android: { priority: 'HIGH', ttl: `${m.ttl}s`, notification: { channel_id: m.channel, tag: m.tag } } } }),
    })
    if (r.ok) return 'ok'
    const why = await r.text()
    if (r.status === 404 || why.includes('UNREGISTERED')) return 'gone'
    console.error('Firebase menolak notifikasi:', r.status)
    return 'fail'
  }
}

export async function createPush(devices: Devices, o: { subject: string; fcm?: FcmAccount | null; /** Pengganti pengiriman asli, untuk pengujian. */ deliver?: Deliver }) {
  const keys = await devices.vapid(), fcm = o.fcm ? createFcm(o.fcm) : null
  // Layanan notifikasi mewajibkan alamat pengirim berupa https.
  const vapidDetails = { subject: o.subject.startsWith('https://') ? o.subject : 'https://chessone.getcomput.com', ...keys }
  const deliver: Deliver = o.deliver ?? (async (d, m) => {
    if (d.kind === 'fcm') return fcm ? fcm(d, m) : 'fail'
    try {
      await sendNotification({ endpoint: d.address, keys: d.keys! }, JSON.stringify({ title: m.title, body: m.body, url: m.url, tag: m.tag }), { TTL: m.ttl, urgency: m.channel === 'daily' ? 'normal' : 'high', timeout: 10000, vapidDetails })
      return 'ok'
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return 'gone'
      console.error('Notifikasi browser gagal dikirim:', e instanceof WebPushError ? e.statusCode : e)
      return 'fail'
    }
  })
  /** Dikirim paling banyak 20 sekaligus; perangkat yang sudah tidak berlaku dihapus. */
  async function blast<K extends Kind>(list: Device[], kind: K, args: Args<K>, rest: Omit<Message, 'title' | 'body'>) {
    const left = [...list]
    await Promise.all(Array.from({ length: 20 }, async () => {
      for (let d = left.pop(); d; d = left.pop()) {
        const [title, body] = (TEXT[kind][d.lang] as (...a: any[]) => string[])(...args)
        try { if ((await deliver(d, { title, body, ...rest })) === 'gone') await devices.drop(d.address) } catch (e) { console.error('Notifikasi gagal dikirim:', e) }
      }
    }))
  }
  const last = new Map<string, number>()
  /** Kabar yang sama ke orang yang sama paling sering tiap dua menit, supaya tidak bisa dipakai mengganggu. */
  const often = (key: string) => {
    const now = Date.now()
    if (last.size > 5000) for (const [k, t] of last) if (now - t > 120e3) last.delete(k)
    if (now - (last.get(key) ?? 0) < 120e3) return true
    last.set(key, now)
    return false
  }
  /** Mengembalikan true bila pemain punya perangkat yang menerima kabar jenis ini. */
  async function to<K extends Kind>(user: string, kind: K, args: Args<K>, rest: Omit<Message, 'title' | 'body'>): Promise<boolean> {
    const list = await devices.of(user, rest.channel)
    if (list.length && !often(`${user}|${rest.tag}`)) void blast(list, kind, args, rest)
    return list.length > 0
  }
  return {
    key: keys.publicKey, fcm: !!fcm || !!o.deliver,
    challenge: (user: string, from: { id: string; name: string }, minutes: number) => to(user, 'challenge', [from.name, minutes], { url: '/#teman', tag: `tantang-${from.id}`, ttl: 600, channel: 'challenge' }),
    room: (user: string, from: { id: string; name: string }) => to(user, 'room', [from.name], { url: '/#main', tag: `room-${from.id}`, ttl: 600, channel: 'challenge' }),
    chat: (user: string, from: { id: string; name: string }, text: string) => to(user, 'chat', [from.name, [...text].length > 120 ? `${[...text].slice(0, 119).join('')}…` : text], { url: `/#pesan=${from.id}`, tag: `pesan-${from.id}`, ttl: 86400, channel: 'chat' }),
    round: (user: string, cup: { id: string; name: string; window: number }, round: number, foe: string) => to(user, 'round', [cup.name, round, foe, cup.window], { url: `/#turnamen=${cup.id}`, tag: `ronde-${cup.id}-${round}`, ttl: cup.window * 60, channel: 'cup' }),
    ready: (user: string, cup: { id: string; name: string }, foe: string) => to(user, 'ready', [cup.name, foe], { url: `/#turnamen=${cup.id}`, tag: `siap-${cup.id}`, ttl: 900, channel: 'cup' }),
    /** Kabar error untuk admin. */
    alert: async (admins: string[], n: number) => blast(await devices.all(admins), 'alert', [n], { url: '/#admin=error', tag: 'error', ttl: 86400, channel: 'daily' }),
    async test(user: string, address: string) { const d = await devices.one(user, address); if (d) await blast([d], 'test', [], { url: '/#main', tag: 'uji', ttl: 60, channel: 'daily' }); return !!d },
    /** Diperiksa berkala. Kalau server baru bangun setelah malam (21.00 WIB), kabar hari itu dilewati. */
    async tick(now = new Date()) {
      if (!(await devices.claimDay(dayNumber(now))) || now.getUTCHours() >= 14) return
      await blast(await devices.daily(), 'daily', [], { url: '/#main', tag: 'harian', ttl: 10 * 3600, channel: 'daily' })
    },
  }
}
export type Push = Awaited<ReturnType<typeof createPush>>
