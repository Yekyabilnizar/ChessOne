/** Mengirim error di perangkat pemain ke server: pesan, lokasi di kode, dan versi game saja. Dibersihkan lagi dan dikelompokkan oleh src/server/errors.ts. */
import { Component, type ReactNode } from 'react'
import { native, serverUrl } from './env'
import { tr } from './lang'
import { ApiError } from './store'

declare const __VERSI__: string
declare global { interface Window { __galat?: { message: string; error?: unknown }[]; __lapor?: () => void } }
interface Item { message: string; stack: string; version: string }

/** Yang terjadi saat offline disimpan dulu, lalu dikirim setelah tersambung. */
const KEY = 'chessone.galat', LIMIT = 5
const waiting = (): Item[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
const keep = (l: Item[]) => { try { if (l.length) localStorage.setItem(KEY, JSON.stringify(l.slice(0, LIMIT))); else localStorage.removeItem(KEY) } catch { /* penyimpanan penuh atau diblokir */ } }

const seen = new Set<string>()
let sending = false
async function flush() {
  if (sending || !navigator.onLine) return
  sending = true
  try {
    for (let l = waiting(); l.length; l = waiting()) {
      const r = await fetch(`${serverUrl}/api/error`, { method: 'POST', keepalive: true, signal: AbortSignal.timeout(70000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: native ? 'android' : 'web', ...l[0] }) })
      if (r.status >= 500) break
      keep(waiting().slice(1))
    }
  } catch { /* dicoba lagi saat tersambung */ } finally { sending = false }
}
function collect() {
  for (const { message, error } of window.__galat?.splice(0) ?? []) {
    // Jawaban server seperti "Sesi berakhir" bukan kerusakan, dan satu masalah cukup dikirim sekali.
    if (error instanceof ApiError || seen.has(message) || seen.size >= LIMIT) continue
    seen.add(message)
    keep([...waiting(), { message: message.slice(0, 1000), stack: String((error as Error | undefined)?.stack ?? '').slice(0, 6000), version: __VERSI__ }])
  }
  void flush()
}
export function startReports() {
  if (!serverUrl) return
  window.__lapor = collect
  collect()
  addEventListener('online', () => void flush())
}

/** Menampilkan jalan keluar bila tampilannya rusak, bukan layar kosong. */
export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(e: unknown) { (window.__galat ??= []).push({ message: e instanceof Error ? `${e.name}: ${e.message}` : String(e), error: e }); window.__lapor?.() }
  render() {
    if (!this.state.broken) return this.props.children
    return <main className="broken"><h1>{tr`Ada yang rusak di layar ini`}</h1><p>{tr`Kemajuanmu aman. Muat ulang untuk melanjutkan.`}</p><button type="button" className="btn" onClick={() => location.reload()}>{tr`Muat ulang`}</button></main>
  }
}
