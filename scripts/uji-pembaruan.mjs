// Memperbarui aplikasi dari dalam aplikasi di emulator Android, seperti yang dilakukan pemain. Dijalankan oleh .github/workflows/uji-android.yml.
// Pemakaian: node scripts/uji-pembaruan.mjs <folder berisi 101.apk sampai 104.apk>
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'

const dir = process.argv[2], app = 'id.chessone.app'
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let shots = 0
const shot = (name) => writeFileSync(`${dir}/${String(++shots).padStart(2, '0')}-${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }))
async function until(what, f, seconds = 60) {
  for (let t = Date.now(), last; ; await sleep(1000)) {
    try { const v = await f(); if (v) { console.log('ok:', what); return v } } catch (e) { last = e }
    if (Date.now() - t > seconds * 1000) {
      try { shot('gagal') } catch { throw new Error(`Emulator mati saat menunggu: ${what}`, { cause: last }) }
      console.log('Layar terakhir:', adb('shell', 'dumpsys', 'window').match(/mCurrentFocus=.*/)?.[0], '|', await dialog().catch(String))
      console.log(adb('logcat', '-d').split('\n').filter((l) => /Capacitor|PackageInstaller|pembaruan|AndroidRuntime/i.test(l)).filter((l) => !/AndroidRuntime/.test(l) || / E /.test(l)).slice(-40).join('\n'))
      throw new Error(`Tidak terjadi: ${what}`, { cause: last })
    }
  }
}

let live
const publish = (build) => { const apk = readFileSync(`${dir}/${build}.apk`); live = { apk, json: JSON.stringify({ build, size: apk.length, sha256: createHash('sha256').update(apk).digest('hex') }) } }
const server = createServer((req, res) => { console.log('server:', req.url); res.end(req.url === '/versi.json' ? live.json : req.url === '/ChessOne.apk' ? live.apk : '') }).listen(8099, '127.0.0.1')

/** Menjalankan JavaScript di dalam aplikasi. */
async function page(expression) {
  const pid = adb('shell', 'pidof', app).trim()
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
  const [tab] = await (await fetch('http://127.0.0.1:9333/json')).json(), ws = new WebSocket(tab.webSocketDebuggerUrl)
  try {
    return await new Promise((done, fail) => {
      setTimeout(() => fail(new Error('aplikasi tidak menjawab')), 10000)
      ws.onerror = ws.onclose = () => fail(new Error('sambungan putus'))
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }))
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) done(m.result.result.value) }
    })
  } finally { ws.close() }
}
const dialog = () => page(`document.querySelector('dialog[open]')?.innerText ?? ''`)
const press = (label) => page(`[...document.querySelectorAll('dialog[open] button')].find((b) => b.innerText.trim() === '${label}')?.click() ?? true`)
const says = (text, seconds) => until(`aplikasi menampilkan "${text}"`, async () => (await dialog()).includes(text), seconds)
/** Menekan tombol milik Android, bukan milik aplikasi. */
const tap = (what, match, seconds) => until(`menekan ${what}`, () => {
  const ui = '/data/local/tmp/ui.xml', said = adb('shell', `rm -f ${ui}; uiautomator dump ${ui} 2>&1`)
  if (!said.includes('dumped')) throw new Error(said)
  const nodes = adb('shell', 'cat', ui).match(/<node [^>]*>/g), node = nodes.find((n) => match.test(n))
  if (!node) throw new Error(nodes.map((n) => /text="([^"]+)"/.exec(n)?.[1]).filter(Boolean).join(' | '))
  const [x1, y1, x2, y2] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node).slice(1).map(Number)
  adb('shell', 'input', 'tap', String((x1 + x2) >> 1), String((y1 + y2) >> 1))
  return true
}, seconds)
const version = () => Number(/versionCode=(\d+)/.exec(adb('shell', 'dumpsys', 'package', app))[1])
const open = () => adb('shell', 'am', 'start', '-W', '-n', `${app}/.MainActivity`)
/** Aplikasi dibuka lagi sampai hidup: Android bisa menutupnya sesaat setelah memasang. */
const kept = () => until('data aplikasi tetap ada', async () => {
  try { adb('shell', 'pidof', app) } catch { open(); await sleep(4000) }
  return (await page(`localStorage.getItem('tanda')`)) === 'akun-tamu'
}, 120)

try {
  adb('reverse', 'tcp:8099', 'tcp:8099')
  publish(102)
  // Emulator tanpa kartu grafis lambat; jendela "tidak merespons" milik Android menutupi layarnya.
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')
  adb('install', `${dir}/101.apk`)
  open()
  await says('Versi baru sudah ada', 90)
  await page(`localStorage.setItem('tanda', 'akun-tamu')`); await sleep(1500); shot('tawaran')

  await press('Perbarui')
  await until('Android membuka layar izin', () => /mCurrentFocus=.*settings/i.test(adb('shell', 'dumpsys', 'window')))
  await sleep(1500); shot('izin')
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  await says('Izin memasang belum diberikan')
  await press('Perbarui')
  // Sakelarnya dinyalakan lewat perintah, karena halaman pengaturan Android tidak bisa dibaca uiautomator.
  await sleep(1500); adb('shell', 'appops', 'set', app, 'REQUEST_INSTALL_PACKAGES', 'allow'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  await until('versi 102 terpasang tanpa pertanyaan Android', () => version() === 102, 90)
  await sleep(1500); shot('terpasang')

  publish(103)
  await kept()
  await says('Versi baru sudah ada', 90); await press('Perbarui')
  // Pembaruan kedua dalam 30 detik tidak boleh diam-diam, jadi Android bertanya dulu, sama seperti di Android 11 ke bawah.
  await tap('Update di jendela Android', /text="(Update|Install)"/i)
  await until('versi 103 terpasang', () => version() === 103, 90)

  publish(104)
  await kept()
  await says('Versi baru sudah ada', 90); await press('Perbarui')
  await says('Android menolak memasang versi ini', 90); shot('kunci-lain')
  if (version() !== 103) throw new Error('APK dengan kunci lain terpasang')

  live.json = live.json.replace(/"sha256":"../, '"sha256":"00')
  await press('Perbarui'); await says('Unduhannya terputus')
  console.log('Semua pembaruan berjalan.')
} finally {
  server.close(); server.closeAllConnections()
  try { writeFileSync(`${dir}/logcat.log`, adb('logcat', '-d')) } catch (e) { console.log('logcat tidak bisa dibaca:', e.message) }
}
