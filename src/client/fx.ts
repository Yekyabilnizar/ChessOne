import type { Move } from 'chess.js'
import type { Color } from '../shared/progress'
import { pieceUri } from './art'
import { FINALE, PUSAKA, type Stage } from './pusaka'

/** Detik sampai bidak menyentuh papan; dibaca bunyi langkah supaya ketukannya pas dengan pendaratan. */
export const landing = { in: 0 }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Scene {
  field: HTMLElement
  /** Lapisan kosong di atas bidak, tempat serpihan dan cahaya promosi. */
  layer: HTMLElement
  /** Lapisan di bawah semua bidak: cahaya, jejak, dan bidak yang sedang dimakan. */
  under: HTMLElement
  pos: (sq: string) => number[]
  pieces: string
  /** Efek gerak pemain yang melangkah; kosong berarti bawaan. */
  style?: string
  /** Bidak diseret dan dijatuhkan sendiri, jadi sudah berada di petak tujuan. */
  dropped: boolean
  checked: string | null
}

/** Efek satu langkah. Hanya menggerakkan posisi, ukuran, dan kebeningan, supaya tetap ringan di HP. */
export function moveFx(m: Move, { field, layer, under, pos, pieces, style, dropped, checked }: Scene) {
  landing.in = 0
  layer.replaceChildren(); under.replaceChildren()
  if (calm()) return
  const [fx, fy] = pos(m.from), [tx, ty] = pos(m.to), dist = Math.hypot(tx - fx, ty - fy)
  const fly = dropped ? 90 : Math.min(310, 170 + dist * 20), leap = m.piece === 'n'
  landing.in = dropped ? 0.03 : (fly * 0.72) / 1000
  const hit = landing.in * 1000

  const put = (cls: string, x: number, y: number, frames: Keyframe[], ms: number, delay = 0, easing = 'ease-out', el: HTMLElement = document.createElement('i'), on = layer) => {
    el.className = cls
    el.style.left = `${x * 12.5}%`; el.style.top = `${y * 12.5}%`
    on.append(el)
    el.animate(frames, { duration: ms, delay, easing, fill: 'forwards' }).onfinish = () => el.remove()
    return el
  }
  const ring = (x: number, y: number, size: number, delay: number, cls = '') => put(`ring ${cls}`, x, y, [{ scale: 0.5, opacity: 1 }, { opacity: 0.8, offset: 0.45 }, { scale: size, opacity: 0 }], 560, delay, 'cubic-bezier(.15, .7, .3, 1)', undefined, under)
  const shards = (n: number, cls: string, x: number, y: number, far: number, ms: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, r = far * (0.6 + Math.random() * 0.6), s = 0.6 + Math.random() * 0.8
      // Ukuran serpihan 14% petak, jadi jarak satu petak sama dengan sekitar 700%.
      put(`shard ${cls}`, x, y, [{ translate: '0 0', scale: 0.2, opacity: 1 }, { scale: s, opacity: 1, offset: 0.3 }, { translate: `${Math.cos(a) * r * 700}% ${Math.sin(a) * r * 700 + 160}%`, rotate: `${200 - Math.random() * 400}deg`, scale: s * 0.3, opacity: 0 }], ms, hit)
    }
  }
  const hop = (sq: string, high: number) => {
    const el = field.querySelector<HTMLElement>(`[data-sq="${sq}"]`)
    if (!el) return
    el.style.zIndex = '3'
    if (!dropped) el.style.transitionDuration = `${fly}ms`
    el.animate([{ scale: dropped ? 1.2 : 1 }, { scale: dropped ? 1.12 : high, offset: 0.34 }, { scale: '1.07 .92', offset: 0.68 }, { scale: '.98 1.03', offset: 0.84 }, { scale: 1 }], { duration: fly + 170, easing: 'ease-out' })
      .onfinish = () => { el.style.zIndex = ''; el.style.transitionDuration = '' }
  }

  hop(m.to, leap ? 1.34 : 1.16)
  const special = style ? PUSAKA[style] : undefined
  const stage: Stage = {
    from: [fx, fy], to: [tx, ty], dist, hit, big: !!m.captured || !!m.promotion, still: dropped || leap,
    draw: (src, x, y, w, ratio, frames, ms, { delay = 0, over = false, easing = 'ease-out', origin } = {}) => {
      const img = document.createElement('img'), h = w * ratio
      img.alt = ''; img.src = src; img.style.width = `${w * 12.5}%`; img.style.height = `${h * 12.5}%`; if (origin) img.style.transformOrigin = origin
      put('pusaka', x + (1 - w) / 2, y + (1 - h) / 2, frames, ms, delay, easing, img, over ? layer : under)
    },
  }
  special?.(stage)
  // Skakmat: setelah raja roboh, pertunjukan satu papan berpusat di rajanya.
  if (special && checked && m.san.endsWith('#')) FINALE[style!]({ ...stage, to: pos(checked), hit: hit + 520, big: true })
  put('glow', tx, ty, [{ opacity: 1 }, { opacity: 0 }], 620, hit, 'ease-out', undefined, under)
  if (!special) ring(tx, ty, m.captured ? 2.1 : 1.5, hit)
  if (!special && !dropped && !leap) {
    const trail = put('trail', fx, fy, [{ opacity: 0, transform: 'scaleX(.05)' }, { opacity: 1, transform: 'scaleX(1)', offset: 0.35 }, { opacity: 0, transform: 'scaleX(1)' }], 620, 0, 'ease-out', undefined, under)
    trail.style.width = `${dist * 12.5}%`
    trail.style.rotate = `${Math.atan2(ty - fy, tx - fx)}rad`
  }
  if (m.captured) {
    const foe: Color = m.color === 'w' ? 'b' : 'w', [vx, vy] = m.isEnPassant() ? pos(m.to[0] + m.from[1]) : [tx, ty]
    const img = document.createElement('img'), push = dist || 1
    img.alt = ''; img.src = pieceUri(m.captured, foe, pieces)
    put('fallen-piece', vx, vy, [{ translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 }, { translate: `${((tx - fx) / push) * 55}% ${((ty - fy) / push) * 55 + 12}%`, rotate: `${tx < fx ? -65 : 65}deg`, scale: 0.72, opacity: 0 }], 380, hit, 'cubic-bezier(.2, .6, .4, 1)', img, under)
    shards(9, foe === 'w' ? 'light' : 'dark', vx, vy, 0.8, 520)
  }
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const rook = (m.isKingsideCastle() ? 'f' : 'd') + m.from[1], [rx, ry] = pos(rook)
    hop(rook, 1.16); ring(rx, ry, 1.35, hit + 90)
  }
  if (m.promotion) {
    put('beam', tx, ty, [{ opacity: 0, transform: 'scaleY(.2)' }, { opacity: 0.9, transform: 'scaleY(1)', offset: 0.3 }, { opacity: 0, transform: 'scaleY(1)' }], 900, hit)
    shards(12, 'gold', tx, ty, 1.1, 820)
  }
  if (checked) { const [kx, ky] = pos(checked); ring(kx, ky, 1.7, hit + 60, 'red'); ring(kx, ky, 1.7, hit + 260, 'red') }
}
