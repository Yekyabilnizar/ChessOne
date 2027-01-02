/** Bagian "Error", yang juga menampilkan cadangan, di halaman admin. */
import { useEffect, useState } from 'react'
import type { AdminError, AdminHealth } from '../shared/admin'
import { attempt } from './social'
import { api } from './store'

const time = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), when = (at: string) => time.format(new Date(at))
const num = (n: number) => n.toLocaleString('id-ID')
const size = (n: number) => (n < 1024 ** 2 ? `${num(Math.ceil(n / 1024))} KB` : `${(n / 1024 ** 2).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`)
const SOURCE: Record<AdminError['source'], string> = { web: 'Website', android: 'Aplikasi Android', server: 'Server' }

export function Health() {
  const [d, setD] = useState<AdminHealth | null>(null), [failed, setFailed] = useState(false), [busy, setBusy] = useState('')
  const load = () => { setFailed(false); void attempt(() => api<AdminHealth>('GET', '/api/admin/errors')).then((r) => { if (r) setD(r); else setFailed(true) }) }
  useEffect(load, [])
  if (!d) return failed ? <div className="empty"><p>Datanya belum bisa dimuat.</p><button type="button" className="btn slim" onClick={load}>Coba lagi</button></div> : <p className="empty">Memuat…</p>
  const done = async (key: string) => { setBusy(key); if (await attempt(() => api('POST', '/api/admin/errors/done', { key }))) load(); setBusy('') }
  const last = d.backups[0]
  return <>
    <section><h2>Error</h2>
      <p className="fine">Masalah yang sama digabung menjadi satu. Tidak ada nama, email, atau alamat IP pemain di sini. Setelah diperbaiki, tekan Selesai; kalau terjadi lagi, errornya muncul lagi.</p>
      {d.errors.length ? <ul className="adm-list">{d.errors.map((e) => (
        <li key={e.key} className="adm-error"><div><b>{e.message}</b><small>{SOURCE[e.source]}, {num(e.count)} kali, terakhir {when(e.last)}</small><small>{e.device}, versi {e.version}, pertama {when(e.first)}</small>
          {e.stack && <details><summary>Lokasi di kode</summary><pre>{e.stack}</pre></details>}</div>
          <button type="button" className="btn slim" disabled={!!busy} onClick={() => void done(e.key)}>Selesai</button></li>
      ))}</ul> : <p className="empty">Belum ada error yang tercatat.</p>}
    </section>
    <section><h2>Cadangan database</h2>
      {!d.on ? <p className="note adm-awas">Penyimpanan cadangan belum tersambung, jadi data pemain belum dicadangkan.</p>
        : !last ? <p className="note">Cadangan pertama dibuat beberapa menit setelah server menyala.</p>
          : !d.fresh ? <p className="note adm-awas">Cadangan terakhir dibuat {when(last.at)}. Seharusnya ada yang lebih baru.</p>
            : <p className="fine">Dibuat otomatis, diperiksa dengan membacanya ulang, dan disimpan 30 hari di tempat privat.</p>}
      {last && <ul className="adm-list">{d.backups.map((b) => <li key={b.name}><div><b>{when(b.at)}</b><small>{num(b.rows)} baris data, {size(b.bytes)}</small></div></li>)}</ul>}
    </section>
  </>
}
