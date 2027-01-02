import { SHOWS } from './naik'
import { getState } from './store'

let ctx: AudioContext | null = null
/** Tujuan bunyi yang sedang dijadwalkan; kosong berarti langsung ke pengeras suara. */
let dest: AudioNode | null = null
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
  o.connect(g).connect(dest ?? ctx!.destination)
  o.start(t); o.stop(t + len)
}
/** Derak pendek dari derau tersaring: gesekan dan ketukan kayu. */
function knock(freq: number, at: number, len: number, vol: number) {
  const n = Math.ceil(ctx!.sampleRate * len), buf = ctx!.createBuffer(1, n, ctx!.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3
  const src = ctx!.createBufferSource(), band = ctx!.createBiquadFilter(), g = ctx!.createGain()
  src.buffer = buf; band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = 1.1; g.gain.value = vol
  src.connect(band).connect(g).connect(dest ?? ctx!.destination)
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

/* ---------- Naik tingkat ---------- */
/** Desir: derau yang warnanya bergeser dari `f0` ke `f1`, memuncak di `peak` (0 sampai 1). */
function desir(at: number, len: number, f0: number, f1: number, vol: number, peak = 0.6, q = 1.2) {
  const c = ctx!, n = Math.ceil(c.sampleRate * len), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0), t = c.currentTime + at
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource(), band = c.createBiquadFilter(), g = c.createGain()
  src.buffer = buf; band.type = 'bandpass'; band.Q.value = q
  band.frequency.setValueAtTime(f0, t); band.frequency.exponentialRampToValueAtTime(f1, t + len)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * peak); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  src.connect(band).connect(g).connect(dest ?? c.destination); src.start(t)
}
/** Nada panjang yang mengembang pelan seperti paduan suara. */
function dengung(notes: number[], at: number, len: number, vol: number) {
  const c = ctx!, t = c.currentTime + at
  for (const i of notes) for (const off of [-5, 5]) {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'triangle'; o.frequency.value = nada(i); o.detune.value = off
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(dest ?? c.destination); o.start(t); o.stop(t + len)
  }
}
const dentum = (at: number, vol: number) => { tone(120, at, 0.9, 'sine', vol, 34); knock(160, at, 0.5, vol * 1.6) }
const deret = (notes: number[], at: number, gap: number, vol: number, len = 1.2) => notes.forEach((i, k) => bilah(i, at + k * gap, len, vol))
/** Bunyi adegan tiap tingkat, mengikuti ketukan yang sama dengan gambarnya. */
const RISE: ((s: (typeof SHOWS)[number]) => void)[] = [
  () => {},
  ({ beats, land }) => { beats.forEach((b, i) => { desir(b - 0.1, 0.22, 500 + i * 250, 1300 + i * 300, 0.3); bilah(i, b, 0.4, 0.1) }); knock(900, land, 0.1, 0.9); deret([3, 5, 8], land, 0.09, 0.17) },
  ({ beats, land }) => { desir(0.28, 0.3, 5200, 900, 0.5, 0.35); knock(2600, 0.5, 0.06, 0.8); beats.forEach((b) => { knock(700, b, 0.06, 1); knock(520, b + 0.09, 0.06, 0.7) }); desir(land - 0.5, 0.5, 400, 2600, 0.4, 0.8); dentum(land, 0.3); deret([2, 3, 5, 7, 8], land, 0.08, 0.17) },
  ({ beats, gone, land }) => { beats.forEach((b, i) => { desir(b - 0.15, 0.45, 6000, 500, 0.6, 0.3); bilah(5 + i * 3, b, 0.9, 0.15) }); desir(0.8, land - 0.3, 260, 900, 0.9, 0.7, 0.5); for (let i = 0; i < 16; i++) knock(1800 + Math.random() * 2400, 0.9 + Math.random() * (gone - 0.2), 0.03, 0.35); dentum(land, 0.4); gong(land, 0.12); deret([0, 3, 5, 7, 8, 10], land, 0.085, 0.16) },
  ({ beats, gone, land }) => { for (let i = 0; i < 20; i++) knock(260 + Math.random() * 900, 0.75 + Math.random() * (gone - 0.75), 0.09, 0.8); beats.forEach((b, i) => { knock(420 + i * 60, b, 0.12, 1.5); tone(95 + i * 9, b, 0.2, 'sine', 0.45, 60); bilah(i, b, 0.6, 0.12) }); dentum(land, 0.55); gong(land, 0.17); dengung([0, 3, 5], land, 2.6, 0.03); deret([3, 5, 7, 8, 10, 13], land + 0.05, 0.09, 0.16, 1.5) },
  ({ beats, gone, land }) => { beats.forEach((b, i) => { bilah(3 + i, b, 0.9, 0.15); desir(b - 0.08, 0.3, 1500 + i * 300, 4500, 0.16, 0.3) }); desir(1.3, gone - 1.3, 250, 5200, 0.6, 0.95); tone(110, 1.3, gone - 1.3, 'sine', 0.2, 880); dentum(land, 0.5); gong(land, 0.19); dengung([0, 3, 5, 8], land, 3.4, 0.032); deret([0, 2, 3, 5, 7, 8, 10, 12, 13, 15], land, 0.07, 0.15, 1.7) },
  ({ beats, land }) => { beats.forEach((b, i) => { knock(3200, b, 0.1, 1.6 + i * 0.3); knock(420, b + 0.02, 0.9, 2 + i * 0.5); tone(70, b, 1.3, 'sine', 0.4 + i * 0.08, 32) }); dengung([-5, 0, 3, 5], 2.4, land - 2.1, 0.05); desir(2.5, land - 2.5, 300, 2400, 0.3, 0.9); dentum(land, 0.65); gong(land, 0.24); dengung([0, 3, 5, 8, 10], land, 4.4, 0.036); deret([3, 3, 5, 8], land, 0.16, 0.19, 1.6); deret([5, 7, 8, 10, 12, 13, 15], land + 0.75, 0.09, 0.14, 1.8); [0, 1, 2].forEach((i) => knock(300, land + 0.7 + i * 0.33, 0.3, 0.9)) },
  ({ beats, gone, land }) => {
    beats.forEach((b, i) => { bilah([0, 2, 3, 5, 7, 8, 10][i], b, 1.6, 0.18); knock(1500, b, 0.05, 0.4) })
    dengung([-5, 0, 3], 1, gone - 1, 0.05); desir(1.8, gone - 1.8, 180, 6500, 0.75, 0.96); tone(73.42, 1.8, gone - 1.8, 'sine', 0.26, 587)
    // Genderang yang makin rapat, lalu hening tepat sebelum ledakan.
    for (let b = 1.9, gap = 0.26; b < gone; b += gap, gap *= 0.9) { knock(300, b, 0.12, 0.9); gap = Math.max(gap, 0.06) }
    bilah(15, gone + 0.1, 0.8, 0.07)
    dentum(land, 0.8); gong(land, 0.28); gong(land + 1.3, 0.16); dengung([-5, 0, 3, 5, 8, 10], land, 6, 0.04)
    deret([0, 3, 5, 8, 10], land, 0.15, 0.2, 2); deret([5, 7, 8, 10, 12, 13, 15, 17, 18, 20], land + 0.85, 0.08, 0.13, 2); deret([20, 18, 17, 15, 13, 12, 10], land + 1.8, 0.1, 0.08, 1.6)
    for (let i = 0; i < 7; i++) { knock(300, land + 0.7 + i * 0.33, 0.3, 0.8); knock(4200, land + 0.78 + i * 0.33, 0.25, 0.25) }
  },
]
/** Memulai bunyi naik tingkat; hasilnya fungsi untuk menghentikannya saat adegan dilewati. */
export function naik(tier: number): () => void {
  if (!getState().sound) return () => {}
  try {
    const c = audio(), g = c.createGain(), soft = c.createDynamicsCompressor(), level = c.createGain()
    g.gain.value = 0.85; level.gain.value = 0.78; g.connect(soft).connect(level).connect(c.destination)
    dest = g
    try { RISE[tier](SHOWS[tier]) } finally { dest = null }
    duck(0, SHOWS[tier].end)
    return () => { try { g.gain.setTargetAtTime(0, c.currentTime, 0.05); setTimeout(() => g.disconnect(), 400); duck(0, 0.3) } catch { /* audio tidak tersedia */ } }
  } catch { return () => {} }
}
