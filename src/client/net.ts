import { useSyncExternalStore } from 'react'
import type { ClientMsg, GameView, Seat, ServerMsg } from '../shared/protocol'
import type { Gain, Mode } from '../shared/progress'
import { serverUrl } from './env'
import { getState, setServerProfile, toast } from './store'

export interface Lobby {
  link: 'off' | 'connecting' | 'on'
  online: number
  queue: { mode: Mode; since: number; botAt: number } | null
  room: { code: string; minutes: number } | null
  /** `at` mencatat kapan jam diterima, supaya hitungan mundur tidak bergantung pada jam perangkat. */
  game: (GameView & { at: number }) | null
  gain: Gain | null
  emote: { n: number; at: number } | null
  /** Tantangan yang kamu kirim, dan yang datang dari pemain lain. */
  dare: { name: string; minutes: number } | null
  invite: { from: string; seat: Seat; minutes: number } | null
  /** Bertambah setiap kali daftar teman berubah di server. */
  social: number
  /** Sama, untuk turnamen yang kamu ikuti. */
  cups: number
}
const idle: Lobby = { link: 'off', online: 0, queue: null, room: null, game: null, gain: null, emote: null, dare: null, invite: null, social: 0, cups: 0 }
let lobby = idle
const subs = new Set<() => void>()
const set = (n: Partial<Lobby>) => { lobby = { ...lobby, ...n }; subs.forEach((f) => f()) }
export const useLobby = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => lobby)

let ws: WebSocket | null = null
let wanted = false
let tries = 0
let outbox: ClientMsg[] = []

export function send(m: ClientMsg) {
  if (ws?.readyState === 1 && lobby.link === 'on') ws.send(JSON.stringify(m))
  else outbox.push(m)
}

/** Membuka koneksi tanding. Tetap dijaga hidup (sambung ulang otomatis) sampai disconnect(). */
export function connect() {
  wanted = true
  const { token } = getState()
  if (ws || !token || !serverUrl) return
  set({ link: 'connecting' })
  const sock = (ws = new WebSocket(serverUrl.replace(/^http/, 'ws') + '/ws'))
  sock.onopen = () => sock.send(JSON.stringify({ t: 'auth', token }))
  sock.onmessage = (e) => receive(JSON.parse(e.data))
  sock.onclose = (e) => {
    if (ws === sock) ws = null
    set({ link: 'off', queue: null, room: null, dare: null, invite: null })
    if (e.code === 4000) { wanted = false; outbox = []; set({ game: null }); return toast('ChessOne dibuka di perangkat atau tab lain.') }
    if (e.code === 4001) { wanted = false; outbox = []; return }
    if (wanted) setTimeout(() => { if (wanted) connect() }, Math.min(8000, 500 * 2 ** tries++))
  }
}
export function disconnect() { wanted = false; outbox = []; ws?.close(); ws = null; set(idle) }

function receive(m: ServerMsg) {
  switch (m.t) {
    case 'ready':
      tries = 0
      set({ link: 'on', online: m.online })
      for (const x of outbox.splice(0)) send(x)
      return
    case 'queued': return set({ queue: { mode: m.mode, since: Date.now(), botAt: Date.now() + m.botAfterMs }, room: null, dare: null })
    case 'room': return set({ room: { code: m.code, minutes: m.minutes }, queue: null, dare: null })
    case 'challenging': return set({ dare: { name: m.name, minutes: m.minutes }, queue: null, room: null })
    case 'challenged': return set({ invite: { from: m.from, seat: m.seat, minutes: m.minutes } })
    case 'withdrawn': if (lobby.invite?.from === m.from) { set({ invite: null }); toast('Tantangannya sudah dibatalkan') } return
    case 'cup': set({ cups: lobby.cups + 1 }); if (m.text) toast(m.text); return
    case 'social': set({ social: lobby.social + 1 }); if (m.text) toast(m.text); return
    case 'idle': return set({ queue: null, room: null, dare: null })
    case 'game': return set({ game: { ...m.game, at: Date.now() }, queue: null, room: null, dare: null, invite: null, ...(m.game.id !== lobby.game?.id && { gain: null, emote: null }) })
    case 'result': setServerProfile(m.profile); if (lobby.game?.id === m.id) set({ gain: m.gain }); return
    case 'emote': return set({ emote: { n: m.n, at: Date.now() } })
    case 'error': return toast(m.text)
  }
}
export const cancelLobby = () => { outbox = []; send({ t: 'cancel' }); set({ queue: null, room: null, dare: null }) }
export const answer = (ok: boolean) => { const i = lobby.invite; if (i) { send({ t: 'answer', from: i.from, ok }); set({ invite: null }) } }
export const leaveGame = () => { if (lobby.game?.over) send({ t: 'leave' }); set({ game: null, gain: null, emote: null }) }
