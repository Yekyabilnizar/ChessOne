import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { openStore, type Store } from '../src/server/db'
import { album, collectPoints } from '../src/shared/collection'
import { collectible, GIFTS, MISSIONS, missionDay } from '../src/shared/economy'
import { GAME_POINTS, giftKey, LEVEL_POINTS, LEVELS, MISSION_POINTS, PASS_GIFTS, PASSES, passLevel, passOf, passToken, ripeSlips } from '../src/shared/pass'
import { newProfile, owns, rarity, titleName, type GameRecord } from '../src/shared/progress'
import { seasonOf } from '../src/shared/season'

const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
let n = 0
const game = (win: boolean, offline = false): GameRecord => ({ id: `game-${String(++n).padStart(6, '0')}`, mode: 'classic', versus: offline ? 'bot' : 'player', botLevel: offline ? 1 : undefined, color: win ? 'b' : 'w', result: win ? 'win' : 'loss', reason: 'checkmate', opponent: { name: 'Lawan', cp: 0 }, moves: MATE, at: new Date().toISOString() })

describe('isi tiket', () => {
  it('hanya tampilan dan Token One, tidak bentrok dengan hadiah lain, dan gambarnya tersedia', () => {
    const p = newProfile('a', 'Ana'), all = { ...p, tiket: PASS_GIFTS.map(giftKey) }
    expect(new Set(PASS_GIFTS.map(giftKey)).size).toBe(PASS_GIFTS.length); expect(collectPoints(all)).toBe(0)
    for (const g of PASS_GIFTS) {
      expect(collectible(giftKey(g))).toBeUndefined(); expect(GIFTS.some((x) => giftKey(x) === giftKey(g))).toBe(false); expect(album().some((e) => e.slot === g.slot && e.id === g.id)).toBe(false)
      expect([owns(p, g.slot, g.id), owns(all, g.slot, g.id), rarity(g.slot, g.id)]).toEqual([false, true, g.rare])
      if (g.slot === 'title') expect(titleName(g.id)).toBe(g.name)
      const files = { board: [`${g.id}-board`], pieces: [...'wb'].flatMap((c) => [...'pnbrqk'].map((k) => `${g.id}-${c}${k}`)), scene: [`latar-${g.id}`, `lobi-${g.id}`, `lobi-rara-${g.id}`] }[g.slot as string] ?? []
      expect(files.filter((f) => !existsSync(`public/art/${f}.webp`))).toEqual([])
    }
  })
  it('sedikit barang besar, paling tinggi Epik, dan Token One-nya jauh di bawah misi harian', () => {
    const daily = MISSIONS.reduce((n, m) => n + m.token, 0)
    for (const pass of PASSES) {
      const gifts = PASS_GIFTS.filter((g) => g.season === pass.season)
      expect(pass.levels.length).toBe(LEVELS); expect(Math.max(...gifts.map((g) => g.rare))).toBe(2)
      expect(gifts.filter((g) => !['title', 'frame'].includes(g.slot)).length).toBeLessThanOrEqual(5)
      expect([passToken(pass, 'gratis'), passToken(pass, 'emas')]).toEqual([560, 600]); expect(passToken(pass, 'gratis')).toBeLessThan(daily * 10)
    }
  })
  it('setiap tingkat punya hadiah, dan seluruhnya bisa dicapai dalam satu musim', () => {
    expect(Object.keys(MISSION_POINTS).sort()).toEqual(MISSIONS.map((m) => m.id).sort())
    for (const pass of PASSES) {
      for (const l of pass.levels) expect(!!(l.gratis || l.emas)).toBe(true)
      const { start, end } = seasonOf(pass.season), days = (end - start) / 86400e3, perDay = GAME_POINTS.cap + Object.values(MISSION_POINTS).reduce((a, b) => a + b, 0)
      // Pemain yang hadir empat hari sepekan dan mengumpulkan kurang dari separuh poin harian tetap bisa tuntas.
      expect(pass.levels.length * LEVEL_POINTS).toBeLessThan(days * 4 / 7 * perDay * .45)
      expect([passLevel(pass, 0), passLevel(pass, LEVEL_POINTS - 1), passLevel(pass, LEVEL_POINTS), passLevel(pass, 1e9)]).toEqual([0, 0, 1, pass.levels.length])
    }
  })
})

describe('jalannya tiket', () => {
  let store: Store
  const at = (ms: number) => vi.useFakeTimers({ now: ms, toFake: ['Date'] })
  const { start, end } = seasonOf(1), ref = () => `ref-${++n}`
  beforeAll(async () => { store = await openStore(undefined, 'memory://') }, 30000)
  afterEach(() => { vi.useRealTimers() })
  afterAll(() => store.close())
  /** Memberi poin lewat misi yang diambil pada hari-hari musim ini. */
  const earn = async (id: string, points: number, from = missionDay(start) + 1) => {
    let day = from
    for (let left = points; left > 0; left -= 25) await store.sql('insert into claims (user_id, day, mission) values ($1, $2, $3)', [id, day++, 'main'])
  }
  const coins = (id: string, n: number) => store.sql('insert into wallets (user_id, coin) values ($1, $2) on conflict (user_id) do update set coin = $2', [id, n])

  it('poin dari pertandingan punya batas harian, dan musim lain tidak ikut terhitung', async () => {
    const { profile: { id } } = await store.guest('Nina')
    const put = async (list: GameRecord[], offline: boolean, when: number) => { for (const g of list) { await store.settle(id, g, offline); await store.sql('update games set created_at = $2 where id = $1', [g.id, new Date(when).toISOString()]) } }
    at(start + 40 * 86400e3)
    const points = async () => (await store.bank.wallet((await store.get(id))!)).pass.points
    await put([game(true), game(false), game(true, true)], false, start + 9 * 86400e3); expect(await points()).toBe(20 + 10 + 20)
    await put([game(true, true)], true, start + 9 * 86400e3); expect(await points()).toBe(55)
    await put(Array.from({ length: 9 }, () => game(true)), false, start + 9 * 86400e3); expect(await points()).toBe(GAME_POINTS.cap)
    await put([game(true)], false, start + 11 * 86400e3); expect(await points()).toBe(GAME_POINTS.cap + 20)
    await put([game(true)], false, start - 1000); await put([game(true)], false, end); expect(await points()).toBe(GAME_POINTS.cap + 20)
  })
  it('jalur gratis terbuka dengan bermain; jalur emas menunggu dibuka, lalu menyusul', async () => {
    const { profile: { id } } = await store.guest('Oki'), pass = passOf(1)!
    at(start + 60 * 86400e3)
    await expect(store.bank.claimPass(id, 1, null, ref())).rejects.toThrow('belum terbuka')
    await earn(id, 3 * LEVEL_POINTS)
    await expect(store.bank.claimPass(id, 1, { track: 'emas', level: 1 }, ref())).rejects.toThrow('belum terbuka')
    await expect(store.bank.claimPass(id, 1, { track: 'gratis', level: 4 }, ref())).rejects.toThrow('belum terbuka')
    const one = await store.bank.claimPass(id, 1, { track: 'gratis', level: 1 }, ref())
    expect(one.profile.tiket).toEqual(['title.penyambut'])
    const r = ref(), all = await store.bank.claimPass(id, 1, null, r), again = await store.bank.claimPass(id, 1, null, r)
    expect(all.wallet).toMatchObject({ coin: 0, token: 30 }); expect(again.wallet.token).toBe(30); expect(again.got).toEqual(all.got)
    expect(owns(all.profile, 'suit', 'kencana')).toBe(false)
    await expect(store.bank.claimPass(id, 1, null, ref())).rejects.toThrow('sudah diambil')

    await expect(store.bank.buyPass(id, 1, ref())).rejects.toThrow('Coin One kamu belum cukup')
    expect((await store.bank.wallet(all.profile)).pass.gold).toBe(false)
    await coins(id, pass.price * 2)
    const buy = ref(), [a, b] = await Promise.all([store.bank.buyPass(id, 1, buy), store.bank.buyPass(id, 1, buy)])
    expect([a.wallet.coin, b.wallet.coin]).toEqual([pass.price, pass.price])
    await expect(store.bank.buyPass(id, 1, ref())).rejects.toThrow('sudah terbuka')
    expect((await store.bank.wallet(all.profile)).coin).toBe(pass.price)
    expect(ripeSlips(a.wallet.pass).map((x) => x.track + x.level)).toEqual(['emas1', 'emas3'])
    expect(owns((await store.bank.claimPass(id, 1, null, ref())).profile, 'suit', 'kencana')).toBe(true)
  })
  it('hadiah yang terlewat masih bisa diambil semusim kemudian, tetapi jalur emasnya tidak bisa dibeli lagi', async () => {
    const { profile: { id } } = await store.guest('Putu')
    await earn(id, LEVEL_POINTS); await coins(id, 900)
    at(end + 1000)
    const p = (await store.get(id))!, w = await store.bank.wallet(p)
    expect(w.pass).toMatchObject({ season: 2, points: 0, late: { season: 1, points: 100, gold: false } })
    await expect(store.bank.buyPass(id, 1, ref())).rejects.toThrow('tidak tersedia'); await expect(store.bank.buyPass(id, 2, ref())).rejects.toThrow('tidak tersedia')
    const d = await store.bank.claimPass(id, 1, null, ref()); expect(d.profile.tiket).toEqual(['title.penyambut']); expect(d.wallet.pass.late).toBeNull()
    at(seasonOf(2).end + 1000)
    await expect(store.bank.claimPass(id, 1, null, ref())).rejects.toThrow('tidak tersedia')
  })
})
