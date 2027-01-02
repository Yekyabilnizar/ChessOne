import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { openStore } from './db'
import { createJudge } from './inspector'
import { createPush, readFcm } from './push'

const env = process.env
const port = Number(env.PORT ?? 8787)
const publicUrl = env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL ?? `http://localhost:${port}`
// Uang asli hanya diterima bila MIDTRANS_LIVE=1. Dengan server key saja, halaman bayarnya sandbox dan khusus penguji, karena kartu contohnya bisa dipakai siapa pun.
const midtrans = env.MIDTRANS_SERVER_KEY ? { serverKey: env.MIDTRANS_SERVER_KEY.trim(), live: env.MIDTRANS_LIVE === '1' } : null
// Penguji: email di TOPUP_UJI (dipisah koma), atau "semua" untuk server uji coba. Tanpa Midtrans, mereka top up tanpa membayar.
const testers = (env.TOPUP_UJI ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const store = await openStore(env.DATABASE_URL, env.DATA_DIR ?? './data/pg', { pay: midtrans ? (midtrans.live ? 'live' : 'sandbox') : undefined, trial: (p) => testers.includes('semua') || (!!p.email && testers.includes(p.email.toLowerCase())) })
// Halaman admin: email akun ChessOne milik pengelola, dipisah koma. Kosong berarti tidak ada yang bisa masuk.
const admins = (env.ADMIN_EMAIL ?? '').split(',')
const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null

const fcm = readFcm(env.FCM_SERVICE_ACCOUNT)
const push = await createPush(store.devices, { subject: publicUrl, fcm })

const app = createApp({ store, push, admins, judge: createJudge, naps: !!env.RENDER, google, midtrans, emailUrl: env.EMAIL_AUTH_URL, publicUrl, trustProxy: !!env.RENDER || env.TRUST_PROXY === '1', webDir: fileURLToPath(new URL('../web', import.meta.url)) })
app.server.listen(port, () => {
  console.log(`ChessOne berjalan di ${publicUrl}`)
  if (!google) console.log('Login Google nonaktif: isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET untuk menyalakannya.')
  console.log(midtrans ? (midtrans.live ? 'Top up terbuka dengan uang asli.' : 'Top up memakai sandbox Midtrans, khusus penguji.') : 'Top up tertutup: isi MIDTRANS_SERVER_KEY untuk menyambungkan Midtrans.')
  if (!admins.some((s) => s.trim())) console.log('Halaman admin tertutup: isi ADMIN_EMAIL dengan email akunmu untuk membukanya.')
  if (!fcm) console.log('Notifikasi tantangan dan turnamen di aplikasi Android nonaktif: isi FCM_SERVICE_ACCOUNT untuk menyalakannya. Notifikasi browser tidak membutuhkannya.')
  if (!env.EMAIL_AUTH_URL) console.log('Login email nonaktif: isi EMAIL_AUTH_URL dengan alamat Neon Auth untuk menyalakannya.')
  if (!env.DATABASE_URL) console.log('Memakai database lokal di folder data. Isi DATABASE_URL untuk memakai Postgres.')
})
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { await app.close(); await store.close(); process.exit(0) })
