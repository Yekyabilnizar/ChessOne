import lobi from './musik/lobi.mp3'
import tanding from './musik/tanding.mp3'
import { audio, musicBus } from './sound'
import { getState } from './store'

// Lewat Web Audio, bukan <audio>, supaya putarannya mulus dan HP tidak menampilkan notifikasi pemutar musik.
const TRACKS = { lobi: { url: lobi, vol: 0.75 }, tanding: { url: tanding, vol: 0.5 } }
// Kedua berkas adalah gending yang sama (96 ketuk, 52 per menit) dengan lapisan berbeda, dan sedikit lebih panjang dari satu
// putaran supaya sambungannya tidak terdengar.
const LOOP = (96 * 60) / 52, EDGE = 0.5
type Track = keyof typeof TRACKS
interface Playing { track: Track; buf: AudioBuffer; src: AudioBufferSourceNode; gain: GainNode; from: number }

let scene: Track = 'lobi'
let touched = false // peramban baru mengizinkan suara setelah sentuhan pertama
let now: Playing | null = null
let rest: { track: Track; buf: AudioBuffer; at: number } | null = null // posisi saat musik dijeda
let loading: Track | null = null
let retryAt = 0
let warmed = false // lagu satunya sudah diunduh, jadi perpindahannya segera

async function load(track: Track): Promise<AudioBuffer> {
  const res = await fetch(TRACKS[track].url)
  if (!res.ok) throw new Error(String(res.status))
  // Dibuka pada 32 kHz: cukup untuk piano dan cello, memorinya sepertiga lebih hemat.
  return new OfflineAudioContext(2, 1, 32000).decodeAudioData(await res.arrayBuffer())
}
const place = (p: Playing, t: number) => (((t - p.from) % LOOP) + LOOP) % LOOP
function stop(ctx: AudioContext, secs: number, keep: boolean) {
  if (!now) return
  const { src, gain, track, buf } = now, t = ctx.currentTime
  rest = keep ? { track, buf, at: place(now, t) } : null
  gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + secs)
  src.stop(t + secs + 0.05)
  now = null
}
function start(ctx: AudioContext, track: Track, buf: AudioBuffer, at: number) {
  const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime
  src.buffer = buf; src.loop = true; src.loopStart = EDGE; src.loopEnd = EDGE + LOOP
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(TRACKS[track].vol, t + 1.8)
  src.connect(gain).connect(musicBus())
  src.start(t, EDGE + at)
  now = { track, buf, src, gain, from: t - at }; rest = null
}
/** Menyamakan musik dengan keadaan sekarang: halaman, tombol musik, dan apakah aplikasi sedang dilihat. */
async function sync() {
  const want = getState().music && touched && !document.hidden ? scene : null
  try {
    if (!want) { if (now) stop(audio(), 0.4, true); return }
    const ctx = audio()
    if (now?.track === want) return
    if (rest?.track === want) return start(ctx, want, rest.buf, rest.at)
    if (loading || Date.now() < retryAt) return
    loading = want
    const buf = await load(want).finally(() => { loading = null })
    // Selama memuat, pemain bisa saja sudah pindah halaman atau mematikan musik.
    if (getState().music && !document.hidden && scene === want) {
      // Lagu berpindah di ketukan yang sama: hanya lapisannya yang berganti.
      const t = ctx.currentTime, at = now ? place(now, t) : rest?.at ?? 0
      stop(ctx, 2.2, false); start(ctx, want, buf, at)
      if (!warmed) { warmed = true; void fetch(TRACKS[want === 'lobi' ? 'tanding' : 'lobi'].url).then((r) => r.arrayBuffer()).catch(() => {}) }
    }
    else void sync()
  } catch { retryAt = Date.now() + 15000 /* tidak ada audio atau internet; dicoba lagi pada sentuhan berikutnya */ }
}

export function playScene(next: Track) { scene = next; void sync() }
export const syncMusic = () => void sync()
export function initMusic() {
  const touch = () => { touched = true; void sync() }
  addEventListener('pointerup', touch); addEventListener('keydown', touch); document.addEventListener('visibilitychange', syncMusic)
  return () => { removeEventListener('pointerup', touch); removeEventListener('keydown', touch); document.removeEventListener('visibilitychange', syncMusic) }
}
