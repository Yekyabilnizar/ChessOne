import type { Notif } from '../shared/protocol'
import { tr } from './lang'
import { anyOn, choose, hushAsk, KINDS, sendSample, support, useNotif } from './kabar'
import { useStore } from './store'
import { Icon, Segments } from './ui'

const NAME: Record<Notif, string> = { challenge: tr`Tantangan teman`, chat: tr`Pesan baru`, cup: tr`Giliran turnamen`, daily: tr`Misi harian baru` }
const NOTE: Record<Notif, string> = {
  challenge: tr`Saat teman atau anggota klub menantangmu, atau menunggu di room-mu.`,
  chat: tr`Saat teman atau anggota klub mengirim pesan.`,
  cup: tr`Saat ronde baru dimulai dan saat lawanmu sudah siap.`,
  daily: tr`Sekali sehari, sekitar pukul 07.00 WIB.`,
}

/** Bagian notifikasi di Pengaturan. Pilihannya berlaku untuk perangkat ini saja. */
export function NotifSettings() {
  const { prefs, blocked } = useNotif(), { net, token } = useStore()
  if (support === 'tidak') return null
  return (
    <section className="notif" aria-label={tr`Notifikasi`}>
      <h3>{tr`Notifikasi di perangkat ini`}</h3>
      {support === 'pasang' ? <small>{tr`Di iPhone dan iPad, pasang ChessOne dulu: tekan tombol Bagikan di Safari, lalu Tambah ke Layar Utama. Setelah itu buka ChessOne dari sana.`}</small>
        : blocked ? <small>{tr`Notifikasi diblokir untuk situs ini. Izinkan lewat pengaturan situs di browsermu, lalu muat ulang halaman.`}</small>
        : !token || net !== 'online' ? <small>{tr`Notifikasi bisa diatur setelah kamu tersambung ke server.`}</small>
        : <>
          {KINDS.map((k) => <div key={k}><span className="label">{NAME[k]}</span><Segments label={NAME[k]} value={prefs[k] ? 'on' : 'off'} options={[['on', tr`Nyala`], ['off', tr`Mati`]]} onChange={(v) => { if ((v === 'on') !== prefs[k]) void choose({ [k]: v === 'on' }) }} /><small>{NOTE[k]}</small></div>)}
          {anyOn(prefs) && <button type="button" className="btn plain" onClick={() => void sendSample()}>{tr`Kirim contoh notifikasi`}</button>}
        </>}
    </section>
  )
}

/** Ajakan menyalakan notifikasi di tempat yang membutuhkannya. Hilang setelah dinyalakan atau ditutup. */
export function NotifAsk({ text, kind }: { text: string; kind: Notif }) {
  const { prefs, blocked, hushed } = useNotif(), { net, token } = useStore()
  if (support !== 'ok' || blocked || hushed || anyOn(prefs) || !token || net !== 'online' || !KINDS.includes(kind)) return null
  return (
    <div className="ajak">
      <Icon n="bell" /><p>{text}</p>
      <button type="button" className="btn gold slim" onClick={() => void choose({ challenge: true, chat: true, cup: true, daily: true })}>{tr`Nyalakan`}</button>
      <button type="button" className="round" aria-label={tr`Tutup`} onClick={hushAsk}><Icon n="close" /></button>
    </div>
  )
}
