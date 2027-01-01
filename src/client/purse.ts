/** Saldo, misi, dan transaksi pemain. Server yang menghitung; di sini hanya salinan terakhirnya. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Deal, OrderView, Wallet } from '../shared/economy'
import { native, uuid } from './env'
import { locale, tr } from './lang'
import { useLobby } from './net'
import { attempt } from './social'
import { api, ApiError, getState, setServerProfile, toast, useStore } from './store'

let wallet: Wallet | null = null
const subs = new Set<() => void>()
const put = (w: Wallet | null) => { wallet = w; subs.forEach((f) => f()) }
export const useWallet = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => wallet)
export const loadWallet = () => api<Wallet>('GET', '/api/wallet').then((w) => { if (getState().token) put(w) }, () => {})
/** Misi yang hadiahnya belum diambil. */
export const ripe = (w: Wallet | null, need: (id: string) => number) => w?.missions.filter((m) => !m.taken && m.n >= need(m.id)).length ?? 0

/** Dipasang sekali di App: memuat ulang saat akun, hasil pertandingan, teka-teki, atau Market berubah. */
export function useWalletSync() {
  const { token, net, base } = useStore(), { wallets } = useLobby()
  useEffect(() => { put(null) }, [token])
  useEffect(() => { if (token && net === 'online') void loadWallet() }, [token, net, wallets, base?.history[0]?.id, base?.puzzle?.last])
}

/** Menjalankan transaksi. Bila jawabannya hilang di jalan, dikirim sekali lagi dengan tanda yang sama, jadi tidak pernah dibayar dua kali. */
export function trade<T extends Deal = Deal>(path: string, body: object = {}): Promise<T | null> {
  const once = { ...body, ref: uuid() }, go = () => api<T>('POST', `/api/${path}`, once)
  return attempt(async () => {
    const d = await go().catch((e) => { if (e instanceof ApiError && e.status !== 502 && e.status !== 504) throw e; return go() })
    put(d.wallet); setServerProfile(d.profile)
    return d
  })
}

/* ---------- Top up ---------- */
const ORDER = 'chessone.pesanan'
const pending = () => { try { return localStorage.getItem(ORDER) } catch { return null } }
const remember = (id: string | null) => { try { if (id) localStorage.setItem(ORDER, id); else localStorage.removeItem(ORDER) } catch { /* penyimpanan diblokir */ } }
/** Halaman bayar dibuka di tab yang sama, atau di browser dalam aplikasi Android. */
export const openPay = async (url: string) => { if (native) await (await import('@capacitor/browser')).Browser.open({ url }); else location.href = url }

/** Top up. Penguji di server tanpa Midtrans langsung mendapat coin; selain itu halaman bayarnya dibuka. */
export const topup = (pack: string): Promise<'masuk' | 'bayar' | null> => attempt(async () => {
  const d = await api<Deal | { order: string; url: string }>('POST', '/api/shop/topup', { pack, app: native })
  if ('wallet' in d) { put(d.wallet); setServerProfile(d.profile); return 'masuk' }
  remember(d.order); await openPay(d.url)
  return 'bayar'
})

/** Pesanan yang belum dibayar. Diperiksa saat Shop dibuka, saat pemain kembali dari halaman bayar, dan saat server memberi kabar. */
export function useOrder() {
  const { token, net } = useStore(), { wallets } = useLobby(), [order, setOrder] = useState<OrderView | null>(null)
  useEffect(() => {
    let gone = false, busy = false
    const check = async () => {
      const id = pending()
      if (!id || busy || !token || net !== 'online' || document.hidden) return
      busy = true
      try {
        const o = await api<OrderView>('POST', '/api/shop/check', { order: id })
        if (gone) return
        put(o.wallet)
        if (o.status === 'menunggu') setOrder(o)
        else { remember(null); setOrder(null); toast(o.status === 'lunas' ? tr`Pembayaran diterima. ${o.coin.toLocaleString(locale)} Coin One masuk ke saldomu.` : tr`Pembayaran dibatalkan atau waktunya habis.`) }
      } catch (e) { if (e instanceof ApiError && e.status === 404) { remember(null); if (!gone) setOrder(null) } } finally { busy = false }
    }
    void check()
    const t = setInterval(check, 10000)
    addEventListener('visibilitychange', check); addEventListener('focus', check); addEventListener('pageshow', check)
    return () => { gone = true; clearInterval(t); removeEventListener('visibilitychange', check); removeEventListener('focus', check); removeEventListener('pageshow', check) }
  }, [token, net, wallets])
  return { order, forget: () => { remember(null); setOrder(null) } }
}
