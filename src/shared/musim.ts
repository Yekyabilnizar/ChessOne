/**
 * Musim Ranked: rank tertinggi tiap musim, pengaturan ulang CP, dan hadiahnya. Jadwalnya ada di season.ts.
 * Yang diatur ulang hanya CP. CP tertinggi sepanjang masa, papan, pencapaian, dan riwayat tidak berubah.
 */
import { tierIndex, TIERS, type Gear, type Profile } from './progress'
import { seasonAt, THEMES, themeOf } from './season'

/** Musim yang sedang dijalani seorang pemain. */
export interface Standing { no: number; /** CP tertinggi di musim ini. */ peak: number; /** Pertandingan ranked yang dihitung. */ games: number }
/** Musim yang sudah selesai. */
export interface PastSeason extends Standing { /** CP saat musim berakhir, dan CP di awal musim berikutnya. */ cp: number; next: number; /** Urutan di peringkat akhir; kosong bila pertandingannya kurang. */ place?: number; /** Layar akhir musimnya sudah ditutup dan hadiahnya, bila ada, sudah diambil. */ taken?: boolean }

/** Pertandingan ranked paling sedikit supaya dapat hadiah dan masuk peringkat akhir. */
export const SEASON_GAMES = 5
/** Saat musim berganti CP menjadi setengahnya, paling tinggi segini. */
export const RESET_CAP = 1000
export const resetCp = (cp: number) => Math.min(RESET_CAP, Math.floor(cp / 2))

/** Profil dari sebelum ada musim dihitung ikut Musim 1 dengan CP yang sudah dimiliki. */
export const standing = (p: Pick<Profile, 'season' | 'cp'>): Standing => p.season ?? { no: 1, peak: p.cp, games: 0 }

type Seasonal = Pick<Profile, 'cp' | 'season' | 'musim'>
/** Menutup semua musim yang sudah lewat. `place` memberi urutan akhir di musim yang terakhir dijalani. Mengembalikan null bila musimnya masih sama. */
export function rollSeason(p: Seasonal, now: number, place?: number): Required<Seasonal> | null {
  const from = standing(p), { no } = seasonAt(now)
  if (from.no >= no) return null
  let cp = p.cp
  for (let n = from.no; n < no; n++) cp = resetCp(cp)
  const musim = [...(p.musim ?? [])]
  // Musim yang dilewati tanpa bermain tidak dicatat, kecuali CP-nya ikut berkurang.
  if (from.games || p.cp) musim.push({ ...from, cp: p.cp, next: cp, ...(place && { place }) })
  return { cp, season: { no, peak: cp, games: 0 }, musim }
}

/* ---------- Hadiah ---------- */
/** Token One untuk rank tertinggi Pion sampai Maharaja. */
export const SEASON_TOKENS = [50, 100, 200, 350, 500, 800, 1200, 2000] as const
/** Mulai Gajah dapat bingkai musim itu, mulai Raja juga versi agungnya. */
export const FRAME_FROM = 3, GRAND_FROM = 6
export interface SeasonFrame { id: string; theme: string; name: string; blurb: string; rare: number; from: number }
const LOOK: Record<string, [string, string]> = {
  parang: ['Bilah parang emas yang menyambung tanpa putus.', 'Bilah parang bermahkota, bertabur permata.'],
  megamendung: ['Awan emas bergulung di langit biru tua.', 'Awan mendung bermahkota, bertabur permata.'],
  truntum: ['Bunga truntum emas di malam yang gelap.', 'Bunga truntum bermahkota, bertabur permata.'],
  sekarjagad: ['Petak warna-warni dari seluruh penjuru.', 'Sekar jagad bermahkota, bertabur permata.'],
}
export const SEASON_FRAMES: SeasonFrame[] = THEMES.flatMap(({ id, name }) => [
  { id: `musim-${id}`, theme: id, name: `Bingkai ${name}`, blurb: LOOK[id][0], rare: 2, from: FRAME_FROM },
  { id: `musim-${id}-agung`, theme: id, name: `Bingkai ${name} Agung`, blurb: LOOK[id][1], rare: 3, from: GRAND_FROM },
])
/** Gelar musim: nama rank dan nomor musimnya, misalnya `musim-1-5`. */
export const seasonTitle = (no: number, tier: number) => `musim-${no}-${tier}`
/** Kata di dalam gelar; diganti aplikasi saat berbahasa Inggris. */
export const TITLE_WORD = { name: 'Musim' }
/** Membaca id gelar musim. */
export function readTitle(id?: string | null): { no: number; tier: number; name: string; rare: number } | null {
  const m = /^musim-([1-9]\d{0,3})-([0-7])$/.exec(id ?? '')
  return m && { no: +m[1], tier: +m[2], name: `${TIERS[+m[2]].name}, ${TITLE_WORD.name} ${m[1]}`, rare: +m[2] >> 1 }
}

export interface SeasonPrize { token: number; title: string; frames: SeasonFrame[] }
export const prizeAt = (no: number, tier: number): SeasonPrize => ({ token: SEASON_TOKENS[tier], title: seasonTitle(no, tier), frames: SEASON_FRAMES.filter((f) => f.theme === themeOf(no).id && tier >= f.from) })
/** Hadiah satu musim yang sudah selesai; null bila pertandingannya kurang. */
export const prizeOf = (s: Standing): SeasonPrize | null => (s.games >= SEASON_GAMES ? prizeAt(s.no, tierIndex(s.peak)) : null)
/** Musim selesai yang layar akhirnya belum ditutup, dari yang paling lama. */
export const openSeason = (p: Pick<Profile, 'musim'>) => p.musim?.find((s) => !s.taken)

/** Hadiah musim yang sudah diambil menjadi milik pemain selamanya. */
export const ownsSeason = (p: Pick<Profile, 'musim'>, slot: Gear, id: string) => !!p.musim?.some((s) => {
  const g = s.taken && prizeOf(s)
  return g && (slot === 'title' ? g.title === id : slot === 'frame' && g.frames.some((f) => f.id === id))
})
