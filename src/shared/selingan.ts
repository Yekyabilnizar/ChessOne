/** Permainan selingan: Ludo dan Ular Tangga dengan bidak dan papan catur. Aturannya dipakai bersama oleh aplikasi dan server. */
export type Kind = 'ludo' | 'ular'
export const KINDS: Record<Kind, { name: string; rules: string[] }> = {
  ludo: {
    name: 'Ludo',
    rules: ['Angka 6 mengeluarkan pion dari markas dan memberi giliran tambahan', 'Enam tiga kali beruntun menghanguskan giliran', 'Di permainan cepat, satu pion sudah berada di luar sejak awal', 'Mendarat di pion lawan mengirimnya kembali ke markas', 'Petak benteng melindungi pion dari tangkapan', 'Masuk takhta harus dengan angka yang pas, lalu pion naik menjadi menteri'],
  },
  ular: {
    name: 'Ular Tangga',
    rules: ['Papannya 64 petak, sama dengan papan catur', 'Kaki tangga menaikkan pion, kepala ular menurunkannya', 'Angka 6 memberi giliran tambahan', 'Petak 64 harus pas; angka yang lebih memantulkan pion mundur'],
  },
}
export const SIDES = ['Putih', 'Emas', 'Hitam', 'Merah'] as const
/** Warna tiap kursi; berdua selalu berseberangan, putih melawan hitam. */
export const sidesOf = (seats: number) => (seats === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, seats))

/* ---------- Ludo ---------- */
/** Kemajuan pion: 0 di markas, 1 sampai 51 di lintasan, 52 sampai 56 di lorong sendiri, 57 di takhta. */
export const HOME = 57
export const RING = 52
/** Petak lintasan pada papan 15 x 15, searah jarum jam mulai dari petak keluar warna pertama. */
export const TRACK: readonly (readonly [number, number])[] = (() => {
  const arm: [number, number][] = [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0]]
  return [0, 1, 2, 3].flatMap((q) => arm.map(([x, y]) => { for (let i = 0; i < q; i++) [x, y] = [14 - y, x]; return [x, y] as const }))
})()
export const ringOf = (side: number, p: number) => (side * 13 + p - 1) % RING
/** Petak keluar tiap warna dan petak benteng. */
export const isSafe = (ring: number) => ring % 13 === 0 || ring % 13 === 8
/** Letak pion di papan 15 x 15 (titik kiri atas petak). `slot` membedakan pion di markas dan di takhta. */
export function cellOf(side: number, p: number, slot: number): [number, number] {
  let at: [number, number]
  if (p > 0 && p < RING) return [...TRACK[ringOf(side, p)]] as [number, number]
  if (p === 0) at = [1.5 + (slot % 2) * 2, 1.5 + (slot >> 1) * 2]
  else if (p < HOME) at = [p - RING + 1, 7]
  else at = [6.02, [6.72, 7.28, 6.25, 7.75][slot]]
  for (let i = 0; i < side; i++) at = [14 - at[1], at[0]]
  return at
}

/* ---------- Ular Tangga ---------- */
export const LAST = 64
export const LADDERS: Record<number, number> = { 2: 17, 7: 27, 12: 37, 33: 50, 38: 54, 44: 59 }
export const SNAKES: Record<number, number> = { 62: 35, 58: 42, 56: 24, 52: 29, 30: 14, 26: 8 }
/** Kolom dan baris dari kiri atas pada papan 8 x 8; petak 1 di a1, berkelok sampai 64 di a8. */
export const squareOf = (n: number): [number, number] => { const r = (n - 1) >> 3, c = (n - 1) % 8; return [r % 2 ? 7 - c : c, 7 - r] }

/* ---------- Jalannya permainan ---------- */
export interface Step {
  seat: number; die: number
  /** Kosong berarti baru mengocok dadu. */
  piece?: number; from?: number; to?: number
  /** Tujuan setelah naik tangga atau turun ular. */
  slide?: number
  /** Petak tertinggi sebelum terpantul dari 64. */
  bounce?: boolean
  hits?: [seat: number, piece: number][]
  /** Dadu tidak bisa dipakai, atau enam tiga kali beruntun. */
  pass?: 'buntu' | 'tiga-enam'
}
export interface Match {
  kind: Kind; seats: number; turn: number
  /** Dadu yang sudah dikocok dan belum dipakai. */
  dice: number | null
  sixes: number
  /** Kemajuan tiap bidak menurut kursi. */
  at: number[][]
  /** Bertambah setiap ada kejadian. */
  n: number
  last: Step | null
  winner: number | null
}
/** Ular Tangga mulai dari petak 1. Di Ludo cepat satu pion sudah di petak keluar, jadi tidak ada yang lama menunggu angka 6. */
export const begin = (kind: Kind, seats: number, pawns = 4): Match => ({ kind, seats, turn: 0, dice: null, sixes: 0, at: Array.from({ length: seats }, () => (kind === 'ular' ? [1] : pawns === 2 ? [1, 0] : Array(pawns).fill(0))), n: 0, last: null, winner: null })

const nextTurn = (m: Match) => (m.turn + 1) % m.seats
/** Bidak yang boleh dijalankan dengan dadu sekarang. */
export function options(m: Match): number[] {
  if (m.dice === null || m.winner !== null) return []
  if (m.kind === 'ular') return [0]
  return m.at[m.turn].flatMap((p, i) => ((p === 0 ? m.dice === 6 : p + m.dice! <= HOME) ? [i] : []))
}
/** Bidak yang jalan sendiri karena tidak ada pilihan lain yang berbeda. */
export function forced(m: Match): number | null {
  const o = options(m)
  return o.length && o.every((i) => m.at[m.turn][i] === m.at[m.turn][o[0]]) ? o[0] : null
}

export function roll(m: Match, die: number): Match {
  if (m.dice !== null || m.winner !== null) return m
  const sixes = die === 6 ? m.sixes + 1 : 0, next: Match = { ...m, dice: die, sixes, n: m.n + 1, last: { seat: m.turn, die } }
  const pass = m.kind === 'ludo' && sixes === 3 ? 'tiga-enam' : options(next).length ? null : 'buntu'
  // Enam yang tidak bisa dipakai tetap memberi giliran tambahan.
  return pass ? { ...next, dice: null, ...(pass === 'buntu' && die === 6 ? {} : { turn: nextTurn(m), sixes: 0 }), last: { ...next.last!, pass } } : next
}

export function go(m: Match, piece: number): Match {
  if (!options(m).includes(piece)) return m
  const die = m.dice!, seat = m.turn, from = m.at[seat][piece], at = m.at.map((x) => [...x]), last: Step = { seat, die, piece, from }
  let again = die === 6, won = false
  if (m.kind === 'ular') {
    let to = from + die
    if (to > LAST) { to = 2 * LAST - to; last.bounce = true }
    last.to = to
    const slide = LADDERS[to] ?? SNAKES[to]
    if (slide) last.slide = slide
    at[seat][0] = slide ?? to
    won = at[seat][0] === LAST
  } else {
    const to = from === 0 ? 1 : from + die, sides = sidesOf(m.seats)
    last.to = at[seat][piece] = to
    if (to < RING && !isSafe(ringOf(sides[seat], to))) {
      const spot = ringOf(sides[seat], to)
      last.hits = m.at.flatMap((list, s) => (s === seat ? [] : list.flatMap((p, i): [number, number][] => (p > 0 && p < RING && ringOf(sides[s], p) === spot ? [[s, i]] : []))))
      for (const [s, i] of last.hits) at[s][i] = 0
    }
    if (to === HOME || last.hits?.length) again = true
    won = at[seat].every((p) => p === HOME)
  }
  return { ...m, at, last, n: m.n + 1, dice: null, turn: won || again ? seat : nextTurn(m), sixes: again && !won && die === 6 ? m.sixes : 0, winner: won ? seat : null }
}

/** Jumlah langkah yang sudah ditempuh, untuk peringkat akhir. */
export const progress = (m: Match, seat: number) => m.at[seat].reduce((a, b) => a + b, 0)
export const ranking = (m: Match) => m.at.map((_, i) => i).sort((a, b) => Number(b === m.winner) - Number(a === m.winner) || progress(m, b) - progress(m, a) || a - b)

/** Seberapa banyak bidak lawan yang bisa mencapai petak ini dengan satu dadu. */
function danger(m: Match, seat: number, p: number) {
  const sides = sidesOf(m.seats)
  if (p === 0 || p >= RING || isSafe(ringOf(sides[seat], p))) return 0
  const spot = ringOf(sides[seat], p)
  return m.at.flatMap((list, s) => (s === seat ? [] : list.filter((q) => {
    const gap = (spot - ringOf(sides[s], q) + RING) % RING
    return q > 0 && q < RING && gap > 0 && gap <= 6 && q + gap < RING
  }))).length
}
/** Pilihan komputer: menangkap, masuk takhta, keluar markas, lalu menjauhi bahaya. */
export function choose(m: Match): number {
  const score = (i: number) => {
    const next = go(m, i), { from = 0, to = 0, hits = [] } = next.last!
    return hits.reduce((a, [s, j]) => a + 60 + m.at[s][j], 0) + (to === HOME ? 70 : 0) + (from === 0 ? 45 : 0) + (to >= RING && from < RING ? 30 : 0)
      + (danger(m, m.turn, from) - danger(next, m.turn, to)) * 25 + (to < RING && isSafe(ringOf(sidesOf(m.seats)[m.turn], to)) ? 15 : 0) + to / 10
  }
  return options(m).reduce((best, i) => (score(i) > score(best) ? i : best))
}
/** Lama gerakan di layar (ms). Server dan aplikasi memakai angka yang sama supaya langkah berikutnya menunggu bidaknya sampai. */
export const STEP_MS = 230, LEAVE_MS = 420, SLIDE_MS = 1050, HIT_MS = 520, DICE_MS = 900
export const walkMs = (s: Step) => (s.from === 0 ? LEAVE_MS : s.die * STEP_MS)
export function span(s: Step | null): number {
  if (!s) return 400
  if (s.piece === undefined) return DICE_MS + (s.pass ? 450 : 0)
  return walkMs(s) + (s.slide ? SLIDE_MS : 0) + (s.hits?.length ? HIT_MS : 0) + 90
}
export const pause = (s: Step | null) => (s ? span(s) + 130 : 1200)
