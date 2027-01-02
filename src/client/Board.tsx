import { tr } from './lang'
import { Chess, type Move, type Square } from 'chess.js'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Color } from '../shared/progress'
import { boardUrl, hdPiece, pieceUri } from './art'
import { moveFx } from './fx'
import { hush } from './jaka/hush'
import { Icon } from './ui'

const NAMES: Record<string, string> = { p: tr`pion`, n: tr`kuda`, b: tr`gajah`, r: tr`benteng`, q: tr`menteri`, k: tr`raja` }
interface Unit { id: string; type: string; color: Color; sq: string }

/** Mengikuti tiap bidak dari petak awalnya, supaya perpindahannya bisa dianimasikan. */
function track(moves: Move[], start?: string): Unit[] {
  const at = new Map<string, Unit>()
  if (start) { for (const s of new Chess(start, { skipValidation: true }).board().flat()) if (s) at.set(s.square, { id: s.square, type: s.type, color: s.color, sq: s.square }) }
  else 'rnbqkbnr'.split('').forEach((type, i) => {
    const f = 'abcdefgh'[i]
    for (const [sq, t, color] of [[f + 1, type, 'w'], [f + 2, 'p', 'w'], [f + 7, 'p', 'b'], [f + 8, type, 'b']] as [string, string, Color][]) at.set(sq, { id: sq, type: t, color, sq })
  })
  const shift = (from: string, to: string, type?: string) => {
    const u = at.get(from)!
    at.delete(from)
    at.set(to, { ...u, sq: to, ...(type && { type }) })
  }
  for (const m of moves) {
    if (m.isEnPassant()) at.delete(m.to[0] + m.from[1])
    shift(m.from, m.to, m.promotion)
    if (m.isKingsideCastle()) shift('h' + m.from[1], 'f' + m.from[1])
    if (m.isQueensideCastle()) shift('a' + m.from[1], 'd' + m.from[1])
  }
  return [...at.values()].sort((a, b) => (a.id < b.id ? -1 : 1))
}

interface Props {
  chess: Chess
  moves: Move[]
  skin: string
  /** Set bidak; bawaan mengikuti papan. */
  pieces?: string
  /** Posisi awal bila bukan awal pertandingan, misalnya teka-teki. */
  start?: string
  flip?: boolean
  /** Efek gerak tiap warna; kosong berarti bawaan. */
  fx?: Partial<Record<Color, string>>
  /** Warna yang boleh digerakkan sekarang; null berarti papan hanya ditonton. */
  movable: Color | null
  /** Petak berbintang yang harus didatangi, untuk kelas catur. */
  stars?: string[]
  hint?: { from: string; to: string } | null
  onMove: (uci: string) => void
}

/** Hanya digambar ulang saat isinya berubah, bukan pada setiap detak jam pertandingan. */
export const Board = memo(function Board({ chess, moves, skin, pieces = skin, start, flip = false, fx, movable, hint, stars, onMove }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null)
  const drag = useRef<{ el: HTMLElement; from: string; moved: boolean; wasSel: boolean; x: number; y: number } | null>(null)
  const layer = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null), seen = useRef(moves.length), dropped = useRef(false)
  const units = useMemo(() => track(moves, start), [moves, start])
  const last = moves.at(-1)
  const active = movable && chess.turn() === movable ? movable : null

  useEffect(() => { setSel(null); setPromo(null) }, [moves, movable])
  const targets = useMemo(() => new Set(sel && active ? chess.moves({ square: sel as Square, verbose: true }).map((m) => m.to as string) : []), [sel, active, chess, moves])
  const checked = chess.inCheck() ? units.find((u) => u.type === 'k' && u.color === chess.turn())?.sq ?? null : null
  const mate = chess.isCheckmate()

  const pos = (sq: string) => {
    const f = 'abcdefgh'.indexOf(sq[0]), r = 8 - Number(sq[1])
    return flip ? [7 - f, 7 - r] : [f, r]
  }
  const place = (sq: string): CSSProperties => { const [x, y] = pos(sq); return { translate: `${x * 100}% ${y * 100}%` } }
  // Efek hanya untuk satu langkah maju; mundur, lompat jauh, dan posisi awal tetap polos.
  useLayoutEffect(() => {
    const one = moves.length === seen.current + 1
    seen.current = moves.length
    hush(one ? 420 : 240)
    if (one && last) moveFx(last, { field: ref.current!, layer: layer.current!, under: under.current!, pos, pieces, style: fx?.[last.color], dropped: dropped.current, checked })
    dropped.current = false
  }, [moves])
  const squareAt = (e: PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    let x = Math.floor(((e.clientX - b.left) / b.width) * 8), y = Math.floor(((e.clientY - b.top) / b.height) * 8)
    if (x < 0 || y < 0 || x > 7 || y > 7) return null
    if (flip) { x = 7 - x; y = 7 - y }
    return 'abcdefgh'[x] + (8 - y)
  }
  const own = (sq: string) => { const p = chess.get(sq as Square); return !!p && p.color === active }

  function tryMove(from: string, to: string) {
    const options = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to)
    if (!options.length) return false
    setSel(null)
    if (options[0].promotion) setPromo({ from, to })
    else onMove(from + to)
    return true
  }
  function choose(sq: string) {
    if (!active || promo) return
    if (sel && sel !== sq && tryMove(sel, sq)) return
    setSel(own(sq) && sel !== sq ? sq : null)
  }

  function down(e: PointerEvent) {
    if (!active || promo || e.button !== 0) return
    const sq = squareAt(e)
    if (!sq) return
    if (!own(sq)) { if (sel && !tryMove(sel, sq)) setSel(null); return }
    const el = ref.current!.querySelector<HTMLElement>(`[data-sq="${sq}"]`)
    if (!el) return
    e.preventDefault()
    ref.current!.setPointerCapture(e.pointerId)
    drag.current = { el, from: sq, moved: false, wasSel: sel === sq, x: e.clientX, y: e.clientY }
    setSel(sq)
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)) return
    d.moved = true
    hush(120)
    const b = ref.current!.getBoundingClientRect(), s = b.width / 8
    d.el.classList.add('drag')
    d.el.style.translate = `${e.clientX - b.left - s / 2}px ${e.clientY - b.top - s / 2 - (e.pointerType === 'touch' ? s * 0.45 : 0)}px`
  }
  function up(e: PointerEvent) {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) { if (d.wasSel) setSel(null); return }
    d.el.classList.remove('drag')
    d.el.style.translate = place(d.from).translate as string
    const to = e.type === 'pointerup' ? squareAt(e) : null
    if (to && to !== d.from) { dropped.current = true; if (!tryMove(d.from, to)) dropped.current = false }
  }

  const cells = Array.from({ length: 64 }, (_, i) => { const f = i % 8, r = i >> 3; return flip ? 'hgfedcba'[f] + (r + 1) : 'abcdefgh'[f] + (8 - r) })
  const files = flip ? 'hgfedcba' : 'abcdefgh', ranks = flip ? '12345678' : '87654321'
  return (
    <div className="board">
      <div className="ranks" aria-hidden>{[...ranks].map((r) => <i key={r}>{r}</i>)}</div>
      <div className="files" aria-hidden>{[...files].map((f) => <i key={f}>{f}</i>)}</div>
      {[0, 1, 2, 3].map((i) => <b key={i} className="gem" aria-hidden />)}
      <div ref={ref} className={`field ${active ? 'live' : ''}`} style={{ backgroundImage: `url("${boardUrl(skin)}")` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="cells">
          {cells.map((sq) => {
            const p = chess.get(sq as Square)
            const cls = [last && (sq === last.from || sq === last.to) && 'last', sq === sel && 'sel', sq === checked && 'check', targets.has(sq) && (p ? 'take' : 'dot'), hint && (sq === hint.from || sq === hint.to) && 'hint'].filter(Boolean).join(' ')
            return <button key={sq} type="button" className={cls} aria-label={`${sq}${p ? `, ${NAMES[p.type]} ${p.color === 'w' ? tr`putih` : tr`hitam`}` : ''}${stars?.includes(sq) ? tr`, bintang` : ''}`} onClick={(e) => { if (e.detail === 0) choose(sq) }} />
          })}
        </div>
        {stars?.map((sq) => <b key={sq} className="bintang" style={place(sq)} aria-hidden><Icon n="star" /></b>)}
        <div ref={under} className="fx under" aria-hidden />
        {units.map((u) => (
          <img key={u.id} data-sq={u.sq} className={`piece ${u.sq === sel ? 'up' : ''} ${mate && u.sq === checked ? 'mated' : ''}`} alt="" draggable={false} src={pieceUri(u.type, u.color, pieces)} style={place(u.sq)} />
        ))}
        <div ref={layer} className="fx" aria-hidden />
        {last && checked && <b key={moves.length} className="shout" aria-hidden>{mate ? tr`Skakmat!` : tr`Skak!`}</b>}
        {promo && (
          <div className="promo" role="dialog" aria-label={tr`Pilih promosi`}>
            {(['q', 'r', 'b', 'n'] as const).map((t) => (
              <button key={t} type="button" aria-label={NAMES[t]} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setPromo(null); onMove(promo.from + promo.to + t) }}>
                <img src={pieceUri(t, active ?? 'w', pieces)} alt="" />
              </button>
            ))}
            <button type="button" className="promo-x" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPromo(null)}>{tr`Batal`}</button>
          </div>
        )}
      </div>
    </div>
  )
})

/** Potongan posisi apa pun, hanya untuk dilihat. */
export function Still({ fen, skin, pieces = skin, flip }: { fen: string; skin: string; pieces?: string; flip?: boolean }) {
  const men = useMemo(() => new Chess(fen).board().flat().filter((s) => !!s), [fen])
  return (
    <div className="still" style={{ backgroundImage: `url("${boardUrl(skin)}")` }} aria-hidden>
      {men.map((m) => { const x = 'abcdefgh'.indexOf(m.square[0]), y = 8 - Number(m.square[1]); return <img key={m.square} alt="" src={hdPiece(m.type, m.color, pieces)} style={{ left: `${(flip ? 7 - x : x) * 12.5}%`, top: `${(flip ? 7 - y : y) * 12.5}%` }} /> })}
    </div>
  )
}

export function MiniBoard({ skin, pieces = skin, className = '' }: { skin: string; pieces?: string; className?: string }) {
  const put: [string, Color, number, number][] = [['n', 'b', 0, 0], ['k', 'b', 2, 0], ['p', 'b', 1, 1], ['p', 'w', 2, 2], ['q', 'w', 1, 3], ['n', 'w', 3, 3]]
  return (
    <div className={`mini ${className}`} style={{ backgroundImage: `url("${boardUrl(skin)}")` }} aria-hidden>
      {put.map(([t, c, x, y]) => <img key={`${x}${y}`} alt="" loading="lazy" src={hdPiece(t, c, pieces)} style={{ left: `${x * 25}%`, top: `${y * 25}%` }} />)}
    </div>
  )
}
