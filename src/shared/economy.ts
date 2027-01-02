/**
 * Aturan ekonomi: dua mata uang, koleksi barang, Shop, Magic Roulette, Market, dan misi harian.
 * Coin One hanya dari top up, untuk membeli barang dan memutar Magic Roulette. Token One dari misi atau ditukar dari Coin One, untuk jual beli antarpemain.
 * Coin bisa menjadi token, tidak pernah sebaliknya, dan keduanya tidak bisa diuangkan. Semua perubahan saldo terjadi di server.
 */
import type { Gear, Profile } from './progress'

/* ---------- Koleksi ---------- */
export type ItemSlot = Extract<Gear, 'board' | 'pieces' | 'suit' | 'scene' | 'frame'>
export interface Collectible {
  slot: ItemSlot; id: string; name: string; blurb: string
  /** 0 Umum sampai 3 Legendaris. */
  rare: number
  /** Harga di Shop; kosong berarti hanya dari Magic Roulette atau Market. */
  coin?: number
  /** Warna jas. */
  color?: string
}
/** Barang yang bisa dimiliki lebih dari satu dan dijual di Market, terpisah dari barang yang terbuka lewat level, CP, dan pencapaian. */
export const COLLECTION: Collectible[] = [
  { slot: 'board', id: 'gading', name: 'Papan Gading dan Arang', blurb: 'Gading hangat berpadu batu arang, tenang untuk main lama.', rare: 1, coin: 180 },
  { slot: 'pieces', id: 'gading', name: 'Bidak Gading dan Baja', blurb: 'Putih gading berurat halus, hitam baja yang disikat.', rare: 1, coin: 180 },
  { slot: 'frame', id: 'kuningan', name: 'Bingkai Kuningan', blurb: 'Cincin kuningan dengan kilau yang lembut.', rare: 0, coin: 60 },
  { slot: 'frame', id: 'safir', name: 'Bingkai Safir', blurb: 'Batu safir tua dalam lingkar perak.', rare: 1, coin: 120 },
  { slot: 'suit', id: 'kopi', name: 'Jas Cokelat Kopi', blurb: 'Wol cokelat tua untuk sore yang panjang.', rare: 0, coin: 60 , color: '#3a261a' },
  { slot: 'suit', id: 'nila', name: 'Jas Beludru Nila', blurb: 'Beludru biru nila, sewarna kain celup.', rare: 1, coin: 120, color: '#1f2352' },

  { slot: 'scene', id: 'gerhana', name: 'Gerhana Emas', blurb: 'Gerhana matahari total di atas kawah. Koronanya menyala emas.', rare: 3 },
  { slot: 'board', id: 'obsidian', name: 'Papan Obsidian Keraton', blurb: 'Batu obsidian berurat emas dari lantai keraton.', rare: 3 },
  { slot: 'pieces', id: 'obsidian', name: 'Bidak Obsidian Keraton', blurb: 'Emas tuang melawan obsidian berurat emas.', rare: 3 },
  { slot: 'board', id: 'merapi', name: 'Papan Bara Merapi', blurb: 'Batu vulkanik dengan urat lava yang masih membara.', rare: 2 },
  { slot: 'pieces', id: 'merapi', name: 'Bidak Bara Merapi', blurb: 'Abu pucat melawan basal yang retak menyala.', rare: 2 },
  { slot: 'frame', id: 'kawung', name: 'Bingkai Kawung Emas', blurb: 'Emas dan hitam berselang, mengikuti irama batik kawung.', rare: 2 },
  { slot: 'board', id: 'mutiara', name: 'Papan Mutiara Lombok', blurb: 'Marmer seputih mutiara dan merah muda berasap.', rare: 1 },
  { slot: 'pieces', id: 'mutiara', name: 'Bidak Mutiara Lombok', blurb: 'Mutiara mengilap melawan logam mawar.', rare: 1 },
  { slot: 'suit', id: 'tembaga', name: 'Jas Tembaga Tua', blurb: 'Cokelat kemerahan seperti tembaga yang menua.', rare: 1, color: '#5a2f1c' },
  { slot: 'suit', id: 'zaitun', name: 'Jas Hijau Zaitun', blurb: 'Hijau zaitun yang kalem.', rare: 0, color: '#33361f' },
  { slot: 'suit', id: 'kabut', name: 'Jas Biru Kabut', blurb: 'Biru keabuan seperti kabut pagi.', rare: 0, color: '#3d4a57' },
  { slot: 'frame', id: 'pualam', name: 'Bingkai Pualam', blurb: 'Batu pualam putih yang dipoles.', rare: 0 },
]
export type ItemKey = `${ItemSlot}.${string}`
export const keyOf = (c: { slot: ItemSlot; id: string }): ItemKey => `${c.slot}.${c.id}`
const BY_KEY = new Map(COLLECTION.map((c) => [keyOf(c) as string, c]))
export const collectible = (key: string) => BY_KEY.get(key)
export const inSlot = (slot: string) => COLLECTION.filter((c) => c.slot === slot)
export const countOf = (p: Pick<Profile, 'items'>, key: string) => p.items?.[key] ?? 0

/** Menambah atau mengurangi barang. Barang terakhir yang keluar otomatis dilepas dari pemakaian. */
export function moveItem(p: Profile, key: string, by: number): Profile {
  const c = collectible(key), n = countOf(p, key) + by
  if (!c || n < 0) throw new Error(`Barang ${key} tidak cukup`)
  const items = { ...p.items, [key]: n }, out: Profile = { ...p, items }
  if (!n) { delete items[key]; if (out[c.slot] === c.id) out[c.slot] = c.slot === 'board' ? 'jati' : '' }
  return out
}

/* ---------- Tingkat koleksi ---------- */
/** Hadiah tingkat koleksi: hanya dari tingkatnya, tidak bisa dibeli atau dijual. Cara menghitung poinnya ada di collection.ts. */
export interface Gift { slot: Gear; id: string; name: string; blurb: string; rare: number; /** Warna dan motif jas. */ color?: string; motif?: Motif }
/** Tenunan benang emas pada jas: garis tipis atau batik kawung. */
export type Motif = 'larik' | 'kawung'
export interface Keep { name: string; /** Poin koleksi yang dibutuhkan. */ need: number; gifts: Gift[]; /** Keistimewaan yang berlaku sendiri setelah hadiah tingkat ini diambil, dan terlihat oleh pemain lain. */ perks?: Perk[] }
export interface Perk { icon: string; name: string; blurb: string }
/** Delapan tingkat koleksi, dari bawah. Hadiah utama tiap tingkat ditulis paling depan. */
export const KEEPS: Keep[] = [
  { name: 'Pemula', need: 100, gifts: [{ slot: 'title', id: 'pencinta', name: 'Pencinta Pusaka', blurb: 'Gelar untuk awal sebuah koleksi.', rare: 1 }] },
  { name: 'Penikmat', need: 1_000, gifts: [{ slot: 'frame', id: 'anyam', name: 'Bingkai Anyaman Emas', blurb: 'Dua utas emas yang saling menyilang.', rare: 2 }] },
  { name: 'Pengumpul', need: 3_000, gifts: [{ slot: 'suit', id: 'larik', name: 'Jas Larik Emas', blurb: 'Wol hitam dengan garis benang emas yang tipis.', rare: 2, color: '#15161a', motif: 'larik' }] },
  { name: 'Kolektor', need: 10_000, gifts: [{ slot: 'frame', id: 'pendar', name: 'Bingkai Pendar Emas', blurb: 'Cahaya berjalan mengelilingi cincin emasnya.', rare: 2 }, { slot: 'title', id: 'kolektor', name: 'Kolektor', blurb: 'Gelar untuk pemilik koleksi yang serius.', rare: 2 }],
    perks: [{ icon: 'star', name: 'Nama emas', blurb: 'Namamu berwarna emas di pertandingan, peringkat, dan profil.' }] },
  { name: 'Kurator', need: 50_000, gifts: [{ slot: 'suit', id: 'prada', name: 'Jas Prada Kawung', blurb: 'Batik kawung prada emas di atas sutra hitam.', rare: 3, color: '#121216', motif: 'kawung' }],
    perks: [{ icon: 'bolt', name: 'Sambutan emas', blurb: 'Cahaya emas dan lambang tingkatmu tampil di depan lawan saat pertandingan online dimulai.' }] },
  { name: 'Juru Pusaka', need: 150_000, gifts: [{ slot: 'board', id: 'mataram', name: 'Papan Pualam Mataram', blurb: 'Pualam berurat emas, tiap petaknya ditatah garis emas.', rare: 3 }],
    perks: [{ icon: 'star', name: 'Nama berkilau', blurb: 'Kilau cahaya berjalan di sepanjang nama emasmu.' }, { icon: 'cup', name: 'Dinding Pusaka', blurb: 'Namamu terukir di Dinding Pusaka dengan nomor urut yang tidak pernah berubah.' }] },
  { name: 'Empu Pusaka', need: 500_000, gifts: [{ slot: 'pieces', id: 'mataram', name: 'Bidak Pualam Mataram', blurb: 'Pualam putih dan hitam dengan cincin emas di kakinya.', rare: 3 }],
    perks: [{ icon: 'bolt', name: 'Sambutan agung', blurb: 'Lentera emas beterbangan di belakang namamu saat pertandingan online dimulai.' }] },
  { name: 'Mahakolektor', need: 1_000_000, gifts: [
    { slot: 'scene', id: 'lentera', name: 'Malam Seribu Lentera', blurb: 'Seribu lentera naik dari balik gapura, hanya untuk pemilik tingkat tertinggi.', rare: 3 },
    { slot: 'frame', id: 'mahkota', name: 'Bingkai Mahkota', blurb: 'Cincin emas bermahkota dengan cahaya yang berputar.', rare: 3 },
    { slot: 'title', id: 'mahakolektor', name: 'Mahakolektor', blurb: 'Gelar tertinggi untuk seorang kolektor.', rare: 3 },
  ], perks: [{ icon: 'crown', name: 'Nama bermahkota', blurb: 'Mahkota emas berdiri di depan namamu di mana pun ia tampil.' }] },
]
/** Mulai tingkat ini nama pemain terukir di Dinding Pusaka. */
export const HALL_FROM = 6
/** Semua hadiah beserta nomor tingkatnya, mulai dari 1. */
export const GIFTS = KEEPS.flatMap((k, i) => k.gifts.map((g) => ({ ...g, grade: i + 1 })))
export const giftOf = (slot: string, id: string) => GIFTS.find((g) => g.slot === slot && g.id === id)

/* ---------- Shop ---------- */
export interface CoinPack { id: string; coin: number; bonus: number; /** Rupiah. */ price: number }
/** Paket top up. `bonus` sudah di luar `coin`. */
export const COIN_PACKS: CoinPack[] = [
  { id: 'c100', coin: 100, bonus: 0, price: 15000 }, { id: 'c300', coin: 300, bonus: 15, price: 45000 }, { id: 'c500', coin: 500, bonus: 40, price: 75000 },
  { id: 'c1000', coin: 1000, bonus: 100, price: 150000 }, { id: 'c2000', coin: 2000, bonus: 260, price: 300000 }, { id: 'c5000', coin: 5000, bonus: 800, price: 750000 },
]
export interface TokenPack { id: string; coin: number; token: number }
export const TOKEN_PACKS: TokenPack[] = [{ id: 't10', coin: 10, token: 100 }, { id: 't50', coin: 50, token: 520 }, { id: 't100', coin: 100, token: 1080 }, { id: 't300', coin: 300, token: 3400 }]

/* ---------- Magic Roulette ---------- */
export interface RouletteEvent {
  id: string; name: string; blurb: string
  /** ISO; `end` kosong berarti berlaku sampai diganti. */
  start: string; end: string | null
  /** Dua belas barang, sesuai urutan di roda. */
  pool: ItemKey[]
}
/** Untuk mengadakan event baru, tambahkan di sini. Yang tampil adalah event terakhir yang sedang berlaku. */
export const EVENTS: RouletteEvent[] = [{
  id: 'gerhana', name: 'Pusaka Gerhana', blurb: 'Obsidian keraton, bara Merapi, dan langit gerhana emas.', start: '2027-01-01T00:00:00+07:00', end: null,
  pool: ['scene.gerhana', 'suit.zaitun', 'board.merapi', 'pieces.mutiara', 'pieces.obsidian', 'frame.pualam', 'frame.kawung', 'board.mutiara', 'board.obsidian', 'suit.kabut', 'pieces.merapi', 'suit.tembaga'],
}]
export const eventNow = (now = Date.now()) => EVENTS.filter((e) => Date.parse(e.start) <= now && (!e.end || now < Date.parse(e.end))).at(-1) ?? null
/** Peluang tiap kelangkaan dalam persen; jumlahnya 100. Di dalam satu kelangkaan semua barang berpeluang sama. */
export const ODDS = [58, 30, 10, 2] as const
export const SPIN_COST: Record<1 | 10, number> = { 1: 55, 10: 500 }
/** Jaminan: Epik atau lebih paling lambat putaran ke-10, Legendaris paling lambat ke-60. */
export const SURE_EPIC = 10, SURE_LEGEND = 60
/** Putaran sejak terakhir mendapat Epik ke atas dan Legendaris. */
export interface Pity { epic: number; legend: number; total: number }
export const NO_PITY: Pity = { epic: 0, legend: 0, total: 0 }
/** `rnd(n)` memberi bilangan bulat acak 0 sampai n-1. */
export function spin(ev: RouletteEvent, pity: Pity, rnd: (n: number) => number): { key: ItemKey; pity: Pity } {
  let roll = rnd(100), rare = 0
  while (rare < 3 && roll >= ODDS[rare]) roll -= ODDS[rare++]
  if (pity.legend + 1 >= SURE_LEGEND) rare = 3
  else if (pity.epic + 1 >= SURE_EPIC) rare = Math.max(rare, 2)
  const list = ev.pool.filter((k) => collectible(k)!.rare === rare)
  return { key: list[rnd(list.length)], pity: { epic: rare >= 2 ? 0 : pity.epic + 1, legend: rare === 3 ? 0 : pity.legend + 1, total: pity.total + 1 } }
}

/* ---------- Market ---------- */
/** Potongan dari penjual supaya jumlah Token One yang beredar tidak terus membengkak. */
export const MARKET_FEE = .05
export const PRICE_MIN = 10, PRICE_MAX = 1_000_000, LISTING_LIMIT = 10
export const netOf = (price: number) => price - Math.ceil(price * MARKET_FEE)

/* ---------- Misi harian ---------- */
export interface Mission { id: string; name: string; icon: string; need: number; token: number; /** Halaman tempat misi ini dikerjakan. */ go: string }
/** Hanya dihitung dari hal yang dicatat server: teka-teki harian dan pertandingan online, termasuk ranked lawan bot. */
export const MISSIONS: Mission[] = [
  { id: 'hadir', name: 'Buka ChessOne hari ini', icon: 'crown', need: 1, token: 5, go: '' },
  { id: 'teka', name: 'Jawab teka-teki harian', icon: 'puzzle', need: 1, token: 10, go: 'tekateki' },
  { id: 'main', name: 'Selesaikan 5 pertandingan online', icon: 'board', need: 5, token: 40, go: 'main' },
  { id: 'ranked', name: 'Selesaikan 3 pertandingan ranked', icon: 'bolt', need: 3, token: 30, go: 'main' },
  { id: 'menang', name: 'Menangkan 3 pertandingan online', icon: 'cup', need: 3, token: 40, go: 'main' },
  { id: 'lengkap', name: 'Selesaikan semua misi', icon: 'star', need: 5, token: 25, go: '' },
]
/** Pertandingan yang terlalu singkat tidak dihitung, kecuali berakhir skakmat. */
export const MISSION_PLIES = 10
/** Nomor hari menurut UTC; misi berganti pukul 00.00 UTC, yaitu 07.00 WIB. */
export const missionDay = (now = Date.now()) => Math.floor(now / 86400e3)
export const nextMissions = (day: number) => (day + 1) * 86400e3

/* ---------- Data yang dikirim server ---------- */
export interface Wallet { coin: number; token: number; /** Kemajuan misi hari ini. */ missions: { id: string; n: number; taken: boolean }[]; day: number; /** Apakah pemain ini sudah bisa top up. */ topup: boolean; /** Halaman bayarnya percobaan, tanpa uang asli. */ sandbox: boolean }
/** Keadaan pesanan top up. */
export interface OrderView { status: 'menunggu' | 'lunas' | 'batal'; coin: number; price: number; url: string | null; wallet: Wallet }
/** Jawaban setiap transaksi: saldo dan profil terbaru. */
export interface Deal { wallet: Wallet; profile: Profile }
export interface SpinResult extends Deal { won: ItemKey[]; pity: Pity }
export interface RouletteView { event: string | null; pity: Pity; history: { item: ItemKey; at: string }[] }
export interface Listing { id: string; item: ItemKey; price: number; seller: string; sellerId: string; mine: boolean; at: string }
export interface MarketView { list: Listing[]; mine: Listing[]; /** Harga termurah sekarang dan terakhir terjual, per barang. */ prices: Record<string, { low: number | null; last: number | null }> }
export type LedgerKind = 'topup' | 'tukar' | 'shop' | 'roulette' | 'misi' | 'beli' | 'jual'
export interface LedgerRow { coin: number; token: number; kind: LedgerKind; note: string; at: string }
