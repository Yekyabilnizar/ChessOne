import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { fetchBackup, load, readVault } from './backup'
import { openStore, type Db } from './db'
import { watchServer } from './errors'
import { createJudge } from './inspector'
import { createPush, readFcm } from './push'

const env = process.env
const port = Number(env.PORT ?? 8787)
const publicUrl = env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL ?? `http://localhost:${port}`
// Uang asli hanya diterima bila MIDTRANS_LIVE=1. Dengan server key saja, halaman bayarnya sandbox dan khusus penguji, karena kartu contohnya bisa dipakai siapa pun.
const midtrans = env.MIDTRANS_SERVER_KEY ? { serverKey: env.MIDTRANS_SERVER_KEY.trim(), live: env.MIDTRANS_LIVE === '1' } : null
// Penguji: email di TOPUP_UJI (dipisah koma), atau "semua" untuk server uji coba. Tanpa Midtrans, mereka top up tanpa membayar.
const testers = (env.TOPUP_UJI ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const webDir = fileURLToPath(new URL('../web', import.meta.url))
const vault = readVault(env)
/** RESTORE_FROM hanya berlaku untuk database yang masih kosong, jadi tidak pernah menimpa data pemain. */
const fill = async (db: Db) => {
  const want = env.RESTORE_FROM?.trim()
  if (!want) return
  if ((await db.query('select 1 from users limit 1')).length) return console.log('RESTORE_FROM dilewati karena database sudah berisi pemain. Hapus isian itu.')
  if (!vault) throw new Error('RESTORE_FROM membutuhkan BACKUP_ENDPOINT, BACKUP_KEY_ID, dan BACKUP_SECRET')
  const { name, data } = await fetchBackup(vault, want)
  console.log(`Dipulihkan dari ${name}: ${await load(db, data)} baris.`)
}
const store = await openStore(env.DATABASE_URL, env.DATA_DIR ?? './data/pg', { pay: midtrans ? (midtrans.live ? 'live' : 'sandbox') : undefined, trial: (p) => testers.includes('semua') || (!!p.email && testers.includes(p.email.toLowerCase())) }, undefined, { webDir, fill })
watchServer(store.errors)
// Halaman admin: email akun ChessOne milik pengelola, dipisah koma. Kosong berarti tidak ada yang bisa masuk.
const admins = (env.ADMIN_EMAIL ?? '').split(',')
const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null

const fcm = readFcm(env.FCM_SERVICE_ACCOUNT)
const push = await createPush(store.devices, { subject: publicUrl, fcm })

const app = createApp({ store, push, vault, admins, judge: createJudge, naps: !!env.RENDER, google, midtrans, emailUrl: env.EMAIL_AUTH_URL, publicUrl, trustProxy: !!env.RENDER || env.TRUST_PROXY === '1', webDir })
app.server.listen(port, () => {
  console.log(`ChessOne berjalan di ${publicUrl}`)
  if (!google) console.log('Login Google nonaktif: isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET untuk menyalakannya.')
  console.log(midtrans ? (midtrans.live ? 'Top up terbuka dengan uang asli.' : 'Top up memakai sandbox Midtrans, khusus penguji.') : 'Top up tertutup: isi MIDTRANS_SERVER_KEY untuk menyambungkan Midtrans.')
  if (!admins.some((s) => s.trim())) console.log('Halaman admin tertutup: isi ADMIN_EMAIL dengan email akunmu untuk membukanya.')
  if (!fcm) console.log('Notifikasi tantangan dan turnamen di aplikasi Android nonaktif: isi FCM_SERVICE_ACCOUNT untuk menyalakannya. Notifikasi browser tidak membutuhkannya.')
  if (!env.EMAIL_AUTH_URL) console.log('Login email nonaktif: isi EMAIL_AUTH_URL dengan alamat Neon Auth untuk menyalakannya.')
  if (!vault) console.log('Cadangan harian nonaktif: isi BACKUP_ENDPOINT, BACKUP_KEY_ID, dan BACKUP_SECRET untuk menyalakannya.')
  if (!env.DATABASE_URL) console.log('Memakai database lokal di folder data. Isi DATABASE_URL untuk memakai Postgres.')
})
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { await app.close(); await store.close(); process.exit(0) })
