import { getState } from './store'

let ctx: AudioContext | null = null
/** Satu konteks suara untuk efek dan musik. */
export function audio() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
function tone(freq: number, at: number, len: number, type: OscillatorType, vol: number, to = freq) {
  const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(ctx!.destination)
  o.start(t); o.stop(t + len)
}
/** Derak pendek dari derau tersaring: gesekan dan ketukan kayu. */
function knock(freq: number, at: number, len: number, vol: number) {
  const n = Math.ceil(ctx!.sampleRate * len), buf = ctx!.createBuffer(1, n, ctx!.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3
  const src = ctx!.createBufferSource(), band = ctx!.createBiquadFilter(), g = ctx!.createGain()
  src.buffer = buf; band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = 1.1; g.gain.value = vol
  src.connect(band).connect(g).connect(ctx!.destination)
  src.start(ctx!.currentTime + at)
}
// Nada-nada akhir memakai tangga nada pelog, seperti gamelan kecil.
const SOUNDS: Record<'move' | 'capture' | 'check' | 'promote' | 'start' | 'win' | 'lose' | 'tap', (at: number) => void> = {
  move: (t) => { knock(1500, t, 0.05, 0.9); tone(230, t, 0.1, 'sine', 0.5, 120) },
  capture: (t) => { knock(900, t, 0.11, 1.2); tone(190, t, 0.14, 'sine', 0.6, 80); knock(2300, t + 0.05, 0.05, 0.5); knock(1700, t + 0.11, 0.04, 0.3) },
  check: (t) => { tone(740, t, 0.14, 'triangle', 0.18); tone(988, t + 0.09, 0.24, 'triangle', 0.18) },
  // Gong rendah saat kedua pemain diperkenalkan.
  start: (t) => { [98, 147, 233, 311].forEach((f, i) => tone(f, t, 1.9 - i * 0.35, 'sine', 0.3 / (i + 1), f * 0.985)); knock(420, t, 0.09, 0.7) },
  promote: (t) => [440, 466, 587, 880].forEach((f, i) => tone(f, t + i * 0.07, 0.5, 'sine', 0.16)),
  win: () => [294, 311, 440, 466, 587, 880].forEach((f, i) => { tone(f, i * 0.11, 0.7, 'sine', 0.24); tone(f * 2.76, i * 0.11, 0.25, 'sine', 0.05) }),
  lose: () => [466, 440, 311, 294].forEach((f, i) => tone(f, i * 0.17, 0.6, 'sine', 0.2)),
  tap: () => tone(620, 0, 0.05, 'sine', 0.12, 780),
}
export function play(name: keyof typeof SOUNDS, wait = 0) {
  if (!getState().sound) return
  try { audio(); SOUNDS[name](wait) } catch { /* audio tidak tersedia */ }
}
