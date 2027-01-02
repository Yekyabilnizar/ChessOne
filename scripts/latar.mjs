/** Mengubah latar lobi (art/latar.py) dan gambar pameran bundel (art/pusaka.py) menjadi WebP: node scripts/latar.mjs FOLDER_RENDER */
import { existsSync } from 'node:fs'
import sharp from 'sharp'

for (const name of ['senja', 'fajar', 'malam', 'gerhana', 'lentera', 'kencana'].filter((n) => existsSync(`${process.argv[2]}/${n}.png`))) await sharp(`${process.argv[2]}/${name}.png`).webp({ quality: 88, effort: 6 }).toFile(`public/art/latar-${name}.webp`)
for (const name of ['gerhana', 'kawung', 'garuda', 'naga', 'pamor'].filter((n) => existsSync(`${process.argv[2]}/bundel-${n}.png`))) await sharp(`${process.argv[2]}/bundel-${name}.png`).resize(1440).webp({ quality: 82, effort: 6 }).toFile(`public/art/bundel-${name}.webp`)
