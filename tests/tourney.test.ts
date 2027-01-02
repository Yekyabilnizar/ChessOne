import { describe, expect, it } from 'vitest'
import { advance, begin, findMatch, pathOf, record, rivalIn, roundsOf, sides, standings, tree, type CupState, type Format } from '../src/shared/tourney'

const T0 = Date.parse('2026-12-24T00:00:00Z')
const make = (n: number, format: Format, rounds = 4): CupState => {
  const s: CupState = { rules: { name: 'Uji', blurb: '', format, minutes: 10, window: 60, size: 32, rounds, access: 'umum', startAt: null }, status: 'buka', players: [], gone: [], rounds: [], champion: null }
  begin(s, Array.from({ length: n }, (_, i) => `p${i + 1}`), T0)
  return s
}
const seed = (id: string) => Number(id.slice(1))
/** Memainkan sampai selesai; unggulan lebih tinggi selalu menang. */
const finish = (s: CupState) => {
  for (let i = 0; s.status === 'jalan' && i < 1000; i++) { const m = s.rounds.at(-1)!.matches.find((m) => !m.win)!; record(s, m, `g${i}`, seed(m.w) < seed(m.b!) ? m.w : m.b, T0) }
  return s
}

describe('turnamen', () => {
  for (const n of [3, 4, 5, 6, 7, 8, 13, 16, 32]) {
    it(`gugur dengan ${n} pemain: unggulan 1 dan 2 bertemu di final`, () => {
      const s = finish(make(n, 'gugur'))
      expect(s.status).toBe('selesai'); expect(s.champion).toBe('p1'); expect(s.rounds.length).toBe(roundsOf(s))
      expect(sides(s.rounds.at(-1)!.matches[0]).sort()).toEqual(['p1', 'p2'])
    })
    it(`liga dengan ${n} pemain: semua bertemu tepat sekali dan warnanya seimbang`, () => {
      const s = finish(make(n, 'liga')), games = s.rounds.flatMap((r) => r.matches).filter((m) => m.b)
      expect(s.champion).toBe('p1'); expect(games.length).toBe((n * (n - 1)) / 2)
      expect(new Set(games.map((m) => [m.w, m.b].sort().join())).size).toBe(games.length)
      for (const id of s.players) expect(Math.abs(games.filter((m) => m.w === id).length - games.filter((m) => m.b === id).length)).toBeLessThanOrEqual(2)
      for (const r of s.rounds) expect(new Set(r.matches.flatMap(sides)).size).toBe(n)
    })
    it(`swiss dengan ${n} pemain: tidak ada lawan atau bye berulang`, () => {
      const s = finish(make(n, 'swiss')), all = s.rounds.flatMap((r) => r.matches), games = all.filter((m) => m.b), byes = all.filter((m) => !m.b)
      expect(s.status).toBe('selesai'); expect(s.rounds.length).toBe(Math.min(4, n - 1))
      expect(new Set(byes.map((m) => m.w)).size).toBe(byes.length)
      if (n > 6) expect(new Set(games.map((m) => [m.w, m.b].sort().join())).size).toBe(games.length)
      if (n > 4) expect(standings(s)[0].id).toBe('p1')
    })
  }
  it('mengulang seri di babak gugur dengan warna bertukar', () => {
    const s = make(4, 'gugur'), m = s.rounds[0].matches[0], [w, b] = [m.w, m.b]
    record(s, m, 'g1', null, T0)
    expect([m.w, m.b, m.win]).toEqual([b, w, null])
    expect(findMatch(s, w)).toBe(m)
  })
  it('memutuskan yang tidak hadir saat batas waktu habis', () => {
    const s = make(4, 'liga'), [a, b] = s.rounds[0].matches
    a.shown = [a.w]
    advance(s, T0 + 59 * 60000); expect(a.win).toBeNull()
    advance(s, T0 + 61 * 60000)
    expect([a.win, a.how, b.win]).toEqual([a.w, 'absen', 'kosong']); expect(s.rounds.length).toBe(2)
  })
  it('tidak memutus pertandingan yang masih berlangsung', () => {
    const s = make(4, 'gugur')
    for (const m of s.rounds[0].matches) m.live = 'g'
    advance(s, T0 + 1e9)
    expect(s.rounds.length).toBe(1); expect(s.rounds[0].matches.every((m) => !m.win)).toBe(true)
  })
  it('meloloskan lawan dari pemain yang mundur, dan selesai walau semua pergi', () => {
    const s = make(4, 'gugur'), m = findMatch(s, 'p4')!
    s.gone.push('p4'); advance(s, T0)
    expect(m.win).toBe('p1')
    for (const f of ['liga', 'swiss', 'gugur'] as const) { const x = make(5, f); x.gone = [...x.players]; advance(x, T0); expect(x.status).toBe('selesai') }
  })
  for (const n of [3, 5, 8, 13]) it(`peta gugur dengan ${n} pemain cocok dengan undian di setiap ronde`, () => {
    const s = make(n, 'gugur'), check = () => {
      const t = tree(s)
      expect(t.map((r) => r.length)).toEqual(Array.from({ length: roundsOf(s) }, (_, k) => 2 ** (roundsOf(s) - k - 1)))
      s.rounds.forEach((r, k) => r.matches.forEach((m, j) => expect(t[k][j].slots.map((x) => x.id).filter(Boolean).sort()).toEqual(sides(m).sort())))
      for (const id of s.players) pathOf(s, id).forEach((j, k) => { if (s.rounds[k]) expect(sides(s.rounds[k].matches[j])).toContain(id) })
    }
    check()
    for (let i = 0; s.status === 'jalan'; i++) { const m = s.rounds.at(-1)!.matches.find((m) => !m.win)!; record(s, m, `g${i}`, seed(m.w) < seed(m.b!) ? m.w : m.b, T0); check() }
    expect(pathOf(s, 'p1')).toHaveLength(roundsOf(s)); expect(pathOf(s, 'p2')).toHaveLength(roundsOf(s))
  })
  it('menunjukkan calon lawan sebelum ronde berikutnya diundi', () => {
    const s = make(4, 'gugur'), [a, b] = s.rounds[0].matches
    expect(tree(s)[1][0].slots).toEqual([{ id: null, from: [a.w, a.b] }, { id: null, from: [b.w, b.b] }])
    record(s, a, 'g', 'p1', T0)
    expect(tree(s)[1][0].slots[0].id).toBe('p1')
    expect(pathOf(s, 'p4')).toEqual([0]); expect(pathOf(s, 'p1')).toEqual([0, 0])
  })
  it('jadwal liga yang ditampilkan sama dengan undiannya', () => {
    for (const n of [4, 5]) { const s = finish(make(n, 'liga')); s.rounds.forEach((r, k) => r.matches.forEach((m) => { expect(rivalIn(s, m.w, k)).toBe(m.b); if (m.b) expect(rivalIn(s, m.b, k)).toBe(m.w) })) }
  })
})
