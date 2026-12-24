/** Mengubah hasil render (PNG) menjadi WebP di public/art dan membuat ikon aplikasi: node scripts/art.mjs FOLDER_RENDER */
import { mkdirSync, readdirSync } from 'node:fs'
import sharp from 'sharp'

/** Tepi gelap tipis di belakang bidak, supaya bidak terang tetap jelas di petak terang. */
async function outline(png, size) {
  const alpha = await sharp(png).extractChannel(3).threshold(236).blur(1.7).linear(1.5, 0).extractChannel(0).linear(0.6, 0).raw().toBuffer()
  const rim = await sharp({ create: { width: size, height: size, channels: 3, background: '#14100c' } }).joinChannel(alpha, { raw: { width: size, height: size, channels: 1 } }).png().toBuffer()
  return sharp(rim).composite([{ input: png }]).png().toBuffer()
}

/** Menggeser gambar supaya badan bidak (tanpa bayangan) tepat di tengah kotak. */
async function center(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 236) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const dx = Math.round((w - 1 - x0 - x1) / 2), dy = Math.round((h - 1 - y0 - y1) / 2), out = Buffer.alloc(data.length)
  for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++) for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x++) {
    const u = x - dx, v = y - dy, from = (v * w + u) * 4, to = (y * w + x) * 4
    data.copy(out, to, from, from + 4)
    // Bayangan memudar sebelum tepi gambar lama supaya tidak terpotong lurus.
    if (data[from + 3] < 200) out[to + 3] = data[from + 3] * Math.min(1, (h - 1 - v) / (h * .11), u / (w * .18), (w - 1 - u) / (w * .18))
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()
}

const dir = process.argv[2]
mkdirSync('public/art', { recursive: true })
for (const f of readdirSync(dir).filter((f) => f.endsWith('.png') && f !== 'ikon.png')) {
  const size = f.includes('board') ? 1280 : f.startsWith('hero') ? null : 256
  const piece = /-[wb][a-z]\.png$/.test(f)
  let img = sharp(piece ? await center(`${dir}/${f}`) : `${dir}/${f}`).resize(size)
  if (piece) img = sharp(await outline(await img.png().toBuffer(), size))
  if (f.startsWith('hero')) await sharp(`${dir}/${f}`).extract({ left: 1140, top: 0, width: 1080, height: 1200 }).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(`public/art/${f.replace('.png', '-kecil.webp')}`)
  await img.webp({ quality: f.startsWith('hero') ? 84 : f.includes('board') ? 80 : 86, alphaQuality: 90, effort: 6 }).toFile(`public/art/${f.replace('.png', '.webp')}`)
}

const icon = async (size, fill, radius, file) => {
  const s = Math.round(size * fill), mask = `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}"/></svg>`
  const bg = `<svg width="${size}" height="${size}"><defs><radialGradient id="g" cy=".4" r=".75"><stop stop-color="#2f8f5e"/><stop offset="1" stop-color="#0d3423"/></radialGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/></svg>`
  const horse = await sharp(`${dir}/ikon.png`).trim().resize(s, s, { fit: 'contain', background: '#0000' }).toBuffer()
  const flat = await sharp(Buffer.from(bg)).composite([{ input: horse }]).png().toBuffer()
  await sharp(flat).composite([{ input: Buffer.from(mask), blend: 'dest-in' }]).png().toFile(file)
}
await icon(192, 0.84, 0.22, 'public/icon-192.png')
await icon(512, 0.84, 0.22, 'public/icon-512.png')
await icon(512, 0.62, 0, 'public/icon-maskable.png')
for (const [dpi, size] of [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]]) await icon(size, 0.54, 0, `android/app/src/main/res/mipmap-${dpi}/ic_launcher_foreground.png`)
