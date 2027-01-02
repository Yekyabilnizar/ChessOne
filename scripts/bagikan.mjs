// Membuat gambar pratinjau tautan di public/bagikan: node scripts/bagikan.mjs, atau node scripts/bagikan.mjs ajak,gabung untuk sebagian saja (perlu Chrome; atur CHROME bila lokasinya lain)
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5198 }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } }); page.on('pageerror', (e) => console.log(e.message))
await page.goto('http://localhost:5198/scripts/bagikan.html'); await page.waitForFunction('window.ready')
await mkdir('public/bagikan', { recursive: true })
for (const n of process.argv[2]?.split(',') ?? await page.evaluate('window.names')) {
  await page.evaluate((x) => window.show(x), n)
  // WhatsApp mengabaikan gambar yang terlalu berat, jadi ukurannya dijaga di bawah 300 KB.
  const { size } = await sharp(await page.screenshot()).jpeg({ quality: 84, mozjpeg: true }).toFile(`public/bagikan/${n}.jpg`)
  console.log(n, Math.round(size / 1024), 'KB')
}
await browser.close(); await server.close()
