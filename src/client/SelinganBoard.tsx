import { tr } from './lang'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { cellOf, HOME, isSafe, LADDERS, LAST, options, SIDES, sidesOf, SLIDE_MS, SNAKES, squareOf, STEP_MS, TRACK, type Match } from '../shared/selingan'
import { boardUrl, hdPiece } from './art'
import { calm } from './Jaka'
import { play } from './sound'

/** Set bidak tiap warna: putih, emas, hitam, merah. */
const SETS = [['mutiara', 'w'], ['majapahit', 'w'], ['majapahit', 'b'], ['parang', 'b']] as const
export const manUri = (side: number, type = 'p') => hdPiece(type, SETS[side][1], SETS[side][0])

/** Menampilkan langkah petak demi petak, lalu naik tangga, turun ular, atau tangkapan. */
function useWalk(m: Match) {
  const [shown, setShown] = useState({ at: m.at, sliding: false }), before = useRef(m)
  useEffect(() => {
    const was = before.current, s = m.last
    before.current = m
    if (was === m) return
    if (m.n !== was.n + 1 || s?.piece === undefined || calm()) { setShown({ at: m.at, sliding: false }); return }
    const { seat, piece, from = 0, to = 0 } = s, path: number[] = []
    if (m.kind === 'ludo' && from === 0) path.push(1)
    else for (let i = 1; i <= s.die; i++) path.push(from + i > LAST && m.kind === 'ular' ? 2 * LAST - from - i : from + i)
    const put = (p: number, sliding = false) => setShown({ at: was.at.map((list, a) => (a === seat ? list.map((x, b) => (b === piece ? p : x)) : list)), sliding })
    const timers = path.map((p, i) => window.setTimeout(() => { put(p); play('move') }, i * STEP_MS))
    const end = path.length * STEP_MS, later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))
    if (s.slide) later(end, () => { put(s.slide!, true); play(s.slide! > to ? 'promote' : 'capture') })
    later(end + (s.slide ? SLIDE_MS : 0), () => {
      setShown({ at: m.at, sliding: !!s.hits?.length })
      if (s.hits?.length) play('capture'); else if (m.at[seat][piece] === (m.kind === 'ludo' ? HOME : LAST)) play('promote')
    })
    return () => timers.forEach(clearTimeout)
  }, [m])
  return shown
}

const turnBy = (r: number, [x, y]: readonly [number, number]): [number, number] => { for (let i = 0; i < r; i++) [x, y] = [14 - y, x]; return [x, y] }
const spot = ([x, y]: readonly [number, number], n: number): CSSProperties => ({ left: `${(x / n) * 100}%`, top: `${(y / n) * 100}%` })
/** Beberapa bidak di satu petak berdiri agak merapat. */
const HUDDLE = [[[0, 0]], [[-.24, .04], [.24, .04]], [[-.25, .12], [.25, .12], [0, -.2]], [[-.25, .16], [.25, .16], [-.25, -.2], [.25, -.2]]]

interface Props { match: Match; skin: string; /** Kursi yang markasnya ditaruh di kiri bawah. */ you: number; /** Kursi yang sedang boleh memilih bidak, atau null. */ picking: number | null; onPick: (piece: number) => void }
export function SelinganBoard({ match: m, skin, you, picking, onPick }: Props) {
  const { at, sliding } = useWalk(m), ludo = m.kind === 'ludo', n = ludo ? 15 : 8, sides = sidesOf(m.seats), spin = ludo ? (3 - sides[you] + 4) % 4 : 0
  const can = picking === null ? [] : options(m)
  const men = at.flatMap((list, seat) => list.map((p, i) => ({ seat, i, p, cell: ludo ? turnBy(spin, cellOf(sides[seat], p, i)) : p ? squareOf(p) : null })))
  const groups = new Map<string, typeof men>()
  for (const x of men) if (x.cell) { const k = String(x.cell); groups.set(k, [...(groups.get(k) ?? []), x]) }
  /** Di HP petaknya kecil, jadi ketukan memilih bidak terdekat yang boleh jalan. */
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!can.length || e.detail === 0) return
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * n - .5, y = ((e.clientY - b.top) / b.height) * n - .5
    const near = men.filter((t) => t.seat === picking && can.includes(t.i)).map((t) => ({ i: t.i, d: Math.hypot(t.cell![0] - x, t.cell![1] - y) })).sort((a, c) => a.d - c.d)[0]
    if (near && near.d < 1.6) onPick(near.i)
  }
  return (
    <div className={`board sl-board ${ludo ? 'sl-ludo' : 'sl-ular'}`}>
      {!ludo && <><div className="ranks" aria-hidden>{[...'87654321'].map((r) => <i key={r}>{r}</i>)}</div><div className="files" aria-hidden>{[...'abcdefgh'].map((f) => <i key={f}>{f}</i>)}</div></>}
      {[0, 1, 2, 3].map((i) => <b key={i} className="gem" aria-hidden />)}
      <div className="field" style={ludo ? undefined : { backgroundImage: `url("${boardUrl(skin)}")` }} onClick={tap}>
        {ludo ? <LudoGround skin={skin} spin={spin} sides={sides} turn={m.winner === null ? sides[m.turn] : null} /> : <LadderGround />}
        {men.map((t) => {
          const crowd = t.cell ? groups.get(String(t.cell))! : [t], [dx, dy] = (HUDDLE[Math.min(crowd.length, 4) - 1] ?? HUDDLE[3])[crowd.indexOf(t) % 4]
          const home = ludo ? t.p === HOME : t.p === LAST, live = t.seat === picking && can.includes(t.i), side = sides[t.seat]
          // Sebelum kocokan pertama, bidak Ular Tangga menunggu di petak a1.
          const [x, y] = t.cell ?? [(t.seat - (m.seats - 1) / 2) * .22, 7.06 ]
          const label = ludo ? tr`Pion ${t.i + 1} ${tr(SIDES[side])}, ${home ? tr`di takhta` : t.p ? tr`${HOME - t.p} langkah lagi` : tr`di markas`}` : tr`Pion ${tr(SIDES[side])}, petak ${t.p}`
          return (
            <button key={`${t.seat}.${t.i}`} type="button" className={`sl-man ${live ? 'live' : ''} ${sliding ? 'slide' : ''} ${home ? 'home' : ''} ${crowd.length > 1 || !t.cell ? 'crowd' : ''}`} disabled={!live} aria-label={label}
              style={{ ...spot([x + (home && ludo ? 0 : dx), y + (home && ludo ? 0 : dy)], n), width: `${100 / n}%`, zIndex: 10 + Math.round((y + dy) * 4) }} onClick={(e) => { if (e.detail === 0 && live) onPick(t.i) }}>
              <img key={t.p} src={manUri(side, home ? 'q' : 'p')} alt="" draggable={false} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

const Rook = () => <svg viewBox="0 0 100 100" aria-hidden><path d="M25 90c-4 0-5-4-3-8l3-6h7c4-9 5-19 5-30l-7-5V19h10v9h6v-9h8v9h6v-9h10v22l-7 5c0 11 1 21 5 30h7l3 6c2 4 1 8-3 8Z" fill="currentColor" /></svg>
const Crown = () => <svg className="sl-crown" viewBox="0 0 30 18" aria-hidden><path d="m3 15-2-11 7 5 7-9 7 9 7-5-2 11ZM3 16h24v2H3Z" fill="currentColor" /></svg>

/** Papan Ludo dari petak papan catur: lintasan selang-seling, petak benteng, markas, dan takhta. */
function LudoGround({ skin, spin, sides, turn }: { skin: string; spin: number; sides: number[]; turn: number | null }) {
  const wood = ([x, y]: [number, number]): CSSProperties => ({ ...spot([x, y], 15), backgroundImage: `url("${boardUrl(skin)}")`, backgroundPosition: `${((x % 8) / 7) * 100}% ${((y % 8) / 7) * 100}%` })
  return (
    <div className="sl-ground" aria-hidden>
      {[0, 1, 2, 3].map((s) => { const [x, y] = [[0, 0], [9, 0], [9, 9], [0, 9]][(s + spin) % 4]; return (
        <div key={s} className={`sl-yard s${s} ${sides.includes(s) ? '' : 'off'} ${turn === s ? 'on' : ''}`} style={spot([x, y], 15)}>{sides.includes(s) && [0, 1, 2, 3].map((i) => <i key={i} />)}</div>
      ) })}
      {TRACK.map((c, i) => <div key={i} className={`sl-cell ${i % 13 === 0 && sides.includes(i / 13) ? `gate s${i / 13}` : ''}`} style={wood(turnBy(spin, c))}>{isSafe(i) && <Rook />}</div>)}
      {[0, 1, 2, 3].flatMap((s) => [52, 53, 54, 55, 56].map((p) => <div key={`${s}.${p}`} className={`sl-cell ${sides.includes(s) ? `lane s${s}` : ''}`} style={wood(turnBy(spin, cellOf(s, p, 0)))} />))}
      <div className="sl-throne">{[0, 1, 2, 3].map((s) => <i key={s} className={sides.includes(s) ? `s${s}` : ''} style={{ rotate: `${(s + spin) * 90}deg` }} />)}<Crown /></div>
    </div>
  )
}

const mid = (n: number): [number, number] => { const [x, y] = squareOf(n); return [x + .5, y + .5] }
const f = (v: number) => v.toFixed(3)
/** Badan ular: meliuk dari kepala dan mengecil ke ekor. */
function serpent(head: number, tail: number) {
  const [a, b] = [mid(head), mid(tail)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, N = 48, waves = Math.max(1, Math.round(len / 1.7)), flip = head % 4 ? 1 : -1
  const spine = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, w = Math.sin(t * Math.PI * 2 * waves) * .2 * flip * Math.min(1, (1 - t) * 4); return [a[0] + dx * t + nx * w, a[1] + dy * t + ny * w] })
  const edge = (k: number) => spine.map(([x, y], i) => { const p = spine[Math.max(0, i - 1)], q = spine[Math.min(N, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), r = k * (.135 - .11 * (i / N) ** 1.6); return `${f(x - ((q[1] - p[1]) / l) * r)} ${f(y + ((q[0] - p[0]) / l) * r)}` })
  return { body: `M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z`, spine: `M${spine.slice(2, -4).map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`, at: a, angle: (Math.atan2(a[1] - spine[3][1], a[0] - spine[3][0]) * 180) / Math.PI }
}
/** Tangga emas dan ular bermahkota di atas papan catur 64 petak. */
function LadderGround() {
  const snakes = useMemo(() => Object.entries(SNAKES).map(([h, t]) => serpent(Number(h), t)), [])
  return (
    <div className="sl-ground" aria-hidden>
      {Array.from({ length: LAST }, (_, i) => <span key={i} className={`sl-num ${i + 1 === LAST ? 'goal' : ''}`} style={spot(squareOf(i + 1), 8)}>{i + 1 === LAST ? <Crown /> : i + 1}</span>)}
      <svg className="sl-art" viewBox="0 0 8 8">
        <defs><linearGradient id="sl-emas" x1="0" x2="1"><stop stopColor="#fbe3a6" /><stop offset=".5" stopColor="#d9a94f" /><stop offset="1" stopColor="#8f6325" /></linearGradient><linearGradient id="sl-sisik" x2="0" y2="1"><stop stopColor="#a8383a" /><stop offset="1" stopColor="#4c1418" /></linearGradient></defs>
        {Object.entries(LADDERS).map(([a, b]) => {
          const [p, q] = [mid(Number(a)), mid(b)], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, w = .17, rungs = Math.round(len / .3)
          const at = (t: number, k: number) => `${f(p[0] + ux * t - uy * k)} ${f(p[1] + uy * t + ux * k)}`
          const d = `${[w, -w].map((k) => `M${at(-.2, k)}L${at(len + .2, k)}`).join('')}${Array.from({ length: rungs }, (_, i) => { const t = (len / (rungs - 1)) * i; return `M${at(t, w)}L${at(t, -w)}` }).join('')}`
          return <g key={a} strokeLinecap="round"><path d={d} stroke="#120d06" strokeWidth=".125" opacity=".75" /><path d={d} stroke="#c8923a" strokeWidth=".075" /><path d={d} stroke="#f8dc9a" strokeWidth=".025" /></g>
        })}
        {snakes.map((s, i) => <g key={i} strokeLinejoin="round">
          <path d={s.body} fill="#0008" transform="translate(.03 .05)" />
          <path d={s.body} fill={i % 2 ? 'url(#sl-sisik)' : '#1d1e23'} stroke="#e2b45f" strokeWidth=".03" />
          <path d={s.spine} fill="none" stroke="#e2b45f" strokeWidth=".055" strokeDasharray=".05 .1" opacity=".85" />
          <g transform={`translate(${s.at[0]} ${s.at[1]}) rotate(${s.angle})`}>
            <path d="M.28 0h.13l.06-.05M.41 0l.06.05" stroke="#d8575a" strokeWidth=".025" fill="none" />
            <path d="M-.16-.12C-.05-.24.2-.2.3-.06Q.33 0 .3.06C.2.2-.05.24-.16.12Z" fill={i % 2 ? '#8f2c30' : '#2a2b31'} stroke="#e2b45f" strokeWidth=".03" />
            <circle cx=".12" cy="-.1" r=".038" fill="#ffe9b5" /><circle cx=".12" cy=".1" r=".038" fill="#ffe9b5" /><circle cx=".13" cy="-.1" r=".016" fill="#000" /><circle cx=".13" cy=".1" r=".016" fill="#000" />
            <path d="M-.1-.1-.02-.06.06-.02V.02L-.02.06-.1.1-.06.03-.12 0-.06-.03Z" fill="url(#sl-emas)" />
          </g>
        </g>)}
      </svg>
    </div>
  )
}

const FACE: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
/** Dadu hitam bertitik emas. `n` berganti setiap kali dikocok. */
export function Dice({ value, n }: { value: number; n: number }) {
  const turns = useRef(0), seen = useRef(n)
  if (seen.current !== n) { seen.current = n; turns.current++ }
  const [x, y] = FACE[value], k = turns.current * 360
  return (
    <span className="sl-dice" role="img" aria-label={tr`Dadu: ${value}`}><span style={{ transform: `rotateX(${x + k * 2}deg) rotateY(${y + k}deg)` }}>
      {[1, 2, 3, 4, 5, 6].map((v) => <i key={v} className={`d${v}`}>{PIPS[v].map((p) => <b key={p} style={{ gridArea: `${Math.ceil(p / 3)} / ${((p - 1) % 3) + 1}` }} />)}</i>)}
    </span></span>
  )
}
