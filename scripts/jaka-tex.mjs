// Menyiapkan tekstur Jaka dari data CC0 (paket npm ara3d-data). Pakai: node scripts/jaka-tex.mjs folder-ara3d-data/assets/textures rambut-wajah.png
import sharp from 'sharp'

const from = process.argv[2], to = 'src/client/jaka'
const save = (img, name, size, quality = 86) => img.resize(size, size).webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${to}/${name}.webp`)
// Kulit: kemerahan di hidung dan bibir dikurangi, kulit kepala digelapkan di bawah rambut.
const S = 2048, rgb = (file) => sharp(`${from}/${file}.jpg`).resize(S, S).removeAlpha()
const skin = await rgb('skin_young_asian_male').raw().toBuffer({ resolveWithObject: true })
const [a, b] = await Promise.all(['skin_young_asian_male', 'skin_young_asian_male_bare'].map((f) => rgb(f).blur(5).raw().toBuffer()))
// Goresan kumis dari art/jaka.py, dengan bayangan tipis di sekelilingnya.
const beard = await sharp(process.argv[3]).extractChannel(0).raw().toBuffer(), haze = await sharp(process.argv[3]).extractChannel(0).blur(5).raw().toBuffer(), under = await sharp(process.argv[3]).extractChannel(1).raw().toBuffer()
for (let i = 0; i < skin.data.length; i += 3) {
  const d = skin.data, red = Math.max(0, d[i] - d[i + 1] - 42)
  d[i] -= red * .22; d[i + 1] += red * .3; d[i + 2] += red * .22
  // Kulit sawo matang.
  d[i] *= .97; d[i + 1] *= .935; d[i + 2] *= .93
  const h = Math.min(1, beard[i / 3] / 255 * .9 + haze[i / 3] / 255 * .45)
  ;[26, 19, 16].forEach((c, k) => { d[i + k] += (c - d[i + k]) * h })
  const t = Math.max(under[i / 3] / 255 * .92, Math.min(1, Math.max(0, (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) - 9) / 30)) * .88)
  ;[34, 26, 22].forEach((c, k) => { d[i + k] += (c - d[i + k]) * t })
}
await save(sharp(skin.data, { raw: skin.info }), 'skin', S, 84)

// Setelan: jas wol hitam, kerah dan dasi satin hitam, kemeja putih.
const { data, info } = await sharp(`${from}/outfit_toigo_suit_with_dinner_jacket.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const JACKET = [[0, 0, 174, 396], [328, 0, 674, 398], [405, 690, 682, 1012]], map = Buffer.alloc(data.length)
for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
  const i = (y * 1024 + x) * 3, v = (data[i] + data[i + 1] + data[i + 2]) / 3, weave = ((x + y) % 4 < 2 ? 1.5 : -1.5)
  let rough = .85, dye = 0
  // Celana dibuat dari kain yang sama dengan jas, hanya sedikit lebih gelap.
  if (x < 398 && y >= 440 && v < 80) { data[i] = 23 + weave; data[i + 1] = 24 + weave; data[i + 2] = 27 + weave; rough = .8; dye = 235 }
  else if (v >= 120 && JACKET.some(([l, t, r, u]) => x >= l && x < r && y >= t && y < u)) { data[i] = 27 + weave; data[i + 1] = 28 + weave; data[i + 2] = 31 + weave; rough = .78; dye = 255 }
  else if (v < 80) { data[i] = 15; data[i + 1] = 15; data[i + 2] = 17; rough = .36 }
  map[i + 1] = rough * 255; map[i + 2] = dye
}
await save(sharp(data, { raw: info }), 'suit', 1024, 88)
await save(sharp(map, { raw: info }), 'suit-map', 512, 80)
await save(sharp(`${from}/eyes_darkbrown.png`), 'eyes', 512)
// Alis ditebalkan.
await save(sharp(await sharp(`${from}/eyebrows_eyebrow008.png`).ensureAlpha().linear([1, 1, 1, 1.3], [0, 0, 0, 0]).png().toBuffer()), 'brows', 512)
// Bulu mata bawah dibuat tipis.
const lash = await sharp(`${from}/eyelashes_eyelashes01.png`).resize(512, 512).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 512 * 256 * 4 + 3; i < lash.data.length; i += 4) lash.data[i] *= .3
await save(sharp(lash.data, { raw: lash.info }), 'lashes', 512)
await save(sharp(`${from}/teeth_teeth_base.png`).flatten({ background: '#a33' }), 'teeth', 256)
await save(sharp(`${from}/outfit_shoes04.jpg`).linear(.8, 0), 'shoes', 512, 84)
