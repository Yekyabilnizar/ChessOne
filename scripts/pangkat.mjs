// Membuat lambang tingkat di public/art dari model 3D: node scripts/pangkat.mjs (perlu Chrome; atur CHROME bila lokasinya lain)
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5196 }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage(); page.on('pageerror', (e) => console.log(e.message)); await page.goto('http://localhost:5196/scripts/pangkat.html'); await page.waitForFunction('window.ready')
const pick = process.argv[2]?.split(',').map(Number) ?? [0, 1, 2, 3, 4, 5, 6, 7]
for (const i of pick) for (const full of [true, false]) {
  const [url, size] = await page.evaluate((a) => window.badge(...a), [i, full, full ? 1400 : 640])
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(full ? 700 : 192).webp({ quality: full ? 86 : 88, alphaQuality: 92, effort: 6 }).toFile(`public/art/pangkat-${i}${full ? '' : '-kecil'}.webp`)
  console.log(i, full, size)
}
await browser.close(); await server.close()
