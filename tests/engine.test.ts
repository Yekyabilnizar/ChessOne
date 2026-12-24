import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { BOT_LEVELS, Engine } from '../src/shared/engine'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('pembangkit langkah (perft)', () => {
  // Angka acuan standar komunitas catur.
  it.each([
    [START, 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ])('%s kedalaman %i', (fen, depth, nodes) => {
    expect(new Engine(fen).perft(depth)).toBe(nodes)
  })
})

describe('pencarian', () => {
  const best = (fen: string, depth = 5) => new Engine().search(fen, { depth, timeMs: 3000 })!
  it('menemukan skakmat satu langkah', () => {
    const m = best('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')
    expect(m.from + m.to).toBe('a1a8')
  })
  it('menemukan skakmat dua langkah', () => {
    const m = best('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1')
    expect(m.from + m.to).toBe('a1a6')
  })
  it('mengambil menteri yang tidak dijaga', () => {
    const m = best('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', 3)
    expect(m.from + m.to).toBe('e4d5')
  })
  it('mengembalikan null bila tidak ada langkah', () => {
    expect(new Engine().search('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', { depth: 2, timeMs: 100 })).toBeNull()
  })
  it('bot tingkat bawah kadang lengah, bot teratas tidak', () => {
    const fen = '4k3/pp3ppp/8/3q4/4P3/8/PP3PPP/4K3 w - - 0 1', engine = new Engine()
    const taken = (level: number) => Array.from({ length: 40 }, () => engine.search(fen, { ...BOT_LEVELS[level], depth: Math.min(3, BOT_LEVELS[level].depth) })!).filter((m) => m.to === 'd5').length
    expect(taken(0)).toBeLessThan(36)
    expect(taken(4)).toBe(40)
  })
  it('selalu menghasilkan langkah legal dan level atas mengalahkan level bawah', () => {
    const engine = new Engine()
    let score = 0
    for (let g = 0; g < 2; g++) {
      const game = new Chess()
      const history: string[] = []
      while (!game.isGameOver() && history.length < 240) {
        const strong = (game.turn() === 'w') === (g === 0)
        const lvl = BOT_LEVELS[strong ? 3 : 0]
        const m = engine.search(game.fen(), { ...lvl, timeMs: 60, history })!
        history.push(game.fen())
        game.move(m)
      }
      if (game.isCheckmate()) score += (game.turn() === 'b') === (g === 0) ? 1 : -1
    }
    expect(score).toBe(2)
  }, 60000)
})
