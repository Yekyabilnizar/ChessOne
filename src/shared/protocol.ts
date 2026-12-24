import type { Color, EndReason, Gain, Mode, Profile } from './progress'

export interface Seat { name: string; level: number; cp: number; bot: boolean }
export interface GameView {
  id: string
  mode: Mode
  minutes: number
  you: Color
  white: Seat
  black: Seat
  moves: string[]
  /** Sisa waktu (ms) pada saat pesan dikirim. */
  clocks: Record<Color, number>
  drawOffer: Color | null
  opponentAway: boolean
  over: { winner: Color | null; reason: EndReason } | null
  rematch: { possible: boolean; offeredBy: Color | null }
}
export const EMOTES = ['Selamat bertanding', 'Langkah bagus', 'Menarik', 'Hampir saja', 'Terima kasih', 'Main lagi?'] as const
export const CLASSIC_MINUTES = [3, 10, 30] as const
export const RANKED_MINUTES = 10

export type ClientMsg =
  | { t: 'auth'; token: string }
  | { t: 'queue'; mode: Mode; minutes?: number }
  | { t: 'cancel' }
  | { t: 'botfill' }
  | { t: 'room'; minutes: number }
  | { t: 'join'; code: string }
  | { t: 'move'; id: string; uci: string }
  | { t: 'resign' } | { t: 'draw' } | { t: 'nodraw' } | { t: 'rematch' } | { t: 'leave' }
  | { t: 'emote'; n: number }

export type ServerMsg =
  | { t: 'ready'; online: number }
  | { t: 'queued'; mode: Mode; botAfterMs: number }
  | { t: 'idle' }
  | { t: 'room'; code: string; minutes: number }
  | { t: 'game'; game: GameView }
  | { t: 'result'; id: string; profile: Profile; gain: Gain }
  | { t: 'emote'; n: number }
  | { t: 'error'; text: string }
