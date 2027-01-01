import { describe, expect, it } from 'vitest'
import { applyGame, cpFor, levelOf, newProfile, skinUnlocked, TIERS, tierIndex, validOfflineGame, xpForLevel, type GameRecord } from '../src/shared/progress'

const FOOLS = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
const game = (o: Partial<GameRecord> = {}): GameRecord => ({
  id: 'game-0001', mode: 'classic', versus: 'bot', botLevel: 3, color: 'b', result: 'win', reason: 'checkmate',
  opponent: { name: 'Komputer', cp: 0 }, moves: FOOLS, at: '2026-01-01T00:00:00.000Z', ...o,
})

describe('level', () => {
  it('naik tepat di ambang XP', () => {
    for (let l = 1; l < 60; l++) { expect(levelOf(xpForLevel(l))).toBe(l); expect(levelOf(xpForLevel(l + 1) - 1)).toBe(l) }
  })
})

describe('classic dan ranked', () => {
  it('classic menambah XP tanpa mengubah Chess Point', () => {
    const { profile } = applyGame({ ...newProfile('a', 'Ayu'), cp: 90, cpPeak: 90 }, game())
    expect(profile.xp).toBeGreaterThan(0)
    expect(profile.cp).toBe(90)
  })
  it('ranked menambah XP dan Chess Point, lalu membuka skin', () => {
    const { profile, gain } = applyGame({ ...newProfile('a', 'Ayu'), cp: 90, cpPeak: 90 }, game({ mode: 'ranked', versus: 'player', opponent: { name: 'Budi', cp: 90 } }))
    expect(profile.cp).toBe(135)
    expect(gain.skins).toEqual(['pandan'])
    expect(gain.tierAfter).toBe(1)
    expect(profile.xp).toBe(100)
  })
  it('skin tetap terbuka setelah CP turun', () => {
    const p = { ...newProfile('a', 'Ayu'), cp: 101, cpPeak: 101 }
    const { profile, gain } = applyGame(p, game({ mode: 'ranked', versus: 'player', result: 'loss', reason: 'resign', opponent: { name: 'Budi', cp: 101 } }))
    expect(profile.cp).toBe(95)
    expect(gain.tierAfter).toBe(0)
    expect(skinUnlocked(profile, 'pandan')).toBe(true)
    expect(skinUnlocked(profile, 'banda')).toBe(false)
  })
  it('CP tidak pernah negatif dan lawan kuat memberi lebih banyak', () => {
    const g = (result: 'win' | 'loss', cp: number, versus: 'bot' | 'player' = 'player') => ({ mode: 'ranked' as const, versus, result, opponent: { name: 'x', cp } })
    expect(cpFor(g('loss', 0), 3)).toBe(-3)
    // Makin tinggi tingkatnya, menang memberi lebih sedikit dan kalah memotong lebih banyak.
    const even = (r: 'win' | 'loss') => TIERS.map((t) => cpFor(g(r, t.cp + 30), t.cp + 30))
    expect(even('win')).toEqual([45, 42, 38, 34, 30, 25, 21, 16])
    expect(even('loss')).toEqual([-4, -6, -9, -11, -14, -17, -20, -24])
    expect(cpFor(g('win', 400), 100)).toBeGreaterThan(cpFor(g('win', 100), 100))
    expect(cpFor(g('win', 100, 'bot'), 100)).toBe(21)
  })
  it('pertandingan terlalu singkat tidak dihitung', () => {
    const p = newProfile('a', 'Ayu')
    const { profile, gain } = applyGame(p, game({ moves: ['e2e4'], result: 'win', reason: 'resign' }))
    expect(gain.void).toBe(true)
    expect(profile).toBe(p)
  })
})

it('pencapaian diberikan sekali', () => {
  const a = applyGame(newProfile('a', 'Ayu'), game())
  expect(a.gain.achievements).toEqual(expect.arrayContaining(['debut', 'menang1', 'kilat']))
  expect(applyGame(a.profile, game({ id: 'game-0002' })).gain.achievements).toEqual([])
})

it('tingkatan urut dan papan pertama gratis', () => {
  expect(TIERS[0].cp).toBe(0)
  expect(TIERS.every((t, i) => !i || t.cp > TIERS[i - 1].cp)).toBe(true)
  expect(tierIndex(99999)).toBe(TIERS.length - 1)
})

describe('pemeriksaan pertandingan offline', () => {
  it('menerima hasil yang benar', () => expect(validOfflineGame(game())).toBe(true))
  it('menolak klaim menang palsu', () => {
    expect(validOfflineGame(game({ color: 'w' }))).toBe(false)
    expect(validOfflineGame(game({ moves: ['e2e4', 'e7e5'], reason: 'resign' }))).toBe(false)
    expect(validOfflineGame(game({ moves: ['e2e5', ...FOOLS] }))).toBe(false)
    expect(validOfflineGame(game({ mode: 'ranked' }))).toBe(false)
  })
  it('menerima menyerah sebagai kekalahan', () => expect(validOfflineGame(game({ moves: ['e2e4', 'e7e5'], result: 'loss', reason: 'resign' }))).toBe(true))
})
