import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { openStore } from './db'

const env = process.env
const port = Number(env.PORT ?? 8787)
const publicUrl = env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL ?? `http://localhost:${port}`
// Sebelum penyedia pembayaran dipasang, hanya email di TOPUP_UJI (dipisah koma) yang bisa top up, tanpa membayar. "semua" untuk server uji coba.
const testers = (env.TOPUP_UJI ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const store = await openStore(env.DATABASE_URL, env.DATA_DIR ?? './data/pg', { trial: (p) => testers.includes('semua') || (!!p.email && testers.includes(p.email.toLowerCase())) })
const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null

const app = createApp({ store, google, emailUrl: env.EMAIL_AUTH_URL, publicUrl, trustProxy: !!env.RENDER || env.TRUST_PROXY === '1', webDir: fileURLToPath(new URL('../web', import.meta.url)) })
app.server.listen(port, () => {
  console.log(`ChessOne berjalan di ${publicUrl}`)
  if (!google) console.log('Login Google nonaktif: isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET untuk menyalakannya.')
  if (!env.EMAIL_AUTH_URL) console.log('Login email nonaktif: isi EMAIL_AUTH_URL dengan alamat Neon Auth untuk menyalakannya.')
  if (!env.DATABASE_URL) console.log('Memakai database lokal di folder data. Isi DATABASE_URL untuk memakai Postgres.')
})
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { await app.close(); await store.close(); process.exit(0) })
