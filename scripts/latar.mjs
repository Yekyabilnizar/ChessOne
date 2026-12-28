/** Mengubah latar lobi (art/latar.py) menjadi WebP: node scripts/latar.mjs FOLDER_RENDER */
import sharp from 'sharp'

for (const name of ['senja', 'fajar', 'malam']) await sharp(`${process.argv[2]}/${name}.png`).webp({ quality: 88, effort: 6 }).toFile(`public/art/latar-${name}.webp`)
