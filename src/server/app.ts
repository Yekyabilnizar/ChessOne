import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { WebSocketServer } from 'ws'
import { BOT_LEVELS } from '../shared/engine'
import { cleanName, skinUnlocked, validOfflineGame, type GameRecord, type Profile } from '../shared/progress'
import { createBot } from './bot'
import type { Store } from './db'
import { createGoogle, type GoogleConfig } from './google'
import { createHub, type HubOptions } from './hub'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon',
}
const APP_SCHEME = 'chessone://auth'

export interface AppOptions { store: Store; webDir: string; publicUrl: string; google: GoogleConfig | null; trustProxy?: boolean; hub?: HubOptions }

class HttpError extends Error { constructor(readonly status: number, message: string) { super(message) } }

export function createApp(o: AppOptions) {
  const { store } = o
  const publicUrl = o.publicUrl.replace(/\/$/, '')
  const google = o.google ? createGoogle(o.google, `${publicUrl}/auth/google/callback`) : null
  const bot = createBot()
  const hub = createHub(store, bot, o.hub)

  const hits = new Map<string, { n: number; reset: number }>()
  const limit = (key: string, max: number, windowMs: number) => {
    const now = Date.now()
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k)
    const h = hits.get(key)
    if (!h || h.reset < now) return void hits.set(key, { n: 1, reset: now + windowMs })
    if (++h.n > max) throw new HttpError(429, 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.')
  }
  const ipOf = (req: IncomingMessage) => {
    const fwd = o.trustProxy && req.headers['x-forwarded-for']
    // Proxy menambahkan alamat asli di ujung kanan; nilai lain bisa dipalsukan pengirim.
    return (fwd && String(fwd).split(',').pop()!.trim()) || req.socket.remoteAddress || '?'
  }

  const body = async (req: IncomingMessage) => {
    let size = 0
    const chunks: Buffer[] = []
    for await (const c of req) { size += c.length; if (size > 512 * 1024) throw new HttpError(413, 'Data terlalu besar'); chunks.push(c) }
    try { const v = JSON.parse(Buffer.concat(chunks).toString() || '{}'); if (v && typeof v === 'object') return v as Record<string, unknown> } catch { /* di bawah */ }
    throw new HttpError(400, 'Data tidak terbaca')
  }
  const tokenOf = (req: IncomingMessage) => /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null
  const auth = async (req: IncomingMessage): Promise<Profile> => {
    const t = tokenOf(req), p = t && (await store.byToken(t))
    if (!p) throw new HttpError(401, 'Sesi berakhir. Silakan masuk lagi.')
    return p
  }

  const parseGame = (raw: any): GameRecord | null => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^[\w-]{8,64}$/.test(raw.id)) return null
    if (!Array.isArray(raw.moves) || raw.moves.length > 1000 || !raw.moves.every((m: unknown) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(m))) return null
    if (raw.color !== 'w' && raw.color !== 'b') return null
    const at = new Date(raw.at)
    const g: GameRecord = {
      id: raw.id, mode: raw.mode, versus: raw.versus, botLevel: Number(raw.botLevel), color: raw.color, result: raw.result, reason: raw.reason,
      opponent: { name: `Jaka ${BOT_LEVELS[Number(raw.botLevel) - 1]?.name}`, cp: 0 }, moves: raw.moves,
      at: (Number.isNaN(+at) || +at > Date.now() ? new Date() : at).toISOString(),
    }
    return validOfflineGame(g) ? g : null
  }

  const routes: Record<string, (req: IncomingMessage) => Promise<unknown>> = {
    'GET /api/config': async () => ({ google: !!google, online: hub.online() }),
    'POST /api/auth/guest': async (req) => {
      limit(`guest:${ipOf(req)}`, 30, 3600e3)
      const name = cleanName((await body(req)).name)
      if (!name) throw new HttpError(400, 'Nama harus 3 sampai 16 karakter')
      return store.guest(name)
    },
    'POST /api/auth/exchange': async (req) => {
      limit(`exchange:${ipOf(req)}`, 30, 600e3)
      const b = await body(req)
      const who = google?.exchange(String(b.code), String(b.verifier))
      if (!who) throw new HttpError(400, 'Login Google sudah kedaluwarsa. Silakan coba lagi.')
      const t = tokenOf(req)
      const current = t ? await store.byToken(t) : null
      return store.google(who.sub, cleanName([...who.name].slice(0, 16).join('')) ?? 'Pecatur', current)
    },
    'POST /api/auth/logout': async (req) => { const t = tokenOf(req); if (t) await store.logout(t); return {} },
    'GET /api/me': async (req) => auth(req),
    'PATCH /api/me': async (req) => {
      const me = await auth(req)
      const b = await body(req)
      const name = b.name === undefined ? null : cleanName(b.name)
      if (b.name !== undefined && !name) throw new HttpError(400, 'Nama harus 3 sampai 16 karakter')
      if (b.board !== undefined && !skinUnlocked(me, String(b.board))) throw new HttpError(403, 'Papan ini belum terbuka')
      return store.edit(me.id, (p) => ({ ...p, ...(name && { name }), ...(b.board !== undefined && { board: String(b.board) }) }))
    },
    'POST /api/games': async (req) => {
      const me = await auth(req)
      limit(`games:${me.id}`, 60, 60e3)
      const list = (await body(req)).games
      if (!Array.isArray(list)) throw new HttpError(400, 'Data tidak terbaca')
      let profile = me
      for (const raw of list.slice(0, 20)) {
        const g = parseGame(raw)
        if (g) profile = (await store.settle(me.id, g, true)).profile
      }
      return profile
    },
    'GET /api/leaderboard': async (req) => {
      const t = tokenOf(req), me = t ? await store.byToken(t) : null
      return store.leaderboard(me?.id ?? null)
    },
  }

  const redirect = (res: ServerResponse, to: string) => { res.writeHead(302, { location: to, 'cache-control': 'no-store' }); res.end() }

  async function handleGoogle(url: URL, res: ServerResponse) {
    if (!google) return redirect(res, `${publicUrl}/`)
    if (url.pathname === '/auth/google/start') {
      const challenge = url.searchParams.get('challenge') ?? ''
      if (!/^[\w-]{43}$/.test(challenge)) return redirect(res, `${publicUrl}/`)
      return redirect(res, google.start(challenge, url.searchParams.get('app') === '1'))
    }
    const out = await google.callback(url.searchParams.get('state') ?? '', url.searchParams.get('code'))
    const code = out?.code ?? 'gagal'
    redirect(res, out?.app ? `${APP_SCHEME}?code=${code}` : `${publicUrl}/#login=${code}`)
  }

  const csp = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  function serveFile(path: string, res: ServerResponse, head: boolean) {
    const root = normalize(o.webDir)
    let file = normalize(join(root, path))
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      if (extname(path)) { res.writeHead(404); return res.end() }
      file = join(root, 'index.html')
      if (!existsSync(file)) { res.writeHead(404); return res.end('Jalankan `npm run build` dulu.') }
    }
    const hashed = file.includes(`${sep}assets${sep}`)
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    })
    if (head) return res.end()
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok') }
      if (url.pathname.startsWith('/auth/google/')) return await handleGoogle(url, res)
      if (url.pathname.startsWith('/api/')) {
        // Autentikasi memakai header, bukan cookie, jadi aplikasi Android boleh memanggil dari origin lain.
        res.setHeader('access-control-allow-origin', '*')
        res.setHeader('access-control-allow-headers', 'authorization, content-type')
        res.setHeader('access-control-allow-methods', 'GET, POST, PATCH')
        res.setHeader('cache-control', 'no-store')
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
        const route = routes[`${req.method} ${url.pathname}`]
        if (!route) throw new HttpError(404, 'Tidak ditemukan')
        const out = JSON.stringify(await route(req))
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(out)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
      let path: string
      try { path = decodeURIComponent(url.pathname) } catch { res.writeHead(400); return res.end() }
      serveFile(path === '/' ? '/index.html' : path, res, req.method === 'HEAD')
    } catch (e) {
      const known = e instanceof HttpError
      if (!known) console.error(e)
      if (res.headersSent) return res.destroy()
      res.writeHead(known ? e.status : 500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: known ? e.message : 'Server sedang bermasalah. Coba lagi sebentar.' }))
    }
  })

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 })
  wss.on('connection', (ws) => {
    let alive = true
    ws.on('pong', () => { alive = true })
    const ping = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping() }, 20000)
    ws.on('close', () => clearInterval(ping))
    hub.attach(ws)
  })

  return {
    server,
    async close() {
      for (const c of wss.clients) c.terminate()
      await new Promise((r) => { server.close(r); server.closeAllConnections() })
      await bot.close()
    },
  }
}
