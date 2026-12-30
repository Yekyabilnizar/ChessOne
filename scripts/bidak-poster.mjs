// Membuat bidak besar tembus pandang di public/art/besar-*.webp dari model 3D: node scripts/bidak-poster.mjs (perlu Chrome; atur CHROME bila lokasinya lain)
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5197 }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage(); await page.goto('http://localhost:5197/scripts/bidak-poster.html'); await page.waitForFunction('window.ready')
// Satu bidak untuk tiap tingkat, ditambah kuda dan raja hitam untuk judul halaman.
const LIST = [['jati', 'p', 'w'], ['pandan', 'p', 'w'], ['banda', 'n', 'w', -.55], ['parang', 'b', 'w'], ['candi', 'r', 'w', .3], ['bromo', 'q', 'w'], ['bima', 'k', 'w'], ['majapahit', 'k', 'w'], ['jati', 'n', 'w', -.55], ['majapahit', 'n', 'w', -.55], ['bima', 'n', 'b', -.55], ['parang', 'k', 'b'], ['majapahit', 'q', 'w'], ['jati', 'k', 'b']]
for (const [skin, kind, color, turn] of LIST) {
  const url = await page.evaluate((a) => window.piece(...a), [kind, color, skin, 1400, turn ?? 0])
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(700).webp({ quality: 84, alphaQuality: 88, effort: 6 }).toFile(`public/art/besar-${skin}-${color}${kind}.webp`)
}
await browser.close(); await server.close()
