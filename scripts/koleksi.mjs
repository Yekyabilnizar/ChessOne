// Membuat lambang tingkat koleksi di public/art/koleksi-*.webp dan bingkai hadiahnya dari model 3D: node scripts/koleksi.mjs, atau node scripts/koleksi.mjs 0 musim-parang untuk sebagian saja (perlu Chrome; atur CHROME bila lokasinya lain)
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage(); page.on('pageerror', (e) => console.log(e.message)); await page.goto('http://localhost:5199/scripts/koleksi.html'); await page.waitForFunction('window.ready')
for (const i of process.argv[2]?.split(',').filter(Boolean).map(Number) ?? [0, 1, 2, 3, 4, 5, 6, 7]) {
  const url = await page.evaluate((a) => window.emblem(...a), [i, 1100]), png = Buffer.from(url.split(',')[1], 'base64')
  await sharp(png).resize(560).webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(`public/art/koleksi-${i + 1}.webp`)
  await sharp(png).trim().resize(96, 96, { fit: 'contain', background: '#0000' }).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toFile(`public/art/koleksi-${i + 1}-kecil.webp`)
}
// Bingkai profil dari hadiah koleksi, Tiket Musim, dan musim Ranked; lebar gambarnya 1,5 kali foto profil.
const RINGS = ['anyam', 'pendar', 'mahkota', 'kencana', ...['parang', 'megamendung', 'truntum', 'sekarjagad'].flatMap((m) => [`musim-${m}`, `musim-${m}-agung`])]
for (const name of process.argv[3]?.split(',') ?? RINGS) await sharp(Buffer.from((await page.evaluate((n) => window.ring(n, 1000), name)).split(',')[1], 'base64')).resize(420).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toFile(`public/art/bingkai-${name}.webp`)
await browser.close(); await server.close()
