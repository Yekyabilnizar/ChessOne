/** Mengubah hasil render (PNG) menjadi WebP di public/art dan membuat ikon aplikasi: node scripts/art.mjs FOLDER_RENDER */
import { mkdirSync, readdirSync } from 'node:fs'
import sharp from 'sharp'

/** Tepi gelap tipis di belakang bidak, supaya bidak terang tetap jelas di petak terang. */
async function outline(png, size) {
  const alpha = await sharp(png).extractChannel(3).threshold(236).blur(1.7).linear(1.5, 0).extractChannel(0).linear(0.6, 0).raw().toBuffer()
  const rim = await sharp({ create: { width: size, height: size, channels: 3, background: '#14100c' } }).joinChannel(alpha, { raw: { width: size, height: size, channels: 1 } }).png().toBuffer()
  return sharp(rim).composite([{ input: png }]).png().toBuffer()
}

const dir = process.argv[2]
mkdirSync('public/art', { recursive: true })
for (const f of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
  const size = f.includes('board') ? 1280 : f.startsWith('hero') ? null : f.startsWith('jaka') ? 640 : 256
  let img = sharp(`${dir}/${f}`).resize(size)
  if (/-[wb][a-z]\.png$/.test(f)) img = sharp(await outline(await img.png().toBuffer(), size))
  if (f.startsWith('jaka')) { // bayangan memudar sebelum menyentuh tepi gambar
    const fade = '<svg width="640" height="640"><defs><radialGradient id="f"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="640" height="640" fill="url(#f)"/></svg>'
    img = sharp(await img.composite([{ input: Buffer.from(fade), blend: 'dest-in' }]).png().toBuffer())
  }
  await img.webp({ quality: f.startsWith('hero') ? 84 : f.includes('board') ? 80 : 86, alphaQuality: 90, effort: 6 }).toFile(`public/art/${f.replace('.png', '.webp')}`)
}

const icon = async (size, fill, radius, file) => {
  const s = Math.round(size * fill), mask = `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}"/></svg>`
  const bg = `<svg width="${size}" height="${size}"><defs><radialGradient id="g" cy=".4" r=".75"><stop stop-color="#2f8f5e"/><stop offset="1" stop-color="#0d3423"/></radialGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/></svg>`
  const horse = await sharp(`${dir}/jaka-santai.png`).trim().resize(s, s, { fit: 'contain', background: '#0000' }).toBuffer()
  const flat = await sharp(Buffer.from(bg)).composite([{ input: horse }]).png().toBuffer()
  await sharp(flat).composite([{ input: Buffer.from(mask), blend: 'dest-in' }]).png().toFile(file)
}
await icon(192, 0.84, 0.22, 'public/icon-192.png')
await icon(512, 0.84, 0.22, 'public/icon-512.png')
await icon(512, 0.62, 0, 'public/icon-maskable.png')
for (const [dpi, size] of [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]]) await icon(size, 0.54, 0, `android/app/src/main/res/mipmap-${dpi}/ic_launcher_foreground.png`)
