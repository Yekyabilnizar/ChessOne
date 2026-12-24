import { useSyncExternalStore } from 'react'
import type { ClientMsg, GameView, ServerMsg } from '../shared/protocol'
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
}
const idle: Lobby = { link: 'off', online: 0, queue: null, room: null, game: null, gain: null, emote: null }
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
    set({ link: 'off', queue: null, room: null })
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
    case 'queued': return set({ queue: { mode: m.mode, since: Date.now(), botAt: Date.now() + m.botAfterMs }, room: null })
    case 'room': return set({ room: { code: m.code, minutes: m.minutes }, queue: null })
    case 'idle': return set({ queue: null, room: null })
    case 'game': return set({ game: { ...m.game, at: Date.now() }, queue: null, room: null, ...(m.game.id !== lobby.game?.id && { gain: null, emote: null }) })
    case 'result': setServerProfile(m.profile); if (lobby.game?.id === m.id) set({ gain: m.gain }); return
    case 'emote': return set({ emote: { n: m.n, at: Date.now() } })
    case 'error': return toast(m.text)
  }
}
export const cancelLobby = () => { outbox = []; send({ t: 'cancel' }); set({ queue: null, room: null }) }
export const leaveGame = () => { if (lobby.game?.over) send({ t: 'leave' }); set({ game: null, gain: null, emote: null }) }
