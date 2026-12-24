// Menyiapkan tekstur Jaka dari data CC0 (paket npm ara3d-data). Pakai: node scripts/jaka-tex.mjs folder-ara3d-data/assets/textures
import sharp from 'sharp'

const from = process.argv[2], to = 'src/client/jaka'
const save = (img, name, size, quality = 86) => img.resize(size, size).webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${to}/${name}.webp`)
// Kulit: kemerahan di hidung dan bibir dikurangi.
const skin = await sharp(`${from}/skin_young_asian_male.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 0; i < skin.data.length; i += 3) {
  const red = Math.max(0, skin.data[i] - skin.data[i + 1] - 42)
  skin.data[i] -= red * .22; skin.data[i + 1] += red * .3; skin.data[i + 2] += red * .22
}
await save(sharp(skin.data, { raw: skin.info }), 'skin', 1024, 90)

// Setelan: kain jas bermotif diberi warna hijau ChessOne; kemeja tetap putih.
const { data, info } = await sharp(`${from}/outfit_toigo_suit_with_dinner_jacket.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const JACKET = [[0, 0, 174, 396], [328, 0, 674, 398], [405, 690, 682, 1012]]
for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
  const i = (y * 1024 + x) * 3, v = (data[i] + data[i + 1] + data[i + 2]) / 3
  if (v < 120 || !JACKET.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d)) continue
  const t = Math.min(1, Math.max(0, (v - 218) / 34)) // motif: 0 gelap, 1 terang
  ;[[13, 25], [47, 72], [36, 55]].forEach(([lo, hi], k) => { data[i + k] = lo + (hi - lo) * t })
}
await save(sharp(data, { raw: info }), 'suit', 1024, 90)
// Rambut hitam kecokelatan.
const lock = await sharp(`${from}/hair_short01.png`).resize(1024, 1024).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 0; i < lock.data.length; i += 4) {
  const v = (lock.data[i] * .3 + lock.data[i + 1] * .59 + lock.data[i + 2] * .11) / 255, k = Math.min(1, v * 1.15) ** 1.5
  lock.data[i] = 14 + 88 * k; lock.data[i + 1] = 12 + 74 * k; lock.data[i + 2] = 12 + 64 * k
}
await save(sharp(lock.data, { raw: lock.info }), 'hair', 768)
await save(sharp(`${from}/eyes_darkbrown.png`), 'eyes', 512)
await save(sharp(`${from}/eyebrows_eyebrow012.png`), 'brows', 256)
// Bulu mata bawah dibuat tipis.
const lash = await sharp(`${from}/eyelashes_eyelashes01.png`).resize(256, 256).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 256 * 128 * 4 + 3; i < lash.data.length; i += 4) lash.data[i] *= .3
await save(sharp(lash.data, { raw: lash.info }), 'lashes', 256)
await save(sharp(`${from}/teeth_teeth_base.png`).flatten({ background: '#a33' }), 'teeth', 256)
