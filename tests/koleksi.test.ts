import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openStore, type Store } from '../src/server/db'
import { album, COLLECT_POINTS, collectPoints, gradeAt, gradeOf, ripeGrades } from '../src/shared/collection'
import { COLLECTION, GIFTS, KEEPS, keyOf, moveItem } from '../src/shared/economy'
import { existsSync } from 'node:fs'
import { newProfile, owns, rarity, type Profile } from '../src/shared/progress'

const full = (p: Profile) => COLLECTION.reduce((a, c) => moveItem(a, keyOf(c), 1), p)

describe('aturan koleksi', () => {
  it('pemain baru mulai dari nol, dan tiap barang baru menambah poin', () => {
    const p = newProfile('a', 'Ana')
    expect(collectPoints(p)).toBe(0); expect(gradeOf(p)).toBe(0)
    for (const c of COLLECTION) expect(collectPoints(moveItem(p, keyOf(c), 1))).toBe(COLLECT_POINTS.pusaka[c.rare])
  })
  it('setiap salinan menambah poin, dan yang dilepas mengurangi poin', () => {
    const one = moveItem(newProfile('a', 'Ana'), 'board.obsidian', 1), two = moveItem(one, 'board.obsidian', 1)
    expect(collectPoints(two)).toBe(2 * collectPoints(one)); expect(collectPoints(moveItem(two, 'board.obsidian', -1))).toBe(collectPoints(one))
    expect(collectPoints(moveItem(one, 'board.obsidian', -1))).toBe(0)
  })
  it('syarat tingkat selalu naik dan batasnya tepat', () => {
    KEEPS.forEach((k, i) => { expect(k.need).toBeGreaterThan(i ? KEEPS[i - 1].need : 0); expect([gradeAt(k.need - 1), gradeAt(k.need)]).toEqual([i, i + 1]); expect(k.gifts.length).toBeGreaterThan(0) })
  })
  it('hadiah tidak menambah poin, tidak ada di album, dan gambarnya tersedia', () => {
    const p = newProfile('a', 'Ana'), all: Profile = { ...p, kolektor: KEEPS.map((_, i) => i + 1) }
    expect(collectPoints(all)).toBe(0)
    expect(new Set(GIFTS.map((g) => `${g.slot}.${g.id}`)).size).toBe(GIFTS.length)
    for (const g of GIFTS) {
      expect(album().some((e) => e.slot === g.slot && e.id === g.id)).toBe(false); expect(rarity(g.slot, g.id)).toBe(g.rare)
      expect([owns(p, g.slot, g.id), owns(all, g.slot, g.id)]).toEqual([false, true])
      const file = { board: `${g.id}-board`, pieces: `${g.id}-wk`, scene: `latar-${g.id}`, frame: `bingkai-${g.id}` }[g.slot as string]
      if (file) expect(existsSync(`public/art/${file}.webp`)).toBe(true)
    }
  })
})

describe('mengambil hadiah', () => {
  let store: Store
  beforeAll(async () => { store = await openStore(undefined, 'memory://') }, 30000)
  afterAll(() => store.close())
  it('hanya saat poinnya cukup, sekali, dan tetap dimiliki setelah barangnya dijual', async () => {
    const { profile: { id } } = await store.guest('Nina')
    await expect(store.bank.gift(id, 1)).rejects.toThrow('belum cukup')
    for (const bad of [0, 9, -1, 1.5, NaN]) await expect(store.bank.gift(id, bad)).rejects.toThrow('tidak ada')
    await store.edit(id, (p) => moveItem(p, 'pieces.merapi', 1))
    expect(await store.get(id).then((p) => gradeOf(p!))).toBe(1)
    expect((await store.bank.gift(id, 1)).profile.kolektor).toEqual([1])
    await expect(store.bank.gift(id, 2)).rejects.toThrow('belum cukup')
    await Promise.all([store.bank.gift(id, 1), store.bank.gift(id, 1)])
    const p = await store.edit(id, (x) => moveItem(x, 'pieces.merapi', -1))
    expect(p.kolektor).toEqual([1]); expect(gradeOf(p)).toBe(0); expect(ripeGrades(p)).toEqual([]); expect(owns(p, 'title', 'pencinta')).toBe(true)
  })
  it('Dinding Pusaka memberi nomor urut yang tetap dan tidak kembar', async () => {
    const ids = await Promise.all(['Ana', 'Bayu', 'Citra'].map(async (n) => (await store.guest(n)).profile.id))
    for (const id of ids) await store.edit(id, (p) => moveItem(p, 'board.obsidian', 50))
    await Promise.all(ids.map((id) => store.bank.gift(id, 6))); await store.bank.gift(ids[0], 6); await store.bank.gift(ids[0], 5)
    const hall = await store.hall()
    expect(hall.map((e) => [e.engraved, e.no, e.honor])).toEqual([[6, 1, 6], [6, 2, 6], [6, 3, 6]]); expect(new Set(hall.map((e) => e.id)).size).toBe(3)
    expect(hall[0]).not.toHaveProperty('items')
    await store.edit(ids[0], (p) => moveItem(p, 'board.obsidian', -50))
    const [c] = await store.cards([ids[0]]); expect([c.grade, c.honor]).toEqual([0, 6]); expect((await store.engraving(ids[0]))!.grade).toBe(6)
  })
  it('tingkatnya terlihat oleh pemain lain', async () => {
    const { profile: { id } } = await store.guest('Oki')
    await store.edit(id, (p) => full({ ...p, cp: 10 }))
    const [c] = await store.cards([id])
    expect(c.grade).toBe(gradeOf((await store.get(id))!)); expect(c.grade).toBeGreaterThan(3); expect(c).not.toHaveProperty('items')
  })
})
