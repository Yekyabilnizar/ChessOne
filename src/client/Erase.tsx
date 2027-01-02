/** Hapus akun, dan tautan ke halaman kebijakan. Yang dihapus dan disimpan diatur di src/server/erase.ts. */
import { useState } from 'react'
import { levelOf } from '../shared/progress'
import { serverUrl } from './env'
import { num } from './Goods'
import { lang, tr } from './lang'
import { Offline } from './pages'
import { useWallet } from './purse'
import { ApiError, eraseAccount, useStore } from './store'
import { Icon } from './ui'

const PATHS = { privasi: lang === 'en' ? '/privacy' : '/privasi', syarat: lang === 'en' ? '/terms' : '/syarat' }
/** Halamannya ada di server, jadi di aplikasi Android dibuka di browser. */
export const LegalLink = ({ to }: { to: keyof typeof PATHS }) => serverUrl ? <a href={serverUrl + PATHS[to]} target="_blank" rel="noopener">{to === 'privasi' ? tr`Kebijakan Privasi` : tr`Syarat Layanan`}</a> : null

/** Ditandai sebelum meninggalkan halaman untuk login Google, supaya pemain kembali ke sini dan bukan ke lobi. */
const MARK = 'chessone.hapus'
export const markErase = (on: boolean) => { try { if (on) sessionStorage.setItem(MARK, '1'); else sessionStorage.removeItem(MARK) } catch { /* penyimpanan diblokir */ } }
export const eraseMarked = () => { try { return sessionStorage.getItem(MARK) === '1' } catch { return false } }

export function ErasePage({ onDone }: { onDone: () => void }) {
  const { profile, token, net } = useStore(), w = useWallet(), p = profile!
  const [word, setWord] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const key = tr`HAPUS`, sure = word.trim().toUpperCase() === key, items = Object.values(p.items ?? {}).reduce((a, n) => a + n, 0)
  const run = async () => {
    setBusy(true); setError('')
    try { await eraseAccount(); onDone() } catch (e) { setError(e instanceof ApiError ? e.message : tr`Tidak bisa menghubungi server. Akunmu belum tentu terhapus. Periksa internetmu, lalu coba lagi.`); setBusy(false) }
  }
  return (
    <div className="page erase">
      <header><a className="btn plain slim" href="#profil"><Icon n="left" />{tr`Kembali`}</a><h1>{tr`Hapus akun`}</h1></header>
      <section className="slab">
        <p>{tr`Kamu akan menghapus akun`}{' '}<b>{p.name}</b>{p.email && <> ({p.email})</>}{tr`. Ini tidak bisa dibatalkan, dan kami tidak bisa memulihkannya.`}</p>
        <h2>{tr`Yang hilang selamanya`}</h2>
        <ul className="facts">
          <li><Icon n="star" />{tr`Level ${levelOf(p.xp)}, ${p.cp} Chess Point, pencapaian, dan riwayat pertandingan`}</li>
          <li><Icon n="hanger" />{items ? tr`${items} item koleksi dan semua isi Lemari` : tr`Semua isi Lemari`}</li>
          {w && <li><Icon n="shop" />{tr`${num(w.coin)} Coin One dan ${num(w.token)} Token One, tanpa diganti uang`}</li>}
          <li><Icon n="users" />{tr`Teman, pesan, klub, dan turnamen. Turnamen buatanmu yang belum mulai dibatalkan.`}</li>
        </ul>
        <h2>{tr`Yang tetap disimpan`}</h2>
        <p>{tr`Catatan pembayaran yang lunas tetap kami simpan tanpa nama dan emailmu. Jangan membayar pesanan yang masih terbuka, karena coinnya tidak bisa masuk lagi.`}{' '}<LegalLink to="privasi" /></p>
      </section>
      {token && net !== 'online' ? <Offline what={tr`Hapus akun`} /> : (
        <form className="slab" onSubmit={(e) => { e.preventDefault(); if (sure && !busy) void run() }}>
          <label htmlFor="sure">{tr`Ketik ${key} untuk melanjutkan`}</label>
          <input id="sure" value={word} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setWord(e.target.value)} />
          {error && <p className="formerr" role="alert">{error}</p>}
          <div className="row"><a className="btn plain" href="#profil">{tr`Batal`}</a><button type="submit" className="btn red" disabled={!sure || busy}>{busy ? tr`Menghapus…` : tr`Hapus akun selamanya`}</button></div>
        </form>
      )}
    </div>
  )
}
/** Setelah akunnya terhapus. */
export const Erased = ({ onClose }: { onClose: () => void }) => (
  <div className="page erase"><header><h1>{tr`Akunmu sudah dihapus`}</h1></header><section className="slab"><p>{tr`Datamu sudah dihapus dari ChessOne. Terima kasih sudah bermain bersama kami.`}</p><button type="button" className="btn gold" onClick={onClose}>{tr`Ke halaman awal`}</button></section></div>
)
