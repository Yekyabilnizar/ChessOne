/** Membuat ikon aplikasi, ikon Android, dan ikon notifikasi dari src/shared/logo.ts: node scripts/logo.mjs */
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { LOGO } from '../src/shared/logo.ts'

const RES = 'android/app/src/main/res', NIGHT = '#101215'
const GOLD = '<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="87"><stop stop-color="#f3d596"/><stop offset="1" stop-color="#d9a94f"/></linearGradient>'

/** Logo di tengah kotak; `tall` = tinggi logo dibanding kotaknya. */
const draw = (size, tall, file, { bg, radius = 0, fill = 'url(#g)' } = {}) => {
  const k = tall * size / 79, x = size / 2 - 50 * k, y = size / 2 - 47.5 * k
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs>${GOLD}</defs>${bg ? `<rect width="${size}" height="${size}" rx="${size * radius}" fill="${bg}"/>` : ''}<path transform="translate(${x} ${y}) scale(${k})" fill="${fill}" d="${LOGO}"/></svg>`
  return sharp(Buffer.from(svg)).png().toFile(file)
}

await draw(192, .62, 'public/icon-192.png', { bg: NIGHT, radius: .22 })
await draw(512, .62, 'public/icon-512.png', { bg: NIGHT, radius: .22 })
await draw(512, .5, 'public/icon-maskable.png', { bg: NIGHT })
await draw(96, .88, 'public/badge.png', { fill: '#fff' })
for (const [dpi, size] of [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]]) await draw(size, .4, `${RES}/mipmap-${dpi}/ic_launcher_foreground.png`)
writeFileSync(`${RES}/drawable/ic_notif.xml`, readFileSync(`${RES}/drawable/ic_notif.xml`, 'utf8').replace(/pathData="[^"]*"/, `pathData="${LOGO}"`))
