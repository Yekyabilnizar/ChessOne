import type { Kind, Match } from './selingan'
import type { CupRules, CupState, Standing } from './tourney'
import type { Card, Color, EndReason, Gain, HistoryEntry, Mode, Profile } from './progress'

export interface Seat { name: string; level: number; cp: number; bot: boolean; frame?: string; title?: string; /** Keistimewaan koleksi, 0 sampai 8. */ honor?: number; /** Efek gerak yang dipakai; lawan ikut melihatnya. */ fx?: string }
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
  /** Jam berhenti karena server baru dimulai ulang dan pemain yang mendapat giliran belum kembali. */
  paused?: boolean
  over: { winner: Color | null; reason: EndReason } | null
  rematch: { possible: boolean; offeredBy: Color | null }
  /** Turnamen tempat pertandingan ini dimainkan. */
  cup: { id: string; name: string } | null
}
export const EMOTES = ['Selamat bertanding', 'Langkah bagus', 'Menarik', 'Hampir saja', 'Terima kasih', 'Main lagi?'] as const
export const CLASSIC_MINUTES = [3, 10, 30] as const
export const RANKED_MINUTES = 30

/** Meja Ludo atau Ular Tangga. Kursi yang ditinggal atau kosong dijalankan komputer. */
export interface TableSeat extends Seat { away: boolean; again: boolean; /** Dua kali membiarkan waktunya habis, jadi komputer yang menjalankan. */ idle: boolean }
export interface TableView {
  code: string; kind: Kind; size: number; pawns: number
  /** Meja pencarian: siapa pun boleh duduk. */
  open: boolean
  you: number; seats: TableSeat[]
  /** null selama menunggu pemain. */
  match: Match | null
  /** Berganti setiap permainan baru di meja yang sama. */
  round: number
  /** Sisa waktu giliran pemain (ms) saat pesan dikirim. */
  left: number | null
}
export interface Seek { id: string; mode: Mode; minutes: number; name: string; level: number }

/** Jenis notifikasi yang bisa dinyalakan dan dimatikan sendiri-sendiri. */
export const NOTIFS = ['challenge', 'chat', 'cup', 'daily'] as const
export type Notif = (typeof NOTIFS)[number]
/** Perangkat penerima notifikasi: browser (alamat layanan push) atau aplikasi Android (token Firebase). */
export interface DeviceForm { kind: 'web' | 'fcm'; address: string; keys: { p256dh: string; auth: string } | null; lang: 'id' | 'en'; prefs: Record<Notif, boolean> }

export type ClientMsg =
  | { t: 'auth'; token: string }
  /** `minutes` 0 berarti waktu berapa pun. */
  | { t: 'queue'; mode: Mode; minutes?: number }
  | { t: 'cancel' }
  /** Mengukur kecepatan sambungan dan memastikan sambungannya masih hidup. */
  | { t: 'ping' }
  | { t: 'botfill' }
  | { t: 'room'; minutes: number }
  | { t: 'join'; code: string }
  | { t: 'move'; id: string; uci: string }
  | { t: 'resign' } | { t: 'draw' } | { t: 'nodraw' } | { t: 'rematch' } | { t: 'leave' }
  | { t: 'emote'; n: number }
  /** Menantang teman atau anggota klub yang sedang online, atau yang menyalakan notifikasi tantangan. */
  | { t: 'challenge'; to: string; minutes: number }
  | { t: 'answer'; from: string; ok: boolean }
  /** Ludo dan Ular Tangga: mencari meja terbuka, atau membuka meja sendiri dengan kode. */
  | { t: 'table'; kind: Kind; size: number; pawns: number; open: boolean }
  | { t: 'sit'; code: string }
  /** Kursi kosong diisi komputer dan permainan dimulai. */
  | { t: 'fill' }
  | { t: 'roll'; n: number } | { t: 'step'; n: number; piece: number }
  /** Kembali bermain setelah digantikan komputer karena lama diam. */
  | { t: 'here' }
  | { t: 'again' } | { t: 'stand' }

export type ServerMsg =
  /** `game` adalah pertandingan catur yang masih berjalan untuk pemain ini, atau null. */
  | { t: 'ready'; online: number; game: string | null }
  | { t: 'queued'; mode: Mode; botAfterMs: number }
  /** Jumlah pemain online dan siapa saja yang sedang mencari lawan. */
  | { t: 'seeks'; online: number; list: Seek[] }
  | { t: 'idle' }
  | { t: 'pong' }
  | { t: 'room'; code: string; minutes: number }
  /** Kodenya benar, tetapi pembuat room sedang terputus. Papan terbuka begitu dia kembali. */
  | { t: 'waiting'; name: string; minutes: number }
  | { t: 'game'; game: GameView }
  | { t: 'result'; id: string; profile: Profile; gain: Gain }
  | { t: 'emote'; n: number }
  | { t: 'challenging'; name: string; minutes: number; /** Dia tidak sedang membuka game; notifikasi sudah dikirim ke HP-nya. */ away?: boolean }
  | { t: 'challenged'; from: string; seat: Seat; minutes: number }
  | { t: 'withdrawn'; from: string }
  /** Ada perubahan pertemanan; aplikasi memuat ulang daftarnya. */
  | { t: 'social'; text?: string }
  /** Turnamen yang kamu ikuti berubah. */
  | { t: 'cup'; id: string; text?: string }
  /** Saldo berubah karena pemain lain, misalnya barangmu laku. */
  | { t: 'wallet'; text?: string }
  /** Pesan baru dari pemain lain. */
  | { t: 'chat'; from: string; name: string; text: string }
  | { t: 'table'; table: TableView | null }
  | { t: 'error'; text: string }

/* ---------- Komunitas ---------- */
export type Status = 'online' | 'playing' | 'offline'
export type Relation = 'self' | 'friend' | 'sent' | 'incoming' | 'none'
export interface Friend extends Card { status: Status; /** Bisa ditantang lewat notifikasi walau tidak online. */ reach?: boolean }
export interface Friends { code: string; friends: Friend[]; incoming: Card[]; outgoing: Card[] }
export interface ClubRow { id: string; name: string; blurb: string; crest: string; members: number; cp: number; week: number }
export interface Club extends ClubRow { owner: string; roster: (Friend & { week: number })[] }
export interface Clubs { mine: string | null; top: ClubRow[] }
export interface PlayerView {
  card: Card; stats: Profile['stats']; achievements: string[]; bestStreak: number; cpPeak: number; createdAt: string
  history: HistoryEntry[]; status: Status; /** Bisa ditantang lewat notifikasi walau tidak online. */ reach: boolean; relation: Relation; club: { id: string; name: string; crest: string } | null
  /** Boleh saling berkirim pesan: berteman atau satu klub, dan tidak ada yang memblokir. */
  chat: boolean
  /** Ukiran tertingginya di Dinding Pusaka. */
  hall: { grade: number; no: number } | null
}
/** Satu nama di Dinding Pusaka. */
export interface Engraving extends Card { engraved: number; no: number; at: string }
export interface Ranks { top: (Card & { me: boolean; points: number })[]; rank: number | null }
/** Peringkat akhir musim terakhir yang sudah selesai. */
export interface Champions { no: number; top: (Card & { place: number; final: number })[] }
export interface SharedGame { id: string; mode: Mode; white: string; black: string; winner: Color | null; reason: EndReason; moves: string[]; at: string; you: Color }
export const CLUB_LIMIT = 50
/** Lambang klub: bidak dari salah satu set. */
export const CRESTS = ['jati-wn', 'banda-bk', 'parang-wr', 'candi-wq', 'bromo-bn', 'bima-wb', 'majapahit-wk', 'pandan-wp'] as const

/* ---------- Pesan ---------- */
export const CHAT_MAX = 500
/** Alamat percakapan dengan ChessOne, tempat kabar sistem muncul. */
export const SYSTEM = 'chessone'
export interface ChatLine { id: number; mine: boolean; text: string; at: string }
export interface ChatRow { card: Card & { status?: Status }; last: ChatLine; unread: number }
export type NewsText = Record<'id' | 'en', string>
/** Kabar sistem. Pembaruan punya judul dan dua bahasa; kabar pribadi hanya kalimat server berbahasa Indonesia. */
export interface Notice { id: string; title: NewsText | null; body: string | NewsText; url: string | null; at: string }
export interface Inbox { chats: ChatRow[]; notices: Notice[]; unread: number; blocked: Card[] }
export interface ChatView { card: Card & { status: Status }; lines: ChatLine[]; more: boolean; /** Boleh mengirim pesan. */ open: boolean; /** Kamu memblokir pemain ini. */ blocked: boolean }

/* ---------- Turnamen ---------- */
export interface CupRow { id: string; name: string; format: CupRules['format']; minutes: number; size: number; access: CupRules['access']; status: CupState['status']; joined: number; startAt: string | null; host: string; mine: boolean; /** Ada pertandingan yang menunggumu. */ turn: boolean; champion: string | null }
export interface CupView extends CupState {
  id: string; owner: string; club: { id: string; name: string } | null
  /** Hanya dikirim ke panitia dan peserta. */
  code: string | null
  cards: Record<string, Friend>; table: Standing[]; at: string
}
