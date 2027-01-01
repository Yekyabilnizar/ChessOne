import { describe, expect, it } from 'vitest'
import { begin, cellOf, choose, forced, go, HOME, isSafe, LADDERS, LAST, options, ranking, ringOf, roll, SNAKES, squareOf, TRACK, type Kind, type Match } from '../src/shared/selingan'

const set = (m: Match, at: number[][], turn = 0): Match => ({ ...m, at, turn })
/** Dadu acak yang bisa diulang. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + Math.floor((seed / 2147483648) * 6) }
function finish(kind: Kind, seats: number, pawns: number, seed: number) {
  const d = dice(seed); let m = begin(kind, seats, pawns)
  while (m.winner === null && m.n < 20000) m = m.dice === null ? roll(m, d()) : go(m, choose(m))
  return m
}

describe('Ludo', () => {
  it('lintasannya 52 petak berbeda yang bersambung, dan petak keluar ada di tempatnya', () => {
    expect(new Set(TRACK.map(String)).size).toBe(52)
    TRACK.forEach(([x, y], i) => { const [a, b] = TRACK[(i + 1) % 52]; expect(Math.max(Math.abs(a - x), Math.abs(b - y))).toBe(1) })
    expect([0, 1, 2, 3].map((s) => cellOf(s, 1, 0))).toEqual([[1, 6], [8, 1], [13, 8], [6, 13]])
    // Lorong sendiri menyambung dari petak lintasan terakhir.
    for (const s of [0, 1, 2, 3]) { const [a, b] = cellOf(s, 51, 0), [c, d] = cellOf(s, 52, 0); expect(Math.abs(a - c) + Math.abs(b - d)).toBe(1) }
  })
  it('hanya angka 6 yang mengeluarkan pion, dan memberi giliran lagi', () => {
    const m = begin('ludo', 4)
    expect(roll(m, 3)).toMatchObject({ turn: 1, dice: null, last: { pass: 'buntu' } })
    const six = roll(m, 6)
    expect(forced(six)).toBe(0)
    expect(go(six, 0)).toMatchObject({ turn: 0, dice: null, at: [[1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]] })
  })
  it('enam tiga kali beruntun menghanguskan giliran', () => {
    let m = go(roll(begin('ludo', 2), 6), 0)
    m = go(roll(m, 6), 0)
    expect(roll(m, 6)).toMatchObject({ turn: 1, dice: null, sixes: 0, last: { pass: 'tiga-enam' } })
  })
  it('menangkap pion lawan di petak biasa, tetapi tidak di petak benteng', () => {
    const m = begin('ludo', 2)
    // Kursi kedua memakai sisi 2, jadi petaknya bergeser 26.
    expect(ringOf(0, 30)).toBe(ringOf(2, 4))
    const hit = go(roll(set(m, [[28, 0, 0, 0], [4, 0, 0, 0]]), 2), 0)
    expect(hit).toMatchObject({ at: [[30, 0, 0, 0], [0, 0, 0, 0]], turn: 0, last: { hits: [[1, 0]] } })
    expect(isSafe(ringOf(0, 9))).toBe(true)
    expect(go(roll(set(m, [[7, 0, 0, 0], [35, 0, 0, 0]]), 2), 0)).toMatchObject({ at: [[9, 0, 0, 0], [35, 0, 0, 0]], turn: 1 })
  })
  it('takhta harus pas dan semua pion harus masuk untuk menang', () => {
    const m = set(begin('ludo', 2, 2), [[HOME, 54], [0, 0]])
    expect(options({ ...m, dice: 4 })).toEqual([])
    expect(go(roll(m, 3), 1)).toMatchObject({ winner: 0 })
  })
  it('komputer memilih menangkap daripada sekadar maju', () => {
    expect(choose(roll(set(begin('ludo', 2), [[40, 28, 0, 0], [4, 0, 0, 0]]), 2))).toBe(1)
  })
})

describe('Ular Tangga', () => {
  it('papannya berkelok dari a1 dan tangga atau ular tidak saling bersambung', () => {
    expect([1, 8, 9, 16, 17, 64].map(squareOf)).toEqual([[0, 7], [7, 7], [7, 6], [0, 6], [0, 5], [0, 0]])
    const all = { ...LADDERS, ...SNAKES }, ends = Object.values(all), starts = Object.keys(all).map(Number)
    expect(ends.filter((e) => starts.includes(e))).toEqual([])
    expect(new Set([...ends, ...starts]).size).toBe(ends.length * 2)
    for (const [a, b] of Object.entries(LADDERS)) expect(b).toBeGreaterThan(Number(a))
    for (const [a, b] of Object.entries(SNAKES)) expect(b).toBeLessThan(Number(a))
  })
  it('naik tangga, turun ular, dan memantul dari 64', () => {
    const m = begin('ular', 2)
    expect(go(roll(m, 1), 0)).toMatchObject({ at: [[17], [1]], turn: 1, last: { to: 2, slide: 17 } })
    expect(go(roll(set(m, [[25], [0]]), 1), 0)).toMatchObject({ at: [[8], [0]] })
    expect(go(roll(set(m, [[61], [0]]), 4), 0)).toMatchObject({ at: [[63], [0]], winner: null, last: { bounce: true } })
    expect(go(roll(set(m, [[61], [0]]), 3), 0)).toMatchObject({ at: [[LAST], [0]], winner: 0 })
  })
})

it('semua permainan selesai dengan satu pemenang dan lamanya wajar', () => {
  for (const [kind, pawns, max] of [['ludo', 4, 1400], ['ludo', 2, 900], ['ular', 1, 500]] as const) for (const seats of [2, 3, 4]) {
    const turns: number[] = []
    for (let seed = 1; seed <= 40; seed++) { const m = finish(kind, seats, pawns, seed * 7919); expect(m.winner).not.toBeNull(); expect(ranking(m)[0]).toBe(m.winner); turns.push(m.n) }
    turns.sort((a, b) => a - b)
    expect(turns[20]).toBeLessThan(max)
  }
})
