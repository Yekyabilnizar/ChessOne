/** Mengubah render koin (art/koin.py) menjadi WebP: node scripts/koin.mjs FOLDER_RENDER */
import { readdirSync } from 'node:fs'
import sharp from 'sharp'

const dir = process.argv[2], save = (from, to, size) => sharp(from).resize(size, size, { fit: 'contain', background: '#0000' }).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(`public/art/${to}.webp`)
for (const f of readdirSync(dir).filter((f) => /^(koin|token)(-\d)?\.png$/.test(f))) {
  const name = f.replace('.png', ''), one = !name.includes('-')
  await save(one ? `${dir}/${f}` : await sharp(`${dir}/${f}`).trim().toBuffer(), name, one ? 420 : 480)
  if (one) await save(`${dir}/${f}`, `${name}-kecil`, 72)
}
