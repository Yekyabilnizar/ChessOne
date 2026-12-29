// Menyiapkan tekstur Jaka atau Rara dari data CC0 (paket npm ara3d-data). Pakai: node scripts/jaka-tex.mjs folder-ara3d-data/assets/textures rambut-wajah.png [rara]
import sharp from 'sharp'

const from = process.argv[2], rara = process.argv[4] === 'rara', to = rara ? 'src/client/jaka/rara' : 'src/client/jaka', face = `skin_young_asian_${rara ? 'female' : 'male'}`
const save = (img, name, size, quality = 86) => img.resize(size, size).webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${to}/${name}.webp`)
// Kulit: kemerahan di hidung dan bibir dikurangi, kulit kepala digelapkan di bawah rambut.
const S = 2048, rgb = (file) => sharp(`${from}/${file}.jpg`).resize(S, S).removeAlpha()
const skin = await rgb(face).raw().toBuffer({ resolveWithObject: true })
const [a, b] = await Promise.all([face, `${face}_bare`].map((f) => rgb(f).blur(5).raw().toBuffer()))
// Goresan kumis dari art/jaka.py, dengan bayangan tipis di sekelilingnya.
const beard = await sharp(process.argv[3]).extractChannel(0).raw().toBuffer(), haze = await sharp(process.argv[3]).extractChannel(0).blur(5).raw().toBuffer(), under = await sharp(process.argv[3]).extractChannel(1).raw().toBuffer()
for (let i = 0; i < skin.data.length; i += 3) {
  const d = skin.data, red = Math.max(0, d[i] - d[i + 1] - 42)
  if (rara) {
    // Kulit kuning langsat hangat; badan yang tertutup baju dipolos. Bibir merah bata yang tenang.
    const x = i / 3 % S / S, y = Math.floor(i / 3 / S) / S
    if (x < .625 && y > .17 && y < .835) { d[i] = 214; d[i + 1] = 168; d[i + 2] = 140; continue }
    const lip = x > .885 && x < .935 && y > .47 && y < .57 ? Math.min(1, Math.max(0, d[i] - d[i + 1] - 62) / 34) : 0
    ;[168, 62, 58].forEach((c, k) => { d[i + k] += (c * (.55 + d[i] / 420) - d[i + k]) * lip * .62 })
    d[i] *= .985; d[i + 1] *= .955; d[i + 2] *= .93
    const t = Math.max(under[i / 3] / 255 * .9, Math.min(1, Math.max(0, (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) - 9) / 30)) * .85)
    ;[38, 27, 22].forEach((c, k) => { d[i + k] += (c - d[i + k]) * t })
    continue
  }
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
const { data, info } = await sharp(`${from}/${rara ? 'outfit_toigo_female_double-breasted_suit' : 'outfit_toigo_suit_with_dinner_jacket'}.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const JACKET = [[0, 0, 174, 396], [328, 0, 674, 398], [405, 690, 682, 1012]], map = Buffer.alloc(data.length)
for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
  const i = (y * 1024 + x) * 3, v = (data[i] + data[i + 1] + data[i + 2]) / 3, weave = ((x + y) % 4 < 2 ? 1.5 : -1.5)
  let rough = .85, dye = 0
  if (rara) {
    // Setelan hitam berkerah satin, blus gading, syal dan kancing emas sampanye.
    const shade = v / 90, pink = data[i] - data[i + 1] > 26, set = (r, g, b) => { data[i] = r; data[i + 1] = g; data[i + 2] = b }
    if (pink || (x > 498 && x < 556 && y > 186 && y < 308)) { const l = .82 + v / 420; set(203 * l, 164 * l, 104 * l); rough = .34 }
    else if (v > 150) { set(238, 231, 218); rough = .6 }
    else if (x > 472 && x < 556 && y > 330 && y < 596) { set(15, 15, 17); rough = .34 }
    else { const leg = x > 560 && y > 300; set((leg ? 23 : 27) * shade + weave, (leg ? 24 : 28) * shade + weave, (leg ? 27 : 31) * shade + weave); rough = .78; dye = leg ? 235 : 255 }
    map[i + 1] = rough * 255; map[i + 2] = dye; continue
  }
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
await save(sharp(await sharp(`${from}/${rara ? 'eyebrows_eyebrow004' : 'eyebrows_eyebrow008'}.png`).ensureAlpha().linear([1, 1, 1, rara ? .75 : 1.3], [0, 0, 0, 0]).png().toBuffer()), 'brows', 512)
// Bulu mata bawah dibuat tipis.
const lash = await sharp(`${from}/${rara ? 'eyelashes_eyelashes02' : 'eyelashes_eyelashes01'}.png`).resize(512, 512).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 512 * 256 * 4 + 3; i < lash.data.length; i += 4) lash.data[i] *= .3
if (rara) for (let i = 3; i < lash.data.length; i += 4) lash.data[i] *= .8
await save(sharp(lash.data, { raw: lash.info }), 'lashes', 512)
if (!rara) await save(sharp(`${from}/teeth_teeth_base.png`).flatten({ background: '#a33' }), 'teeth', 256)
await save(sharp(`${from}/${rara ? 'outfit_shoes03' : 'outfit_shoes04'}.jpg`).linear(rara ? 1.2 : .8, 0), 'shoes', 512, 84)
