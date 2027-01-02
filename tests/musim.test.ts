import { afterEach, describe, expect, it } from 'vitest'
import { openStore, type Store } from '../src/server/db'
import { openSeason, prizeOf, resetCp, rollSeason, SEASON_FRAMES, SEASON_GAMES, seasonTitle, standing } from '../src/shared/musim'
import { applyGame, newProfile, owns, rarity, skinUnlocked, TIERS, titleName, type GameRecord, type Profile } from '../src/shared/progress'
import { seasonAt, seasonOf, THEMES, themeOf } from '../src/shared/season'

const S1 = Date.parse('2027-02-01T12:00:00+07:00'), S2 = Date.parse('2027-04-01T00:00:00+07:00'), S4 = Date.parse('2027-12-31T23:59:59+07:00')
let n = 0
const ranked = (over: Partial<GameRecord> = {}): GameRecord => ({ id: `musim-${n++}-aaaa`, mode: 'ranked', versus: 'player', color: 'b', result: 'win', reason: 'checkmate', opponent: { name: 'Budi', cp: 0 }, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], at: new Date(S1).toISOString(), ...over })

describe('jadwal', () => {
  it('berganti tiap tiga bulan pukul 00.00 WIB, tanpa celah', () => {
    expect(seasonAt(S2 - 1).no).toBe(1); expect(seasonAt(S2).no).toBe(2); expect(seasonAt(S4).no).toBe(4); expect(seasonAt(S4 + 1000).no).toBe(5)
    expect(seasonAt(Date.parse('2026-12-01T00:00:00Z')).no).toBe(1)
    for (let i = 1; i < 12; i++) { const s = seasonOf(i); expect(s.end).toBe(seasonOf(i + 1).start); expect(seasonAt(s.start)).toEqual(s); expect(seasonAt(s.end - 1)).toEqual(s) }
    expect(themeOf(5)).toBe(THEMES[0])
  })
})

describe('aturan', () => {
  it('CP menjadi setengahnya dengan batas, dan urutan pemain tidak terbalik', () => {
    expect([0, 1, 101, 1400, 2000, 9000].map(resetCp)).toEqual([0, 0, 50, 700, 1000, 1000])
  })
  it('hanya ranked yang menaikkan catatan musim', () => {
    const p = applyGame(newProfile('a', 'Ana', true, S1), ranked()).profile
    expect(p.season).toEqual({ no: 1, peak: p.cp, games: 1 })
    const lost = applyGame(p, ranked({ result: 'loss' })).profile
    expect(lost.cp).toBeLessThan(p.cp); expect(lost.season).toEqual({ no: 1, peak: p.cp, games: 2 })
    expect(applyGame(p, ranked({ mode: 'classic', versus: 'bot', botLevel: 1 })).profile.season).toEqual(p.season)
  })
  it('profil lama ikut Musim 1 dengan CP yang sudah dimiliki', () => {
    const { season: _, ...old } = { ...newProfile('a', 'Ana'), cp: 800, cpPeak: 950 }
    expect(standing(old)).toEqual({ no: 1, peak: 800, games: 0 })
    expect(rollSeason(old, S1)).toBeNull()
    expect(rollSeason(old, S2)).toEqual({ cp: 400, season: { no: 2, peak: 400, games: 0 }, musim: [{ no: 1, peak: 800, games: 0, cp: 800, next: 400 }] })
  })
  it('musim yang dilewati ikut memotong CP, tetapi dicatat sekali', () => {
    const r = rollSeason({ cp: 1000, season: { no: 1, peak: 1100, games: 9 } }, S4)!
    expect(r.cp).toBe(125); expect(r.season.no).toBe(4); expect(r.musim).toHaveLength(1); expect(r.musim[0].next).toBe(125)
    expect(rollSeason({ cp: 0, season: { no: 1, peak: 0, games: 0 } }, S2)!.musim).toEqual([])
  })
  it('hadiah mengikuti rank tertinggi dan butuh cukup pertandingan', () => {
    expect(prizeOf({ no: 1, peak: 2500, games: SEASON_GAMES - 1 })).toBeNull()
    expect(TIERS.map((t) => prizeOf({ no: 1, peak: t.cp, games: SEASON_GAMES })!.frames.length)).toEqual([0, 0, 0, 1, 1, 1, 2, 2])
    const base = newProfile('a', 'Ana'), past = { no: 2, cp: 900, next: 450, peak: 1400, games: 8 }
    const closed: Profile = { ...base, musim: [past] }, open: Profile = { ...base, musim: [{ ...past, taken: true }] }
    expect(openSeason(closed)).toBe(past); expect(openSeason(open)).toBeUndefined()
    expect(owns(closed, 'frame', 'musim-megamendung')).toBe(false)
    expect(SEASON_FRAMES.filter((f) => owns(open, 'frame', f.id)).map((f) => f.id)).toEqual(['musim-megamendung', 'musim-megamendung-agung'])
    expect(owns(open, 'title', seasonTitle(2, 6))).toBe(true); expect(owns(open, 'title', seasonTitle(2, 7))).toBe(false); expect(owns(open, 'suit', seasonTitle(2, 6))).toBe(false)
    expect(titleName(seasonTitle(2, 6))).toBe('Raja, Musim 2'); expect(rarity('frame', 'musim-parang-agung')).toBe(3); expect(titleName('musim-2-9')).toBeNull()
  })
})

describe('pergantian di server', () => {
  let store: Store
  afterEach(() => store.close())
  it('mencatat juara, mengatur ulang CP sekali, dan hadiahnya hanya dibayar sekali', async () => {
    let now = S1
    store = await openStore(undefined, 'memory://', {}, () => now)
    const made = await Promise.all(['Ana', 'Budi', 'Citra', 'Dewi'].map((x) => store.guest(x))), [a, b, c, d] = made.map((x) => x.profile.id)
    await store.edit(a, (p) => ({ ...p, cp: 1500, cpPeak: 1600, season: { no: 1, peak: 1600, games: 4 } }))
    await store.edit(b, (p) => ({ ...p, cp: 300, cpPeak: 300, season: { no: 1, peak: 300, games: 5 }, items: { 'board.gading': 1 } }))
    await store.edit(c, (p) => ({ ...p, cp: 2400, cpPeak: 2400, season: { no: 1, peak: 2400, games: 2 } }))
    const last = (await store.settle(a, ranked({ result: 'loss' }), false)).profile
    expect(last.season).toEqual({ no: 1, peak: 1600, games: 5 })
    expect((await store.champions()).top).toEqual([])

    now = S2
    // Banyak permintaan tepat saat musim berganti.
    const seen = await Promise.all([store.byToken(made[0].token), store.get(a), store.leaderboard(a), store.settle(b, ranked(), false)])
    const ana = seen[0]!
    expect(ana.cp).toBe(resetCp(last.cp)); expect(ana.cpPeak).toBe(1600); expect(skinUnlocked(ana, TIERS[6].skin.id)).toBe(true); expect(ana.history).toEqual(last.history)
    expect(ana.season).toEqual({ no: 2, peak: ana.cp, games: 0 }); expect(ana.musim).toEqual([{ no: 1, peak: 1600, games: 5, cp: last.cp, next: ana.cp, place: 1 }])
    const budi = (await store.get(b))!
    expect(budi.musim![0]).toMatchObject({ cp: 300, next: 150, place: 2 }); expect(budi.cp).toBeGreaterThan(150); expect(budi.season!.games).toBe(1); expect(budi.items).toEqual({ 'board.gading': 1 })
    expect((await store.get(c))!.musim![0].place).toBeUndefined(); expect((await store.get(d))!.musim).toEqual([])
    const top = await store.champions()
    expect(top.no).toBe(1); expect(top.top.map((x) => [x.name, x.place, x.final])).toEqual([['Ana', 1, last.cp], ['Budi', 2, 300]])
    expect((await store.leaderboard(null)).top.map((x) => x.cp)).toEqual([1000, ana.cp, budi.cp])

    await expect(store.bank.season(a, 2)).rejects.toThrow('tidak ada')
    await Promise.all([store.bank.season(a, 1), store.bank.season(a, 1)])
    const done = await store.bank.season(a, 1)
    expect(done.wallet.token).toBe(1200); expect(owns(done.profile, 'frame', 'musim-parang-agung')).toBe(true)
    const none = await store.bank.season(c, 1)
    expect(none.wallet.token).toBe(0); expect(openSeason(none.profile)).toBeUndefined(); expect(owns(none.profile, 'frame', 'musim-parang')).toBe(false)
    await store.turn(); expect((await store.get(a))!.cp).toBe(ana.cp)
    expect((await store.guest('Eka')).profile.season!.no).toBe(2)
  }, 30000)
})
