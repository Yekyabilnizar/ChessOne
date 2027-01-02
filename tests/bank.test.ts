import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { collectible, COLLECTION, countOf, EVENTS, eventsNow, keyOf, missionDay, moveItem, netOf, nextMissions, NO_PITY, ODDS, shopToken, spin, SPIN_COST, SURE_EPIC, SURE_LEGEND, TOKEN_PACKS } from '../src/shared/economy'
import { applyPuzzle, dayNumber, newProfile, owns, type GameRecord, type Profile } from '../src/shared/progress'

let store: Store, app: ReturnType<typeof createApp>, base = '', n = 0
beforeAll(async () => {
  store = await openStore(undefined, 'memory://', { trial: (p) => p.name.startsWith('Uji') })
  app = createApp({ store, webDir: '/nonexistent', publicUrl: 'http://web.test', google: null })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close() })

const ref = () => `ref-${String(++n).padStart(6, '0')}`
const call = async (path: string, token: string, body?: object) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: (await r.json()) as any } }
/** Akun tersimpan dengan saldo awal. */
async function player(name: string, coin = 0) {
  const { token, profile } = await store.guest(name)
  await store.edit(profile.id, (p) => ({ ...p, guest: false }))
  for (let left = coin; left > 0; left -= 100) await store.bank.settleOrder((await store.bank.order(profile.id, 'c100')).id)
  return { token, id: profile.id }
}
/** Saldo selalu sama dengan jumlah buku kas. */
const audit = async (id: string) => {
  const p = (await store.get(id))!, w = await store.bank.wallet(p), rows = await store.bank.ledger(id)
  expect([rows.reduce((a, r) => a + r.coin, 0), rows.reduce((a, r) => a + r.token, 0)]).toEqual([w.coin, w.token])
  return { ...w, p }
}

describe('aturan', () => {
  it('peluang berjumlah 100 dan jaminan roda selalu ditepati', () => {
    expect(ODDS.reduce<number>((a, b) => a + b, 0)).toBe(100)
    expect(new Set(COLLECTION.map(keyOf)).size).toBe(COLLECTION.length)
    for (const ev of EVENTS) { expect(ev.pool).toHaveLength(12); for (const r of [0, 1, 2, 3]) expect(ev.pool.some((k) => collectible(k)?.rare === r)).toBe(true) }
    for (const ev of EVENTS) { expect(new Set(ev.pool).size).toBe(12); expect(ev.pool.filter((k) => collectible(k)!.rare === 3).map((k) => collectible(k)!.slot).sort()).toEqual(['board', 'fx', 'pieces']) }
    expect(EVENTS).toHaveLength(5); expect(eventsNow()).toEqual(EVENTS)
    // Nasib terburuk: dadu selalu jatuh di Umum.
    let pity = NO_PITY
    const rares = Array.from({ length: SURE_LEGEND }, () => { const r = spin(EVENTS[0], pity, () => 0); pity = r.pity; return collectible(r.key)!.rare })
    expect(rares[SURE_EPIC - 1]).toBe(2); expect(rares[SURE_LEGEND - 1]).toBe(3)
    expect(rares.filter((r) => r === 3)).toHaveLength(1)
  })
  it('hasil acak mengikuti peluang yang ditulis', () => {
    const seen = [0, 0, 0, 0], N = 40000
    for (let i = 0; i < N; i++) seen[collectible(spin(EVENTS[0], NO_PITY, (k) => Math.floor(Math.random() * k)).key)!.rare]++
    ODDS.forEach((o, i) => expect(Math.abs(seen[i] / N * 100 - o)).toBeLessThan(1.5))
  })
  it('tiga Legendaris pertama dari satu bundel selalu berbeda', () => {
    for (const ev of EVENTS) {
      const got: string[] = []
      for (let i = 0; i < 6; i++) got.push(spin(ev, { epic: 0, legend: SURE_LEGEND - 1, total: 0 }, () => 0, (k) => got.includes(k)).key)
      expect(new Set(got.slice(0, 3)).size).toBe(3); expect(got.every((k) => collectible(k)!.rare === 3)).toBe(true)
    }
  })
  it('barang terakhir yang dilepas berhenti dipakai', () => {
    let p: Profile = moveItem(newProfile('a', 'Ana'), 'board.obsidian', 2)
    expect(owns(p, 'board', 'obsidian')).toBe(true); expect(owns(p, 'pieces', 'obsidian')).toBe(false)
    p = moveItem({ ...p, board: 'obsidian' }, 'board.obsidian', -1); expect(p.board).toBe('obsidian')
    p = moveItem(p, 'board.obsidian', -1); expect(p.board).toBe('jati'); expect(p.items).toEqual({})
    expect(() => moveItem(p, 'board.obsidian', -1)).toThrow()
  })
})

describe('Shop', () => {
  it('top up hanya untuk penguji, akun tamu ditolak, dan coin tidak bisa dibuat dari token', async () => {
    const a = await player('Budi'), t = await player('Uji Sari'), g = await store.guest('Uji Tamu')
    expect((await call('/api/shop/topup', a.token, { pack: 'c300' })).status).toBe(503)
    expect((await call('/api/shop/topup', g.token, { pack: 'c300' })).status).toBe(403)
    expect((await call('/api/shop/topup', t.token, { pack: 'c300' })).body.wallet).toMatchObject({ coin: 315, token: 0 })
    expect((await call('/api/shop/token', t.token, { pack: 't-100', ref: ref() })).status).toBe(400)
  })
  it('pesanan yang sama hanya dibayar sekali', async () => {
    const a = await player('Cici'), { id: o } = await store.bank.order(a.id, 'c500')
    expect((await store.bank.settleOrder(o))?.wallet.coin).toBe(540); expect(await store.bank.settleOrder(o)).toBe(null)
    expect((await audit(a.id)).coin).toBe(540)
  })
  it('menukar token dan membeli barang, dengan permintaan ganda dihitung sekali', async () => {
    const a = await player('Dodi', 200), r = ref()
    for (let i = 0; i < 2; i++) expect((await call('/api/shop/token', a.token, { pack: 't50', ref: r })).body.wallet).toMatchObject({ coin: 150, token: 520 })
    const buy = await call('/api/shop/item', a.token, { item: 'suit.nila', ref: ref() })
    expect(buy.body.wallet.coin).toBe(30); expect(buy.body.profile.items).toEqual({ 'suit.nila': 1 })
    expect((await call('/api/shop/item', a.token, { item: 'suit.kopi', ref: ref() })).body.error).toBe('Coin One kamu belum cukup')
    expect((await call('/api/shop/item', a.token, { item: 'board.obsidian', ref: ref() })).status).toBe(400)
    await audit(a.id)
  })
  it('barang Shop bisa dibayar Token One, dan menukar coin lebih dulu tidak pernah lebih murah', async () => {
    for (const c of COLLECTION.filter((x) => x.coin)) for (const t of TOKEN_PACKS) expect(shopToken(c) * t.coin / t.token).toBeGreaterThan(c.coin!)
    const a = await player('Duma', 100), r = ref(), buy = (item: string, by: string, id = ref()) => call('/api/shop/item', a.token, { item, by, ref: id })
    await store.bank.buyToken(a.id, 't100', ref())
    for (let i = 0; i < 2; i++) expect((await buy('suit.kopi', 'token', r)).body).toMatchObject({ wallet: { coin: 0, token: 360 }, profile: { items: { 'suit.kopi': 1 } } })
    expect((await buy('suit.kopi', 'token')).body.error).toBe('Token One kamu belum cukup')
    expect((await buy('board.obsidian', 'token')).status).toBe(400)
    await audit(a.id)
  })
})

it('Magic Roulette memotong coin, memberi barang, dan mengingat jaminan', async () => {
  const a = await player('Edo', 600), r = ref()
  const ten = (await call('/api/roulette/spin', a.token, { n: 10, event: 'gerhana', ref: r })).body
  expect(ten.won).toHaveLength(10); expect(ten.wallet.coin).toBe(600 - SPIN_COST[10])
  expect(ten.won.some((k: string) => collectible(k)!.rare >= 2)).toBe(true)
  expect((await call('/api/roulette/spin', a.token, { n: 10, event: 'gerhana', ref: r })).body.won).toEqual(ten.won)
  const one = (await call('/api/roulette/spin', a.token, { n: 1, event: 'gerhana', ref: ref() })).body
  expect(one.pity.total).toBe(11)
  expect(Object.values(one.profile.items as Record<string, number>).reduce((x, y) => x + y, 0)).toBe(11)
  expect((await call('/api/roulette', a.token)).body.history).toHaveLength(11)
  expect((await call('/api/roulette/spin', a.token, { n: 10, event: 'gerhana', ref: ref() })).status).toBe(400)
  await audit(a.id)
})

it('tiap bundel punya hadiah dan jaminan sendiri, dan efek geraknya bisa dipasang', async () => {
  const a = await player('Nana', 600)
  const won = (await call('/api/roulette/spin', a.token, { n: 10, event: 'naga', ref: ref() })).body.won as string[]
  expect(won.every((k) => (EVENTS.find((e) => e.id === 'naga')!.pool as string[]).includes(k))).toBe(true)
  expect((await call('/api/roulette?event=naga', a.token)).body).toMatchObject({ event: 'naga', pity: { total: 10 } })
  for (const q of ['', '?event=gerhana', '?event=tidakada']) expect((await call(`/api/roulette${q}`, a.token)).body).toEqual({ event: 'gerhana', pity: NO_PITY, history: [] })
  expect((await call('/api/roulette/spin', a.token, { n: 1, event: 'tidakada', ref: ref() })).body.error).toBe('Event ini sudah berakhir')
  const wear = (fx: string) => fetch(`${base}/api/me`, { method: 'PATCH', headers: { authorization: `Bearer ${a.token}` }, body: JSON.stringify({ fx }) })
  expect((await wear('garuda')).status).toBe(403)
  await store.edit(a.id, (p) => moveItem(p, 'fx.garuda', 1))
  expect(await (await wear('garuda')).json()).toMatchObject({ fx: 'garuda' })
  expect((await store.edit(a.id, (p) => moveItem(p, 'fx.garuda', -1))).fx).toBe('')
  expect((await wear('')).status).toBe(200)
})

describe('Market', () => {
  const give = (id: string, key: string, k = 1) => store.edit(id, (p) => moveItem(p, key, k))
  it('barang dititipkan, dibeli dengan token, dan penjual menerima hasil bersih', async () => {
    const s = await player('Fani'), b = await player('Gita', 100)
    await give(s.id, 'frame.safir'); await store.edit(s.id, (p) => ({ ...p, frame: 'safir' }))
    const sold = (await call('/api/market/sell', s.token, { item: 'frame.safir', price: 310, ref: ref() })).body
    expect(sold.profile.items).toEqual({}); expect(sold.profile.frame).toBe('')
    expect((await call('/api/market/sell', s.token, { item: 'frame.safir', price: 310, ref: ref() })).status).toBe(400)
    const lot = (await call('/api/market?slot=frame', b.token)).body.list[0]
    expect((await call('/api/market/buy', b.token, { id: lot.id, price: 310, ref: ref() })).body.error).toBe('Token One kamu belum cukup')
    await call('/api/shop/token', b.token, { pack: 't50', ref: ref() })
    expect((await call('/api/market/buy', b.token, { id: lot.id, price: 300, ref: ref() })).status).toBe(400)
    expect((await call('/api/market/buy', s.token, { id: lot.id, price: 310, ref: ref() })).status).toBe(400)
    const got = (await call('/api/market/buy', b.token, { id: lot.id, price: 310, ref: ref() })).body
    expect(got.wallet.token).toBe(210); expect(got.profile.items).toEqual({ 'frame.safir': 1 })
    expect((await audit(s.id)).token).toBe(netOf(310)); await audit(b.id)
    expect((await call('/api/market/cancel', s.token, { id: lot.id })).status).toBe(400)
  })
  it('dua pembeli bersamaan: hanya satu yang mendapat barangnya', async () => {
    const s = await player('Hadi'), a = await player('Ira', 100), b = await player('Joko', 100)
    for (const x of [a, b]) await store.bank.buyToken(x.id, 't50', ref())
    await give(s.id, 'board.mutiara'); await store.bank.sell(s.id, 'board.mutiara', 400, ref())
    const lot = (await store.bank.market(a.id, 'board')).list.find((l) => l.item === 'board.mutiara')!
    const out = await Promise.allSettled([a, b].map((x) => store.bank.buy(x.id, lot.id, 400, ref())))
    expect(out.filter((o) => o.status === 'fulfilled')).toHaveLength(1)
    const after = await Promise.all([a, b].map((x) => audit(x.id)))
    expect(after.map((w) => countOf(w.p, 'board.mutiara')).sort()).toEqual([0, 1]); expect(after.map((w) => w.token).sort()).toEqual([120, 520])
  })
  it('barang bisa ditarik, harga dibatasi, dan akun tamu tidak bisa berdagang', async () => {
    const s = await player('Kiki'), g = await store.guest('Lala')
    await give(s.id, 'suit.kopi')
    for (const price of [5, 12.5, 2_000_000, -50]) expect((await call('/api/market/sell', s.token, { item: 'suit.kopi', price, ref: ref() })).status).toBe(400)
    await call('/api/market/sell', s.token, { item: 'suit.kopi', price: 50, ref: ref() })
    const lot = (await call('/api/market', s.token)).body.mine[0]
    expect((await call('/api/market/buy', g.token, { id: lot.id, price: 50, ref: ref() })).status).toBe(403)
    expect((await call('/api/market/cancel', s.token, { id: lot.id })).body.profile.items).toEqual({ 'suit.kopi': 1 })
  })
})

it('misi dan teka-teki berganti bersama pukul 07.00 WIB', () => {
  const at = Date.parse('2027-01-02T07:00:00+07:00'), day = missionDay(at)
  expect([missionDay(at - 1), missionDay(at - 7 * 3600e3), missionDay(at + 86400e3 - 1)]).toEqual([day - 1, day - 1, day])
  expect(nextMissions(day - 1)).toBe(at); expect([dayNumber(new Date(at - 1)), dayNumber(new Date(at))]).toEqual([day - 1, day])
})
it('misi harian dihitung dari pertandingan online dan hanya diambil sekali', async () => {
  const a = await player('Mira'), claim = (id: string) => call('/api/missions/claim', a.token, { id })
  const rec = (id: string, mode: 'classic' | 'ranked', result: 'win' | 'loss', plies: number): GameRecord => ({ id, mode, versus: 'player', color: 'w', result, reason: 'resign', opponent: { name: 'X', cp: 0 }, moves: Array.from({ length: plies }, (_, i) => ['g1f3', 'g8f6', 'f3g1', 'f6g8'][i % 4]), at: new Date().toISOString() })
  expect((await claim('main')).status).toBe(400)
  await store.settle(a.id, rec('misi-0001', 'classic', 'win', 12), true) // offline: tidak dihitung
  await store.settle(a.id, rec('misi-0002', 'classic', 'win', 5), false) // terlalu singkat
  expect((await call('/api/wallet', a.token)).body.missions.find((m: any) => m.id === 'main').n).toBe(0)
  await store.settle(a.id, rec('misi-0003', 'classic', 'loss', 12), false); await store.settle(a.id, rec('misi-0004', 'ranked', 'win', 12), false)
  for (const id of ['main', 'ranked', 'menang']) expect((await claim(id)).status).toBe(400)
  for (const n of [5, 6, 7]) await store.settle(a.id, rec(`misi-000${n}`, 'ranked', 'win', 12), false)
  expect((await claim('lengkap')).status).toBe(400)
  await store.edit(a.id, (p) => applyPuzzle(p, missionDay()))
  for (const id of ['hadir', 'teka', 'main', 'ranked', 'menang', 'lengkap', 'menang']) expect((await claim(id)).status).toBe(200)
  expect(await audit(a.id)).toMatchObject({ coin: 0, token: 75 })
})
