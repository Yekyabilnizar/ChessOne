import { nameOf, tr } from './lang'
import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { linkTo } from '../shared/tautan'
import type { Color } from '../shared/progress'
import type { SharedGame } from '../shared/protocol'
import { Board } from './Board'
import { native, serverUrl } from './env'
import { replay, useMoveSound } from './Game'
import { Jaka, type Mood } from './Jaka'
import { ReportButton } from './Report'
import { REASONS } from './Result'
import { api, getState, setOf, toast, useStore } from './store'
import { study } from './think'
import { Icon } from './ui'

/** Peluang menang putih (0-100) dari skor centipawn; rumus yang dipakai Lichess. */
const chance = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1)
interface Spot { white: number; best: string | null }
type Mark = 'best' | 'good' | 'soft' | 'miss' | 'blunder'
const MARKS: Record<Mark, [string, string]> = { best: [tr`Langkah terbaik`, '★'], good: [tr`Langkah bagus`, ''], soft: [tr`Kurang tepat`, '?!'], miss: [tr`Keliru`, '?'], blunder: [tr`Blunder`, '??'] }

/** Mencari di perangkat dulu, lalu di server. */
async function find(key: string): Promise<SharedGame> {
  const [id, user] = key.split('.'), s = getState(), g = s.recent.find((x) => x.id === id)
  if (g) {
    const w = g.color === 'w', me = s.profile?.name ?? tr`Kamu`
    return { id, mode: g.mode, white: w ? me : g.opponent.name, black: w ? g.opponent.name : me, winner: g.result === 'draw' ? null : (g.result === 'win') === w ? 'w' : 'b', reason: g.reason, moves: g.moves, at: g.at, you: g.color }
  }
  const far = await api<SharedGame>('GET', `/api/game?id=${encodeURIComponent(id)}&u=${encodeURIComponent(user ?? '')}`, undefined, 70000)
  return { ...far, white: nameOf(far.white), black: nameOf(far.black) }
}

export function Replay({ id, onExit }: { id: string; onExit: () => void }) {
  const [game, setGame] = useState<SharedGame | null>(null), [fail, setFail] = useState('')
  useEffect(() => { setGame(null); setFail(''); find(id).then(setGame, (e) => setFail(e?.status ? e.message : tr`Pertandingan ini hanya bisa dibuka saat online.`)) }, [id])
  if (game) return <Study key={id} g={game} link={serverUrl ? linkTo(serverUrl, 'putar', id) : ''} onExit={onExit} />
  return <main className="page"><div className="empty"><p>{fail || tr`Membuka pertandingan…`}</p><button type="button" className="btn plain" onClick={onExit}>{tr`Kembali`}</button></div></main>
}

function Study({ g, link, onExit }: { g: SharedGame; link: string; onExit: () => void }) {
  const { profile: me, net } = useStore(), versus = me?.history.find((h) => h.id === g.id)?.versus
  const { moves } = useMemo(() => replay(g.moves), [g])
  const [ply, setPly] = useState(0), [flip, setFlip] = useState(g.you === 'b'), [auto, setAuto] = useState(false)
  const [spots, setSpots] = useState<Spot[]>([]), [run, setRun] = useState(false)
  const shown = useMemo(() => { const c = new Chess(); const m = moves.slice(0, ply).map((x) => c.move(x.lan)); return { chess: c, moves: m } }, [ply, moves])
  useMoveSound(shown.moves)
  const go = (n: number) => { setAuto(false); setPly(Math.max(0, Math.min(moves.length, n))) }
  useEffect(() => { if (!auto) return; if (ply >= moves.length) return setAuto(false); const t = setTimeout(() => setPly(ply + 1), 900); return () => clearTimeout(t) }, [auto, ply])
  useEffect(() => { const on = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') go(ply - 1); if (e.key === 'ArrowRight') go(ply + 1) }; addEventListener('keydown', on); return () => removeEventListener('keydown', on) }, [ply])

  // Analisis berjalan satu posisi demi satu di Web Worker; grafiknya terisi sambil jalan.
  useEffect(() => {
    if (!run) return
    let off = false
    void (async () => {
      const c = new Chess(), out: Spot[] = []
      for (let i = 0; i <= moves.length && !off; i++) {
        const sign = c.turn() === 'w' ? 1 : -1
        if (c.isCheckmate()) out.push({ white: -sign * 30000, best: null })
        else if (c.isGameOver()) out.push({ white: 0, best: null })
        else { const m = await study(c.fen()); out.push({ white: sign * (m?.score ?? 0), best: m && m.from + m.to + (m.promotion ?? '') }) }
        if (off) return
        setSpots([...out])
        if (i < moves.length) c.move(moves[i].lan)
      }
    })()
    return () => { off = true }
  }, [run])

  const marks = useMemo(() => moves.map((m, i): { mark: Mark; drop: number } | null => {
    const a = spots[i], b = spots[i + 1]
    if (!a || !b) return null
    const s = m.color === 'w' ? 1 : -1, drop = a.best === m.lan ? 0 : Math.max(0, s * (chance(a.white) - chance(b.white)))
    return { drop, mark: a.best === m.lan ? 'best' : drop >= 20 ? 'blunder' : drop >= 10 ? 'miss' : drop >= 5 ? 'soft' : 'good' }
  }), [spots, moves])
  const ready = spots.length > moves.length
  const accuracy = (c: Color) => { const v = marks.filter((m, i) => m && moves[i].color === c).map((m) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * m!.drop) - 3.1669))); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0 }
  const count = (c: Color, k: Mark) => marks.filter((m, i) => m?.mark === k && moves[i].color === c).length

  const now = ply ? marks[ply - 1] : null, before = ply ? spots[ply - 1] : null, last = moves[ply - 1]
  const better = useMemo(() => { if (!before?.best || !last || now?.mark === 'best') return null; try { return new Chess(last.before).move({ from: before.best.slice(0, 2), to: before.best.slice(2, 4), promotion: before.best[4] }).san } catch { return null } }, [before, last, now])
  const say = !run ? tr`Geser langkahnya satu per satu, atau minta aku menganalisis.` : !now ? (ready ? tr`Analisis selesai. Mulai dari langkah pertama.` : tr`Menganalisis, ${Math.round((spots.length / (moves.length + 1)) * 100)}%`) : `${MARKS[now.mark][0]}.${better && now.mark !== 'good' ? tr` Lebih kuat ${better}.` : ''}`
  const mood: Mood = !now ? (run && !ready ? 'pikir' : 'santai') : now.mark === 'blunder' ? 'kaget' : now.mark === 'miss' ? 'sedih' : now.mark === 'best' ? 'senang' : 'santai'
  const white = spots[ply]?.white

  const pgn = () => {
    const c = new Chess()
    c.setHeader('Event', g.mode === 'ranked' ? 'ChessOne Ranked' : 'ChessOne Classic'); c.setHeader('Site', 'ChessOne'); c.setHeader('Date', g.at.slice(0, 10).replaceAll('-', '.'))
    c.setHeader('White', g.white); c.setHeader('Black', g.black); c.setHeader('Result', g.winner === 'w' ? '1-0' : g.winner === 'b' ? '0-1' : '1/2-1/2')
    for (const m of moves) c.move(m.lan)
    return c.pgn()
  }
  const copy = (text: string, ok: string) => navigator.clipboard.writeText(text).then(() => toast(ok), () => toast(tr`Tidak bisa menyalin di perangkat ini.`))
  const share = () => {
    const text = tr`${g.white} lawan ${g.black} di ChessOne`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: text, url: link }).catch(() => {})
    else void copy(link, tr`Tautan pertandingan disalin`)
  }
  const name = (c: Color) => <div className={`plate ${shown.chess.turn() === c && ply < moves.length ? 'turn' : ''}`}><i className={c} /><b>{c === 'w' ? g.white : g.black}</b>{ready && <span>{tr`Akurasi`}{' '}<strong>{accuracy(c)}%</strong></span>}</div>
  const top: Color = flip ? 'w' : 'b'
  return (
    <main className="game study">
      <header className="game-top"><button type="button" className="round" aria-label={tr`Kembali`} onClick={onExit}><Icon n="left" /></button><h1>{tr`Putar ulang`}</h1><button type="button" className="round" aria-label={tr`Balik papan`} onClick={() => setFlip(!flip)}><Icon n="flip" /></button></header>
      <div className="table">
        {name(top)}
        <div className="with-eval">
          {white !== undefined && <span className={`eval ${flip ? 'flip' : ''}`} role="img" aria-label={tr`Peluang putih ${Math.round(chance(white))}%`}><i style={{ height: `${chance(white)}%` }} /></span>}
          <Board chess={shown.chess} moves={shown.moves} skin={me?.board ?? 'jati'} pieces={me ? setOf(me) : undefined} fx={{ [g.you]: me?.fx }} flip={flip} movable={null} onMove={() => {}} />
        </div>
        {name(top === 'w' ? 'b' : 'w')}
      </div>
      <aside className="panel">
        <div className="coach"><Jaka mood={mood} say={say} /><p aria-live="polite">{say}</p></div>
        {run ? <Graph spots={spots} total={moves.length} ply={ply} go={go} /> : <button type="button" className="btn gold wide" disabled={!moves.length} onClick={() => setRun(true)}><Icon n="chart" />{tr`Analisis pertandingan`}</button>}
        {ready && <table className="tally"><thead><tr><th>{g.white}</th><td /><th>{g.black}</th></tr></thead><tbody>{(['best', 'soft', 'miss', 'blunder'] as const).map((k) => <tr key={k} className={k}><td>{count('w', k)}</td><th scope="row">{MARKS[k][0]}</th><td>{count('b', k)}</td></tr>)}</tbody></table>}
        <div className="moves">
          <ol>{moves.map((m, i) => <li key={i}>{i % 2 === 0 && <i>{i / 2 + 1}</i>}<button type="button" className={marks[i]?.mark} aria-current={ply === i + 1} ref={(e) => { if (e && ply === i + 1) { const o = e.closest('ol')!; o.scrollTo({ top: e.offsetTop - o.offsetTop - 60, left: e.offsetLeft - o.offsetLeft - 80 }) } }} onClick={() => go(i + 1)}>{m.san}{marks[i] && <sup>{MARKS[marks[i]!.mark][1]}</sup>}</button></li>)}</ol>
          <div className="nav"><button type="button" aria-label={tr`Awal`} disabled={!ply} onClick={() => go(0)}><Icon n="undo" /></button><button type="button" aria-label={tr`Langkah sebelumnya`} disabled={!ply} onClick={() => go(ply - 1)}><Icon n="left" /></button><button type="button" aria-label={auto ? tr`Berhenti` : tr`Putar otomatis`} onClick={() => { if (ply >= moves.length) setPly(0); setAuto(!auto) }}><Icon n={auto ? 'pause' : 'start'} /></button><button type="button" aria-label={tr`Langkah berikutnya`} disabled={ply >= moves.length} onClick={() => go(ply + 1)}><Icon n="right" /></button></div>
        </div>
        <p className="fine">{tr`${g.winner ? tr`${g.winner === 'w' ? tr`Putih` : tr`Hitam`} menang` : tr`Seri`}, ${REASONS[g.reason]}. ${Math.ceil(moves.length / 2)} langkah.`}</p>
        <div className="row">{link && <button type="button" className="btn plain" onClick={share}><Icon n="share" />{tr`Bagikan`}</button>}<button type="button" className="btn plain" onClick={() => void copy(pgn(), tr`PGN disalin`)}><Icon n="copy" />{tr`Salin PGN`}</button></div>
        {versus === 'player' && net === 'online' && <ReportButton who={{ game: g.id }} name={g.you === 'w' ? g.black : g.white} />}
      </aside>
    </main>
  )
}

/** Grafik peluang menang putih sepanjang pertandingan. */
function Graph({ spots, total, ply, go }: { spots: Spot[]; total: number; ply: number; go: (n: number) => void }) {
  const x = (i: number) => (i / Math.max(1, total)) * 300, pts = spots.map((s, i) => `${x(i).toFixed(1)} ${(100 - chance(s.white)).toFixed(1)}`)
  return (
    <svg className="graph" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={tr`Peluang menang putih di tiap langkah`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); go(Math.round(((e.clientX - b.x) / b.width) * total)) }}>
      <rect width="300" height="100" className="dark" />
      {pts.length > 1 && <path d={`M0 100L${pts.join('L')}L${x(spots.length - 1)} 100Z`} className="light" />}
      <path d="M0 50H300" className="mid" /><path d={`M${x(ply)} 0V100`} className="at" />
    </svg>
  )
}
