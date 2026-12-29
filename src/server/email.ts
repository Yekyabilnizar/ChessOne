/** Kode masuk lewat email. Pengiriman dan pemeriksaan kodenya ditangani layanan auth (Neon Auth); server hanya meneruskan. */
export class EmailError extends Error { constructor(readonly status: number, message: string) { super(message) } }

export const cleanEmail = (v: unknown) => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return e.length <= 120 && /^[^\s@"<>(),;:\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) ? e : null
}

export function createEmail(url: string, origin: string) {
  const call = async (path: string, body: unknown) => {
    const r = await fetch(url.replace(/\/$/, '') + path, {
      method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    }).catch((e) => { console.error('Layanan email tidak terjangkau:', e.message); throw new EmailError(502, 'Layanan email sedang tidak bisa dihubungi. Coba lagi sebentar.') })
    return { status: r.status, body: (await r.json().catch(() => null)) as any }
  }
  return {
    async send(email: string) {
      const r = await call('/email-otp/send-verification-otp', { email, type: 'sign-in' })
      if (r.status === 200) return
      console.error('Kode email gagal dikirim:', r.status, r.body?.code ?? '')
      throw new EmailError(r.status === 429 ? 429 : 502, r.status === 429 ? 'Terlalu banyak kode dikirim. Coba lagi beberapa menit lagi.' : 'Kode belum bisa dikirim. Periksa alamat emailmu, lalu coba lagi.')
    },
    /** Mengembalikan alamat yang terbukti milik pemain. */
    async check(email: string, otp: string): Promise<string> {
      const r = await call('/sign-in/email-otp', { email, otp })
      const code = String(r.body?.code ?? '')
      if (r.status === 200 && cleanEmail(r.body?.user?.email) === email) return email
      if (/TOO_MANY/.test(code)) throw new EmailError(400, 'Terlalu banyak salah. Minta kode baru.')
      if (/EXPIRED/.test(code)) throw new EmailError(400, 'Kodenya sudah kedaluwarsa. Minta kode baru.')
      if (r.status === 429) throw new EmailError(429, 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.')
      if (r.status >= 400 && r.status < 500 && /OTP/.test(code)) throw new EmailError(400, 'Kodenya belum cocok. Periksa lagi, atau minta kode baru.')
      console.error('Kode email gagal diperiksa:', r.status, code)
      throw new EmailError(502, 'Kode belum bisa diperiksa. Coba lagi sebentar.')
    },
  }
}
