/** Pembaruan aplikasi Android dari dalam aplikasi. Website memperbarui dirinya lewat fresh.ts. */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useSyncExternalStore } from 'react'
const native = Capacitor.isNativePlatform()

interface Found { installed: number; latest: number; size: number; /** Pemain sudah mengizinkan ChessOne memasang aplikasi. */ allowed: boolean }
interface UpdatePlugin {
  check(): Promise<Found>
  install(): Promise<void>
  addListener(name: 'progress', f: (e: { percent: number }) => void): Promise<PluginListenerHandle>
}
const Update = registerPlugin<UpdatePlugin>('Update')

export type Fault = 'izin' | 'batal' | 'ruang' | 'unduhan' | 'pasang' | 'periksa'
interface State { found: Found | null; step: 'diam' | 'periksa' | 'izin' | 'unduh' | 'pasang'; percent: number; fault: Fault | null; /** Versi yang ditunda pemain dan kapan. */ later: { build: number; at: number } | null; /** Versi yang kabarnya sudah dibuka di Pesan. */ read: number }
const KEY = 'chessone.versi', READ = 'chessone.versi.dibaca', DAY = 864e5, GAP = 30 * 60e3
const read = (): State['later'] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return typeof v?.build === 'number' && typeof v.at === 'number' ? v : null } catch { return null } }
const seen = () => { try { return Number(localStorage.getItem(READ)) || 0 } catch { return 0 } }
let state: State = { found: null, step: 'diam', percent: 0, fault: null, later: read(), read: seen() }
const subs = new Set<() => void>()
const set = (n: Partial<State>) => { state = { ...state, ...n }; subs.forEach((f) => f()) }
export const useUpdate = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)

export const newer = (s: Pick<State, 'found'>) => !!s.found && s.found.latest > s.found.installed
/** "Nanti" berlaku sehari, juga bila besoknya sudah ada versi yang lebih baru lagi. */
export const offer = (s: Pick<State, 'found' | 'later'>, now: number) => newer(s) && !(s.later && now - s.later.at < DAY && now >= s.later.at)

/** Kabar versi baru di Pesan dihitung sebagai satu pesan belum dibaca sampai dibuka. */
export const unreadUpdate = (s: Pick<State, 'found' | 'read'>) => (newer(s) && s.found!.latest > s.read ? 1 : 0)
export function readUpdate() {
  if (!unreadUpdate(state)) return
  const build = state.found!.latest
  try { localStorage.setItem(READ, String(build)) } catch { /* penyimpanan diblokir */ }
  set({ read: build })
}

let last = 0
export async function check(quiet = false) {
  if (!native || state.step !== 'diam') return
  last = Date.now()
  if (!quiet) set({ step: 'periksa', fault: null })
  try { const found = await Update.check(); set({ found }) } catch (e) { console.warn('Versi baru belum bisa diperiksa:', e); if (!quiet) set({ fault: 'periksa' }) }
  if (!quiet) set({ step: 'diam' })
}

export async function install() {
  if (state.step !== 'diam') return
  set({ step: state.found?.allowed ? 'unduh' : 'izin', percent: 0, fault: null })
  const on = await Update.addListener('progress', ({ percent }) => set({ step: percent < 100 ? 'unduh' : 'pasang', percent }))
  try { await Update.install() } catch (e) {
    const code = (e as { code?: string }).code
    set({ fault: code === 'izin' || code === 'batal' || code === 'ruang' || code === 'pasang' ? code : 'unduhan' })
  } finally { void on.remove(); set({ step: 'diam' }) }
}
export function postpone() {
  const later = { build: state.found?.latest ?? 0, at: Date.now() }
  try { localStorage.setItem(KEY, JSON.stringify(later)) } catch { /* penyimpanan diblokir */ }
  set({ later, fault: null })
}

/** Diperiksa saat aplikasi dibuka dan saat pemain kembali ke aplikasi, paling sering tiap setengah jam. */
export function watchUpdate() {
  if (!native) return
  const look = () => { if (document.visibilityState === 'visible' && Date.now() - last > GAP) void check(true) }
  setTimeout(look, 3000)
  document.addEventListener('visibilitychange', look)
}
