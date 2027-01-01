/** Aturan turnamen custom: undian, ronde, dan klasemen. Murni tanpa jaringan supaya mudah diuji. */
export const FORMATS = {
  gugur: { name: 'Gugur', blurb: 'Kalah langsung tersingkir. Seri dimainkan ulang dengan warna bertukar.' },
  liga: { name: 'Liga', blurb: 'Semua pemain saling bertemu satu kali. Poin terbanyak juara.' },
  swiss: { name: 'Swiss', blurb: 'Tiap ronde melawan pemain dengan poin setara. Tidak ada yang tersingkir.' },
} as const
export type Format = keyof typeof FORMATS
export const ACCESS = ['umum', 'kode', 'klub'] as const
export type Access = (typeof ACCESS)[number]
export const CUP_MINUTES = [3, 5, 10, 15, 30] as const
/** Batas waktu tiap ronde, dalam menit. */
export const CUP_WINDOWS = [[15, '15 menit'], [60, '1 jam'], [1440, '1 hari'], [4320, '3 hari'], [10080, '7 hari']] as const
export const CUP_SIZES = [4, 8, 16, 32] as const
export const CUP_MIN = 3

export interface CupRules { name: string; blurb: string; format: Format; minutes: number; window: number; size: number; rounds: number; access: Access; startAt: string | null }
export interface CupMatch {
  w: string
  /** null berarti lawannya kosong (lolos otomatis). */
  b: string | null
  /** Id pemenang, 'seri', 'kosong' (keduanya tidak hadir), atau null bila belum selesai. */
  win: string | null
  how: 'main' | 'bye' | 'absen' | 'panitia' | null
  games: string[]
  live: string | null
  ready: string[]
  /** Pemain yang pernah menyatakan siap; dipakai saat batas waktu ronde habis. */
  shown: string[]
}
export interface CupRound { due: string; matches: CupMatch[] }
export interface CupState {
  rules: CupRules
  status: 'buka' | 'jalan' | 'selesai' | 'batal'
  /** Urutan unggulan setelah turnamen dimulai. */
  players: string[]
  gone: string[]
  rounds: CupRound[]
  champion: string | null
}
export interface Standing { id: string; points: number; wins: number; tie: number; played: number }

const match = (w: string, b: string | null): CupMatch => ({ w, b, win: b ? null : w, how: b ? null : 'bye', games: [], live: null, ready: [], shown: [] })
export const sides = (m: CupMatch) => (m.b ? [m.w, m.b] : [m.w])
const whites = (s: CupState, id: string) => s.rounds.reduce((n, r) => n + r.matches.filter((m) => m.b && m.w === id).length - r.matches.filter((m) => m.b === id).length, 0)
/** Yang lebih sering memegang hitam mendapat putih. */
const fair = (s: CupState, a: string, b: string, even: boolean) => { const d = whites(s, a) - whites(s, b); return (d || (even ? -1 : 1)) < 0 ? match(a, b) : match(b, a) }

/** Klasemen: poin, lalu jumlah poin semua lawan, lalu jumlah menang, lalu unggulan. */
export function standings(s: CupState): Standing[] {
  const t = new Map(s.players.map((id) => [id, { id, points: 0, wins: 0, tie: 0, played: 0 }]))
  const all = s.rounds.flatMap((r) => r.matches)
  for (const m of all) for (const id of sides(m)) {
    const x = t.get(id)!
    if (m.win === id) { x.points++; x.wins++ } else if (m.win === 'seri') x.points += 0.5
    if (m.win && m.b) x.played++
  }
  for (const m of all) if (m.b && m.win) { t.get(m.w)!.tie += t.get(m.b)!.points; t.get(m.b)!.tie += t.get(m.w)!.points }
  return [...t.values()].sort((a, b) => b.points - a.points || b.tie - a.tie || b.wins - a.wins || s.players.indexOf(a.id) - s.players.indexOf(b.id))
}

/** Urutan bagan supaya unggulan 1 dan 2 baru bertemu di final. */
function bracket(size: number): number[] {
  let o = [1]
  while (o.length < size) o = o.flatMap((x) => [x, o.length * 2 + 1 - x])
  return o
}
export const roundsOf = (s: CupState) => {
  const n = s.players.length
  return s.rules.format === 'gugur' ? Math.ceil(Math.log2(Math.max(2, n))) : s.rules.format === 'liga' ? (n % 2 ? n : n - 1) : Math.min(s.rules.rounds, n - 1)
}

function swiss(s: CupState): CupMatch[] {
  let pool = standings(s).map((x) => x.id).filter((id) => !s.gone.includes(id))
  const met = new Set(s.rounds.flatMap((r) => r.matches.flatMap((m) => (m.b ? [`${m.w}|${m.b}`, `${m.b}|${m.w}`] : [`bye|${m.w}`]))))
  const out: CupMatch[] = []
  if (pool.length % 2) {
    const free = [...pool].reverse().find((id) => !met.has(`bye|${id}`)) ?? pool.at(-1)!
    pool = pool.filter((id) => id !== free)
    out.push(match(free, null))
  }
  // Mencari susunan tanpa lawan berulang; bila mustahil dalam batas usaha, pengulangan diizinkan.
  let budget = 20000
  const pair = (left: string[]): [string, string][] | null => {
    if (!left.length) return []
    if (--budget < 0) return null
    const [a, ...rest] = left
    for (const b of rest) if (!met.has(`${a}|${b}`)) { const more = pair(rest.filter((x) => x !== b)); if (more) return [[a, b], ...more] }
    return null
  }
  const pairs = pair(pool) ?? pool.flatMap((a, i): [string, string][] => (i % 2 ? [] : [[a, pool[i + 1]]]))
  return [...pairs.map(([a, b], i) => fair(s, a, b, i % 2 === 0)), ...out]
}

/** Pasangan liga di ronde `k` dengan metode lingkaran: pemain pertama diam, yang lain berputar satu kursi tiap ronde. */
function ring(s: CupState, k: number) {
  const seats: (string | null)[] = s.players.length % 2 ? [...s.players, null] : [...s.players], m = seats.length, rest = seats.slice(1)
  const turn = [seats[0], ...rest.map((_, i) => rest[(i + k) % (m - 1)])]
  return Array.from({ length: m / 2 }, (_, i) => [turn[i], turn[m - 1 - i]] as const)
}
/** Lawan liga di ronde `k`; null berarti libur. Sudah pasti sejak turnamen dimulai. */
export const rivalIn = (s: CupState, id: string, k: number) => { const p = ring(s, k).find((x) => x.includes(id)); return p ? (p[0] === id ? p[1] : p[0]) : null }

function nextRound(s: CupState): CupMatch[] {
  const k = s.rounds.length, n = s.players.length
  if (s.rules.format === 'swiss') return swiss(s)
  if (s.rules.format === 'liga') {
    return ring(s, k).map(([a, b], i) => (a && b ? fair(s, a, b, (i + k) % 2 === 0) : match((a ?? b)!, null)))
  }
  if (k === 0) {
    const o = bracket(2 ** Math.ceil(Math.log2(n))).map((x) => s.players[x - 1] ?? null)
    return Array.from({ length: o.length / 2 }, (_, i) => { const a = o[i * 2]!, b = o[i * 2 + 1]; return b ? fair(s, a, b, i % 2 === 0) : match(a, null) })
  }
  const up = s.rounds[k - 1].matches.map((m) => m.win!)
  return Array.from({ length: up.length / 2 }, (_, i) => fair(s, up[i * 2], up[i * 2 + 1], i % 2 === 0))
}

const better = (s: CupState, m: CupMatch) => (!m.b || s.players.indexOf(m.w) < s.players.indexOf(m.b) ? m.w : m.b)
/** Memutuskan pertandingan yang tidak terjadi, menutup ronde yang selesai, dan mengundi ronde berikutnya. */
export function advance(s: CupState, now: number) {
  while (s.status === 'jalan') {
    const r = s.rounds.at(-1), ko = s.rules.format === 'gugur'
    if (r) {
      const late = now >= Date.parse(r.due)
      for (const m of r.matches) {
        if (m.win || m.live) continue
        const here = sides(m).filter((id) => !s.gone.includes(id))
        const come = late ? here.filter((id) => m.shown.includes(id)) : here
        if (come.length === 2 && !late) continue
        m.how = 'absen'
        m.win = come.length === 1 ? come[0] : ko ? (here.length === 1 ? here[0] : better(s, m)) : come.length === 2 ? 'seri' : 'kosong'
      }
      if (r.matches.some((m) => !m.win)) return
      if (s.rounds.length >= roundsOf(s) || (!ko && s.players.length - s.gone.length < 2)) {
        s.status = 'selesai'
        const t = standings(s)
        s.champion = ko ? r.matches[0].win : (t.find((x) => !s.gone.includes(x.id)) ?? t[0]).id
        return
      }
    }
    s.rounds.push({ due: new Date(now + s.rules.window * 60000).toISOString(), matches: nextRound(s) })
  }
}
/** Memulai dengan urutan unggulan yang diberikan. */
export function begin(s: CupState, seeds: string[], now: number) {
  s.players = seeds
  s.status = 'jalan'
  advance(s, now)
}
/** Mencatat hasil papan; seri di babak gugur dimainkan ulang dengan warna bertukar. */
export function record(s: CupState, m: CupMatch, game: string, winner: string | null, now: number) {
  m.live = null; m.ready = []; m.games.push(game)
  if (!winner && s.rules.format === 'gugur') {
    ;[m.w, m.b] = [m.b!, m.w]
    const r = s.rounds.at(-1)!
    r.due = new Date(Math.max(Date.parse(r.due), now + 15 * 60000)).toISOString()
  } else { m.win = winner ?? 'seri'; m.how = 'main' }
  advance(s, now)
}
export const findMatch = (s: CupState, id: string) => s.rounds.at(-1)?.matches.find((m) => !m.win && sides(m).includes(id)) ?? null

/** Satu kotak di peta babak gugur. `from` berisi dua pemain yang pemenangnya akan mengisi tempat itu. */
export interface Slot { id: string | null; from: [string, string] | null }
export interface Node { m: CupMatch | null; slots: [Slot, Slot] }
/** Peta babak gugur sampai final. Kotak `j` selalu diisi pemenang kotak `2j` (atas) dan `2j + 1` (bawah) dari ronde sebelumnya. */
export function tree(s: CupState): Node[][] {
  const out: Node[][] = []
  for (let k = 0; k < roundsOf(s); k++) {
    const last = out[k - 1]
    out.push(Array.from({ length: 2 ** (roundsOf(s) - k - 1) }, (_, j): Node => {
      const m = s.rounds[k]?.matches[j] ?? null
      if (!last) return { m, slots: [{ id: m?.w ?? null, from: null }, { id: m?.b ?? null, from: null }] }
      const slot = ({ m, slots: [a, b] }: Node): Slot => ({ id: m?.win ?? null, from: a.id && b.id ? [a.id, b.id] : null })
      return { m, slots: [slot(last[j * 2]), slot(last[j * 2 + 1])] }
    }))
  }
  return out
}
/** Jalur seorang pemain di peta: nomor kotaknya tiap ronde, sampai dia kalah atau sampai final. */
export function pathOf(s: CupState, id: string): number[] {
  const at = s.rounds[0]?.matches.findIndex((m) => sides(m).includes(id)) ?? -1
  if (at < 0) return []
  const lost = s.rounds.findIndex((r) => r.matches.some((m) => m.win && m.win !== id && sides(m).includes(id)))
  const end = lost >= 0 ? lost + 1 : s.gone.includes(id) ? s.rounds.length : roundsOf(s)
  return Array.from({ length: end }, (_, k) => at >> k)
}
