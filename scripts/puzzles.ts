/**
 * Membuat bank teka-teki: skakmat 1, 2, dan 3 langkah dari posisi pertandingan antar-bot.
 * Tiap teka-teki dibuktikan tuntas (semua balasan diperiksa) dan langkah pertamanya satu-satunya jawaban.
 * Pakai: npx tsx scripts/puzzles.ts detik benih > hasil.json
 */
import { Chess } from 'chess.js'
import { BOT_LEVELS, Engine } from '../src/shared/engine'

const secs = Number(process.argv[2] ?? 60)
let seed = Number(process.argv[3] ?? 1)
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
Math.random = rnd
const e = new Engine() as any
const FILE = 'abcdefgh', sq = (s: number) => FILE[s & 7] + ((s >> 4) + 1)
let nodes = 0
class Heavy extends Error {}

const legal = (): number[] => (e.gen(false) as number[]).filter((m) => { const ok = e.make(m); if (ok) e.unmake(); return ok })
/** Langkah penyerang yang memaksa mat dalam n langkah; berhenti setelah `max` ditemukan. */
function mates(n: number, max: number): number[] {
  const out: number[] = []
  for (const m of legal()) {
    e.make(m)
    const ok = defended(n)
    e.unmake()
    if (ok) { out.push(m); if (out.length >= max) break }
  }
  return out
}
/** Benar bila pihak yang bertahan sudah mat, atau semua balasannya kalah dalam n-1 langkah. */
function defended(n: number): boolean {
  if (++nodes > 3e6) throw new Heavy()
  const check = e.inCheck(e.side), replies = legal()
  if (!replies.length) return check
  if (n === 1) return false
  for (const r of replies) { e.make(r); const lost = mates(n - 1, 1).length > 0; e.unmake(); if (!lost) return false }
  return true
}
const PROMO = ['', '', 'n', 'b', 'r', 'q']
const uci = (m: number) => sq(m & 127) + sq((m >> 7) & 127) + (PROMO[(m >> 14) & 7] ?? '')

/** Menyusun jawaban: balasan bertahan paling lama, dan tiap langkah penyerang (selain mat terakhir) harus satu-satunya. */
function line(n: number): string[] | null {
  const best = mates(n, 2)
  if (best.length !== 1 && n > 1) return null
  const m = best[0], key = uci(m)
  if (n === 1) return [key]
  e.make(m)
  let tail: string[] | null = null
  for (const r of legal()) {
    e.make(r)
    if (!mates(n - 1, 1).length || (n > 2 && mates(n - 2, 1).length)) { e.unmake(); continue }
    if (n === 2 || mates(n - 1, 2).length === 1) { const rest = line(n - 1); if (rest) tail = [uci(r), ...rest] }
    e.unmake()
    if (tail) break
  }
  e.unmake()
  return tail && [key, ...tail]
}

const found = new Map<string, [string, string]>(), end = Date.now() + secs * 1000, probe = new Engine(), want = [0, 40, 110, 70], have = [0, 0, 0, 0]
while (Date.now() < end) {
  const c = new Chess(), lv = [0, 1].map(() => BOT_LEVELS[Math.floor(rnd() * 3)])
  let taken = 0
  while (!c.isGameOver() && c.history().length < 140 && taken < 2 && Date.now() < end) {
    const m = probe.search(c.fen(), { ...lv[c.turn() === 'w' ? 0 : 1], timeMs: 40 })!
    const men = c.fen().split(' ')[0].replace(/[^a-z]/gi, '').length
    if (c.history().length > 14 && men >= 8) {
      const s = probe.search(c.fen(), { depth: 5, timeMs: 60 })!
      if (s.score > 29000) {
        for (const n of [1, 2, 3]) {
          e.load(c.fen()); nodes = 0
          try {
            if (!mates(n, 1).length) continue
            const l = have[n] < want[n] && mates(n, 2).length === 1 ? line(n) : null
            if (l && !found.has(c.fen())) { found.set(c.fen(), [c.fen(), l.join(' ')]); have[n]++; taken++ }
          } catch (x) { if (!(x instanceof Heavy)) throw x }
          break
        }
      }
    }
    c.move(m)
  }
}
console.log(JSON.stringify([...found.values()]))
console.error(have.join(' '))
