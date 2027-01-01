import { tr } from './lang'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { cellOf, DICE_MS, go, HIT_MS, HOME, LAST, options, SIDES, sidesOf, SLIDE_MS, squareOf, walkMs, type Match } from '../shared/selingan'
import { artUrl, hdPiece } from './art'
import { calm } from './Jaka'
import { play } from './sound'

/** Set bidak tiap warna: putih, emas, hitam, merah. */
const SETS = [['mutiara', 'w'], ['majapahit', 'w'], ['majapahit', 'b'], ['parang', 'b']] as const
export const manUri = (side: number, type = 'p') => hdPiece(type, SETS[side][1], SETS[side][0])

const turnBy = (r: number, [x, y]: readonly [number, number]): [number, number] => { for (let i = 0; i < r; i++) [x, y] = [14 - y, x]; return [x, y] }
const spot = ([x, y]: readonly [number, number], n: number): CSSProperties => ({ left: `${(x / n) * 100}%`, top: `${(y / n) * 100}%` })
/** Beberapa bidak di satu petak berdiri agak merapat. */
const HUDDLE = [[[0, 0]], [[-.24, .04], [.24, .04]], [[-.25, .12], [.25, .12], [0, -.2]], [[-.25, .16], [.25, .16], [-.25, -.2], [.25, -.2]]]

type Spot = readonly [number, number]
const STAND = { translate: '0 0', scale: '1' }
/** Rangkaian lompatan: ancang-ancang, melayang, lalu mendarat sedikit tertekan di tiap titik. */
function hops(path: Spot[], high: number, base = path[0]): { body: Keyframe[]; man: Keyframe[] } {
  const n = path.length - 1, to = ([x, y]: Spot) => `${(x - base[0]) * 100}% ${(y - base[1]) * 100}%`, body: Keyframe[] = [], man: Keyframe[] = []
  for (let k = 0; k < n; k++) {
    body.push({ translate: to(path[k]), offset: k / n }, { translate: to(path[k]), offset: (k + .1) / n, easing: 'cubic-bezier(.35, .1, .65, .9)' }, { translate: to(path[k + 1]), offset: (k + .84) / n })
    man.push({ ...STAND, offset: k / n }, { translate: '0 0', scale: '1.08 .9', offset: (k + .1) / n, easing: 'cubic-bezier(.2, .7, .4, 1)' }, { translate: `0 -${high}%`, scale: '.97 1.06', offset: (k + .46) / n, easing: 'cubic-bezier(.6, 0, .85, .4)' }, { translate: '0 0', scale: '1.1 .88', offset: (k + .84) / n })
  }
  body.push({ translate: to(path[n]), offset: 1 }); man.push({ ...STAND, offset: 1 })
  return { body, man }
}

interface Props { match: Match; /** Kursi yang markasnya ditaruh di kiri bawah. */ you: number; /** Kursi yang sedang giliran menurut layar. */ turn: number | null; /** Kursi yang sedang boleh memilih bidak, atau null. */ picking: number | null; onPick: (piece: number) => void; /** Bidaknya sudah sampai dan papannya diam. */ onWalked: (m: Match) => void }
export function SelinganBoard({ match: m, you, turn, picking, onPick, onWalked }: Props) {
  const ludo = m.kind === 'ludo', n = ludo ? 15 : 8, sides = sidesOf(m.seats), spin = ludo ? (3 - sides[you] + 4) % 4 : 0
  /** `moved` adalah bidak yang tempatnya baru diganti di akhir gerakan, jadi tidak boleh bergeser lagi. */
  const [{ at, moved }, setShown] = useState<{ at: number[][]; moved: string[] }>({ at: m.at, moved: [] }), before = useRef(m)
  const field = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null), running = useRef<Animation[]>([]), pending = useRef(false)
  const can = picking === null ? [] : options(m)
  const cell = (seat: number, i: number, p: number): Spot => (ludo ? turnBy(spin, cellOf(sides[seat], p, i)) : squareOf(p))
  const men = at.flatMap((list, seat) => list.map((p, i) => ({ seat, i, p, cell: cell(seat, i, p) })))
  const groups = new Map<string, typeof men>()
  for (const x of men) { const k = String(x.cell); groups.set(k, [...(groups.get(k) ?? []), x]) }

  // Gerakan berjalan di atas posisi lama; posisi barunya dipasang tepat saat gerakan selesai.
  useLayoutEffect(() => { running.current.forEach((a) => a.cancel()); running.current = [] }, [at])
  useLayoutEffect(() => {
    const was = before.current, s = m.last
    before.current = m
    if (was === m) return
    const snap = () => setShown({ at: m.at, moved: m.at.flatMap((l, a) => l.map((_, b) => `${a}.${b}`)) })
    if (m.n !== was.n + 1 || calm() || pending.current) { pending.current = false; return snap() }
    if (s?.piece === undefined) { if (was.at !== m.at && String(was.at) !== String(m.at)) snap(); return }
    const { seat, piece, from = 0, to = 0 } = s, me = `${seat}.${piece}`, timers: number[] = [], later = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)) }
    const el = (key: string) => field.current!.querySelector<HTMLElement>(`[data-man="${key}"]`)!
    const put = (cls: string, [x, y]: Spot, frames: Keyframe[], ms: number, on = layer.current!) => {
      const i = document.createElement('i'); i.className = cls; i.style.left = `${(x / n) * 100}%`; i.style.top = `${(y / n) * 100}%`; on.append(i)
      i.animate(frames, { duration: ms, easing: 'cubic-bezier(.15, .7, .3, 1)', fill: 'forwards' }).onfinish = () => i.remove()
    }
    const ring = (c: Spot, size: number) => { put('ring', c, [{ scale: .5, opacity: 1 }, { scale: size, opacity: 0 }], 520, under.current!); put('glow', c, [{ opacity: .9 }, { opacity: 0 }], 480, under.current!) }
    const shards = (c: Spot, cls: string, far: number) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28 + Math.random() * .6, r = far * (.6 + Math.random() * .6) * 700; put(`shard ${cls}`, c, [{ translate: '0 0', scale: .3, opacity: 1 }, { translate: `${Math.cos(a) * r}% ${Math.sin(a) * r + 120}%`, rotate: `${200 - Math.random() * 400}deg`, scale: .4, opacity: 0 }], 620) } }
    const run = (key: string, frames: { body: Keyframe[]; man: Keyframe[] }, ms: number, easing = 'linear') => {
      const b = el(key), o = { duration: ms, easing, fill: 'forwards' as const }
      running.current.push(b.animate(frames.body, o), b.querySelector('img')!.animate(frames.man, o))
    }

    // Berangkat dari tempatnya berdiri sekarang, termasuk bila sedang berdesakan di satu petak.
    const field0 = field.current!.getBoundingClientRect(), el0 = el(me).getBoundingClientRect()
    const start: Spot = [((el0.left - field0.left) / field0.width) * n, ((el0.top - field0.top) / field0.height) * n]
    const path: Spot[] = [start], leaving = ludo && from === 0
    if (leaving) path.push(cell(seat, piece, 1))
    else for (let i = 1; i <= s.die; i++) path.push(cell(seat, piece, !ludo && from + i > LAST ? 2 * LAST - from - i : from + i))
    const steps = path.length - 1, walk = walkMs(s), each = walk / steps, last = path[steps]
    const lifted: [HTMLElement, string][] = [], lift = (key: string, z: string) => { const e = el(key); lifted.push([e, e.style.zIndex]); e.style.zIndex = z }, lower = () => { for (const [e, z] of lifted.splice(0)) e.style.zIndex = z }
    pending.current = true
    lift(me, '90')
    run(me, hops(path, leaving ? 90 : 42), walk)
    for (let i = 1; i <= steps; i++) later((i - .16) * each, () => play('step'))
    later(walk - .16 * each, () => ring(last, s.hits?.length ? 2.2 : 1.5))

    const end = walk + (s.slide ? SLIDE_MS : 0) + (s.hits?.length ? HIT_MS : 0)
    if (s.slide) later(walk, () => {
      const goal = cell(seat, piece, s.slide!), base = `${(last[0] - start[0]) * 100}% ${(last[1] - start[1]) * 100}%`
      const from0 = (c: Spot) => `${(c[0] - start[0]) * 100}% ${(c[1] - start[1]) * 100}%`
      if (s.slide! > to) {
        play('climb')
        const rungs = 5, f = hops(Array.from({ length: rungs + 1 }, (_, i): Spot => [last[0] + ((goal[0] - last[0]) * i) / rungs, last[1] + ((goal[1] - last[1]) * i) / rungs]), 16, start)
        run(me, f, SLIDE_MS * .88)
      } else {
        play('slither')
        // Digigit sebentar, lalu meluncur mengikuti liukan badan ular sampai ekornya.
        const spine = serpent(to, s.slide!).map(([x, y]): Spot => [x - .5, y - .5])
        run(me, { body: [{ translate: base, offset: 0 }, { translate: base, offset: .18 }, ...spine.map((c, i) => ({ translate: from0(c), offset: .18 + .8 * ((i / (spine.length - 1)) ** .8) })), { translate: from0(goal), offset: 1 }],
          man: [{ ...STAND, rotate: '0deg', offset: 0 }, { scale: '1.1 .85', rotate: '-14deg', offset: .06 }, { scale: '1', rotate: '14deg', offset: .12 }, { scale: '.86', rotate: '-16deg', offset: .3 }, { scale: '.86', rotate: '16deg', offset: .55 }, { scale: '.86', rotate: '-12deg', offset: .8 }, { scale: '1', rotate: '0deg', offset: 1 }] }, SLIDE_MS * .95)
      }
      later(SLIDE_MS * .9, () => ring(goal, 1.6))
    })
    if (s.hits?.length) later(walk - .1 * each, () => {
      play('capture')
      for (const [a, b] of s.hits!) {
        shards(last, ['light', 'gold', 'dark', 'red-bit'][sides[a]], .9)
        // Terpental tinggi dan jatuh kembali di markasnya.
        const key = `${a}.${b}`, v = el(key).getBoundingClientRect(), v0: Spot = [((v.left - field0.left) / field0.width) * n, ((v.top - field0.top) / field0.height) * n], h = cell(a, b, 0), t = `${(h[0] - v0[0]) * 100}% ${(h[1] - v0[1]) * 100}%`
        lift(key, '95')
        run(key, { body: [{ translate: '0 0', easing: 'cubic-bezier(.3, .2, .6, .9)' }, { translate: t }], man: [{ ...STAND, rotate: '0deg', easing: 'ease-out' }, { translate: '0 -130%', scale: '1.15', rotate: '200deg', offset: .5, easing: 'ease-in' }, { translate: '0 0', scale: '1.1 .88', rotate: '360deg', offset: .9 }, { ...STAND, rotate: '360deg' }] }, HIT_MS)
      }
      later(HIT_MS * .9, () => play('step'))
    })
    later(end, () => {
      pending.current = false; lower()
      setShown({ at: m.at, moved: [me, ...(s.hits ?? []).map((h) => h.join('.'))] })
      if (m.at[seat][piece] === (ludo ? HOME : LAST)) { const c = cell(seat, piece, m.at[seat][piece]); play('promote'); shards(c, 'gold', 1.3); ring(c, 2.4) }
      onWalked(m)
    })
    return () => { timers.forEach(clearTimeout); lower() }
  }, [m])

  /** Ketukan pada bidak memilih bidak itu; ketukan di dekatnya memilih yang terdekat, karena petak di HP kecil. */
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!can.length || e.detail === 0) return
    const hit = (e.target as Element).closest<HTMLElement>('.sl-man.live')?.dataset.man
    if (hit) return onPick(Number(hit.split('.')[1]))
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * n - .5, y = ((e.clientY - b.top) / b.height) * n - .5
    const near = men.filter((t) => t.seat === picking && can.includes(t.i)).map((t) => ({ i: t.i, d: Math.hypot(t.cell[0] - x, t.cell[1] - y) })).sort((a, c) => a.d - c.d)[0]
    if (near && near.d < 1.6) onPick(near.i)
  }
  return (
    <div className={`board sl-board ${ludo ? 'sl-ludo' : 'sl-ular'}`}>
      {!ludo && <><div className="ranks" aria-hidden>{[...'87654321'].map((r) => <i key={r}>{r}</i>)}</div><div className="files" aria-hidden>{[...'abcdefgh'].map((f) => <i key={f}>{f}</i>)}</div></>}
      {[0, 1, 2, 3].map((i) => <b key={i} className="gem" aria-hidden />)}
      <div ref={field} className="field" onClick={tap}>
        {ludo ? <LudoGround spin={spin} sides={sides} turn={turn === null ? null : sides[turn]} /> : <div className="sl-ground" aria-hidden><img src={artUrl('selingan-ular')} alt="" draggable={false} /></div>}
        <div ref={under} className="fx under" aria-hidden />
        {can.map((i) => { const p = go(m, i).at[m.turn][i]; return <i key={i} className="sl-dest" style={spot(cell(m.turn, i, p), n)} aria-hidden /> })}
        {men.map((t) => {
          const crowd = groups.get(String(t.cell))!, [dx, dy] = HUDDLE[Math.min(crowd.length, 4) - 1][crowd.indexOf(t) % 4], key = `${t.seat}.${t.i}`
          const home = ludo ? t.p === HOME : t.p === LAST, live = t.seat === picking && can.includes(t.i), side = sides[t.seat], [x, y] = t.cell
          const label = ludo ? tr`Pion ${t.i + 1} ${tr(SIDES[side])}, ${home ? tr`di takhta` : t.p ? tr`${HOME - t.p} langkah lagi` : tr`di markas`}` : tr`Pion ${tr(SIDES[side])}, petak ${t.p}`
          return (
            <button key={key} data-man={key} type="button" className={`sl-man ${live ? 'live' : ''} ${moved.includes(key) ? 'moved' : ''} ${home ? 'home' : ''} ${crowd.length > 1 ? 'crowd' : ''}`} disabled={!live} aria-label={label}
              style={{ ...spot([x + (home && ludo ? 0 : dx), y + (home && ludo ? 0 : dy)], n), width: `${100 / n}%`, zIndex: 10 + Math.round((y + dy) * 4) }} onClick={(e) => { if (e.detail === 0 && live) onPick(t.i) }}>
              <img src={manUri(side, home ? 'q' : 'p')} alt="" draggable={false} />
            </button>
          )
        })}
        <div ref={layer} className="fx" aria-hidden />
      </div>
    </div>
  )
}

/** Papan Ludo hasil render (art/selingan.py), satu gambar untuk tiap arah duduk. Yang hidup di atasnya hanya markas. */
function LudoGround({ spin, sides, turn }: { spin: number; sides: number[]; turn: number | null }) {
  return (
    <div className="sl-ground" aria-hidden>
      <img src={artUrl(`selingan-ludo-${spin}`)} alt="" draggable={false} />
      {[0, 1, 2, 3].map((s) => <div key={s} className={`sl-yard ${sides.includes(s) ? '' : 'off'} ${turn === s ? 'on' : ''}`} style={spot(([[0, 0], [9, 0], [9, 9], [0, 9]] as const)[(s + spin) % 4], 15)} />)}
    </div>
  )
}

const mid = (n: number): Spot => { const [x, y] = squareOf(n); return [x + .5, y + .5] }
/** Liukan badan ular dari kepala ke ekor. Rumusnya sama dengan serpent() di art/selingan.py, supaya bidak meluncur di atas gambarnya. */
function serpent(head: number, tail: number): Spot[] {
  const [a, b] = [mid(head), mid(tail)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), waves = Math.max(1, Math.round(len / 1.7)), flip = head % 4 ? 1 : -1
  return Array.from({ length: 49 }, (_, i) => { const t = i / 48, w = Math.sin(t * Math.PI * 2 * waves) * .2 * flip * Math.min(1, (1 - t) * 4); return [a[0] + dx * t - (dy / len) * w, a[1] + dy * t + (dx / len) * w] })
}

const FACE: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
const MID = 'cubic-bezier(.2, .65, .35, 1)'
/** Dadu gading bertitik hitam di atas baki. `n` berganti setiap kali dilempar; `shaking` selama digenggam atau menunggu hasil dari server. */
export function Dice({ value, n, shaking }: { value: number; n: number; shaking: boolean }) {
  const box = useRef<HTMLSpanElement>(null), cube = useRef<HTMLSpanElement>(null), shade = useRef<HTMLElement>(null), seen = useRef(n), rest = useRef(value), shake = useRef<Animation[]>([])
  const pose = (v: number, k = 0) => `rotateX(${FACE[v][0] + k * 720}deg) rotateY(${FACE[v][1] + k * 360}deg) rotateZ(${k * 360}deg)`
  useEffect(() => {
    if (!shaking || calm()) return
    shake.current = [
      box.current!.animate([{ translate: '0 -6px' }, { translate: '7px -13px' }, { translate: '-6px -9px' }, { translate: '5px -4px' }, { translate: '-7px -12px' }, { translate: '0 -6px' }], { duration: 300, iterations: Infinity }),
      cube.current!.animate([{ transform: pose(rest.current) }, { transform: pose(rest.current, 1) }], { duration: 1100, iterations: Infinity }),
    ]
    return () => { shake.current.forEach((a) => a.cancel()); shake.current = [] }
  }, [shaking])
  useLayoutEffect(() => {
    if (seen.current === n) { rest.current = value; return }
    seen.current = n
    const old = rest.current
    rest.current = value
    if (calm()) return
    play('dice', (DICE_MS * .56) / 1000)
    const o = { duration: DICE_MS }, side = n % 2 ? 1 : -1
    const all = [
      // Terlempar tinggi, jatuh, lalu memantul dua kali makin rendah.
      box.current!.animate([
        { translate: '0 0', scale: '1', offset: 0, easing: 'cubic-bezier(.15, .7, .4, 1)' }, { translate: `${side * 14}px -96px`, scale: '1.18', offset: .28, easing: 'cubic-bezier(.6, 0, .9, .5)' },
        { translate: `${side * 8}px 0`, scale: '1.08 .9', offset: .56, easing: 'cubic-bezier(.2, .7, .5, 1)' }, { translate: `${side * 3}px -24px`, scale: '1.02', offset: .67, easing: 'cubic-bezier(.5, 0, .9, .5)' },
        { translate: '0 0', scale: '1.05 .95', offset: .78, easing: 'cubic-bezier(.2, .7, .5, 1)' }, { translate: '0 -7px', scale: '1', offset: .84, easing: 'ease-in' }, { translate: '0 0', scale: '1', offset: .9 }, { translate: '0 0', scale: '1', offset: 1 }], o),
      cube.current!.animate([{ transform: pose(old), easing: MID }, { transform: pose(value, side), offset: .86 }, { transform: pose(value, side) }], o),
      shade.current!.animate([{ scale: '1', opacity: .7 }, { scale: '.5', opacity: .2, offset: .28 }, { scale: '1.15', opacity: .8, offset: .56 }, { scale: '.85', opacity: .5, offset: .67 }, { scale: '1', opacity: .7, offset: .78 }, { scale: '1', opacity: .7 }], o),
    ]
    const t = window.setTimeout(() => navigator.vibrate?.(14), DICE_MS * .56)
    return () => { clearTimeout(t); all.forEach((a) => a.cancel()) }
  }, [n])
  return (
    <span className="sl-dice" role="img" aria-label={tr`Dadu: ${value}`}><em ref={shade} /><span ref={box} className="sl-toss"><span className="sl-tilt"><span ref={cube} style={{ transform: pose(value) }}>
      {[1, 2, 3, 4, 5, 6].map((v) => <u key={v} className={`d${v}`} />)}
      {[1, 2, 3, 4, 5, 6].map((v) => <i key={v} className={`d${v}`}>{PIPS[v].map((p) => <b key={p} style={{ gridArea: `${Math.ceil(p / 3)} / ${((p - 1) % 3) + 1}` }} />)}</i>)}
    </span></span></span></span>
  )
}
