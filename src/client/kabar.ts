/** Notifikasi di perangkat ini: izin, pilihan jenisnya, dan pendaftaran ke server. */
import { useSyncExternalStore } from 'react'
import { MISSIONS } from '../shared/economy'
import { NOTIFS, type DeviceForm, type Notif } from '../shared/protocol'
import { native } from './env'
import { lang, tr } from './lang'
import { api, getState, toast } from './store'

type Prefs = Record<Notif, boolean>
const KEY = 'chessone.notif', NONE: Prefs = { challenge: false, chat: false, cup: false, daily: false }
/** Notifikasi dari server butuh Firebase di aplikasi Android; pengingat harian dijadwalkan aplikasinya sendiri. */
const FCM = native && import.meta.env.VITE_FCM === '1'
export const KINDS: readonly Notif[] = native && !FCM ? ['daily'] : NOTIFS
const webPush = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** Di iPhone dan iPad, notifikasi web hanya tersedia setelah ChessOne dipasang di Layar Utama. */
const apple = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
export const support: 'ok' | 'pasang' | 'tidak' = import.meta.env.VITE_OFFLINE ? 'tidak' : native || webPush ? 'ok' : apple ? 'pasang' : 'tidak'

interface State { prefs: Prefs; blocked: boolean; /** Ajakan menyalakan sudah ditutup pemain. */ hushed: boolean }
const read = (): State => {
  const blocked = !native && webPush && Notification.permission === 'denied'
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'), granted = native || (webPush && Notification.permission === 'granted')
    return { prefs: granted ? { ...NONE, ...v.prefs } : NONE, blocked, hushed: !!v.hushed }
  } catch { return { prefs: NONE, blocked, hushed: false } }
}
let state = read()
const subs = new Set<() => void>()
const set = (n: Partial<State>) => {
  state = { ...state, ...n }
  try { localStorage.setItem(KEY, JSON.stringify({ prefs: state.prefs, hushed: state.hushed })) } catch { /* penyimpanan diblokir */ }
  subs.forEach((f) => f())
}
export const useNotif = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)
export const anyOn = (p: Prefs) => KINDS.some((k) => p[k])
export const hushAsk = () => set({ hushed: true })

async function permit(): Promise<boolean> {
  if (native) { const { LocalNotifications } = await import('@capacitor/local-notifications'); return (await LocalNotifications.requestPermissions()).display === 'granted' }
  const ok = (await Notification.requestPermission()) === 'granted'
  set({ blocked: Notification.permission === 'denied' })
  return ok
}
/** Menyalakan atau mematikan beberapa jenis. Izin ditanyakan saat yang pertama dinyalakan. */
export async function choose(change: Partial<Prefs>) {
  const before = state.prefs, prefs = { ...before, ...change }
  if (anyOn(prefs) && !anyOn(before) && !(await permit())) return toast(tr`Notifikasi belum diizinkan di perangkat ini.`)
  set({ prefs })
  try { await sync() } catch (e) {
    console.error('Notifikasi gagal diatur:', e)
    // Mematikan selalu berlaku di perangkat; menyalakan dibatalkan supaya tombolnya tidak berbohong.
    if (Object.values(change).some(Boolean)) set({ prefs: before })
    toast(tr`Notifikasi belum bisa diatur di perangkat ini. Coba lagi.`)
  }
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const text = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
/** Alamat perangkat ini di server, untuk menghapus dan mengirim contoh. */
let address = ''
const register = async (d: Pick<DeviceForm, 'kind' | 'address' | 'keys'>) => { await api('POST', '/api/push', { ...d, lang, prefs: state.prefs } satisfies DeviceForm); address = d.address }
const ready = () => getState().token && getState().net === 'online'

async function syncWeb() {
  // Service worker baru terpasang beberapa detik setelah halaman pertama dibuka.
  const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription()
  if (!anyOn(state.prefs)) {
    if (old) { await api('POST', '/api/push/off', { address: old.endpoint }).catch(() => {}); await old.unsubscribe() }
    address = ''
    return
  }
  const { key } = await api<{ key: string }>('GET', '/api/push')
  const same = old && text(old.options.applicationServerKey) === key
  if (old && !same) await old.unsubscribe()
  const sub = same ? old : await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })
  await register({ kind: 'web', address: sub.endpoint, keys: { p256dh: text(sub.getKey('p256dh')), auth: text(sub.getKey('auth')) } })
}

const CHANNELS: [Notif, string][] = [['challenge', tr`Tantangan teman`], ['chat', tr`Pesan baru`], ['cup', tr`Giliran turnamen`], ['daily', tr`Misi harian baru`]]
/** Pengingat dijadwalkan untuk dua pekan dan diperpanjang tiap aplikasi dibuka, jadi berhenti sendiri bila gamenya lama ditinggalkan. */
const DAYS = 14
async function syncDaily(on: boolean) {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const ids = Array.from({ length: DAYS }, (_, i) => ({ id: 700 + i }))
  await LocalNotifications.cancel({ notifications: ids })
  if (!on) return
  for (const [id, name] of CHANNELS) await LocalNotifications.createChannel({ id, name, importance: id === 'daily' ? 3 : 4 })
  // Misi berganti pukul 00.00 UTC, yaitu 07.00 WIB; Date mengubahnya ke jam HP pemain.
  const today = Math.floor(Date.now() / 86400e3)
  await LocalNotifications.schedule({ notifications: ids.map(({ id }, i) => ({
    id, channelId: 'daily', title: tr`Misi harian baru sudah siap`, body: tr`${MISSIONS.length} misi dan satu teka-teki baru menunggumu.`, extra: { url: '/#main' },
    isExactNotification: false, schedule: { at: new Date((today + 1 + i) * 86400e3), allowWhileIdle: true },
  })) })
}
let fcmToken: Promise<string> | null = null
const getFcm = () => (fcmToken ??= import('@capacitor/push-notifications').then(({ PushNotifications }) => new Promise<string>((done, fail) => {
  void PushNotifications.addListener('registration', (t) => done(t.value))
  void PushNotifications.addListener('registrationError', (e) => fail(new Error(e.error)))
  void PushNotifications.register()
})).catch((e) => { fcmToken = null; throw e }))
async function syncNative() {
  await syncDaily(state.prefs.daily && !!getState().token)
  if (!FCM || !ready()) return
  if (anyOn(state.prefs)) await register({ kind: 'fcm', address: await getFcm(), keys: null })
  else if (address) { await api('POST', '/api/push/off', { address }); address = '' }
}

let job: Promise<void> = Promise.resolve()
/** Menyamakan perangkat dengan pilihan terakhir; dijalankan satu per satu. */
function sync(): Promise<void> {
  if (support !== 'ok') return Promise.resolve()
  const run = job.catch(() => {}).then(() => (native ? syncNative() : ready() ? syncWeb() : undefined))
  job = run
  return run
}
/** Dipanggil App saat masuk, keluar, dan tersambung: perangkat didaftarkan ke akun yang sedang dipakai. */
export function refreshNotif() { if (native || anyOn(state.prefs)) void sync().catch((e) => console.error('Notifikasi gagal disamakan:', e)) }

export async function sendSample() {
  try {
    if (native && !FCM) { const { LocalNotifications } = await import('@capacitor/local-notifications'); await LocalNotifications.schedule({ notifications: [{ id: 699, channelId: 'daily', title: tr`Notifikasi sudah menyala`, body: tr`Kabar dari ChessOne akan muncul seperti ini.`, isExactNotification: false, schedule: { at: new Date(Date.now() + 3000) } }] }) }
    else { await job; await api('POST', '/api/push/test', { address }) }
    toast(tr`Contoh dikirim. Tutup atau tinggalkan ChessOne sebentar untuk melihatnya.`)
  } catch (e) { toast(e instanceof Error && e.name === 'Error' ? e.message : tr`Tidak bisa menghubungi server.`) }
}

/** Menekan notifikasi di aplikasi Android membuka halaman yang dimaksud. Di browser, ini dikerjakan public/notif.js. */
export function listenNotif() {
  if (!native) return
  const open = (url: unknown) => { if (typeof url === 'string' && url.startsWith('/#')) location.hash = url.slice(2) }
  void import('@capacitor/local-notifications').then(({ LocalNotifications }) => LocalNotifications.addListener('localNotificationActionPerformed', (a) => open(a.notification.extra?.url)))
  if (FCM) void import('@capacitor/push-notifications').then(({ PushNotifications }) => PushNotifications.addListener('pushNotificationActionPerformed', (a) => open(a.notification.data?.url)))
}
