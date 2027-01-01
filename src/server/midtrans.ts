/** Pembayaran lewat halaman bayar Midtrans (Snap). Server key tidak pernah keluar dari server. */
export interface MidtransConfig { serverKey: string; /** false: sandbox, tanpa uang asli. */ live: boolean; /** Alamat pengganti untuk tes. */ snapUrl?: string; apiUrl?: string }
export interface Bill { id: string; price: number; name: string }
export type PayStatus = 'lunas' | 'batal' | 'menunggu'
export class PayError extends Error {}

export function createMidtrans(cfg: MidtransConfig, notifyUrl: string) {
  const host = cfg.live ? 'midtrans.com' : 'sandbox.midtrans.com'
  const snap = cfg.snapUrl ?? `https://app.${host}`, core = cfg.apiUrl ?? `https://api.${host}`
  const headers = { accept: 'application/json', 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${cfg.serverKey}:`).toString('base64')}` }
  const ask = async (url: string, init: RequestInit = {}) => {
    try {
      const r = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) }, signal: AbortSignal.timeout(10000) })
      return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, any> }
    } catch (e) { console.error('Midtrans tidak bisa dihubungi:', e instanceof Error ? e.message : e); throw new PayError('Layanan pembayaran sedang tidak bisa dihubungi. Coba lagi sebentar.') }
  }
  return {
    /** Membuat halaman bayar yang berlaku 24 jam dan mengembalikan alamatnya. */
    async open(b: Bill, finish: string): Promise<string> {
      const r = await ask(`${snap}/snap/v1/transactions`, {
        method: 'POST', headers: { 'x-override-notification': notifyUrl },
        body: JSON.stringify({
          transaction_details: { order_id: b.id, gross_amount: b.price }, item_details: [{ id: b.name, name: b.name, price: b.price, quantity: 1 }],
          callbacks: { finish }, expiry: { start_time: `${new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ')} +0700`, duration: 24, unit: 'hour' },
        }),
      })
      if (r.status !== 201 || typeof r.body.redirect_url !== 'string') { console.error('Midtrans menolak pesanan:', r.status, r.body.error_messages); throw new PayError('Halaman pembayaran belum bisa dibuka. Coba lagi sebentar.') }
      return r.body.redirect_url
    },
    /** Status langsung dari Midtrans. Isi notifikasi tidak dipercaya, jadi siapa pun yang memalsukannya tidak mendapat apa-apa. */
    async status(b: Pick<Bill, 'id' | 'price'>): Promise<PayStatus> {
      const { status, body: t } = await ask(`${core}/v2/${encodeURIComponent(b.id)}/status`), code = String(t.status_code ?? status)
      // 404: halaman bayarnya belum dipakai memilih cara bayar.
      if (code === '404') return 'menunggu'
      if (!t.transaction_status) { console.error('Status Midtrans tidak terbaca:', status, t.status_message); throw new PayError('Layanan pembayaran sedang tidak bisa dihubungi. Coba lagi sebentar.') }
      if (t.transaction_status === 'expire' || t.transaction_status === 'cancel') return 'batal'
      const paid = t.transaction_status === 'settlement' ? t.fraud_status === undefined || t.fraud_status === 'accept' : t.transaction_status === 'capture' && t.fraud_status === 'accept'
      if (!paid) return 'menunggu'
      if (t.order_id !== b.id || Number(t.gross_amount) !== b.price || (t.currency && t.currency !== 'IDR')) { console.error('Pembayaran tidak cocok dengan pesanan', b.id); return 'menunggu' }
      return 'lunas'
    },
  }
}
