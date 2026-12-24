import type { Chess, Move, Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Color } from '../shared/progress'
import { boardUri, pieceUri, SKIN_ART } from './art'

const NAMES: Record<string, string> = { p: 'pion', n: 'kuda', b: 'gajah', r: 'benteng', q: 'menteri', k: 'raja' }
interface Unit { id: string; type: string; color: Color; sq: string }

/** Mengikuti tiap bidak dari petak awalnya, supaya perpindahannya bisa dianimasikan. */
function track(moves: Move[]): Unit[] {
  const at = new Map<string, Unit>()
  'rnbqkbnr'.split('').forEach((type, i) => {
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
  flip?: boolean
  /** Warna yang boleh digerakkan sekarang; null berarti papan hanya ditonton. */
  movable: Color | null
  hint?: { from: string; to: string } | null
  onMove: (uci: string) => void
}

export function Board({ chess, moves, skin, flip = false, movable, hint, onMove }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null)
  const drag = useRef<{ el: HTMLElement; from: string; moved: boolean; wasSel: boolean; x: number; y: number } | null>(null)
  const units = useMemo(() => track(moves), [moves])
  const last = moves.at(-1)
  const art = SKIN_ART[skin]
  const active = movable && chess.turn() === movable ? movable : null

  useEffect(() => { setSel(null); setPromo(null) }, [moves, movable])
  const targets = useMemo(() => new Set(sel && active ? chess.moves({ square: sel as Square, verbose: true }).map((m) => m.to as string) : []), [sel, active, chess, moves])
  const checked = chess.inCheck() ? units.find((u) => u.type === 'k' && u.color === chess.turn())?.sq : null

  const pos = (sq: string) => {
    const f = 'abcdefgh'.indexOf(sq[0]), r = 8 - Number(sq[1])
    return flip ? [7 - f, 7 - r] : [f, r]
  }
  const place = (sq: string): CSSProperties => { const [x, y] = pos(sq); return { transform: `translate(${x * 100}%, ${y * 100}%)` } }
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
    const b = ref.current!.getBoundingClientRect(), s = b.width / 8
    d.el.classList.add('drag')
    d.el.style.transform = `translate(${e.clientX - b.left - s / 2}px, ${e.clientY - b.top - s / 2 - (e.pointerType === 'touch' ? s * 0.45 : 0)}px)`
  }
  function up(e: PointerEvent) {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) { if (d.wasSel) setSel(null); return }
    d.el.classList.remove('drag')
    d.el.style.transform = place(d.from).transform as string
    const to = e.type === 'pointerup' ? squareAt(e) : null
    if (to && to !== d.from) tryMove(d.from, to)
  }

  const cells = Array.from({ length: 64 }, (_, i) => { const f = i % 8, r = i >> 3; return flip ? 'hgfedcba'[f] + (r + 1) : 'abcdefgh'[f] + (8 - r) })
  const files = flip ? 'hgfedcba' : 'abcdefgh', ranks = flip ? '12345678' : '87654321'
  return (
    <div className="board" style={{ '--frame': art.frame, '--edge': art.edge, '--coord': art.coord, '--glow': art.glow } as CSSProperties}>
      <div className="ranks" aria-hidden>{[...ranks].map((r) => <i key={r}>{r}</i>)}</div>
      <div className="files" aria-hidden>{[...files].map((f) => <i key={f}>{f}</i>)}</div>
      <div ref={ref} className={`field ${active ? 'live' : ''}`} style={{ backgroundImage: `url("${boardUri(skin)}")` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="cells">
          {cells.map((sq) => {
            const p = chess.get(sq as Square)
            const cls = [last && (sq === last.from || sq === last.to) && 'last', sq === sel && 'sel', sq === checked && 'check', targets.has(sq) && (p ? 'take' : 'dot'), hint && (sq === hint.from || sq === hint.to) && 'hint'].filter(Boolean).join(' ')
            return <button key={sq} type="button" className={cls} aria-label={`${sq}${p ? `, ${NAMES[p.type]} ${p.color === 'w' ? 'putih' : 'hitam'}` : ''}`} onClick={(e) => { if (e.detail === 0) choose(sq) }} />
          })}
        </div>
        {units.map((u) => (
          <img key={u.id} data-sq={u.sq} className="piece" alt="" draggable={false} src={pieceUri(u.type, u.color, skin)} style={place(u.sq)} />
        ))}
        {promo && (
          <div className="promo" role="dialog" aria-label="Pilih promosi">
            {(['q', 'r', 'b', 'n'] as const).map((t) => (
              <button key={t} type="button" aria-label={NAMES[t]} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setPromo(null); onMove(promo.from + promo.to + t) }}>
                <img src={pieceUri(t, active ?? 'w', skin)} alt="" />
              </button>
            ))}
            <button type="button" className="promo-x" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPromo(null)}>Batal</button>
          </div>
        )}
      </div>
    </div>
  )
}

export function MiniBoard({ skin, className = '' }: { skin: string; className?: string }) {
  const a = SKIN_ART[skin]
  const put: [string, Color, number, number][] = [['n', 'b', 0, 0], ['k', 'b', 2, 0], ['p', 'b', 1, 1], ['p', 'w', 2, 2], ['q', 'w', 1, 3], ['n', 'w', 3, 3]]
  return (
    <div className={`mini ${className}`} style={{ background: `url("${boardUri(skin, 4)}") 0/100%`, borderColor: a.frame, boxShadow: `0 6px 0 ${a.edge}` }} aria-hidden>
      {put.map(([t, c, x, y]) => <img key={`${x}${y}`} alt="" src={pieceUri(t, c, skin)} style={{ left: `${x * 25}%`, top: `${y * 25}%` }} />)}
    </div>
  )
}
