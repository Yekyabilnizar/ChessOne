import { createHash, randomBytes } from 'node:crypto'

export interface GoogleConfig { clientId: string; clientSecret: string; authUrl?: string; tokenUrl?: string }
interface Pending { challenge: string; app: boolean; exp: number }
interface Ready { challenge: string; sub: string; name: string; exp: number }

/**
 * Login Google lewat alur authorization code, sama untuk website dan aplikasi.
 * Aplikasi membuat `verifier` acak dan hanya mengirim hash-nya; kode hasil login hanya bisa
 * ditukar oleh perangkat yang memegang verifier itu. Token tidak pernah lewat di URL.
 */
export function createGoogle(cfg: GoogleConfig, redirectUri: string) {
  const pending = new Map<string, Pending>()
  const ready = new Map<string, Ready>()
  const sweep = () => { const now = Date.now(); for (const m of [pending, ready]) for (const [k, v] of m) if (v.exp < now) m.delete(k) }
  const take = <T extends { exp: number }>(m: Map<string, T>, k: string) => { const v = m.get(k); m.delete(k); return v && v.exp > Date.now() ? v : null }

  return {
    start(challenge: string, app: boolean): string {
      sweep()
      const state = randomBytes(24).toString('base64url')
      pending.set(state, { challenge, app, exp: Date.now() + 10 * 60000 })
      const u = new URL(cfg.authUrl ?? 'https://accounts.google.com/o/oauth2/v2/auth')
      u.search = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile', state, prompt: 'select_account' }).toString()
      return u.toString()
    },
    /** Mengembalikan kode sekali pakai untuk dikirim balik ke aplikasi, atau null bila login gagal. */
    async callback(state: string, code: string | null): Promise<{ app: boolean; code: string | null } | null> {
      const p = take(pending, state)
      if (!p) return null
      if (!code) return { app: p.app, code: null }
      const res = await fetch(cfg.tokenUrl ?? 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri }),
        signal: AbortSignal.timeout(10000),
      })
      if (!res.ok) { console.error('Google menolak login:', res.status); return { app: p.app, code: null } }
      // Token diterima langsung dari Google lewat TLS, jadi cukup diperiksa isinya.
      const { id_token } = (await res.json()) as { id_token: string }
      const claims = JSON.parse(Buffer.from(id_token.split('.')[1], 'base64url').toString())
      const valid = claims.aud === cfg.clientId && /^(https:\/\/)?accounts\.google\.com$/.test(claims.iss) && claims.exp * 1000 > Date.now() && claims.sub
      if (!valid) return { app: p.app, code: null }
      const out = randomBytes(24).toString('base64url')
      ready.set(out, { challenge: p.challenge, sub: String(claims.sub), name: String(claims.given_name ?? claims.name ?? ''), exp: Date.now() + 2 * 60000 })
      return { app: p.app, code: out }
    },
    exchange(code: string, verifier: string) {
      const r = take(ready, code)
      if (!r || createHash('sha256').update(verifier).digest('base64url') !== r.challenge) return null
      return { sub: r.sub, name: r.name }
    },
  }
}
