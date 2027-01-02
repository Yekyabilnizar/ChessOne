import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { EN } from '../src/client/en'
import { Engine } from '../src/shared/engine'
import { applyLesson, CHAPTERS, LESSON_XP, LESSONS, lessonSolved, ripeChapters, stepDone, stepHint, stepMove, walk, type Step } from '../src/shared/lessons'
import { LESSON_COUNT, newProfile, uciToMove } from '../src/shared/progress'

/** Menjawab satu tugas hanya dengan mengikuti petunjuknya. */
const solve = (s: Step) => {
  const out: string[] = []
  while (!stepDone(s, out) && out.length < 20) { const h = stepHint(s, out); if (!h) break; out.push(h) }
  return out
}
const steps = LESSONS.flatMap((l) => l.steps.map((s, i) => [`${l.id} ${i + 1}`, s] as const))
/** Tugas yang sengaja meminta satu cara dari beberapa langkah yang sama-sama baik. */
const GUIDED = new Set(['skak 1', 'skak 2', 'rokade 1', 'rokade 2', 'enpassant 1', 'pembukaan 1', 'pembukaan 2', 'pembukaan 3', 'belakang 2'])

describe('kelas catur', () => {
  it('jumlah pelajaran dan nama uniknya cocok', () => { expect(LESSONS.length).toBe(LESSON_COUNT); expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length) })
  it.each(steps)('%s bisa diselesaikan lewat petunjuk', (_, s) => { const a = solve(s); expect(stepDone(s, a)).toBe(true) })
  it('setiap pelajaran lolos pemeriksaan server, jawaban yang kurang ditolak', () => {
    for (const l of LESSONS) {
      const a = l.steps.map(solve)
      expect(lessonSolved(l, a), l.id).toBe(true)
      expect(lessonSolved(l, a.slice(1)), l.id).toBe(false)
      expect(lessonSolved(l, [[], ...a.slice(1)]), l.id).toBe(false)
    }
    expect(lessonSolved(LESSONS[0], [['a1h8'], ['a1a5', 'a5h5']])).toBe(false)
    expect(lessonSolved(LESSONS[0], null)).toBe(false)
  })
  it.each(steps.filter(([n, s]) => s.line && !GUIDED.has(n)))('%s: jawabannya memang langkah terbaik', (_, s) => {
    const fen = new Chess(s.fen)
    for (let i = 0; i < s.line!.length; i += 2) {
      const best = new Engine().search(fen.fen(), { depth: 6, timeMs: 1500 })!
      expect(stepMove(s, s.line!.slice(0, i), best.from + best.to + (best.promotion ?? '')), `${fen.fen()} ${best.from}${best.to}`).toBe(true)
      fen.move(uciToMove(s.line![i])); if (s.line![i + 1]) fen.move(uciToMove(s.line![i + 1]))
    }
  })
  it('skakmat lain diterima, langkah lain ditolak', () => {
    const s = LESSONS.find((l) => l.id === 'remis')!.steps
    expect(stepMove(s[1], [], 'h2b8')).toBe(true)
    expect(stepMove(s[0], [], 'c1c7')).toBe(false)
    expect(walk(s[0], ['c1c7'])!.chess.isStalemate()).toBe(true)
  })
  it('XP sekali saja, hadiah bab siap setelah semua pelajarannya selesai', () => {
    let p = newProfile('a', 'Sari')
    for (const l of CHAPTERS[0].lessons) { expect(ripeChapters(p)).toEqual([]); p = applyLesson(applyLesson(p, l.id), l.id) }
    expect(p.xp).toBe(CHAPTERS[0].lessons.length * LESSON_XP)
    expect(ripeChapters(p).map((c) => c.id)).toEqual(['bidak'])
    expect(applyLesson(p, 'tidak-ada')).toBe(p)
    for (const l of LESSONS) p = applyLesson(p, l.id)
    expect(p.achievements.lulus).toBeTruthy()
  })
  it('semua tulisannya punya terjemahan Inggris', () => {
    const all = CHAPTERS.flatMap((c) => [c.name, c.blurb, ...c.lessons.flatMap((l) => [l.name, l.intro, ...l.steps.flatMap((s) => [s.ask, s.done, s.miss])])])
    expect(all.filter((x) => x && !(x in EN))).toEqual([])
  })
})
