import { mascotOf } from '../shared/progress'
import { heard, ROUTINE, slug, VOICED } from './lines'
import { audio, duck } from './sound'
import { getState } from './store'

// Rekaman dibuat oleh scripts/suara.py: satu berkas per kalimat untuk tiap maskot.
const FILES = import.meta.glob<string>('./suara/*.mp3', { query: '?url', import: 'default', eager: true })
const LOBBY = new Set(Object.keys(VOICED).slice(0, 10))
/** Kalimat yang muncul bersamaan dengan gong; menunggu sebentar supaya terdengar jelas. */
const LATE: Record<string, number> = { 'Selamat bertanding. Kuasai pusat papan sejak awal.': 1.3, 'Putih jalan lebih dulu. Selamat bertanding.': 1.3, 'Permainan yang bagus. Kamu pantas menang.': 0.9, 'Kali ini aku unggul. Tinjau langkahmu, lalu coba lagi.': 0.9, 'Kemenangan yang bagus.': 0.9, 'Tinjau langkahmu, lalu coba lagi.': 0.9 }

let now: { src: AudioBufferSourceNode; gain: GainNode; ends: number } | null = null
let ticket = 0, routineAt = -1e9
const last = new Map<string, number>()
const bufs = new Map<string, AudioBuffer>()

/** Menghentikan ucapan yang sedang terdengar. */
export function hush() {
  ticket++
  if (!now) return
  const { src, gain } = now, t = audio().currentTime
  gain.gain.setTargetAtTime(0, t, 0.03); src.stop(t + 0.15); now = null
}
/** Pemain mengetuk maskot: kalimat yang baru saja diucapkan boleh diulang. */
export const again = () => last.clear()

/** Mengucapkan kalimat yang tampil di layar. Mengembalikan false bila kalimatnya tidak akan dibacakan. */
export function speak(text: string, onStart: (secs: number) => void): boolean {
  const key = heard.get(text)?.key, s = getState()
  if (!key || !s.sound || !s.voice || document.hidden || navigator.userActivation?.hasBeenActive === false) return false
  const file = FILES[`./suara/${mascotOf(s.profile).id}.${slug(key)}.mp3`], t = performance.now() / 1000, routine = ROUTINE.has(key)
  if (!file) return false
  // Kalimat rutin muncul hampir tiap langkah, jadi dibacakan sesekali saja dan tidak memotong ucapan lain.
  if (t - (last.get(key) ?? -1e9) < (LOBBY.has(key) ? 180 : routine ? 75 : 4)) return false
  if (routine && (t - routineAt < 14 || (now && now.ends > audio().currentTime))) return false
  last.set(key, t); if (routine) routineAt = t
  hush()
  const mine = ticket, begin = t + (LATE[key] ?? 0)
  void (async () => {
    let buf = bufs.get(file)
    if (!buf) { const r = await fetch(file); if (!r.ok) throw new Error(String(r.status)); buf = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await r.arrayBuffer()); bufs.set(file, buf) }
    const wait = Math.max(0, begin - performance.now() / 1000)
    if (wait) await new Promise((ok) => setTimeout(ok, wait * 1000))
    // Sudah ada kalimat baru, atau koneksinya terlalu lambat sehingga kalimat ini basi.
    if (mine !== ticket || performance.now() / 1000 - begin > 3) return
    const ctx = audio(), src = ctx.createBufferSource(), gain = ctx.createGain()
    src.buffer = buf; gain.gain.value = 0.95; src.connect(gain).connect(ctx.destination); src.start()
    now = { src, gain, ends: ctx.currentTime + buf.duration }
    duck(0, buf.duration); onStart(buf.duration)
  })().catch(() => { /* tanpa rekaman, teksnya tetap tampil */ })
  return true
}
