import { getState } from './store'

let ctx: AudioContext | null = null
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
// Nada-nada akhir memakai tangga nada pelog, seperti gamelan kecil.
const SOUNDS = {
  move: () => { tone(420, 0, 0.07, 'triangle', 0.35, 180); tone(1400, 0, 0.02, 'square', 0.04) },
  capture: () => { tone(300, 0, 0.1, 'triangle', 0.45, 90); tone(900, 0.02, 0.06, 'square', 0.08, 300) },
  check: () => { tone(740, 0, 0.12, 'triangle', 0.25); tone(988, 0.09, 0.2, 'triangle', 0.25) },
  win: () => [294, 311, 440, 466, 587, 880].forEach((f, i) => { tone(f, i * 0.11, 0.7, 'sine', 0.24); tone(f * 2.76, i * 0.11, 0.25, 'sine', 0.05) }),
  lose: () => [466, 440, 311, 294].forEach((f, i) => tone(f, i * 0.17, 0.6, 'sine', 0.2)),
  tap: () => tone(620, 0, 0.05, 'sine', 0.12, 780),
}
export function play(name: keyof typeof SOUNDS) {
  if (!getState().sound) return
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); SOUNDS[name]() } catch { /* audio tidak tersedia */ }
}
