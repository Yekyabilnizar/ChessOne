/** Isi menu Pesan, dipakai bersama oleh lobi, menu Komunitas, dan halamannya. */
import { useEffect, useSyncExternalStore } from 'react'
import { SYSTEM, type Inbox } from '../shared/protocol'
import { useLobby } from './net'
import { api, useStore } from './store'

let data: Inbox | null = null
const subs = new Set<() => void>()
const put = (v: Inbox | null) => { data = v; subs.forEach((f) => f()) }
export const useInbox = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => data)
/** Jawaban yang datang terlambat tidak boleh menimpa yang lebih baru. */
let asked = 0
export const loadInbox = () => { const n = ++asked; return api<Inbox>('GET', '/api/inbox').then((v) => { if (n === asked) put(v) }, () => {}) }
export const unread = (v: Inbox | null) => (v ? v.unread + v.chats.reduce((n, c) => n + c.unread, 0) : 0)

/** Menandai sudah dibaca; angkanya langsung berkurang tanpa menunggu server. */
export function markSeen(id: string, upTo = 0) {
  if (data) put(id === SYSTEM ? { ...data, unread: 0 } : { ...data, chats: data.chats.map((c) => (c.card.id === id ? { ...c, unread: 0 } : c)) })
  asked++
  void api('POST', '/api/chat/seen', { id, upTo }).then(loadInbox, () => {})
}

/** Dipasang sekali di App. Kabar sistem ikut dimuat ulang saat saldo, teman, atau turnamen berubah. */
export function useInboxSync() {
  const { token, net } = useStore(), { chats, social, cups, wallets, epoch } = useLobby()
  useEffect(() => { asked++; put(null) }, [token])
  useEffect(() => { if (token && net === 'online') void loadInbox() }, [token, net, chats, social, cups, wallets, epoch])
}
