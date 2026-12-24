/**
 * Semua aturan kemajuan pemain: XP, level, Chess Point (CP), tingkatan, skin, dan pencapaian.
 * Server memakainya sebagai sumber kebenaran; aplikasi memakainya saat offline.
 */
import { Chess } from 'chess.js'

export type Color = 'w' | 'b'
export type Mode = 'classic' | 'ranked'
export type Result = 'win' | 'draw' | 'loss'
export type EndReason =
  | 'checkmate' | 'resign' | 'timeout' | 'abandon' | 'stalemate'
  | 'agreement' | 'repetition' | 'fifty' | 'material'

export interface GameRecord {
  id: string
  mode: Mode
  /** Lawan: bot dari main offline, pemain online, atau bot cadangan di ranked. */
  versus: 'bot' | 'player'
  botLevel?: number
  color: Color
  result: Result
  reason: EndReason
  opponent: { name: string; cp: number }
  /** Langkah UCI, misalnya ["e2e4","e7e5"]. */
  moves: string[]
  at: string
}
export interface HistoryEntry {
  id: string; mode: Mode; versus: 'bot' | 'player'; color: Color; result: Result; reason: EndReason
  opponent: string; plies: number; xp: number; cp: number; cpAfter: number; at: string
}
export interface Tally { win: number; draw: number; loss: number }
export interface Profile {
  id: string
  name: string
  guest: boolean
  xp: number
  cp: number
  cpPeak: number
  stats: { classic: Tally; ranked: Tally }
  streak: number
  bestStreak: number
  achievements: Record<string, string>
  board: string
  createdAt: string
  history: HistoryEntry[]
}
export interface Gain {
  void?: boolean
  xp: number; cp: number
  levelBefore: number; levelAfter: number
  tierBefore: number; tierAfter: number
  skins: string[]; achievements: string[]
}

/* ---------- Level ---------- */
/** Total XP untuk mencapai sebuah level: 0, 100, 300, 600, 1000, … */
export const xpForLevel = (level: number) => 50 * level * (level - 1)
export const levelOf = (xp: number) => Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2)
export function levelProgress(xp: number) {
  const level = levelOf(xp), base = xpForLevel(level), next = xpForLevel(level + 1)
  return { level, into: xp - base, need: next - base, ratio: (xp - base) / (next - base) }
}

/* ---------- Tingkatan dan skin ---------- */
export interface Skin { id: string; name: string; blurb: string }
export interface Tier { name: string; cp: number; skin: Skin }
export const TIERS: Tier[] = [
  { name: 'Pion', cp: 0, skin: { id: 'jati', name: 'Jati dan Mapel', blurb: 'Papan kayu klasik dengan bidak boxwood dan ebony.' } },
  { name: 'Prajurit', cp: 100, skin: { id: 'pandan', name: 'Hijau Turnamen', blurb: 'Hijau dan krem, seperti papan gulung di ruang turnamen.' } },
  { name: 'Kuda', cp: 250, skin: { id: 'banda', name: 'Biru Samudra', blurb: 'Biru tenang dengan kontras yang nyaman untuk main lama.' } },
  { name: 'Gajah', cp: 450, skin: { id: 'parang', name: 'Sonokeling', blurb: 'Kayu merah tua dengan bidak padauk.' } },
  { name: 'Benteng', cp: 700, skin: { id: 'candi', name: 'Marmer', blurb: 'Marmer putih dan abu-abu, bidak batu yang dipoles.' } },
  { name: 'Menteri', cp: 1000, skin: { id: 'bromo', name: 'Perak dan Perunggu', blurb: 'Papan granit dengan bidak logam.' } },
  { name: 'Raja', cp: 1400, skin: { id: 'bima', name: 'Bima Sakti', blurb: 'Granit biru malam dengan bidak porselen dan baja biru.' } },
  { name: 'Maharaja', cp: 2000, skin: { id: 'majapahit', name: 'Emas Majapahit', blurb: 'Marmer hijau berurat emas dengan bidak emas dan hitam.' } },
]
export const tierIndex = (cp: number) => TIERS.reduce((acc, t, i) => (cp >= t.cp ? i : acc), 0)
/** Skin mengikuti CP tertinggi, jadi yang sudah terbuka tidak hilang saat CP turun. */
export const skinUnlocked = (p: Pick<Profile, 'cpPeak'>, id: string) => {
  const t = TIERS.find((x) => x.skin.id === id)
  return !!t && p.cpPeak >= t.cp
}

/* ---------- Pencapaian ---------- */
interface Ctx { p: Profile; g: GameRecord; replay: ReturnType<typeof replayGame> }
export interface Achievement { id: string; name: string; blurb: string; icon: string; goal?: (p: Profile) => [number, number]; test: (c: Ctx) => boolean }
const total = (p: Profile, k: keyof Tally) => p.stats.classic[k] + p.stats.ranked[k]
export const games = (p: Profile) => total(p, 'win') + total(p, 'draw') + total(p, 'loss')
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'debut', name: 'Langkah Pertama', blurb: 'Selesaikan satu pertandingan', icon: 'pawn', goal: (p) => [games(p), 1], test: ({ p }) => games(p) >= 1 },
  { id: 'menang1', name: 'Kemenangan Perdana', blurb: 'Menangkan satu pertandingan', icon: 'star', goal: (p) => [total(p, 'win'), 1], test: ({ p }) => total(p, 'win') >= 1 },
  { id: 'menang10', name: 'Pemburu Raja', blurb: 'Menangkan 10 pertandingan', icon: 'king', goal: (p) => [total(p, 'win'), 10], test: ({ p }) => total(p, 'win') >= 10 },
  { id: 'menang50', name: 'Veteran', blurb: 'Menangkan 50 pertandingan', icon: 'cup', goal: (p) => [total(p, 'win'), 50], test: ({ p }) => total(p, 'win') >= 50 },
  { id: 'beruntun3', name: 'Tiga Beruntun', blurb: 'Menang 3 kali beruntun', icon: 'flame', goal: (p) => [p.bestStreak, 3], test: ({ p }) => p.bestStreak >= 3 },
  { id: 'kilat', name: 'Skak Kilat', blurb: 'Skakmat dalam 20 langkah atau kurang', icon: 'bolt', test: ({ g }) => g.result === 'win' && g.reason === 'checkmate' && Math.ceil(g.moves.length / 2) <= 20 },
  { id: 'promosi', name: 'Promosi', blurb: 'Promosikan pion lalu menang', icon: 'queen', test: ({ g, replay }) => g.result === 'win' && !!replay?.promoted },
  { id: 'rokade', name: 'Raja Aman', blurb: 'Menang setelah melakukan rokade', icon: 'rook', test: ({ g, replay }) => g.result === 'win' && !!replay?.castled },
  { id: 'enpassant', name: 'En Passant', blurb: 'Lakukan en passant', icon: 'pawn', test: ({ replay }) => !!replay?.enPassant },
  { id: 'kudamat', name: 'Skakmat Kuda', blurb: 'Skakmat dengan kuda', icon: 'knight', test: ({ g, replay }) => g.result === 'win' && replay?.matePiece === 'n' },
  { id: 'empu', name: 'Penakluk Empu', blurb: 'Kalahkan komputer tingkat Empu', icon: 'crown', test: ({ g }) => g.result === 'win' && g.mode === 'classic' && g.versus === 'bot' && g.botLevel === 5 },
  { id: 'online', name: 'Debut Online', blurb: 'Bertanding melawan pemain online', icon: 'globe', test: ({ g }) => g.versus === 'player' },
  { id: 'level5', name: 'Pemain Matang', blurb: 'Capai level 5', icon: 'star', goal: (p) => [levelOf(p.xp), 5], test: ({ p }) => levelOf(p.xp) >= 5 },
  { id: 'level10', name: 'Guru Catur', blurb: 'Capai level 10', icon: 'star', goal: (p) => [levelOf(p.xp), 10], test: ({ p }) => levelOf(p.xp) >= 10 },
  { id: 'kuda', name: 'Tingkat Kuda', blurb: 'Capai tingkat Kuda di ranked', icon: 'knight', goal: (p) => [p.cpPeak, TIERS[2].cp], test: ({ p }) => p.cpPeak >= TIERS[2].cp },
  { id: 'raja', name: 'Tingkat Raja', blurb: 'Capai tingkat Raja di ranked', icon: 'crown', goal: (p) => [p.cpPeak, TIERS[6].cp], test: ({ p }) => p.cpPeak >= TIERS[6].cp },
]

/* ---------- Pertandingan ---------- */
export const uciToMove = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), ...(u[4] && { promotion: u[4] }) })

/** Memutar ulang pertandingan; null bila ada langkah yang tidak legal. */
export function replayGame(moves: string[], color: Color) {
  const chess = new Chess()
  let castled = false, promoted = false, enPassant = false, matePiece = ''
  try {
    for (const u of moves) {
      const m = chess.move(uciToMove(u))
      if (m.color === color) {
        if (m.isKingsideCastle() || m.isQueensideCastle()) castled = true
        if (m.promotion) promoted = true
        if (m.isEnPassant()) enPassant = true
        if (chess.isCheckmate()) matePiece = m.promotion ?? m.piece
      }
    }
  } catch { return null }
  return { chess, castled, promoted, enPassant, matePiece }
}

/** Akhir alami dari sebuah posisi, atau null bila permainan masih berjalan. */
export function naturalEnd(chess: Chess): { reason: EndReason; winner: Color | null } | null {
  if (chess.isCheckmate()) return { reason: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' }
  if (chess.isStalemate()) return { reason: 'stalemate', winner: null }
  if (chess.isInsufficientMaterial()) return { reason: 'material', winner: null }
  if (chess.isThreefoldRepetition()) return { reason: 'repetition', winner: null }
  if (chess.isDrawByFiftyMoves()) return { reason: 'fifty', winner: null }
  return null
}

/** Pertandingan offline hanya sah bila langkahnya legal dan hasilnya cocok dengan posisi akhir. */
export function validOfflineGame(g: GameRecord): boolean {
  if (g.mode !== 'classic' || g.versus !== 'bot' || !g.botLevel || g.botLevel < 1 || g.botLevel > 5 || g.moves.length > 1000) return false
  const r = replayGame(g.moves, g.color)
  if (!r) return false
  const end = naturalEnd(r.chess)
  if (!end) return g.result === 'loss' && g.reason === 'resign'
  return g.reason === end.reason && g.result === (end.winner === null ? 'draw' : end.winner === g.color ? 'win' : 'loss')
}

/** Pertandingan yang selesai sebelum 4 langkah tidak dihitung, supaya tidak bisa dipakai memanen poin. */
export const MIN_PLIES = 4
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function xpFor(g: Pick<GameRecord, 'mode' | 'versus' | 'botLevel' | 'result'>): number {
  if (g.mode === 'ranked') return { win: 100, draw: 50, loss: 30 }[g.result]
  if (g.versus === 'player') return { win: 80, draw: 40, loss: 20 }[g.result]
  const win = 20 + 15 * (g.botLevel ?? 1)
  return { win, draw: Math.round(win / 2), loss: 10 }[g.result]
}
/** Mengalahkan lawan yang CP-nya lebih tinggi memberi lebih banyak; kalah darinya mengurangi lebih sedikit. */
export function cpFor(g: Pick<GameRecord, 'mode' | 'versus' | 'result' | 'opponent'>, cp: number): number {
  if (g.mode !== 'ranked') return 0
  const diff = g.opponent.cp - cp
  let d = g.result === 'win' ? clamp(26 + diff / 25, 12, 40) : g.result === 'draw' ? clamp(4 + diff / 50, -6, 12) : -clamp(16 - diff / 25, 6, 28)
  if (g.versus === 'bot') d /= 2
  return Math.max(-cp, Math.round(d))
}

export const newProfile = (id: string, name: string, guest = true): Profile => ({
  id, name, guest, xp: 0, cp: 0, cpPeak: 0,
  stats: { classic: { win: 0, draw: 0, loss: 0 }, ranked: { win: 0, draw: 0, loss: 0 } },
  streak: 0, bestStreak: 0, achievements: {}, board: 'jati', createdAt: new Date().toISOString(), history: [],
})

export const HISTORY_LIMIT = 40

export function applyGame(prev: Profile, g: GameRecord): { profile: Profile; gain: Gain } {
  const levelBefore = levelOf(prev.xp), tierBefore = tierIndex(prev.cp)
  const none: Gain = { xp: 0, cp: 0, levelBefore, levelAfter: levelBefore, tierBefore, tierAfter: tierBefore, skins: [], achievements: [] }
  if (g.moves.length < MIN_PLIES) return { profile: prev, gain: { ...none, void: true } }

  const p: Profile = structuredClone(prev)
  const xp = xpFor(g), cp = cpFor(g, prev.cp)
  p.xp += xp
  p.cp += cp
  p.cpPeak = Math.max(p.cpPeak, p.cp)
  p.stats[g.mode][g.result]++
  p.streak = g.result === 'win' ? p.streak + 1 : 0
  p.bestStreak = Math.max(p.bestStreak, p.streak)
  p.history = [{
    id: g.id, mode: g.mode, versus: g.versus, color: g.color, result: g.result, reason: g.reason,
    opponent: g.opponent.name, plies: g.moves.length, xp, cp, cpAfter: p.cp, at: g.at,
  }, ...p.history].slice(0, HISTORY_LIMIT)

  const ctx: Ctx = { p, g, replay: replayGame(g.moves, g.color) }
  const achievements = ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.test(ctx)).map((a) => a.id)
  for (const id of achievements) p.achievements[id] = g.at
  const skins = TIERS.filter((t) => t.cp > prev.cpPeak && t.cp <= p.cpPeak).map((t) => t.skin.id)
  return { profile: p, gain: { xp, cp, levelBefore, levelAfter: levelOf(p.xp), tierBefore, tierAfter: tierIndex(p.cp), skins, achievements } }
}

export const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null
  const s = raw.normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()
  return [...s].length >= 3 && [...s].length <= 16 ? s : null
}
