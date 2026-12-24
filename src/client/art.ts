/** Gambar bidak dan papan. Versi HD dirender dari model 3D di folder `art`; versi 2D digambar di sini sebagai SVG. */
import type { Color } from '../shared/progress'
import { getState } from './store'

type Type = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export const artUrl = (file: string) => `${import.meta.env.BASE_URL}art/${file}.webp`
export const boardUrl = (skin: string) => artUrl(`${skin}-board`)

const FOOT = 'M25 90 C22 90 21 87 22 84 L24 79 C25 76 28 75 31 75 L69 75 C72 75 75 76 76 79 L78 84 C79 87 78 90 75 90 Z'
const PARTS: Record<Type, string[]> = {
  p: ['M36 76 C40 66 43 58 43 50 L57 50 C57 58 60 66 64 76 Z', 'M37 51 C35 51 34 45 37 45 L63 45 C66 45 65 51 63 51 Z', 'M50 18 A14.5 14.5 0 1 1 49.9 18 Z'],
  r: ['M34 76 C37 66 38 56 38 44 L62 44 C62 56 63 66 66 76 Z', 'M29 22 C29 20 30 19 32 19 L38 19 L38 27 L45 27 L45 19 L55 19 L55 27 L62 27 L62 19 L68 19 C70 19 71 20 71 22 L69 40 C69 43 67 45 64 45 L36 45 C33 45 31 43 31 40 Z'],
  b: ['M36 76 C40 68 43 62 43 56 L57 56 C57 62 60 68 64 76 Z', 'M50 19 C62 28 67 37 65 46 C64 52 60 56 50 56 C40 56 36 52 35 46 C33 37 38 28 50 19 Z', 'M36 58 C34 58 33 53 36 53 L64 53 C67 53 66 58 64 58 Z', 'M50 11 A5 5 0 1 1 49.9 11 Z'],
  n: ['M32 76 C31 65 40 59 45 50 C40 53 35 56 30 56 C23 56 18 51 20 45 C22 40 30 33 33 27 C35 23 38 20 42 18 L42 9 C42 7 44 6 46 8 L53 15 C69 19 78 33 77 52 C77 62 73 69 71 76 Z'],
  q: ['M35 76 C38 68 39 62 38 56 L62 56 C61 62 62 68 65 76 Z', 'M34 57 L23 30 C22 27 25 25 27 28 L37 39 L42 22 C43 19 46 19 47 22 L50 34 L53 22 C54 19 57 19 58 22 L63 39 L73 28 C75 25 78 27 77 30 L66 57 Z', 'M22 21 A4.6 4.6 0 1 1 21.9 21 Z', 'M44 12 A4.6 4.6 0 1 1 43.9 12 Z', 'M56 12 A4.6 4.6 0 1 1 55.9 12 Z', 'M78 21 A4.6 4.6 0 1 1 77.9 21 Z'],
  k: ['M35 76 C38 68 39 63 38 58 L62 58 C61 63 62 68 65 76 Z', 'M50 34 C54 26 74 25 75 39 C76 48 68 53 65 59 L35 59 C32 53 24 48 25 39 C26 25 46 26 50 34 Z', 'M46.5 8 L53.5 8 L53.5 13.5 L59 13.5 L59 20 L53.5 20 L53.5 31 L46.5 31 L46.5 20 L41 20 L41 13.5 L46.5 13.5 Z'],
}
const DETAIL: Record<Type, string> = {
  p: '', r: 'M36 38h28', b: 'M50 30v15M43.5 37h13', q: 'M35 51h30', k: 'M34 53c8-3 24-3 32 0',
  n: 'M56 21c10 8 13 20 11 34M41 32h2M26 47h.5',
}
/** Titik teratas tiap bentuk; dipakai untuk menaruh bidak tepat di tengah kotak. */
const TOP: Record<Type, number> = { p: 18, r: 19, b: 11, n: 7, q: 12, k: 8 }
const cache = new Map<string, string>()
function flat(type: Type, color: Color) {
  const key = color + type
  let v = cache.get(key)
  if (!v) {
    const [fill, line, detail] = color === 'w' ? ['#fbfaf6', '#23262a', '#23262a'] : ['#2b2e33', '#0c0d0f', '#d9dade']
    const shape = [FOOT, ...PARTS[type]].map((d) => `<path d="${d}"/>`).join('')
    v = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(0 ${50 - (TOP[type] + 90) / 2})" stroke-linejoin="round" stroke-linecap="round"><g fill="${line}" stroke="${line}" stroke-width="5">${shape}</g><g fill="${fill}">${shape}</g><path d="M29 82h42${DETAIL[type]}" stroke="${detail}" stroke-width="2.8" fill="none"/></g></svg>`)}`
    cache.set(key, v)
  }
  return v
}

export const hdPiece = (type: string, color: Color, skin = 'jati') => artUrl(`${skin}-${color}${type}`)
/** Bidak sesuai gaya yang dipilih pemain. */
export const pieceUri = (type: string, color: Color, skin = 'jati') => (getState().pieces === '2d' ? flat(type as Type, color) : hdPiece(type, color, skin))
