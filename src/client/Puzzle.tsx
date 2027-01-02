import { tr } from './lang'
import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { dayNumber, PUZZLE_XP, puzzleStreak, uciToMove } from '../shared/progress'
import { dailyPuzzle, puzzleMove, PUZZLES, type Puzzle } from '../shared/puzzles'
import { Board } from './Board'
import { useMoveSound } from './Game'
import { Jaka, type Mood } from './Jaka'
import { play } from './sound'
import { setOf, solveDaily, useStore } from './store'
import { Hero, Icon, Segments } from './ui'

/** Bagian yang dipilih dari halaman kelas catur. */
export const MODE = 'chessone.teka'
const KEY = 'chessone.latihan'
const loadDone = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return new Set() } }
const HARI = [tr`Sen`, tr`Sel`, tr`Rab`, tr`Kam`, tr`Jum`, tr`Sab`, tr`Min`]

export function PuzzlePage() {
  const from = sessionStorage.getItem(MODE)
  const p = useStore().profile!
  const [today] = useState(dayNumber)
  const [mode, setMode] = useState<'daily' | 'train'>(from === 'train' ? 'train' : 'daily'), [mate, setMate] = useState(2), [done, setDone] = useState(loadDone), [at, setAt] = useState(0)
  const pool = useMemo(() => PUZZLES.filter((q) => q.mate === mate), [mate])
  const solvedToday = (p.puzzle?.last ?? 0) >= today
  const puzzle = mode === 'daily' ? dailyPuzzle(today) : pool[at % pool.length]
  useEffect(() => sessionStorage.removeItem(MODE), [])
  // Latihan dilanjutkan dari soal pertama yang belum terjawab.
  useEffect(() => { const i = pool.findIndex((q) => !done.has(q.fen)); setAt(Math.max(0, i)) }, [pool])
  const solved = (moves: string[]) => {
    if (mode === 'daily') return solveDaily(today, moves)
    const next = new Set(done).add(puzzle.fen)
    setDone(next)
    try { localStorage.setItem(KEY, JSON.stringify([...next])) } catch { /* penyimpanan diblokir */ }
  }
  const streak = puzzleStreak(p, today), week = today - ((today + 3) % 7)
  return (
    <div className="page puzzles">
      <Hero title={tr`Teka-teki`} text={mode === 'daily' ? tr`Satu soal baru setiap hari. Jawab untuk mendapat ${PUZZLE_XP} XP.` : tr`Asah hitunganmu, dari mat 1 sampai mat 3 langkah.`} look="teka" piece="jati-wn"><Segments<'daily' | 'train' | 'learn'> label={tr`Jenis teka-teki`} value={mode} options={[['daily', tr`Hari ini`], ['train', tr`Latihan`], ['learn', tr`Belajar`]]} onChange={(m) => { if (m === 'learn') location.hash = 'belajar'; else setMode(m) }} /></Hero>
      <Solver key={puzzle.fen} puzzle={puzzle} already={mode === 'daily' && solvedToday} onSolved={solved}
        next={mode === 'train' ? () => setAt(at + 1) : () => setMode('train')} nextLabel={mode === 'train' ? tr`Soal berikutnya` : tr`Lanjut latihan`}>
        {mode === 'daily' ? <section className="streak">
          <div><strong>{streak}</strong><span>{tr`hari beruntun`}<small>{tr`Terbaik ${p.puzzle?.best ?? 0}. Setiap jawaban harian memberi ${PUZZLE_XP} XP.`}</small></span></div>
          <ol>{HARI.map((h, i) => { const d = week + i, hit = !!p.puzzle && d <= p.puzzle.last && d > p.puzzle.last - p.puzzle.streak; return <li key={h} className={`${hit ? 'hit' : ''} ${d === today ? 'now' : ''}`}><i>{hit && <Icon n="check" />}</i>{h}</li> })}</ol>
        </section> : <section className="train">
          <Segments label={tr`Panjang jawaban`} value={mate} options={[[1, tr`Mat 1`], [2, tr`Mat 2`], [3, tr`Mat 3`]]} onChange={setMate} />
          <p>{tr`${pool.filter((q) => done.has(q.fen)).length} dari ${pool.length} soal terjawab`}</p>
        </section>}
      </Solver>
    </div>
  )
}

function Solver({ puzzle, already, onSolved, next, nextLabel, children }: { puzzle: Puzzle; already: boolean; onSolved: (moves: string[]) => void; next: () => void; nextLabel: string; children: React.ReactNode }) {
  const me = useStore().profile!
  const [played, setPlayed] = useState<string[]>([]), [state, setState] = useState<'play' | 'wrong' | 'done'>('play'), [help, setHelp] = useState(0)
  const { chess, moves } = useMemo(() => { const chess = new Chess(puzzle.fen); return { chess, moves: played.map((u) => chess.move(uciToMove(u))) } }, [played, puzzle])
  useMoveSound(moves)
  const mine = played.length % 2 === 0 && state !== 'done', side = puzzle.you === 'w' ? tr`Putih` : tr`Hitam`
  // Balasan lawan mengikuti pertahanan terlama yang sudah dihitung.
  useEffect(() => {
    if (mine || state === 'done') return
    const t = setTimeout(() => setPlayed([...played, puzzle.line[played.length]]), 520)
    return () => clearTimeout(t)
  }, [played, state])
  const move = (uci: string) => {
    if (!puzzleMove(puzzle, played, uci)) { setState('wrong'); play('lose'); return }
    const all = [...played, uci], c = new Chess(puzzle.fen)
    for (const u of all) c.move(uciToMove(u))
    setPlayed(all); setHelp(0)
    if (c.isCheckmate()) { setState('done'); play('win'); onSolved(all) } else setState('play')
  }
  const want = puzzle.line[played.length], left = Math.ceil((puzzle.line.length - played.length) / 2)
  const say = state === 'done' ? tr`Skakmat. Hitunganmu tepat.` : state === 'wrong' ? tr`Belum tepat. Cari langkah yang tidak memberi lawan jalan keluar.` : played.length ? tr`Bagus. Selesaikan dalam ${left} langkah lagi.` : already ? tr`Teka-teki hari ini sudah kamu jawab. Boleh dicoba lagi.` : tr`Periksa semua skak dulu, lalu hitung balasannya.`
  const mood: Mood = state === 'done' ? 'senang' : state === 'wrong' ? 'kaget' : played.length ? 'senang' : 'pikir'
  return (
    <div className="solver">
      <div className={`solver-board ${state}`}><Board chess={chess} moves={moves} start={puzzle.fen} skin={me.board} pieces={setOf(me)} fx={{ [puzzle.you]: me.fx }} flip={puzzle.you === 'b'} movable={mine ? puzzle.you : null}
        hint={help && mine ? { from: want.slice(0, 2), to: help > 1 ? want.slice(2, 4) : want.slice(0, 2) } : null} onMove={move} /></div>
      <aside>
        <div className="task"><Jaka mood={mood} say={say} /><div><h2>{tr`${side} jalan, skakmat dalam ${puzzle.mate} langkah`}</h2><p aria-live="polite">{say}</p></div></div>
        <div className="row">
          {state === 'done' ? <><button type="button" className="btn plain" onClick={() => { setPlayed([]); setState('play') }}><Icon n="undo" />{tr`Ulangi`}</button><button type="button" className="btn gold" onClick={next}>{nextLabel}</button></>
            : <button type="button" className="btn plain" disabled={!mine || help > 1} onClick={() => setHelp(help + 1)}><Icon n="bulb" />{help ? tr`Tunjukkan tujuannya` : tr`Petunjuk`}</button>}
        </div>
        {children}
      </aside>
    </div>
  )
}
