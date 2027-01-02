// Membuat gambar diam Jaka di public/art dari model 3D-nya: node scripts/jaka-poster.mjs [jaka|rara] [latar], dengan nama latar hanya lobi itu yang dibuat (perlu Chrome; atur CHROME bila lokasinya lain)
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const who = process.argv[2] ?? 'jaka', only = process.argv[3]
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
await page.goto('http://localhost:5198/scripts/jaka-poster.html?v=&w=' + who)
await page.waitForFunction('window.ready')
for (const [name, mood, t, frame, size] of only ? [] : [['santai', 'santai', 3, 'dada', 480], ['pikir', 'pikir', 3, 'dada', 480], ['senang', 'senang', 1.25, 'dada', 480], ['sedih', 'sedih', 3, 'dada', 480], ['kaget', 'kaget', 2, 'dada', 480]]) {
  const url = await page.evaluate(async (a) => (await window.shot(...a)).toDataURL('image/png'), [mood, t, frame, size * 2])
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(size).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(`public/art/${who}-${name}.webp`)
}
for (const scene of only ? [only] : ['senja', 'fajar', 'malam', 'gerhana', 'lentera', 'kencana']) {
  const url = await page.evaluate(async (a) => (await window.shot(...a)).toDataURL('image/png'), ['santai', 3, 'panggung', 1920, { shot: 'lobi', board: 'jati', pieces: 'jati', scene }, 1080])
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(1600).webp({ quality: 76, effort: 6 }).toFile(`public/art/lobi-${who === 'jaka' ? '' : who + '-'}${scene}.webp`)
}
await browser.close()
await server.close()
