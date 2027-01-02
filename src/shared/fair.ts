import { Chess } from 'chess.js'
import { uciToMove, type Color } from './progress'

/** Hasil pemeriksaan satu pemain di satu pertandingan. Hanya petunjuk untuk ditinjau orang, bukan bukti. */
export interface Trace {
  /** Langkah yang dinilai. Pembukaan, langkah paksa, balas makan, dan posisi yang sudah jelas pemenangnya dilewati. */
  n: number
  /** Langkah yang sama dengan pilihan mesin. */
  same: number
  /** Jumlah peluang menang yang hilang di semua langkah itu (persen). */
  lost: number
  /** Langkah yang membuang 10% peluang menang atau lebih. */
  slips: number
  /** Lama berpikir pada langkah yang dinilai (ms); kosong bila tidak tercatat. */
  times: number[]
}
/** Menilai posisi setelah `moves`: langkah terbaik dan skornya (centipawn) bagi yang mendapat giliran. `only` membatasi ke satu langkah. */
export type Ask = (moves: string[], only?: string) => Promise<{ best: string; score: number }>

const BOOK = 12, CLEAR = 500
/** Peluang menang (0-100) dari skor centipawn; rumus yang dipakai Lichess. */
const chance = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * cp))

export async function inspect(moves: string[], colors: Color[], times: (number | null)[], ask: Ask): Promise<Partial<Record<Color, Trace>>> {
  const out: Partial<Record<Color, Trace>> = Object.fromEntries(colors.map((c) => [c, { n: 0, same: 0, lost: 0, slips: 0, times: [] }]))
  const chess = new Chess()
  let taken = ''
  for (const [i, uci] of moves.entries()) {
    const t = out[chess.turn()], legal = chess.moves().length
    const m = chess.move(uciToMove(uci)), retake = !!m.captured && m.to === taken
    taken = m.captured ? m.to : ''
    if (!t || i < BOOK || legal < 2 || retake) continue
    const before = moves.slice(0, i), top = await ask(before)
    if (Math.abs(top.score) > CLEAR) continue
    const lost = top.best === uci ? 0 : Math.max(0, chance(top.score) - chance((await ask(before, uci)).score))
    t.n++; t.lost += lost
    if (top.best === uci) t.same++
    if (lost >= 10) t.slips++
    if (times[i] != null) t.times.push(times[i])
  }
  return out
}

/* ---------- Laporan dan tinjauan ---------- */
export const REPORT_REASONS = ['mesin', 'sengaja', 'nama', 'pesan', 'lain'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const REPORT_NOTE = 200

/** Satu pertandingan tergolong mirip mesin bila cukup panjang, tanpa langkah keliru, dan hampir tidak membuang peluang menang. */
export const CLEAN = { n: 8, lost: 1 } as const
/**
 * Akun ditandai bila sekian pertandingan terakhirnya mirip mesin, atau rata-rata semua langkahnya begitu.
 * Dicoba pada 100 pertandingan manusia sungguhan (CP setara 900 sampai 2000) dan pada langkah Stockfish; lihat README.
 */
export const FLAG = { last: 20, games: 3, moves: 40 } as const

export const VERDICTS = ['bersih', 'pantau', 'curang'] as const
export type Verdict = (typeof VERDICTS)[number]
export interface FairCheck { game: string; at: string; mode: string; foe: string; result: string; n: number; same: number; /** Rata-rata peluang menang yang hilang tiap langkah (persen). */ lost: number; slips: number; /** Lama berpikir yang khas (ms). */ pace: number | null; clean: boolean }
export interface FairReport { at: string; by: string; reason: ReportReason; note: string; game: string | null }
/** Satu pemain di daftar tinjauan. */
export interface FairCase {
  id: string; name: string; cp: number
  /** Polanya mirip mesin sejak keputusan terakhir. */
  flagged: boolean
  /** Jumlah pelapor berbeda sejak keputusan terakhir. */
  people: number
  reports: FairReport[]; checks: FairCheck[]
  verdict: { verdict: Verdict; note: string; at: string } | null
}
