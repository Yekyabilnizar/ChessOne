import { fromServer, tr } from './lang'
import { useSyncExternalStore } from 'react'
import { applyLesson, learned } from '../shared/lessons'
import { applyGame, applyPuzzle, newProfile, type Gain, type GameRecord, type Gear, type Profile } from '../shared/progress'
import { native, serverUrl, uuid } from './env'

interface Saved {
  token: string | null
  /** Profil terakhir yang dikenal server, atau profil lokal bila belum pernah online. */
  base: Profile | null
  /** Pertandingan offline yang belum terkirim ke server. */
  pending: GameRecord[]
  patch: { name?: string } & { [K in Gear]?: string }
  /** Teka-teki harian yang sudah dijawab tetapi belum terkirim. */
  puzzles: { day: number; moves: string[] }[]
  /** Pelajaran yang sudah selesai tetapi belum terkirim, dengan jawabannya. */
  lessons: { id: string; answers: string[][] }[]
  /** Pertandingan terakhir di perangkat ini, supaya bisa diputar ulang tanpa internet. */
  recent: GameRecord[]
  sound: boolean
  music: boolean
  /** Suara ucapan maskot. */
  voice: boolean
  /** Gaya bidak di perangkat ini. */
  pieces: 'hd' | '2d'
}
export interface State extends Saved {
  profile: Profile | null
  net: 'connecting' | 'online' | 'offline'
  google: boolean
  /** Login dengan kode lewat email tersedia di server. */
  email: boolean
  toast: string | null
}

const KEY = 'chessone.v1'
const load = (): Saved => {
  const fresh: Saved = { token: null, base: null, pending: [], patch: {}, puzzles: [], lessons: [], recent: [], sound: true, music: true, voice: true, pieces: 'hd' }
  // Pemain lama yang sudah mematikan suara tidak tiba-tiba mendapat musik.
  try { const old = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { ...fresh, music: old.sound ?? true, voice: old.sound ?? true, ...old } } catch { return fresh }
}
const derive = (s: Saved): Profile | null => {
  if (!s.base) return null
  const p = s.pending.reduce((acc, g) => applyGame(acc, g).profile, s.lessons.reduce((acc, l) => applyLesson(acc, l.id), s.puzzles.reduce((acc, q) => applyPuzzle(acc, q.day), s.base)))
  return { ...p, ...s.patch }
}

const saved = load()
let state: State = { ...saved, profile: derive(saved), net: serverUrl ? 'connecting' : 'offline', google: false, email: false, toast: null }
const subs = new Set<() => void>()
export const getState = () => state
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getState)

function set(next: Partial<State>) {
  state = { ...state, ...next }
  if ('base' in next || 'pending' in next || 'patch' in next || 'puzzles' in next || 'lessons' in next) state.profile = derive(state)
  const { token, base, pending, patch, puzzles, lessons, recent, sound, music, voice, pieces } = state
  try { localStorage.setItem(KEY, JSON.stringify({ token, base, pending, patch, puzzles, lessons, recent, sound, music, voice, pieces })) } catch { /* penyimpanan penuh atau diblokir */ }
  subs.forEach((f) => f())
}

let toastTimer = 0
export function toast(text: string) {
  clearTimeout(toastTimer)
  set({ toast: text })
  toastTimer = window.setTimeout(() => set({ toast: null }), 3800)
}
export const setPieces = (pieces: Saved['pieces']) => set({ pieces })
export const toggleVoice = () => set({ voice: !state.voice })
export const toggleMusic = () => set({ music: !state.music })
export const toggleSound = () => set({ sound: !state.sound })

/* ---------- API ---------- */
export class ApiError extends Error { constructor(readonly status: number, message: string) { super(fromServer(message)) } }
export async function api<T>(method: string, path: string, body?: unknown, timeout = 20000): Promise<T> {
  const r = await fetch(serverUrl + path, {
    method, signal: AbortSignal.timeout(timeout),
    headers: { ...(state.token && { authorization: `Bearer ${state.token}` }), ...(body !== undefined && { 'content-type': 'application/json' }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw new ApiError(r.status, data?.error ?? tr`Server tidak merespons`)
  return data
}

let probing: Promise<void> | null = null
/** Memeriksa server. Batas waktunya panjang karena hosting gratis bisa butuh semenit untuk bangun. */
export function probe(): Promise<void> {
  if (!serverUrl) return Promise.resolve()
  return (probing ??= (async () => {
    try {
      const c = await api<{ google: boolean; email?: boolean }>('GET', '/api/config', undefined, 70000)
      set({ net: 'online', google: c.google, email: !!c.email })
      await sync()
    } catch { set({ net: 'offline' }) } finally { probing = null }
  })())
}

let syncing: Promise<void> | null = null
export function sync(): Promise<void> {
  if (state.net !== 'online' || !state.base) return Promise.resolve()
  return (syncing ??= (async () => {
    try {
      if (!state.token) {
        // Tamu yang mulai saat offline baru didaftarkan ke server sekarang.
        const r = await api<{ token: string; profile: Profile }>('POST', '/api/auth/guest', { name: state.patch.name ?? state.base!.name })
        set({ token: r.token, base: r.profile })
      }
      while (state.pending.length) {
        const batch = state.pending.slice(0, 20), sent = new Set(batch.map((g) => g.id))
        const base = await api<Profile>('POST', '/api/games', { games: batch })
        set({ base, pending: state.pending.filter((g) => !sent.has(g.id)) })
      }
      while (state.puzzles.length) {
        const q = state.puzzles[0]
        let base: Profile | undefined
        try { base = await api<Profile>('POST', '/api/puzzle', q) } catch (e) { if (!(e instanceof ApiError) || e.status !== 400) throw e }
        set({ ...(base && { base }), puzzles: state.puzzles.filter((x) => x !== q) })
      }
      while (state.lessons.length) {
        const l = state.lessons[0]
        let base: Profile | undefined
        try { base = await api<Profile>('POST', '/api/lesson', l) } catch (e) { if (!(e instanceof ApiError) || e.status !== 400) throw e }
        set({ ...(base && { base }), lessons: state.lessons.filter((x) => x !== l) })
      }
      if (Object.keys(state.patch).length) {
        const patch = state.patch
        try { set({ base: await api<Profile>('PATCH', '/api/me', patch) }) } catch (e) { if (!(e instanceof ApiError) || e.status >= 500 || e.status === 401) throw e }
        if (state.patch === patch) set({ patch: {} })
      } else set({ base: await api<Profile>('GET', '/api/me') })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { signOutLocal(); toast(tr`Sesi berakhir. Silakan masuk lagi.`) }
      else if (!(e instanceof ApiError)) set({ net: 'offline' })
    } finally { syncing = null }
  })())
}

/* ---------- Akun ---------- */
export async function loginGuest(name: string) {
  set({ base: newProfile(uuid(), name), token: null, pending: [], patch: {}, puzzles: [], lessons: [], recent: [] })
  await sync()
}
const b64 = (a: Uint8Array) => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export async function loginGoogle() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  localStorage.setItem('chessone.verifier', verifier)
  const url = `${serverUrl}/auth/google/start?challenge=${challenge}`
  if (native) { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url: `${url}&app=1` }) }
  else location.href = url
}
export async function finishGoogle(code: string) {
  const verifier = localStorage.getItem('chessone.verifier')
  localStorage.removeItem('chessone.verifier')
  if (!verifier || code === 'gagal') return toast(tr`Login Google dibatalkan atau gagal. Coba lagi.`)
  try {
    const r = await api<{ token: string; profile: Profile }>('POST', '/api/auth/exchange', { code, verifier }, 70000)
    set({ token: r.token, base: r.profile, patch: {}, net: 'online' })
    await sync()
    toast(tr`Selamat datang, ${r.profile.name}!`)
  } catch (e) { toast(e instanceof ApiError ? e.message : tr`Tidak bisa menghubungi server.`) }
}
export interface Session { token: string; profile: Profile; fresh?: boolean }
export const sendCode = (email: string) => api('POST', '/api/auth/email', { email }, 70000)
export const verifyCode = (email: string, code: string) => api<Session>('POST', '/api/auth/email/verify', { email, code }, 70000)
/** Memakai akun yang baru dibuktikan di perangkat ini. */
export function enter(r: Session, name?: string) { set({ token: r.token, base: r.profile, patch: name ? { name } : {}, net: 'online' }); void sync() }
function signOutLocal() { set({ token: null, base: null, pending: [], patch: {}, puzzles: [], lessons: [], recent: [] }) }
export function logout() { if (state.token) void api('POST', '/api/auth/logout').catch(() => {}); signOutLocal() }
/** Menghapus akun di server, lalu semua jejaknya di perangkat ini kecuali pilihan bahasa dan notifikasi. */
export async function eraseAccount() {
  // Jawaban sinkronisasi yang terlambat tidak boleh menghidupkan lagi profil yang baru dihapus.
  await syncing
  if (state.token) await api('POST', '/api/me/delete', { id: state.base!.id, confirm: 'HAPUS' }, 70000)
  signOutLocal()
  for (const box of [localStorage, sessionStorage]) for (const k of Object.keys(box)) if (k.startsWith('chessone.') && ![KEY, 'chessone.bahasa', 'chessone.notif'].includes(k)) box.removeItem(k)
}

export function update(patch: Saved['patch']) { set({ patch: { ...state.patch, ...patch } }); void sync() }

/* ---------- Hasil pertandingan ---------- */
const PENDING_LIMIT = 150
/** Set bidak yang sedang dipakai. */
export const setOf = (p: Profile) => p.pieces || p.board
export function solveDaily(day: number, moves: string[]) {
  if ((state.profile?.puzzle?.last ?? 0) >= day) return
  if (serverUrl) set({ puzzles: [...state.puzzles, { day, moves }] })
  else set({ base: applyPuzzle(state.base!, day) })
  void sync()
}
/** Mencatat pelajaran yang selesai. XP-nya hanya diberikan sekali. */
export function finishLesson(id: string, answers: string[][]) {
  if (!state.profile || learned(state.profile, id)) return
  if (serverUrl) set({ lessons: [...state.lessons, { id, answers }] })
  else set({ base: applyLesson(state.base!, id) })
  void sync()
}
export const remember = (g: GameRecord) => set({ recent: [g, ...state.recent.filter((x) => x.id !== g.id)].slice(0, 15) })

export function recordOffline(g: GameRecord): Gain {
  remember(g)
  const { gain } = applyGame(state.profile!, g)
  if (!gain.void) {
    let { base, pending } = state
    pending = [...pending, g]
    if (!serverUrl) while (pending.length > PENDING_LIMIT) base = applyGame(base!, pending.shift()!).profile
    set({ base, pending })
    void sync()
  }
  return gain
}
export const setServerProfile = (base: Profile) => set({ base })

export function startStore() {
  void probe()
  addEventListener('online', () => void probe())
  addEventListener('offline', () => { if (serverUrl) set({ net: 'offline' }) })
  setInterval(() => { if (state.net === 'offline' && document.visibilityState === 'visible') void probe() }, 30000)
}
