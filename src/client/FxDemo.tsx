import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { uciToMove } from '../shared/progress'
import { Board } from './Board'
import { calm } from './Jaka'
import { emblem } from './pusaka'

/** Dua adegan peragaan: langkah biasa, lalu skakmat. Hanya petak a1 sampai d4 yang terlihat. */
const SCENES = [
  { start: '5k2/8/8/8/2p5/8/8/N2Q2K1 w - - 0 1', line: ['a1b3', 'c4b3', 'd1b3', 'f8e8', 'b3c3', 'e8f8', 'c3b2', 'f8e8', 'b2c2'] },
  { start: '8/8/8/8/3Q4/8/k1K5/8 w - - 0 1', line: ['d4b2'] },
].map((s) => { const c = new Chess(s.start); return { ...s, all: s.line.map((u) => c.move(uciToMove(u))) } })
const STEPS = SCENES.flatMap((s, scene) => [0, ...s.line.map((_, i) => i + 1)].map((n) => ({ scene, n, wait: n === 0 ? 700 : scene ? 2400 : /^[ef]8/.test(s.line[n - 1]) ? 250 : 1250 })))
/** Papan kecil yang memperagakan satu efek gerak berulang-ulang. */
export function FxDemo({ id, skin = !id ? 'jati' : id === 'gerhana' ? 'obsidian' : id, pieces = skin }: { id: string; skin?: string; pieces?: string }) {
  const [at, setAt] = useState(0), frozen = calm(), { scene, n, wait } = STEPS[at], { start, all } = SCENES[scene]
  const { chess, moves } = useMemo(() => { const moves = all.slice(0, n), c = new Chess(start); for (const m of moves) c.move(m.san); return { chess: c, moves } }, [scene, n])
  useEffect(() => {
    if (frozen) return
    const t = setTimeout(() => setAt((at + 1) % STEPS.length), wait)
    return () => clearTimeout(t)
  }, [at])
  if (frozen) return <img className="lambang-fx" alt="" src={emblem(id)} />
  return <div className="peraga" inert aria-hidden><Board key={scene} chess={chess} moves={moves} start={start} skin={skin} pieces={pieces} fx={{ w: id, b: id }} movable={null} onMove={() => {}} /></div>
}
