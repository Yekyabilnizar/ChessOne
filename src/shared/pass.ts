/**
 * Tiket Musim: jalur hadiah yang terbuka dengan bermain selama satu musim (season.ts), dengan jalur tambahan yang dibuka sekali dengan Coin One.
 * Semua hadiah terlihat sejak hari pertama. Isinya tampilan dan Token One saja: tidak ada keuntungan bertanding, tidak ada Coin One, dan tingkatnya tidak bisa dibeli.
 */
import type { Gift } from './economy'
import type { Gear } from './progress'

export type Track = 'gratis' | 'emas'
/** Hadiah satu tingkat: barang tampilan, Token One, atau keduanya. */
export interface Prize { gifts?: Gift[]; token?: number }
export interface Pass { /** Nomor musim. */ season: number; name: string; blurb: string; /** Coin One untuk membuka jalur emas. */ price: number; /** Latar di kepala halaman. */ latar: string; /** Tingkat 1 ada di paling depan. */ levels: Partial<Record<Track, Prize>>[] }

/** Tingkat dalam satu tiket, dan banyaknya tingkat di satu babak pada layar. */
export const LEVELS = 50, STAGE = 10
type Spots = Record<number, Prize>
/** Token One untuk tiap tingkat kedua dari `from` sampai `to`, di luar tingkat yang sudah punya barang. */
type Coins = [from: number, to: number, token: number][]
const track = (spots: Spots, coins: Coins) => (level: number): Prize | undefined => spots[level] ?? coins.flatMap(([from, to, token]) => (level >= from && level <= to && (level - from) % 2 === 0 ? [{ token }] : []))[0]
const road = (gratis: ReturnType<typeof track>, emas: ReturnType<typeof track>): Pass['levels'] => Array.from({ length: LEVELS }, (_, i) => Object.fromEntries(Object.entries({ gratis: gratis(i + 1), emas: emas(i + 1) }).filter(([, p]) => p)))

/**
 * Untuk musim baru, tambahkan satu tiket di sini. Musim tanpa tiket menampilkan keterangan bahwa tiketnya belum ada.
 * Patokan isi: sedikit barang besar (jas, papan, bidak), kelangkaan paling tinggi Epik, dan sisanya Token One secukupnya supaya harga di Market tidak jatuh.
 * Hadiah yang sudah diambil dicatat per tingkat, jadi jangan pindahkan hadiah di tingkat yang sudah bisa dicapai pemain.
 */
export const PASSES: Pass[] = [
  { season: 1, name: 'Parang Kencana', blurb: 'Batik parang keraton: gading, cokelat sogan, dan emas.', price: 300, latar: 'kencana', levels: road(
    track({
      1: { gifts: [{ slot: 'title', id: 'penyambut', name: 'Penyambut Musim', blurb: 'Gelar untuk langkah pertama di Musim 1.', rare: 0 }] },
      8: { gifts: [{ slot: 'suit', id: 'sogan', name: 'Jas Sogan', blurb: 'Cokelat sogan, warna khas batik keraton.', rare: 1, color: '#46291a' }] },
      15: { gifts: [{ slot: 'title', id: 'pengelana', name: 'Pengelana Sogan', blurb: 'Menapaki musim setapak demi setapak.', rare: 1 }] },
      20: { gifts: [{ slot: 'frame', id: 'sogan', name: 'Bingkai Sogan', blurb: 'Kayu sogan berselang garis emas.', rare: 1 }] },
      25: { gifts: [{ slot: 'title', id: 'pejalan', name: 'Pejalan Musim', blurb: 'Sudah melewati separuh perjalanan musim.', rare: 1 }] },
      36: { gifts: [{ slot: 'board', id: 'sogan', name: 'Papan Sogan', blurb: 'Kayu sogan dan pualam gading bergaris emas.', rare: 2 }] },
      50: { gifts: [{ slot: 'title', id: 'setia', name: 'Setia Semusim', blurb: 'Gelar untuk yang menuntaskan satu musim penuh.', rare: 2 }], token: 100 },
    }, [[2, 2, 30], [4, 18, 15], [22, 48, 25]]),
    track({
      1: { gifts: [{ slot: 'suit', id: 'kencana', name: 'Jas Prada Parang', blurb: 'Batik parang prada emas di atas kain sogan yang gelap.', rare: 2, color: '#170e09', motif: 'parang' }] },
      10: { gifts: [{ slot: 'title', id: 'ksatria', name: 'Ksatria Parang', blurb: 'Parang, motif keraton yang melambangkan keteguhan.', rare: 2 }] },
      18: { gifts: [{ slot: 'frame', id: 'kencana', name: 'Bingkai Parang Kencana', blurb: 'Bilah parang emas berbaris mengelilingi profilmu.', rare: 2 }] },
      30: { gifts: [{ slot: 'board', id: 'kencana', name: 'Papan Parang Kencana', blurb: 'Gading dan sogan, bertatah bilah parang emas di tiap petak.', rare: 2 }] },
      40: { gifts: [{ slot: 'title', id: 'senopati', name: 'Senopati Parang', blurb: 'Panglima di jalur emas Musim 1.', rare: 2 }] },
      50: { gifts: [{ slot: 'pieces', id: 'kencana', name: 'Bidak Parang Kencana', blurb: 'Gading dan sogan berlilit parang emas, bermahkota batu delima.', rare: 2 }, { slot: 'title', id: 'adipati', name: 'Adipati Parang', blurb: 'Gelar puncak jalur emas Musim 1.', rare: 2 }] },
    }, [[3, 17, 20], [19, 33, 25], [35, 49, 30]]),
  ) },
]
/** Jumlah Token One di satu jalur. */
export const passToken = (pass: Pass, t: Track) => pass.levels.reduce((n, l) => n + (l[t]?.token ?? 0), 0)
export const passOf = (season: number) => PASSES.find((p) => p.season === season)
/** Semua barang dari Tiket Musim, dengan musim, tingkat, dan jalurnya. */
export const PASS_GIFTS = PASSES.flatMap((p) => p.levels.flatMap((l, i) => (['gratis', 'emas'] as const).flatMap((track) => (l[track]?.gifts ?? []).map((g) => ({ ...g, season: p.season, level: i + 1, track })))))
export const passGift = (slot: string, id: string) => PASS_GIFTS.find((g) => g.slot === slot && g.id === id)
export const giftKey = (g: { slot: Gear; id: string }) => `${g.slot}.${g.id}`

/* ---------- Poin musim ---------- */
/** Poin untuk naik satu tingkat. */
export const LEVEL_POINTS = 80
/** Poin dari tiap misi harian yang hadiahnya diambil; totalnya 100 sehari. */
export const MISSION_POINTS: Record<string, number> = { hadir: 5, teka: 10, main: 25, ranked: 20, menang: 25, lengkap: 15 }
/** Poin dari tiap pertandingan, paling banyak `cap` sehari. `bot`: Classic lawan komputer. */
export const GAME_POINTS = { online: 10, win: 10, bot: 5, cap: 100 } as const
export const passLevel = (pass: Pass, points: number) => Math.min(pass.levels.length, Math.floor(points / LEVEL_POINTS))

/* ---------- Keadaan pemain ---------- */
/** Tanda satu hadiah yang sudah diambil, misalnya 'emas.7'. */
export type Slip = `${Track}.${number}`
export interface PassState { season: number; points: number; /** Jalur emas sudah dibuka. */ gold: boolean; taken: Slip[] }
/** `late`: hadiah musim lalu yang sudah terbuka tetapi belum diambil. */
export interface PassView extends PassState { late: PassState | null }
export const slip = (track: Track, level: number): Slip => `${track}.${level}`
/** Hadiah yang siap diambil, dari tingkat terbawah. */
export function ripeSlips(s: PassState): { track: Track; level: number; prize: Prize }[] {
  const pass = passOf(s.season)
  if (!pass) return []
  return pass.levels.slice(0, passLevel(pass, s.points)).flatMap((l, i) => (['gratis', 'emas'] as const).flatMap((track) => { const prize = l[track]; return prize && (track === 'gratis' || s.gold) && !s.taken.includes(slip(track, i + 1)) ? [{ track, level: i + 1, prize }] : [] }))
}
