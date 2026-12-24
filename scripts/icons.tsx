/** Membuat ikon aplikasi dari gambar Jaka: `npm run icons`. */
import * as React from 'react'
import { writeFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { Jaka } from '../src/client/Jaka'

Object.assign(globalThis, { React })
const face = renderToStaticMarkup(<Jaka mood="senang" />).replace(/^<svg[^>]*>|<\/svg>$/g, '')
const icon = (radius: number, scale: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="r"><rect width="512" height="512" rx="${radius}"/></clipPath></defs><g clip-path="url(#r)"><rect width="512" height="512" fill="#f0603f"/><circle cx="256" cy="250" r="205" fill="#ffd27a"/><g transform="translate(${256 - 120 * scale} ${270 - 125 * scale}) scale(${scale})">${face}</g></g></svg>`
writeFileSync('public/icon.svg', icon(112, 1.85))
const png = (svg: string, size: number, file: string) => sharp(Buffer.from(svg), { density: 200 }).resize(size, size).png().toFile(file)
await png(icon(112, 1.85), 192, 'public/icon-192.png')
await png(icon(112, 1.85), 512, 'public/icon-512.png')
await png(icon(0, 1.45), 512, 'public/icon-maskable.png')
for (const [dpi, size] of [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]] as const) {
  await png(icon(0, 1.15), size, `android/app/src/main/res/mipmap-${dpi}/ic_launcher_foreground.png`)
}
