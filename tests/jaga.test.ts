import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { createVault, fetchBackup, load, type Vault } from '../src/server/backup'
import { openStore, type Store } from '../src/server/db'
import { clean, deviceOf, parseReport, reportOf } from '../src/server/errors'

let store: Store, app: ReturnType<typeof createApp>, s3: Server, vault: Vault, base = '', webDir = ''
const files = new Map<string, Buffer>(), signed: string[] = []
beforeAll(async () => {
  // Penyimpanan tiruan yang mengikuti S3.
  s3 = createServer(async (q, r) => {
    signed.push(q.headers.authorization ?? '')
    const u = new URL(q.url!, 'http://x'), name = u.pathname.replace('/cadangan', '').slice(1), parts: Buffer[] = []
    for await (const c of q) parts.push(c)
    if (q.method === 'PUT') files.set(name, Buffer.concat(parts))
    if (q.method === 'DELETE') files.delete(name)
    if (q.method === 'GET' && !name) return r.end([...files.keys()].map((k) => `<Contents><Key>${k}</Key></Contents>`).join(''))
    if (q.method === 'GET' && !files.has(name)) { r.writeHead(404); return r.end('<Code>NoSuchKey</Code>') }
    r.end(q.method === 'GET' ? files.get(name) : '')
  })
  await new Promise<void>((r) => s3.listen(0, r))
  vault = createVault({ endpoint: `http://localhost:${(s3.address() as AddressInfo).port}`, bucket: 'cadangan', region: 'ap-southeast-1', keyId: 'kunci', secret: 'rahasia' })
  webDir = mkdtempSync(join(tmpdir(), 'web-'))
  store = await openStore(undefined, 'memory://', {}, undefined, { webDir })
  app = createApp({ store, vault, webDir, publicUrl: 'http://web.test', google: null, admins: ['bos@contoh.id'] })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close(); s3.close() })

const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
const report = (b: unknown, ip?: string) => fetch(`${base}/api/error`, { method: 'POST', headers: { 'user-agent': UA, ...(ip && { 'x-forwarded-for': ip }) }, body: JSON.stringify(b) })

it('pesan error dibersihkan dari data pribadi dan rahasia', () => {
  const dirty = 'Gagal untuk sari.dewi@gmail.com di https://chessone.test/auth?code=abc123&x=1 Bearer eyJhbGciOiJIUzI1NiJ9.abc dari 10.20.30.40 postgres://pemain:sandi@db.test/neondb 08123456789 3f2b8c1e-1111-2222-3333-444455556666 "isi chat pemain"'
  const s = clean(dirty)
  for (const bad of ['sari', 'gmail', 'abc123', 'eyJ', '10.20', 'sandi', '0812', '3f2b', 'chat']) expect(s).not.toContain(bad)
  expect(clean(`Unexpected token 'S', "Sari,sandi123" is not valid JSON`)).not.toContain('Sari')
  expect(clean('duplicate key value violates unique constraint "users_email"')).toContain('users_email')
  expect(clean("Cannot read properties of undefined (reading 'moves')")).toBe("Cannot read properties of undefined (reading 'moves')")
  expect(reportOf(['Gagal:', { email: 'a@b.co' }, new TypeError('x')]).message).toBe('Gagal: TypeError: x')
  expect(deviceOf(UA)).toBe('Android 14, Chrome 130')
  expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('iOS 18, Safari 18')
})
it('gangguan internet dan ekstensi browser tidak dicatat', () => {
  expect(parseReport({ message: 'TypeError: Failed to fetch' }, UA)).toBeNull()
  expect(parseReport({ message: 'TypeError: x', stack: 'at a (chrome-extension://abc/x.js:1:1)' }, UA)).toBeNull()
  expect(parseReport({ message: 'TypeError: Failed to fetch dynamically imported module: https://a.test/assets/Shop-1.js' }, UA)).not.toBeNull()
  expect(parseReport({ message: 5 }, UA)).toBeNull()
})
it('laporan dari HP dikelompokkan, dan menunjuk ke baris kode aslinya', async () => {
  mkdirSync(join(webDir, 'assets'))
  const src = join(webDir, 'Papan.ts')
  writeFileSync(src, `export function gerak(p: any) {\n  const bidak = p.kosong\n  return bidak.warna\n}\n(globalThis as any).g = gerak\n`)
  await build({ entryPoints: [src], outfile: join(webDir, 'assets', 'index-abc.js'), minify: true, sourcemap: 'external', format: 'esm' })
  const js = readFileSync(join(webDir, 'assets', 'index-abc.js'), 'utf8'), col = js.indexOf('.warna') + 1
  const r = { source: 'android', version: 'abc1234', message: "Uncaught TypeError: Cannot read properties of undefined (reading 'warna')", stack: `TypeError: rahasia sari@x.id\n    at g (https://localhost/assets/index-abc.js?v=1:1:${col})` }
  expect((await report(r)).status).toBe(200)
  await report(r)
  const [e, ...rest] = await store.errors.list()
  expect(rest).toEqual([])
  expect(e).toMatchObject({ source: 'android', count: 2, version: 'abc1234', device: 'Android 14, Chrome 130', message: "TypeError: Cannot read properties of undefined (reading 'warna')" })
  expect(e.stack).toMatch(/^g Papan\.ts:[23]$/)
  expect(JSON.stringify(e)).not.toMatch(/sari|SM-A546E/)
  expect(await store.errors.untold()).toBe(1)
  expect(await store.errors.untold()).toBe(0)
  await store.errors.remove(e.key)
  expect(await store.errors.list()).toEqual([])
})
it('laporan dibatasi per alamat', async () => {
  const codes = []
  for (let i = 0; i < 22; i++) codes.push((await report({ message: 'Error: sama' })).status)
  expect(codes).toContain(429)
})

it('cadangan harian tersimpan, terbaca ulang, dan memulihkan semua data', async () => {
  expect((await fetch(`${base}/healthz/cadangan`)).status).toBe(503)
  const a = await store.guest("Sari 'Ñ 🎉"), b = await store.guest('Budi')
  await store.addFriend(a.profile.id, b.profile.id)
  await store.createClub(a.profile.id, { name: 'Klub\tTab', blurb: 'baris\nbaru', crest: 'x' })
  await store.sql('insert into wallets (user_id, coin, token) values ($1, 7, 9) on conflict (user_id) do update set coin = 7, token = 9', [a.profile.id])
  await store.sql(`insert into ledger (user_id, coin, token, kind, note) select $1, 1, 0, 'uji', 'x' from generate_series(1, 1203)`, [a.profile.id])
  const now = new Date()
  const name = await store.backups.tick(vault, 'uji', now)
  expect(name).toMatch(/^chessone-.*\.ndjson\.gz$/)
  expect(signed[0]).toMatch(/^AWS4-HMAC-SHA256 Credential=kunci\/\d+\/ap-southeast-1\/s3\/aws4_request/)
  expect(await store.backups.tick(vault, 'uji', now)).toBeNull()
  expect((await fetch(`${base}/healthz/cadangan`)).status).toBe(200)

  const back = await openStore(undefined, 'memory://', {}, undefined, { fill: async (db) => { await load(db, (await fetchBackup(vault, 'terbaru')).data) } })
  const tables = (await store.sql(`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).map((r) => r.t).filter((t) => !['backups', 'errors', 'server_lead', 'live_matches'].includes(t))
  expect(tables.length).toBeGreaterThan(20)
  for (const t of tables) {
    const rows = (s: Store) => s.sql(`select row_to_json(x)::text as r from "${t}" x order by 1`)
    expect(await rows(back), t).toEqual(await rows(store))
  }
  // Pemain lama tetap masuk, dan nomor urut berikutnya tidak bentrok.
  expect((await back.byToken(a.token))?.name).toBe(a.profile.name)
  await back.sql(`insert into ledger (user_id, coin, token, kind, note) values ($1, 1, 0, 'uji', 'x')`, [a.profile.id])
  await back.close()
}, 30000)
it('cadangan tidak menimpa database yang berisi, dan yang rusak ditolak seluruhnya', async () => {
  const { data } = await fetchBackup(vault, 'terbaru')
  await expect(openStore(undefined, 'memory://', {}, undefined, { fill: async (db) => { await load(db, data); await load(db, data) } })).rejects.toThrow('sudah berisi pemain')
  await expect(openStore(undefined, 'memory://', {}, undefined, { fill: async (db) => { await load(db, data.subarray(0, data.length - 20)) } })).rejects.toThrow()
  await expect(fetchBackup(vault, '2001-01-01')).rejects.toThrow('tidak ditemukan')
}, 30000)
it('cadangan gagal dicoba lagi setelah satu jam, dan yang lewat 30 hari dihapus', async () => {
  const day = (n: number) => new Date(Date.now() + n * 86400e3)
  const broken: Vault = { ...vault, get: async () => Buffer.from('rusak') }
  await expect(store.backups.tick(broken, 'uji', day(1))).rejects.toThrow('berbeda')
  expect(await store.backups.tick(vault, 'uji', day(1))).toBeNull()
  await store.sql(`update backups set started_at = now() - interval '2 hours' where done_at is null`)
  expect(await store.backups.tick(vault, 'uji', day(1))).not.toBeNull()
  for (const n of [2, 3, 40]) await store.backups.tick(vault, 'uji', day(n))
  const left = await vault.list()
  expect(left.length).toBe(3)
  expect(left.at(-1)).toContain(day(40).toISOString().slice(0, 10))
  expect(await store.backups.fresh(day(41))).toBe(true)
  expect(await store.backups.fresh(day(43))).toBe(false)
})
it('hanya admin yang melihat error dan cadangan, dan error yang selesai hilang', async () => {
  const boss = (await store.email('bos@contoh.id', null)).token, other = (await store.guest('Cici')).token
  const get = (t: string) => fetch(`${base}/api/admin/errors`, { headers: { authorization: `Bearer ${t}` } })
  expect((await get(other)).status).toBe(404)
  const d = (await (await get(boss)).json()) as any
  expect(d.on).toBe(true); expect(d.backups.length).toBeGreaterThan(0); expect(d.errors[0].message).toBe('Error: sama')
  await fetch(`${base}/api/admin/errors/done`, { method: 'POST', headers: { authorization: `Bearer ${boss}` }, body: JSON.stringify({ key: d.errors[0].key }) })
  expect(((await (await get(boss)).json()) as any).errors).toEqual([])
  expect((await store.adminIds(['bos@contoh.id'])).length).toBe(1)
})
