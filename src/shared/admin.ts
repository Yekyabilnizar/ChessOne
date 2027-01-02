/** Data halaman admin. Hanya dikirim ke akun yang emailnya ada di ADMIN_EMAIL. */
import type { LedgerRow } from './economy'

/** Batas satu kali perubahan saldo, supaya salah ketik tidak langsung menjadi besar. */
export const ADJUST_MAX = { coin: 20_000, token: 200_000 } as const
export const REASON_MIN = 5, REASON_MAX = 200

/** Satu halaman daftar; `more` berarti masih ada halaman berikutnya. */
export interface Page<T> { rows: T[]; more: boolean }
export interface AdminSummary {
  players: { total: number; saved: number; week: number; active: number; online: number }
  /** Rupiah dari pesanan uang asli yang lunas. Pesanan percobaan tidak dihitung. */
  income: { month: number; total: number; orders: number }
  /** Pesanan yang belum dibayar. */
  waiting: number
  /** Jumlah saldo semua pemain. */
  supply: { coin: number; token: number }
  /** Pemain yang saldonya tidak sama dengan jumlah buku kasnya. Seharusnya selalu nol. */
  broken: number
  /** Keadaan pembayaran di server ini. */
  pay: 'live' | 'sandbox' | 'tutup'
}
export const PLAYER_SORTS = ['baru', 'coin', 'token'] as const
export type PlayerSort = (typeof PLAYER_SORTS)[number]
/** `email` selalu disamarkan. */
export interface AdminPlayer { id: string; name: string; guest: boolean; email: string | null; cp: number; coin: number; token: number; at: string }
export interface AdminPlayerView extends AdminPlayer { code: string | null; xp: number; games: number; lastGame: string | null; /** Jumlah buku kas; harus sama dengan saldo. */ sum: { coin: number; token: number } }
export interface AdminLedgerRow extends LedgerRow { /** Alasan, bila perubahannya dari admin. */ reason: string | null }
export type OrderStatus = 'menunggu' | 'lunas' | 'batal'
/** `user` dan `name` kosong bila akunnya sudah dihapus. */
export interface AdminOrder { id: string; user: string | null; name: string | null; coin: number; price: number; status: OrderStatus; /** Uang asli; false untuk percobaan. */ live: boolean; at: string; paidAt: string | null }
/** saldo: saldo diubah. pesanan: pesanan diperiksa ke Midtrans dan ternyata lunas. email: alamat lengkapnya dibuka. tinjau: keputusan atas laporan atau dugaan bantuan mesin. */
export type AdminAction = 'saldo' | 'pesanan' | 'email' | 'tinjau'
export interface AdminLogRow { id: number; action: AdminAction; admin: string | null; user: string | null; name: string | null; coin: number; token: number; reason: string; at: string }
/** Satu masalah yang tercatat. `stack` berisi lokasi di kode, satu per baris. */
export interface AdminError { key: string; source: 'web' | 'android' | 'server'; message: string; stack: string; version: string; device: string; count: number; first: string; last: string }
export interface AdminBackup { name: string; at: string; rows: number; bytes: number }
/** `fresh` berarti cadangan terakhir masih baru; `on` berarti penyimpanan cadangannya sudah tersambung. */
export interface AdminHealth { errors: AdminError[]; backups: AdminBackup[]; fresh: boolean; on: boolean }
