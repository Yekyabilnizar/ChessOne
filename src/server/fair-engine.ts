/**
 * Proses terpisah yang menjalankan Stockfish (paket stockfish.js, GPL-3.0) untuk memeriksa pertandingan yang sudah selesai.
 * Paket itu dibuat untuk Web Worker, jadi onmessage dan postMessage disediakan di sini.
 */
import { createRequire } from 'node:module'
import { setPriority } from 'node:os'
import { dirname } from 'node:path'

try { setPriority(19) } catch { /* sistem ini tidak mengizinkan */ }
const load = createRequire(import.meta.url), file = load.resolve('stockfish.js'), g = globalThis as any
let score = 0
// Tanpa fetch, mesinnya membaca berkas wasm dari folder kerja.
delete g.fetch
process.chdir(dirname(file))
g.postMessage = (line: string) => {
  const s = / score (cp|mate) (-?\d+)\b(?! (?:upper|lower)bound)/.exec(line)
  if (s) score = s[1] === 'cp' ? Number(s[2]) : Number(s[2]) > 0 ? 10000 : -10000
  const best = /^bestmove (\S+)/.exec(line)?.[1]
  if (best) process.send!({ best, score })
}
load(file)
const tell = (data: string) => g.onmessage({ data })
tell('uci'); tell('setoption name Hash value 16')
process.on('message', ({ moves, only, nodes }: { moves: string[]; only?: string; nodes: number }) => {
  tell(`position startpos moves ${moves.join(' ')}`)
  tell(`go nodes ${nodes}${only ? ` searchmoves ${only}` : ''}`)
})
process.on('disconnect', () => process.exit(0))
