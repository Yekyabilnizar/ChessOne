/** Teka-teki skakmat. Banknya dibuat dan dibuktikan oleh scripts/puzzles.ts. */
import { Chess } from 'chess.js'
import bank from './puzzles.json'
import { uciToMove, type Color } from './progress'

export interface Puzzle { id: number; fen: string; line: string[]; mate: number; you: Color }
export const PUZZLES: Puzzle[] = (bank as [string, string][]).map(([fen, moves], id) => {
  const line = moves.split(' ')
  return { id, fen, line, mate: (line.length + 1) / 2, you: fen.split(' ')[1] as Color }
})
/** Teka-teki hari ini sama untuk semua pemain. */
export const dailyPuzzle = (day: number) => PUZZLES[(day * 7919) % PUZZLES.length]

/** Langkah pemain ke-`ply`: benar bila sesuai jawaban, atau bila langsung skakmat. */
export function puzzleMove(p: Puzzle, played: string[], uci: string): boolean {
  if (p.line[played.length] === uci) return true
  const c = new Chess(p.fen)
  try { for (const u of [...played, uci]) c.move(uciToMove(u)) } catch { return false }
  return c.isCheckmate()
}
/** Memeriksa jawaban lengkap yang dikirim pemain. */
export function puzzleSolved(p: Puzzle, moves: string[]): boolean {
  if (moves.length > p.line.length || moves.length % 2 === 0) return false
  const c = new Chess(p.fen)
  for (const [i, u] of moves.entries()) {
    if (i % 2 ? u !== p.line[i] : !puzzleMove(p, moves.slice(0, i), u)) return false
    try { c.move(uciToMove(u)) } catch { return false }
  }
  return c.isCheckmate()
}
