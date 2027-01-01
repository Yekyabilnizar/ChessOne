/** Saldo, misi, dan transaksi pemain. Server yang menghitung; di sini hanya salinan terakhirnya. */
import { useEffect, useSyncExternalStore } from 'react'
import type { Deal, Wallet } from '../shared/economy'
import { uuid } from './env'
import { useLobby } from './net'
import { attempt } from './social'
import { api, ApiError, getState, setServerProfile, useStore } from './store'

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
