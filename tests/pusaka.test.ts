import { expect, test } from 'vitest'
import { FINALE, PUSAKA, type Stage } from '../src/client/pusaka'

/** Menjalankan satu efek tanpa layar, lalu mencatat lebar dan waktu selesai tiap gambar setelah bidak mendarat. */
function run(f: (s: Stage) => void, big: boolean, to = [4, 3]) {
  const seen: { x: number; w: number; h: number; y: number; end: number }[] = []
  f({ from: [4, 6], to, dist: 3, hit: 200, big, still: false, draw: (_src, x, y, w, ratio, _f, ms, o) => { seen.push({ x, y, w, h: w * ratio, end: (o?.delay ?? 0) + ms - 200 }) } })
  return seen
}
test('efek langkah tetap kecil dan singkat supaya posisi selalu terbaca', () => {
  for (const [id, f] of Object.entries(PUSAKA)) for (const big of [false, true]) {
    const seen = run(f, big)
    expect(seen.length, id).toBeLessThanOrEqual(13)
    for (const e of seen) {
      expect(e.end, id).toBeLessThanOrEqual(620)
      // Yang berpusat di petak tujuan tidak lebih lebar dari dua petak; jejak jalur boleh panjang tetapi tipis.
      if (e.x === 4 && e.y === 3) expect(e.w, id).toBeLessThanOrEqual(big ? 2 : 1.6)
      else expect(Math.min(e.w, e.h), id).toBeLessThanOrEqual(0.65)
    }
  }
})
test('pertunjukan skakmat selesai dalam satu setengah detik dan lambangnya utuh di dalam papan', () => {
  for (const [id, f] of Object.entries(FINALE)) for (const to of [[4, 0], [0, 7], [7, 4]]) {
    const seen = run(f, true, to), crest = seen[1]
    expect(Math.max(...seen.map((e) => e.end)), id).toBeLessThanOrEqual(1500)
    expect(crest.w, id).toBeLessThanOrEqual(3)
    for (const [c, size] of [[crest.x, crest.w], [crest.y, crest.h]]) { expect(c - size / 2, id).toBeGreaterThanOrEqual(-0.5001); expect(c + size / 2, id).toBeLessThanOrEqual(7.5001) }
  }
})
