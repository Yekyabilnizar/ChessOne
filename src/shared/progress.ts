/**
 * Semua aturan kemajuan pemain: XP, level, Chess Point (CP), tingkatan, skin, dan pencapaian.
 * Server memakainya sebagai sumber kebenaran; aplikasi memakainya saat offline.
 */
import { Chess } from 'chess.js'
import { collectible, COLLECTION, giftOf } from './economy'
import { passGift } from './pass'
import { ownsSeason, readTitle, SEASON_FRAMES, standing, type PastSeason, type Standing } from './musim'
import { seasonAt } from './season'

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
  /** Alamat untuk masuk; hanya dikirim ke pemiliknya. */
  email?: string
  xp: number
  cp: number
  cpPeak: number
  stats: { classic: Tally; ranked: Tally }
  streak: number
  bestStreak: number
  achievements: Record<string, string>
  board: string
  /** Isi Lemari lainnya; kosong berarti bawaan. Bidak bawaan mengikuti papan. */
  mascot?: string; pieces?: string; fx?: string; suit?: string; scene?: string; frame?: string; title?: string
  /** Teka-teki harian: hari terakhir yang dijawab (nomor hari), beruntun, dan jumlahnya. */
  puzzle?: { last: number; streak: number; best: number; solved: number }
  /** Jumlah turnamen yang dijuarai. */
  cups?: number
  /** Barang koleksi dan jumlahnya, misalnya { 'board.obsidian': 1 }. Hanya diubah server. */
  items?: Record<string, number>
  /** Tingkat koleksi yang hadiahnya sudah diambil. Hanya diubah server. */
  kolektor?: number[]
  /** Barang dari Tiket Musim, misalnya 'board.kencana'; menjadi milik pemain selamanya. Hanya diubah server. */
  tiket?: string[]
  /** Musim Ranked yang sedang dijalani, dan yang sudah selesai. Hanya diubah server. */
  season?: Standing
  musim?: PastSeason[]
  /** Kelas catur: pelajaran yang selesai dan bab yang hadiahnya sudah diambil. */
  kelas?: { done: string[]; gifts: string[] }
  createdAt: string
  history: HistoryEntry[]
}
/** Pengganti nama pemain yang sudah menghapus akunnya, di riwayat lawannya. */
export const GONE = 'Pemain terhapus'
/** Bagian profil yang boleh dilihat pemain lain. */
export interface Card { id: string; name: string; xp: number; cp: number; frame?: string | null; title?: string | null; /** Tingkat koleksi, 0 sampai 8. */ grade?: number; /** Tingkat tertinggi yang hadiahnya sudah diambil. */ honor?: number }
/** Bagian profil yang menentukan barang apa saja yang dimiliki. */
export type Holder = Pick<Profile, 'items' | 'kolektor' | 'musim' | 'tiket' | 'xp' | 'cpPeak' | 'achievements'>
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
/** Jumlah pelajaran di lessons.ts, yang memakai berkas ini; kecocokannya diperiksa di tests/kelas.test.ts. */
export const LESSON_COUNT = 23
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
  { id: 'teka1', name: 'Pemecah Teka-teki', blurb: 'Jawab satu teka-teki harian', icon: 'bulb', goal: (p) => [p.puzzle?.solved ?? 0, 1], test: () => false },
  { id: 'teka7', name: 'Rajin Berlatih', blurb: 'Jawab teka-teki harian 7 hari beruntun', icon: 'flame', goal: (p) => [p.puzzle?.best ?? 0, 7], test: () => false },
  { id: 'teka30', name: 'Mata Elang', blurb: 'Jawab 30 teka-teki harian', icon: 'queen', goal: (p) => [p.puzzle?.solved ?? 0, 30], test: () => false },
  { id: 'lulus', name: 'Lulusan Kelas Catur', blurb: 'Selesaikan semua pelajaran di kelas catur', icon: 'bulb', goal: (p) => [p.kelas?.done.length ?? 0, LESSON_COUNT], test: () => false },
  { id: 'juara', name: 'Juara Turnamen', blurb: 'Juarai turnamen dengan paling sedikit 4 pemain', icon: 'cup', goal: (p) => [p.cups ?? 0, 1], test: () => false },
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
/** CP untuk [menang, seri, kalah] melawan lawan setara, dari Pion sampai Maharaja. Pion sampai Benteng mudah naik; mulai Menteri makin berat. */
export const CP_RULES: [number, number, number][] = [[45, 10, -4], [42, 9, -6], [38, 8, -9], [34, 6, -11], [30, 5, -14], [25, 3, -17], [21, 1, -20], [16, 0, -24]]
/** Mengalahkan lawan yang CP-nya lebih tinggi memberi lebih banyak; kalah darinya mengurangi lebih sedikit. Selisihnya mengubah angka paling banyak 40%. */
export function cpFor(g: Pick<GameRecord, 'mode' | 'versus' | 'result' | 'opponent'>, cp: number): number {
  if (g.mode !== 'ranked') return 0
  const diff = g.opponent.cp - cp, tilt = clamp(diff / 600, -.4, .4), [win, draw, loss] = CP_RULES[tierIndex(cp)]
  let d = g.result === 'win' ? win * (1 + tilt) : g.result === 'draw' ? draw + clamp(diff / 60, -5, 5) : loss * (1 - tilt)
  if (g.versus === 'bot') d /= 2
  return Math.max(-cp, Math.round(d))
}

export const newProfile = (id: string, name: string, guest = true, now = Date.now()): Profile => ({
  id, name, guest, xp: 0, cp: 0, cpPeak: 0,
  stats: { classic: { win: 0, draw: 0, loss: 0 }, ranked: { win: 0, draw: 0, loss: 0 } },
  streak: 0, bestStreak: 0, achievements: {}, board: 'jati', season: { no: seasonAt(now).no, peak: 0, games: 0 }, createdAt: new Date(now).toISOString(), history: [],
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
  if (g.mode === 'ranked') { const s = standing(prev); p.season = { ...s, peak: Math.max(s.peak, p.cp), games: s.games + 1 } }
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

/** Merapikan teks dari pemain; null bila bukan teks atau panjangnya di luar batas. */
export const cleanText = (raw: unknown, min: number, max: number): string | null => {
  if (typeof raw !== 'string') return null
  const s = raw.normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()
  return [...s].length >= min && [...s].length <= max ? s : null
}
/** Kemenangan turnamen. */
export function applyCup(prev: Profile, at: string): Profile {
  return { ...prev, cups: (prev.cups ?? 0) + 1, achievements: { juara: at, ...prev.achievements } }
}

export const cleanName = (raw: unknown) => cleanText(raw, 3, 16)

/* ---------- Lemari ---------- */
export type Mascot = 'jaka' | 'rara'
/** Maskot yang menemani pemain; semuanya bebas dipilih sejak awal. */
export const MASCOTS: { id: Mascot; name: string; blurb: string }[] = [
  { id: 'jaka', name: 'Jaka', blurb: 'Pecatur bersetelan jas yang ramah dan tenang.' },
  { id: 'rara', name: 'Rara', blurb: 'Pecatur berambut lurus sebahu yang cermat dan percaya diri.' },
]
export const mascotOf = (p?: { mascot?: string } | null) => MASCOTS.find((m) => m.id === p?.mascot) ?? MASCOTS[0]
export interface Suit { id: string; name: string; level: number; color: string }
/** Setelan maskot, terbuka berdasarkan level. Warna dalam sRGB. */
export const SUITS: Suit[] = [
  { id: 'hitam', name: 'Hitam', level: 1, color: '#1b1c1f' },
  { id: 'malam', name: 'Biru Malam', level: 2, color: '#16233f' },
  { id: 'marun', name: 'Marun', level: 4, color: '#4a141d' },
  { id: 'botol', name: 'Hijau Botol', level: 6, color: '#123a2b' },
  { id: 'arang', name: 'Abu Arang', level: 8, color: '#4a4e55' },
  { id: 'gading', name: 'Putih Gading', level: 12, color: '#d9d3c4' },
]
/** Hadiah yang tidak dijual: dari tingkat koleksi atau Tiket Musim. */
export const special = (slot: Gear, id?: string | null) => giftOf(slot, id ?? '') ?? passGift(slot, id ?? '')
/** Semua jas: yang terbuka lewat level dan yang dari koleksi. */
export const suitColor = (id?: string | null) => SUITS.find((s) => s.id === id)?.color ?? COLLECTION.find((c) => c.slot === 'suit' && c.id === id)?.color ?? special('suit', id)?.color ?? SUITS[0].color
export interface Scene { id: string; name: string; level: number; blurb: string }
/** Latar panggung di lobi, terbuka berdasarkan level. */
export const SCENES: Scene[] = [
  { id: 'senja', name: 'Senja di Gapura', level: 1, blurb: 'Matahari turun di balik gunung dan candi bentar.' },
  { id: 'fajar', name: 'Fajar Berkabut', level: 3, blurb: 'Kabut pagi masih menutupi lautan pasir.' },
  { id: 'malam', name: 'Malam Berbintang', level: 7, blurb: 'Bulan terang dan bintang di atas kawah.' },
]
export interface Frame { id: string; name: string; badges: number }
/** Bingkai profil, terbuka berdasarkan jumlah pencapaian. */
export const FRAMES: Frame[] = [
  { id: 'polos', name: 'Polos', badges: 0 }, { id: 'perunggu', name: 'Perunggu', badges: 2 }, { id: 'perak', name: 'Perak', badges: 5 },
  { id: 'emas', name: 'Emas', badges: 8 }, { id: 'zamrud', name: 'Zamrud', badges: 12 }, { id: 'delima', name: 'Delima', badges: 16 },
]
export const badgeCount = (p: Pick<Profile, 'achievements'>) => Object.keys(p.achievements).length
export const titleName = (id?: string | null) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? special('title', id)?.name ?? readTitle(id)?.name ?? null

export const GEAR = ['mascot', 'board', 'pieces', 'fx', 'suit', 'scene', 'frame', 'title'] as const
export type Gear = (typeof GEAR)[number]
/** Apakah barang ini sudah menjadi milik pemain. Teks kosong berarti kembali ke bawaan. */
export function owns(p: Holder, slot: Gear, id: string): boolean {
  if (p.items?.[`${slot}.${id}`]) return true
  const gift = giftOf(slot, id)
  if (gift) return !!p.kolektor?.includes(gift.grade)
  if (passGift(slot, id)) return !!p.tiket?.includes(`${slot}.${id}`)
  if (id.startsWith('musim-')) return ownsSeason(p, slot, id)
  if (slot === 'mascot') return MASCOTS.some((m) => m.id === id)
  if (slot === 'board') return skinUnlocked(p, id)
  if (id === '') return true
  if (slot === 'pieces') return skinUnlocked(p, id)
  if (slot === 'fx') return false // selain bawaan, hanya dari koleksi
  if (slot === 'suit') return SUITS.some((s) => s.id === id && levelOf(p.xp) >= s.level)
  if (slot === 'scene') return SCENES.some((s) => s.id === id && levelOf(p.xp) >= s.level)
  if (slot === 'frame') return FRAMES.some((f) => f.id === id && badgeCount(p) >= f.badges)
  return !!p.achievements[id] && !!titleName(id)
}

/** Kelangkaan barang, dari yang paling mudah didapat. */
export const RARITIES = ['Umum', 'Langka', 'Epik', 'Legendaris'] as const
const RARE_TITLES: Record<string, number> = { debut: 0, menang1: 0, teka1: 0, online: 0, lulus: 2, menang50: 3, empu: 3, raja: 3, teka30: 3, menang10: 2, juara: 2, level10: 2, kudamat: 2, teka7: 2 }
export function rarity(slot: Gear, id: string): number {
  const own = collectible(`${slot}.${id}`) ?? special(slot, id) ?? (slot === 'title' ? readTitle(id) : slot === 'frame' ? SEASON_FRAMES.find((f) => f.id === id) : null)
  if (own) return own.rare
  if (slot === 'mascot' || slot === 'fx') return 0
  if (slot === 'title') return id ? RARE_TITLES[id] ?? 1 : 0
  const list: { id: string }[] = slot === 'suit' ? SUITS : slot === 'scene' ? SCENES : slot === 'frame' ? FRAMES : TIERS.map((t) => t.skin)
  const i = list.findIndex((x) => x.id === id)
  return slot === 'scene' ? [0, 1, 3][i] ?? 0 : Math.max(0, Math.min(3, Math.floor(i / (list.length / 4))))
}

/* ---------- Teka-teki harian ---------- */
export const PUZZLE_XP = 40
/** Nomor hari teka-teki. Berganti pukul 00.00 UTC bersama misi harian, supaya satu jawaban tidak dihitung untuk dua hari misi. */
export const dayNumber = (d = new Date()) => Math.floor(d.getTime() / 86400000)
export const puzzleStreak = (p: Profile, today: number) => (p.puzzle && p.puzzle.last >= today - 1 ? p.puzzle.streak : 0)
export function applyPuzzle(prev: Profile, day: number): Profile {
  const q = prev.puzzle ?? { last: 0, streak: 0, best: 0, solved: 0 }
  if (day <= q.last) return prev
  const streak = q.last === day - 1 ? q.streak + 1 : 1
  const p: Profile = { ...prev, xp: prev.xp + PUZZLE_XP, achievements: { ...prev.achievements }, puzzle: { last: day, streak, best: Math.max(q.best, streak), solved: q.solved + 1 } }
  const at = new Date().toISOString()
  for (const a of ACHIEVEMENTS) if (a.goal && /^(teka|level)/.test(a.id) && !p.achievements[a.id]) { const [n, need] = a.goal(p); if (n >= need) p.achievements[a.id] = at }
  return p
}
