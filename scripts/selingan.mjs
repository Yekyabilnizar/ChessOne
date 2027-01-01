/** Mengubah render papan selingan (art/selingan.py) menjadi WebP: node scripts/selingan.mjs FOLDER_RENDER */
import { existsSync } from 'node:fs'
import sharp from 'sharp'

const dir = process.argv[2]
for (const [name, size] of [...[0, 1, 2, 3].map((s) => [`ludo-${s}`, 1320]), ['ular', 1320], ['baki', 560]]) {
  if (existsSync(`${dir}/${name}.png`)) await sharp(`${dir}/${name}.png`).resize(size).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`public/art/selingan-${name}.webp`)
}
