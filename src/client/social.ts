import { tr } from './lang'
/** Daftar teman, dipakai bersama oleh menu, beranda, dan halaman Komunitas. */
import { useEffect, useSyncExternalStore } from 'react'
import type { CupRow, Friends } from '../shared/protocol'
import { useLobby } from './net'
import { api, getState, toast, useStore } from './store'

let data: Friends | null = null, cups: CupRow[] | null = null
const subs = new Set<() => void>()
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const tell = () => subs.forEach((s) => s())
const put = (f: Friends | null) => { data = f; tell() }
export const useFriends = () => useSyncExternalStore(watch, () => data)
export const useCups = () => useSyncExternalStore(watch, () => cups)
export const loadCups = () => api<CupRow[]>('GET', '/api/cups').then((c) => { cups = c; tell() }, () => {})
const load = () => api<Friends>('GET', '/api/friends').then(put, () => {})

/** Dipasang sekali di App: memuat ulang saat ada kabar dari server, dan berkala untuk status online. */
export function useFriendSync() {
  const { token, net } = useStore(), { social, cups: news } = useLobby()
  useEffect(() => {
    if (!token) { cups = null; return put(null) }
    if (net !== 'online') return
    void load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 30000)
    return () => clearInterval(t)
  }, [token, net, social])
  useEffect(() => { if (token && net === 'online') void loadCups() }, [token, net, news])
}
/** Menjalankan satu permintaan dan menampilkan alasannya bila gagal. */
export async function attempt<T>(job: () => Promise<T>): Promise<T | null> {
  try { return await job() } catch (e) { toast(e instanceof Error && e.name === 'Error' ? e.message : tr`Tidak bisa menghubungi server.`); return null }
}
const change = (path: string, body: object) => attempt(() => api<Friends>('POST', path, body)).then((f) => { if (f && getState().token) put(f); return !!f })
export const addFriend = (who: { code: string } | { id: string }) => change('/api/friends', who)
export const removeFriend = (id: string) => change('/api/friends/remove', { id })
