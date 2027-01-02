/**
 * Tiket Musim: jalur hadiah yang terbuka dengan bermain selama satu musim (season.ts), dengan jalur tambahan yang dibuka sekali dengan Coin One.
 * Semua hadiah terlihat sejak hari pertama. Isinya tampilan dan Token One saja: tidak ada keuntungan bertanding, tidak ada Coin One, dan tingkatnya tidak bisa dibeli.
 */
import type { Gift } from './economy'
import type { Gear } from './progress'

export type Track = 'gratis' | 'emas'
/** Hadiah satu tingkat: barang tampilan, Token One, atau keduanya. */
export interface Prize { gifts?: Gift[]; token?: number }
export interface Pass { /** Nomor musim. */ season: number; name: string; blurb: string; /** Coin One untuk membuka jalur emas. */ price: number; /** Tingkat 1 ada di paling depan. */ levels: Partial<Record<Track, Prize>>[] }

/** Untuk musim baru, tambahkan satu tiket di sini. Musim tanpa tiket menampilkan keterangan bahwa tiketnya belum ada. */
export const PASSES: Pass[] = [
  { season: 1, name: 'Parang Kencana', blurb: 'Batik parang keraton: gading, cokelat sogan, dan emas.', price: 300, levels: [
    { gratis: { gifts: [{ slot: 'title', id: 'penyambut', name: 'Penyambut Musim', blurb: 'Gelar untuk langkah pertama di Musim 1.', rare: 0 }] },
      emas: { gifts: [{ slot: 'suit', id: 'kencana', name: 'Jas Prada Parang', blurb: 'Batik parang prada emas di atas kain sogan yang gelap.', rare: 2, color: '#170e09', motif: 'parang' }] } },
    { gratis: { token: 30 } },
    { gratis: { gifts: [{ slot: 'suit', id: 'sogan', name: 'Jas Sogan', blurb: 'Cokelat sogan, warna khas batik keraton.', rare: 1, color: '#46291a' }] } },
    { emas: { gifts: [{ slot: 'title', id: 'ksatria', name: 'Ksatria Parang', blurb: 'Parang, motif keraton yang melambangkan keteguhan.', rare: 2 }] } },
    { gratis: { token: 40 } },
    { gratis: { gifts: [{ slot: 'frame', id: 'sogan', name: 'Bingkai Sogan', blurb: 'Kayu sogan berselang garis emas.', rare: 1 }] } },
    { emas: { gifts: [{ slot: 'frame', id: 'kencana', name: 'Bingkai Parang Kencana', blurb: 'Bilah parang emas berbaris mengelilingi profilmu.', rare: 2 }] } },
    { gratis: { token: 50 } },
    { gratis: { token: 50 } },
    { emas: { gifts: [{ slot: 'board', id: 'kencana', name: 'Papan Parang Kencana', blurb: 'Gading dan sogan, bertatah bilah parang emas di tiap petak.', rare: 3 }] } },
    { gratis: { gifts: [{ slot: 'title', id: 'pejalan', name: 'Pejalan Musim', blurb: 'Sudah melewati separuh perjalanan musim.', rare: 1 }] } },
    { gratis: { token: 60 } },
    { emas: { gifts: [{ slot: 'scene', id: 'kencana', name: 'Surya Kencana', blurb: 'Matahari raksasa terbit di balik gapura, di atas lautan kabut emas.', rare: 3 }] } },
    { gratis: { token: 70 } },
    { gratis: { gifts: [{ slot: 'board', id: 'sogan', name: 'Papan Sogan', blurb: 'Kayu sogan dan pualam gading bergaris emas.', rare: 2 }] } },
    { emas: { gifts: [{ slot: 'fx', id: 'kencana', name: 'Sabetan Parang', blurb: 'Bilah parang emas berputar terbuka di petak tujuan.', rare: 3 }] } },
    { gratis: { gifts: [{ slot: 'pieces', id: 'sogan', name: 'Bidak Sogan', blurb: 'Pualam gading melawan kayu sogan tua.', rare: 2 }] } },
    { gratis: { token: 80 } },
    { gratis: { token: 80 } },
    { gratis: { gifts: [{ slot: 'title', id: 'setia', name: 'Setia Semusim', blurb: 'Gelar untuk yang menuntaskan satu musim penuh.', rare: 2 }], token: 100 },
      emas: { gifts: [{ slot: 'pieces', id: 'kencana', name: 'Bidak Parang Kencana', blurb: 'Gading dan sogan berlilit parang emas, bermahkota batu delima.', rare: 3 }, { slot: 'title', id: 'adipati', name: 'Adipati Parang', blurb: 'Gelar puncak jalur emas Musim 1.', rare: 3 }] } },
  ] },
]
export const passOf = (season: number) => PASSES.find((p) => p.season === season)
/** Semua barang dari Tiket Musim, dengan musim, tingkat, dan jalurnya. */
export const PASS_GIFTS = PASSES.flatMap((p) => p.levels.flatMap((l, i) => (['gratis', 'emas'] as const).flatMap((track) => (l[track]?.gifts ?? []).map((g) => ({ ...g, season: p.season, level: i + 1, track })))))
export const passGift = (slot: string, id: string) => PASS_GIFTS.find((g) => g.slot === slot && g.id === id)
export const giftKey = (g: { slot: Gear; id: string }) => `${g.slot}.${g.id}`

/* ---------- Poin musim ---------- */
/** Poin untuk naik satu tingkat. */
export const LEVEL_POINTS = 200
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
