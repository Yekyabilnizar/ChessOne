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
/** Nada pelog; semuanya juga ada di Bes mayor, tangga nada musiknya (scripts/musik.py). 0 = D4, 5 = D5. */
const nada = (i: number) => 293.66 * 2 ** (([0, 120, 265, 675, 790][((i % 5) + 5) % 5] + 1200 * Math.floor(i / 5)) / 1200)
/** Bilah perunggu seperti gender pada musiknya. */
function bilah(i: number, at: number, len: number, vol: number) {
  const f = nada(i)
  tone(f, at, len, 'sine', vol); tone(f * 2.76, at, len * 0.4, 'sine', vol * 0.24); tone(f * 5.4, at, len * 0.15, 'sine', vol * 0.09)
}
function gong(at: number, vol: number) {
  for (const [r, v, l] of [[1, 1, 3.6], [1.008, 0.4, 3.6], [1.48, 0.42, 2.4], [2, 0.62, 2.6], [2.67, 0.26, 1.5], [3.35, 0.13, 0.9]]) tone(73.42 * r, at, l, 'sine', vol * v)
}
const SOUNDS: Record<'move' | 'capture' | 'check' | 'promote' | 'start' | 'win' | 'lose' | 'tap' | 'rattle' | 'dice' | 'step' | 'climb' | 'slither', (at: number) => void> = {
  move: (t) => { knock(1500, t, 0.05, 0.9); tone(230, t, 0.1, 'sine', 0.5, 120) },
  capture: (t) => { knock(900, t, 0.11, 1.2); tone(190, t, 0.14, 'sine', 0.6, 80); knock(2300, t + 0.05, 0.05, 0.5); knock(1700, t + 0.11, 0.04, 0.3) },
  check: (t) => { bilah(8, t, 0.5, 0.2); bilah(9, t + 0.1, 0.8, 0.2) },
  // Gong saat kedua pemain diperkenalkan.
  start: (t) => { gong(t, 0.17); [3, 5, 8].forEach((i, k) => bilah(i, t + 0.5 + k * 0.16, 1.1, 0.13)) },
  promote: (t) => [3, 4, 5, 8, 10].forEach((i, k) => bilah(i, t + k * 0.07, 0.8, 0.15)),
  win: (t) => { gong(t, 0.2); [0, 2, 3, 5, 7, 8, 10].forEach((i, k) => bilah(i, t + k * 0.11, 1.2, 0.18)) },
  lose: (t) => { [5, 4, 3, 2, 0].forEach((i, k) => bilah(i, t + k * 0.19, 1.1, 0.16)); gong(t + 0.95, 0.18) },
  // Dadu kayu: gemeretak di genggaman, lalu tiga ketukan yang makin pelan saat memantul di meja.
  rattle: (t) => { knock(1900 + Math.random() * 900, t, 0.03, 0.4); knock(1300 + Math.random() * 500, t + 0.045, 0.03, 0.28) },
  dice: (t) => { for (const [d, v] of [[0, 1], [0.2, 0.5], [0.3, 0.24]]) { knock(1250, t + d, 0.06, v * 1.1); tone(210, t + d, 0.09, 'sine', v * 0.45, 110) } },
  step: (t) => { knock(1650, t, 0.04, 0.55); tone(250, t, 0.07, 'sine', 0.28, 150) },
  climb: (t) => [0, 2, 3, 5, 7].forEach((i, k) => { knock(1800, t + k * 0.18, 0.03, 0.4); bilah(i, t + k * 0.18, 0.5, 0.12) }),
  slither: (t) => { knock(3600, t, 0.9, 0.3); tone(480, t, 0.85, 'sine', 0.16, 120) },
  tap: () => bilah(5, 0, 0.22, 0.07),
}
/** Jalur musik. Musik menepi sebentar saat bunyi penting terdengar. */
let bus: GainNode | null = null
export function musicBus() {
  const c = audio()
  if (!bus) { bus = c.createGain(); bus.connect(c.destination) }
  return bus
}
export function duck(wait: number, hold = 1.9) {
  if (!bus) return
  const g = bus.gain, t = ctx!.currentTime + wait
  g.cancelScheduledValues(t); g.setTargetAtTime(0.35, t, 0.06); g.setTargetAtTime(1, t + hold, 0.7)
}
export function play(name: keyof typeof SOUNDS, wait = 0) {
  if (!getState().sound) return
  try { audio(); SOUNDS[name](wait); if (['start', 'win', 'lose'].includes(name)) duck(wait) } catch { /* audio tidak tersedia */ }
}
