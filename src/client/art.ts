/** Gambar bidak dan papan. Semuanya digambar sendiri sebagai SVG, tanpa aset pihak ketiga. */
import type { Color } from '../shared/progress'

type Type = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
interface Tone { fill: string; shade: string; light: string; line: string }
export interface SkinArt { light: string; dark: string; frame: string; edge: string; coord: string; glow: string; w: Tone; b: Tone; draw: (dark: boolean, r: () => number, f: number, k: number) => string }

const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/* ---------- Bidak (kotak 100 x 100) ---------- */
const FOOT = 'M25 90 C22 90 21 87 22 84 L24 79 C25 76 28 75 31 75 L69 75 C72 75 75 76 76 79 L78 84 C79 87 78 90 75 90 Z'
const PARTS: Record<Type, string[]> = {
  p: ['M36 76 C40 66 43 58 43 50 L57 50 C57 58 60 66 64 76 Z', 'M37 51 C35 51 34 45 37 45 L63 45 C66 45 65 51 63 51 Z', 'M50 18 A14.5 14.5 0 1 1 49.9 18 Z'],
  r: ['M34 76 C37 66 38 56 38 44 L62 44 C62 56 63 66 66 76 Z', 'M29 22 C29 20 30 19 32 19 L38 19 L38 27 L45 27 L45 19 L55 19 L55 27 L62 27 L62 19 L68 19 C70 19 71 20 71 22 L69 40 C69 43 67 45 64 45 L36 45 C33 45 31 43 31 40 Z'],
  b: ['M36 76 C40 68 43 62 43 56 L57 56 C57 62 60 68 64 76 Z', 'M50 19 C62 28 67 37 65 46 C64 52 60 56 50 56 C40 56 36 52 35 46 C33 37 38 28 50 19 Z', 'M36 58 C34 58 33 53 36 53 L64 53 C67 53 66 58 64 58 Z', 'M50 11 A5 5 0 1 1 49.9 11 Z'],
  n: ['M32 76 C31 65 40 59 45 50 C40 53 35 56 30 56 C23 56 18 51 20 45 C22 40 30 33 33 27 C35 23 38 20 42 18 L42 9 C42 7 44 6 46 8 L53 15 C69 19 78 33 77 52 C77 62 73 69 71 76 Z'],
  q: ['M35 76 C38 68 39 62 38 56 L62 56 C61 62 62 68 65 76 Z', 'M34 57 L23 30 C22 27 25 25 27 28 L37 39 L42 22 C43 19 46 19 47 22 L50 34 L53 22 C54 19 57 19 58 22 L63 39 L73 28 C75 25 78 27 77 30 L66 57 Z', 'M22 21 A4.6 4.6 0 1 1 21.9 21 Z', 'M44 12 A4.6 4.6 0 1 1 43.9 12 Z', 'M56 12 A4.6 4.6 0 1 1 55.9 12 Z', 'M78 21 A4.6 4.6 0 1 1 77.9 21 Z'],
  k: ['M35 76 C38 68 39 63 38 58 L62 58 C61 63 62 68 65 76 Z', 'M50 34 C54 26 74 25 75 39 C76 48 68 53 65 59 L35 59 C32 53 24 48 25 39 C26 25 46 26 50 34 Z', 'M46.5 8 L53.5 8 L53.5 13.5 L59 13.5 L59 20 L53.5 20 L53.5 31 L46.5 31 L46.5 20 L41 20 L41 13.5 L46.5 13.5 Z'],
}
const DETAIL: Record<Type, (t: Tone) => string> = {
  p: (t) => `<path d="M41 31c1-5 5-7 8-7" stroke="${t.light}" stroke-width="4" fill="none"/>`,
  r: (t) => `<path d="M36 34h28" stroke="${t.line}" stroke-width="2.6" opacity=".45"/><path d="M43 51v18" stroke="${t.light}" stroke-width="4"/>`,
  b: (t) => `<path d="M55 29l-8 13" stroke="${t.line}" stroke-width="4"/><path d="M41 45c-1-5 1-9 3-12" stroke="${t.light}" stroke-width="4" fill="none"/>`,
  n: (t) => `<path d="M56 21c10 8 13 20 11 34" stroke="${t.line}" stroke-width="3" fill="none" opacity=".5"/><path d="M63 21c10 8 13 20 11 36" stroke="${t.line}" stroke-width="3" fill="none" opacity=".35"/><circle cx="42" cy="32" r="3.6" fill="${t.line}"/><circle cx="26" cy="47" r="1.9" fill="${t.line}"/><path d="M48 23c5 3 9 8 9 17" stroke="${t.light}" stroke-width="4" fill="none"/>`,
  q: (t) => `<path d="M35 51h30" stroke="${t.line}" stroke-width="2.6" opacity=".45"/><path d="M45 62v9" stroke="${t.light}" stroke-width="4"/>`,
  k: (t) => `<path d="M34 53c8-3 24-3 32 0" stroke="${t.line}" stroke-width="2.6" fill="none" opacity=".45"/><path d="M32 41c0-5 4-7 8-6" stroke="${t.light}" stroke-width="4" fill="none"/>`,
}

const cache = new Map<string, string>()
const memo = (key: string, make: () => string) => { let v = cache.get(key); if (!v) cache.set(key, (v = make())); return v }

export const pieceUri = (type: string, color: Color, skin = 'jati') => memo(`${skin}${color}${type}`, () => {
  const t = SKIN_ART[skin][color], y = type as Type
  const shape = [FOOT, ...PARTS[y]].map((d) => `<path d="${d}"/>`).join('')
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="22" x2="78" y1="40" y2="52"><stop offset=".56" stop-color="${t.fill}"/><stop offset=".57" stop-color="${t.shade}"/></linearGradient></defs><ellipse cx="51" cy="90" rx="31" ry="5" fill="#000" opacity=".22"/><g stroke-linejoin="round" stroke-linecap="round"><g fill="${t.line}" stroke="${t.line}" stroke-width="6">${shape}</g><g fill="url(#g)">${shape}</g>${DETAIL[y](t)}<path d="M29 83h42" stroke="${t.line}" stroke-width="2.6" opacity=".4"/></g></svg>`)
})

/* ---------- Papan ---------- */
const n1 = (v: number) => v.toFixed(1)
const ivory: Tone = { fill: '#fff6e2', shade: '#e8cfa6', light: '#ffffff', line: '#4a2414' }
const ebony: Tone = { fill: '#5a3223', shade: '#3b1d14', light: '#94604a', line: '#1f0d08' }
const grain = (ink: string, op: number, r: () => number) => {
  let d = ''
  for (let i = 0; i < 6; i++) { const y = 8 + i * 16 + r() * 8, b = r() * 14 - 7; d += `M0 ${n1(y)}C30 ${n1(y + b)} 66 ${n1(y - b)} 100 ${n1(y + b / 2)}` }
  const kx = 25 + r() * 50, ky = 25 + r() * 50
  return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="2" opacity="${op}"/>${r() > 0.72 ? `<ellipse cx="${n1(kx)}" cy="${n1(ky)}" rx="13" ry="6" fill="none" stroke="${ink}" stroke-width="2.4" opacity="${op * 1.3}"/><ellipse cx="${n1(kx)}" cy="${n1(ky)}" rx="6" ry="2.6" fill="${ink}" opacity="${op * 1.3}"/>` : ''}`
}
export const SKIN_ART: Record<string, SkinArt> = {
  jati: {
    light: '#efc990', dark: '#b06a35', frame: '#6d3518', edge: '#4a200d', coord: '#f4cf98', glow: '#ffd23f', w: ivory, b: ebony,
    draw: (dark, r) => grain(dark ? '#7d4119' : '#c98f4d', dark ? 0.5 : 0.5, r),
  },
  pandan: {
    light: '#f4f0c4', dark: '#6aa84f', frame: '#2f6b3a', edge: '#1d4726', coord: '#dff0b4', glow: '#ffe066',
    w: { fill: '#fffbe6', shade: '#e2e0aa', light: '#fff', line: '#24502c' }, b: { fill: '#2f6b3a', shade: '#1f4a28', light: '#6fae62', line: '#0f2a15' },
    draw: (dark, r) => dark
      ? `<path d="M8 92C16 44 48 12 94 8C90 56 60 88 8 92Z" fill="#5b9843"/><path d="M8 92C36 62 62 36 94 8M34 65l-4-28M34 65l27 5M54 46l-3-24M54 46l25 4" stroke="#84bd63" stroke-width="2.4" fill="none"/>`
      : `<circle cx="${n1(20 + r() * 60)}" cy="${n1(20 + r() * 60)}" r="3" fill="#dcd894"/><circle cx="${n1(20 + r() * 60)}" cy="${n1(20 + r() * 60)}" r="2" fill="#dcd894"/>`,
  },
  banda: {
    light: '#c5eeea', dark: '#2390ae', frame: '#0d4a6b', edge: '#072f47', coord: '#b9ecec', glow: '#ffd166',
    w: { fill: '#ffffff', shade: '#cfe6ea', light: '#fff', line: '#0d4a6b' }, b: { fill: '#ff7a59', shade: '#d9502f', light: '#ffb39c', line: '#5c1a10' },
    draw: (dark, r) => {
      const o = r() * 6, c = dark ? '#3fabc6' : '#a3dedb'
      return [22, 52, 82].map((y) => `<path d="M0 ${n1(y + o)}q12.5 -11 25 0t25 0t25 0t25 0" fill="none" stroke="${c}" stroke-width="4"/>`).join('')
    },
  },
  parang: {
    light: '#f6e6c3', dark: '#6b3a20', frame: '#2c1a3f', edge: '#1a0e28', coord: '#f0d9a6', glow: '#ffc53d',
    w: { fill: '#fff4d8', shade: '#e3c690', light: '#fff', line: '#3b1d10' }, b: { fill: '#2f2a5e', shade: '#1d1940', light: '#6a63ad', line: '#0d0a22' },
    draw: (dark) => {
      const a = dark ? '#d9a55b' : '#d2ab6c', b = dark ? '#8d5330' : '#ead3a4'
      let s = ''
      for (let i = -1; i < 4; i++) for (let j = -1; j < 4; j++) {
        const x = i * 34 + 8, y = j * 34 + 8
        s += `<path d="M${x} ${y + 26}c14 2 6 -14 12 -18s14 2 12 -10" fill="none" stroke="${a}" stroke-width="5"/><circle cx="${x + 26}" cy="${y + 20}" r="3.4" fill="${b}"/>`
      }
      return `<g opacity="${dark ? 0.62 : 0.5}">${s}</g>`
    },
  },
  candi: {
    light: '#d6cdbb', dark: '#837a6d', frame: '#4b453e', edge: '#2f2b27', coord: '#d6cdbb', glow: '#ffcf5c',
    w: { fill: '#f6f0e4', shade: '#cbbfa8', light: '#fff', line: '#3b352e' }, b: { fill: '#4a4540', shade: '#302c29', light: '#827a70', line: '#151311' },
    draw: (dark, r) => {
      const ink = dark ? '#665e53' : '#b8ad98', hi = dark ? '#978d7e' : '#e7dfd0'
      let s = `<path d="M3 97V3H97" fill="none" stroke="${hi}" stroke-width="5"/><path d="M97 3V97H3" fill="none" stroke="${ink}" stroke-width="5"/>`
      for (let i = 0; i < 7; i++) s += `<circle cx="${n1(12 + r() * 76)}" cy="${n1(12 + r() * 76)}" r="${n1(1 + r() * 2.4)}" fill="${ink}"/>`
      if (r() > 0.7) s += `<path d="M97 ${n1(20 + r() * 20)}l-18 9l-6 14l-15 4" fill="none" stroke="${ink}" stroke-width="3"/>`
      return s
    },
  },
  bromo: {
    light: '#ffdcae', dark: '#cf5f74', frame: '#5b2148', edge: '#3a1230', coord: '#ffd9a8', glow: '#fff07a',
    w: { fill: '#fff3dc', shade: '#ffcf9e', light: '#fff', line: '#6b2142' }, b: { fill: '#5b2148', shade: '#3f1434', light: '#a14c80', line: '#210819' },
    draw: (dark, r, f) => dark
      ? `<path d="M0 100V${70 - (f % 3) * 6}L30 44L46 62L66 38L100 ${72 - (f % 2) * 8}V100Z" fill="#b34a6b"/><path d="M0 100V84L38 66L70 82L100 74V100Z" fill="#943b63"/>`
      : `<circle cx="${n1(30 + r() * 40)}" cy="64" r="20" fill="#ffc98c"/><path d="M0 78H100V100H0Z" fill="#ffd09a"/>`,
  },
  bima: {
    light: '#8f97e0', dark: '#2a2b66', frame: '#12123a', edge: '#080820', coord: '#b9c0ff', glow: '#7df9e9',
    w: { fill: '#f4f3ff', shade: '#c3c4f4', light: '#fff', line: '#1c1c55' }, b: { fill: '#e0529c', shade: '#a92f78', light: '#ff9fd0', line: '#2c0a2c' },
    draw: (dark, r, f, k) => {
      let s = dark ? `<path d="M0 ${100 - ((f + k) % 4) * 14}Q50 ${40 + (f % 3) * 12} 100 ${(k % 4) * 14}V${40 + (k % 4) * 14}Q50 90 0 100Z" fill="#3d3b8c" opacity=".7"/>` : ''
      for (let i = 0; i < (dark ? 9 : 3); i++) s += `<circle cx="${n1(r() * 100)}" cy="${n1(r() * 100)}" r="${n1(0.8 + r() * 1.8)}" fill="${dark ? '#dfe2ff' : '#b9bff5'}"/>`
      if (dark && r() > 0.6) { const x = 20 + r() * 60, y = 20 + r() * 60; s += `<path d="M${n1(x)} ${n1(y - 9)}l2 7l7 2l-7 2l-2 7l-2 -7l-7 -2l7 -2Z" fill="#fff3b8"/>` }
      return s
    },
  },
  majapahit: {
    light: '#ffeeb5', dark: '#c98a12', frame: '#7a1420', edge: '#4d0911', coord: '#ffe08a', glow: '#ffffff',
    w: { fill: '#fffaea', shade: '#f2d58a', light: '#fff', line: '#6b3a05' }, b: { fill: '#a01c2c', shade: '#6f0f1c', light: '#e2606c', line: '#33050b' },
    draw: (dark) => {
      const c = dark ? '#e6b33a' : '#f6d984'
      const rays = Array.from({ length: 8 }, (_, i) => `<path d="M50 12L57 36H43Z" transform="rotate(${i * 45} 50 50)"/>`).join('')
      return `<g fill="${c}">${rays}<circle cx="50" cy="50" r="11"/></g><circle cx="50" cy="50" r="6" fill="${dark ? '#a86f08' : '#ffeeb5'}"/><path d="M4 18V4H18M82 4H96V18M96 82V96H82M18 96H4V82" fill="none" stroke="${c}" stroke-width="3.5"/>`
    },
  },
}

/** Satu gambar untuk seluruh papan, supaya serat dan coraknya berbeda di tiap kotak. */
export const boardUri = (skin: string, n = 8) => memo(`board${skin}${n}`, () => {
  const a = SKIN_ART[skin]
  let seed = 7
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  let s = ''
  for (let k = 0; k < n; k++) for (let f = 0; f < n; f++) {
    const dark = (f + k) % 2 === 1
    s += `<svg x="${f * 100}" y="${k * 100}" width="100" height="100" viewBox="0 0 100 100"><path d="M0 0H100V100H0Z" fill="${dark ? a.dark : a.light}"/>${a.draw(dark, r, f, k)}</svg>`
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * 100} ${n * 100}">${s}</svg>`)
})
