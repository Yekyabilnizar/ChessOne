import { native } from './env'
import { tr } from './lang'
import { Modal } from './ui'
import { useEffect } from 'react'
import { check, install, newer, offer, postpone, readUpdate, unreadUpdate, useUpdate, type Fault } from './versi'

const FAULT: Record<Fault, string> = {
  izin: tr`Izin memasang belum diberikan. Tekan Perbarui, lalu nyalakan izinnya untuk ChessOne.`,
  batal: tr`Pembaruan dibatalkan.`,
  ruang: tr`Ruang penyimpanan HP-mu tidak cukup. Kosongkan sedikit, lalu coba lagi.`,
  unduhan: tr`Unduhannya terputus. Periksa internetmu, lalu coba lagi.`,
  pasang: tr`Android menolak memasang versi ini. Coba lagi nanti.`,
  periksa: tr`Versi baru belum bisa diperiksa. Periksa internetmu, lalu coba lagi.`,
}
function Progress() {
  const { step, percent } = useUpdate()
  if (step === 'izin') return <p role="status">{tr`Izinkan ChessOne memasang pembaruan di layar pengaturan yang terbuka, lalu kembali ke sini. Ini hanya sekali.`}</p>
  return <div className="unduhan">
    <b role="status">{step === 'unduh' ? tr`Mengunduh ${percent}%` : tr`Memasang…`}</b>
    <span className="bar" role="progressbar" aria-label={tr`Unduhan pembaruan`} aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></span>
    <small>{tr`Kalau Android bertanya, tekan Perbarui atau Instal. ChessOne akan tertutup saat dipasang, lalu buka lagi.`}</small>
  </div>
}

/** Kabar versi baru di layar masuk dan lobi. */
export function UpdateNote() {
  const s = useUpdate(), busy = s.step !== 'diam' && s.step !== 'periksa'
  if (!offer(s, Date.now()) && !(busy && newer(s))) return null
  return (
    <Modal title={tr`Versi baru sudah ada`} onClose={busy ? undefined : postpone} className="small">
      {busy ? <Progress /> : <>
        <p>{tr`Perbarui ChessOne langsung dari sini. Akun dan kemajuanmu tetap ada.`} {tr`Ukuran unduhan ${Math.ceil(s.found!.size / 1e6)} MB.`}</p>
        {s.fault && <p className="note" role="alert">{FAULT[s.fault]}</p>}
        <div className="row"><button type="button" className="btn plain" onClick={postpone}>{tr`Nanti`}</button><button type="button" className="btn gold" onClick={() => void install()}>{tr`Perbarui`}</button></div>
      </>}
    </Modal>
  )
}

/** Kabar versi baru di percakapan ChessOne pada Pesan. Tetap di atas sampai aplikasinya diperbarui. */
export function UpdateNews() {
  const s = useUpdate(), fresh = unreadUpdate(s)
  useEffect(() => { if (fresh) readUpdate() }, [fresh])
  if (!newer(s)) return null
  return (
    <article className="kabar">
      <h3>{tr`Versi baru sudah ada`}</h3>
      {s.step !== 'diam' && s.step !== 'periksa' ? <Progress /> : <>
        <p>{tr`Perbarui ChessOne langsung dari sini. Akun dan kemajuanmu tetap ada.`}</p>
        {s.fault && <p role="alert">{FAULT[s.fault]}</p>}
        <button type="button" className="btn gold" onClick={() => void install()}>{tr`Perbarui`}</button>
      </>}
    </article>
  )
}

/** Versi aplikasi di Pengaturan, untuk memeriksa sendiri atau memperbarui yang tadi ditunda. */
export function UpdateRow() {
  const s = useUpdate(), { found, step, fault } = s
  if (!native) return null
  return (
    <section className="versi" aria-label={tr`Versi aplikasi`}>
      <h3>{tr`Versi aplikasi`}</h3>
      {step !== 'diam' && step !== 'periksa' ? <Progress /> : <>
        {found && <small>{newer(s) ? tr`Versi ${found.installed} terpasang. Ada versi ${found.latest}.` : tr`Versi ${found.installed} sudah yang terbaru.`}</small>}
        {fault && <small role="alert">{FAULT[fault]}</small>}
        {newer(s) ? <button type="button" className="btn gold" onClick={() => void install()}>{tr`Perbarui`}</button>
          : <button type="button" className="btn plain" disabled={step === 'periksa'} onClick={() => void check()}>{step === 'periksa' ? tr`Memeriksa…` : tr`Periksa versi baru`}</button>}
      </>}
    </section>
  )
}
