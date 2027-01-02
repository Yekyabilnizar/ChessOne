/**
 * Sistem koleksi: setiap barang yang dimiliki memberi poin menurut kelangkaannya, poin menaikkan tingkat, dan tiap tingkat punya hadiah khusus.
 * Poin selalu dihitung dari isi Lemari saat itu, jadi barang baru di COLLECTION ikut terhitung sendiri. Hadiah yang sudah diambil menjadi milik
 * pemain selamanya, tidak bisa dijual, dan tidak menambah poin.
 */
import { COLLECTION, collectible, countOf, KEEPS } from './economy'
import { FRAMES, owns, rarity, SCENES, SUITS, TIERS, type Gear, type Holder } from './progress'

/** Poin per kelangkaan, Umum sampai Legendaris. `main`: terbuka dari bermain. `pusaka`: dari Shop, Magic Roulette, dan Market. */
export const COLLECT_POINTS = { main: [5, 10, 20, 40], pusaka: [10, 50, 200, 3000] } as const
export type Source = keyof typeof COLLECT_POINTS

export interface Entry { slot: Gear; id: string; name: string; rare: number; points: number; from: Source }
/** Semua barang yang dihitung. Bawaan, maskot, gelar, dan hadiah tingkat tidak termasuk. */
export function album(): Entry[] {
  const play = (slot: Gear, list: { id: string; name: string }[]) => list.slice(1).map((x): Entry => { const rare = rarity(slot, x.id); return { slot, id: x.id, name: x.name, rare, points: COLLECT_POINTS.main[rare], from: 'main' } })
  const skins = TIERS.map((t) => t.skin)
  return [
    ...COLLECTION.map((c): Entry => ({ slot: c.slot, id: c.id, name: c.name, rare: c.rare, points: COLLECT_POINTS.pusaka[c.rare], from: 'pusaka' })),
    ...play('board', skins), ...play('pieces', skins), ...play('suit', SUITS), ...play('scene', SCENES), ...play('frame', FRAMES),
  ]
}
/** Jumlah salinan yang dihitung. Setiap salinan dari Shop, Magic Roulette, dan Market memberi poin, jadi item kembar tidak sia-sia. */
export const copies = (p: Holder, e: Entry) => (e.from === 'pusaka' ? countOf(p, `${e.slot}.${e.id}`) : owns(p, e.slot, e.id) ? 1 : 0)
export const collectPoints = (p: Holder) => album().reduce((n, e) => n + copies(p, e) * e.points, 0)

/** Tingkat koleksi 1 sampai 8; 0 berarti belum bertingkat. */
export const gradeAt = (points: number) => KEEPS.filter((k) => points >= k.need).length
export const gradeOf = (p: Holder) => gradeAt(collectPoints(p))
/** Hadiah tingkat ini sudah diambil. */
export const taken = (p: Holder, grade: number) => !!p.kolektor?.includes(grade)
/** Tingkat tertinggi yang hadiahnya sudah diambil. Menentukan keistimewaan pemain, dan tidak turun walau itemnya dijual. */
export const honorOf = (p: Pick<Holder, 'kolektor'>) => Math.max(0, ...(p.kolektor ?? []))
/** Tingkat yang hadiahnya siap diambil. */
export function ripeGrades(p: Holder): number[] { const now = gradeOf(p); return KEEPS.map((_, i) => i + 1).filter((g) => g <= now && !taken(p, g)) }

/** Poin untuk satu barang dari Shop, Magic Roulette, atau Market. */
export const pointsOf = (key: string) => { const c = collectible(key); return c ? COLLECT_POINTS.pusaka[c.rare] : 0 }
