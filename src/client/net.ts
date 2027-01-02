import { fromServer, tr } from './lang'
import { useSyncExternalStore } from 'react'
import type { ClientMsg, GameView, Seat, Seek, ServerMsg, TableView } from '../shared/protocol'
import type { Gain, Mode, Profile } from '../shared/progress'
import { serverUrl } from './env'
import { checkNow } from './fresh'
import { api, getState, setServerProfile, toast } from './store'

export interface Lobby {
  link: 'off' | 'connecting' | 'on'
  online: number
  /** Waktu bolak-balik ke server (ms) selama bertanding. */
  ping: number | null
  /** Bertambah setiap kali tersambung ulang. */
  epoch: number
  queue: { mode: Mode; since: number; botAt: number } | null
  /** Pemain lain yang sedang mencari lawan. */
  seeks: Seek[]
  room: { code: string; minutes: number } | null
  /** Menunggu pembuat room tersambung lagi. */
  wait: { name: string; minutes: number; code: string } | null
  /** `at` mencatat kapan jam diterima, supaya hitungan mundur tidak bergantung pada jam perangkat. */
  game: (GameView & { at: number }) | null
  gain: Gain | null
  /** Meja Ludo atau Ular Tangga yang sedang diduduki. */
  table: (TableView & { at: number }) | null
  emote: { n: number; at: number } | null
  /** Tantangan yang kamu kirim, dan yang datang dari pemain lain. */
  dare: { name: string; minutes: number; away?: boolean } | null
  invite: { from: string; seat: Seat; minutes: number } | null
  /** Bertambah setiap kali daftar teman berubah di server. */
  social: number
  /** Sama, untuk turnamen yang kamu ikuti. */
  cups: number
  /** Sama, untuk saldo dan dagangan di Market. */
  wallets: number
  /** Sama, untuk pesan dari pemain lain. */
  chats: number
}
const idle: Lobby = { link: 'off', online: 0, ping: null, epoch: 0, queue: null, seeks: [], room: null, wait: null, game: null, gain: null, table: null, emote: null, dare: null, invite: null, social: 0, cups: 0, wallets: 0, chats: 0 }
let lobby = idle
const subs = new Set<() => void>()
const set = (n: Partial<Lobby>) => { lobby = { ...lobby, ...n }; subs.forEach((f) => f()) }
export const useLobby = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => lobby)

let ws: WebSocket | null = null
let wanted = false
let used: string | null = null
let tries = 0
let outbox: ClientMsg[] = []
let joining = ''
/** Sedang bermain tanpa server, misalnya melawan komputer. */
let quiet = false
export const setQuiet = (on: boolean) => { quiet = on }

export function send(m: ClientMsg) {
  if (m.t === 'join') joining = m.code
  if (ws?.readyState === 1 && lobby.link === 'on') ws.send(JSON.stringify(m))
  // Langkah tidak diantre: papan mengirimnya lagi sendiri setelah tersambung.
  else if (m.t !== 'move' && m.t !== 'ping' && m.t !== 'roll' && m.t !== 'step' && m.t !== 'here') outbox.push(m)
}

/** Mengganti sambungan yang diam-diam sudah mati tanpa menunggu browser menyadarinya. */
function renew() {
  const old = ws
  if (old) {
    old.onclose = old.onmessage = old.onopen = null; ws = null; old.close()
    if (lobby.wait) outbox.push({ t: 'join', code: lobby.wait.code })
    set({ link: 'off', queue: null })
  }
  connect()
}
let probing: { done: (ok: boolean) => void; at: number; all: Promise<boolean> } | null = null
/** Menanyakan apakah server masih menjawab; bila tidak, langsung menyambung ulang. */
export function probe(ms = 3000): Promise<boolean> {
  if (probing) return probing.all
  if (!ws || lobby.link !== 'on') return Promise.resolve(false)
  const sock = ws
  let done!: (ok: boolean) => void
  const all = new Promise<boolean>((r) => { done = r })
  const t = setTimeout(() => { finish(false); if (ws === sock) renew() }, ms)
  const finish = (ok: boolean) => { clearTimeout(t); probing = null; done(ok) }
  probing = { done: finish, at: performance.now(), all }
  send({ t: 'ping' })
  return all
}
setInterval(() => { if (((lobby.game && !lobby.game.over) || lobby.table?.match) && !document.hidden) void probe(5000) }, 5000)

/** Membuka koneksi tanding. Tetap dijaga hidup (sambung ulang otomatis) sampai disconnect(). */
export function connect() {
  wanted = true
  const { token } = getState()
  // Pindah akun, misalnya dari tamu ke akun email: sambungan lama milik akun sebelumnya.
  if (ws && token !== used) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); ws = null; outbox = []; set(idle) }
  if (ws || !token || !serverUrl) return
  used = token
  set({ link: 'connecting' })
  const sock = (ws = new WebSocket(serverUrl.replace(/^http/, 'ws') + '/ws'))
  sock.onopen = () => sock.send(JSON.stringify({ t: 'auth', token }))
  sock.onmessage = (e) => receive(JSON.parse(e.data))
  sock.onclose = (e) => {
    if (ws === sock) ws = null
    const stay = e.code !== 4000 && e.code !== 4001
    // Room tetap terbuka di server; kode dan yang menunggu dipulihkan setelah tersambung lagi.
    if (stay && lobby.wait) outbox.push({ t: 'join', code: lobby.wait.code })
    set({ link: 'off', queue: null, seeks: [], dare: null, invite: null, ...(!stay && { room: null, wait: null }) })
    if (e.code === 4000) { wanted = false; outbox = []; set({ game: null, table: null }); return toast(tr`ChessOne dibuka di perangkat atau tab lain.`) }
    if (e.code === 4001) { wanted = false; outbox = []; return }
    if (wanted) setTimeout(() => { if (wanted) connect() }, Math.min(8000, 500 * 2 ** tries++))
  }
}
/** Kembali dari aplikasi lain: sambung ulang saat itu juga. Koneksi yang lama tertidur sering sudah mati tanpa tanda. */
let hid = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hid = Date.now(); return }
  if (!wanted) return
  tries = 0
  if (!ws) connect()
  else if (Date.now() - hid > 5000) void probe(2000)
})
export function disconnect() { wanted = false; outbox = []; ws?.close(); ws = null; set(idle) }

function receive(m: ServerMsg) {
  switch (m.t) {
    case 'ready':
      tries = 0; checkNow()
      set({ link: 'on', online: m.online, epoch: lobby.epoch + 1 })
      // Pertandingannya berakhir selagi sambungan terputus: jangan biarkan papan yang sudah tidak ada tetap terbuka.
      if (lobby.game && m.game !== undefined && m.game !== lobby.game.id) {
        if (lobby.game.over) set({ game: { ...lobby.game, rematch: { possible: false, offeredBy: null } } })
        else {
          set({ game: null }); toast(tr`Pertandingan tadi sudah berakhir. Hasilnya bisa dilihat di Profil.`)
          outbox = outbox.filter((x) => x.t !== 'resign' && x.t !== 'draw' && x.t !== 'nodraw')
          void api<Profile>('GET', '/api/me').then(setServerProfile, () => {})
        }
      }
      for (const x of outbox.splice(0)) send(x)
      return
    case 'seeks': return set({ online: m.online, seeks: m.list.filter((s) => s.id !== getState().base?.id) })
    case 'pong': if (probing) { set({ ping: Math.round(performance.now() - probing.at) }); probing.done(true) } return
    case 'queued': return set({ queue: { mode: m.mode, since: Date.now(), botAt: Date.now() + m.botAfterMs }, table: null, room: null, dare: null })
    case 'room': return set({ room: { code: m.code, minutes: m.minutes }, queue: null, wait: null, dare: null })
    case 'waiting': return set({ wait: { name: m.name, minutes: m.minutes, code: joining }, table: null, queue: null, room: null, dare: null })
    case 'challenging': return set({ dare: { name: m.name, minutes: m.minutes, away: m.away }, table: null, queue: null, room: null })
    case 'challenged': return set({ invite: { from: m.from, seat: m.seat, minutes: m.minutes } })
    case 'withdrawn': if (lobby.invite?.from === m.from) { set({ invite: null }); toast(tr`Tantangannya sudah dibatalkan`) } return
    case 'cup': set({ cups: lobby.cups + 1 }); if (m.text) toast(fromServer(m.text)); return
    case 'wallet': set({ wallets: lobby.wallets + 1 }); if (m.text) toast(fromServer(m.text)); return
    case 'social': set({ social: lobby.social + 1 }); if (m.text) toast(fromServer(m.text)); return
    case 'chat':
      set({ chats: lobby.chats + 1 })
      // Selama bertanding cukup angkanya yang bertambah, supaya tidak mengganggu.
      if (!lobby.game && !lobby.table?.match && !quiet && !document.hidden && location.hash !== `#pesan=${m.from}`) toast(`${m.name}: ${m.text}`)
      return
    case 'idle': return set({ queue: null, room: null, wait: null, dare: null })
    case 'game': return set({ game: { ...m.game, at: Date.now() }, table: null, queue: null, room: null, wait: null, dare: null, invite: null, ...(m.game.id !== lobby.game?.id && { gain: null, emote: null }) })
    case 'table': return set({ table: m.table && { ...m.table, at: Date.now() }, ...(m.table && { queue: null, room: null, wait: null, dare: null, invite: null }) })
    case 'result': setServerProfile(m.profile); if (lobby.game?.id === m.id) set({ gain: m.gain }); return
    case 'emote': return set({ emote: { n: m.n, at: Date.now() } })
    case 'error': if (lobby.wait) set({ wait: null }); return toast(fromServer(m.text))
  }
}
export function search(mode: Mode, minutes = 0) { connect(); send({ t: 'queue', mode, minutes }) }
export const cancelLobby = () => { outbox = []; send({ t: 'cancel' }); set({ queue: null, room: null, wait: null, dare: null }) }
export const answer = (ok: boolean) => { const i = lobby.invite; if (i) { send({ t: 'answer', from: i.from, ok }); set({ invite: null }) } }
export const leaveGame = () => { if (lobby.game?.over) send({ t: 'leave' }); set({ game: null, gain: null, emote: null }) }
