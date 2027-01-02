/** Ajak teman: tautan ajakan, kemajuan teman yang diajak, dan syarat untuk pemain yang diajak. Semua hitungannya dari server. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { linkTo } from '../shared/tautan'
import { INVITE, type InviteRow, type InviteView } from '../shared/economy'
import { native, serverUrl } from './env'
import { num, Price } from './Goods'
import { tr } from './lang'
import { useLobby } from './net'
import { api, ApiError, toast, useStore } from './store'
import { Bar, Icon } from './ui'

/* ---------- Tautan ajakan ---------- */
const KEY = 'chessone.ajakan'
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
// Disimpan di perangkat, karena pemain baru harus masuk dulu, dan login Google meninggalkan halaman ini.
let held = read()
const subs = new Set<() => void>()
export function holdInvite(code: string | null) {
  held = code
  try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
  subs.forEach((f) => f())
}
const useHeld = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => held)

/** Dipasang sekali di App: mengirim kode ajakan begitu pemain masuk. */
export function useInviteLink() {
  const code = useHeld(), { token, net } = useStore()
  useEffect(() => {
    if (!code || !token || net !== 'online') return
    api<{ counted: boolean; name: string }>('POST', '/api/invites', { code }).then(
      (r) => { holdInvite(null); toast(r.counted ? tr`${r.name} mengajakmu. Syarat hadiahnya ada di halaman Teman.` : tr`Permintaan berteman terkirim ke ${r.name}. Hadiah ajakan hanya untuk akun baru.`) },
      // Kode yang salah dilupakan; gangguan jaringan dicoba lagi saat aplikasi dibuka berikutnya.
      (e) => { if (e instanceof ApiError && (e.status === 400 || e.status === 404)) { holdInvite(null); toast(e.message) } })
  }, [code, token, net])
}
/** Di halaman masuk, untuk pemain yang datang dari tautan ajakan. */
export const InviteNote = () => useHeld() && <p className="note">{tr`Temanmu mengajakmu bermain. Masuk, lalu kalian berdua bisa mendapat ${INVITE.token} Token One.`}</p>

/* ---------- Halaman Teman ---------- */
export function useInvites(): [InviteView | null, () => void] {
  const { token, base } = useStore(), { wallets, social } = useLobby(), [v, setV] = useState<InviteView | null>(null), [n, setN] = useState(0)
  useEffect(() => { let off = false; if (token) api<InviteView>('GET', '/api/invites').then((d) => { if (!off) setV(d) }, () => {}); return () => { off = true } }, [token, base?.guest, base?.history[0]?.id, wallets, social, n])
  return [v, () => setN((x) => x + 1)]
}
const Steps = ({ r }: { r: InviteRow }) => <><Bar v={(r.games + r.days) / (INVITE.games + INVITE.days)} /><small>{tr`${r.games}/${INVITE.games} pertandingan, ${r.days}/${INVITE.days} hari`}</small></>
const Rules = () => (
  <details className="ajak-aturan"><summary>{tr`Syarat hadiah`}</summary><ul>
    <li>{tr`Yang diajak memakai akun baru, paling lama ${INVITE.fresh} hari, dan menyimpannya ke email atau Google.`}</li>
    <li>{tr`Dalam ${INVITE.within} hari, yang diajak menyelesaikan ${INVITE.games} pertandingan online di ${INVITE.days} hari yang berbeda. Ranked lawan bot ikut dihitung.`}</li>
    <li>{tr`Tiap pertandingan paling sedikit ${INVITE.plies / 2} langkah. Pertandingan melawan pengundang atau sesama undangannya tidak dihitung.`}</li>
    <li>{tr`Pengundang mendapat hadiah untuk paling banyak ${INVITE.monthly} teman dalam 30 hari.`}</li>
  </ul></details>
)

/** Ajakan yang kamu terima. Hilang setelah hadiahnya masuk atau waktunya habis. */
export function InvitedBy({ r }: { r: InviteRow }) {
  const { profile } = useStore()
  if (r.state === 'lunas' || r.state === 'lewat') return null
  return (
    <div className="tile ajak-aku">
      <header><h2>{tr`Diajak ${r.name}`}</h2><Price kind="token" n={INVITE.token} /></header>
      {r.state === 'batal' ? <p>{tr`Hadiah ajakan hanya untuk pemain baru, dan alamat emailmu sudah dipakai di akun lain.`}</p> : <>
        <p>{tr`Selesaikan ${INVITE.games} pertandingan online di ${INVITE.days} hari yang berbeda. Kamu dan ${r.name} sama-sama mendapat ${INVITE.token} Token One.`}</p>
        <span className="ajak-maju"><Steps r={r} /></span>
        {profile?.guest && <a className="btn gold" href="#profil">{tr`Simpan akun dulu`}</a>}
        <Rules />
      </>}
    </div>
  )
}

/** Kode, tombol bagikan, dan teman yang sudah diajak. */
export function InviteTile({ code, v }: { code: string; v: InviteView | null }) {
  const guest = useStore().profile?.guest
  const share = () => {
    const url = linkTo(serverUrl, 'ajak', code)
    const text = guest ? tr`Main catur bareng aku di ChessOne: ${url}` : tr`Main catur bareng aku di ChessOne. Daftar lewat tautan ini, lalu kita sama-sama bisa dapat ${INVITE.token} Token One: ${url}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ text }).catch(() => {})
    else navigator.clipboard.writeText(text).then(() => toast(tr`Ajakan disalin`), () => toast(tr`Kode temanmu ${code}`))
  }
  return <>
    <h2>{tr`Ajak teman`}</h2>
    {guest ? <p>{tr`Simpan akunmu ke email atau Google di Profil, supaya ajakanmu berhadiah ${INVITE.token} Token One.`}{' '}<a href="#profil">{tr`Buka Profil`}</a></p>
      : <p>{tr`Kamu dan temanmu masing-masing mendapat ${INVITE.token} Token One setelah temanmu bermain ${INVITE.games} pertandingan.`}</p>}
    <div className="ajak-kode"><small>{tr`Kode temanmu`}</small><output>{code}</output></div>
    <button type="button" className="btn gold wide" onClick={share}><Icon n="share" />{tr`Bagikan ajakan`}</button>
    {!!v?.list.length && <div className="ajak-daftar"><h3>{tr`Yang kamu ajak`}</h3><ul>{v.list.map((r) => (
      <li key={r.id}><b>{r.name}</b>
        {r.state === 'lunas' ? r.paid ? <span className="dapat">+{num(INVITE.token)}<Icon n="check" /></span> : <small>{tr`Batas bulanan tercapai`}</small>
          : r.state === 'lewat' ? <small>{tr`Waktunya habis`}</small> : r.state === 'batal' ? <small>{tr`Bukan pemain baru`}</small> : r.state === 'simpan' ? <small>{tr`Tinggal menyimpan akun`}</small>
            : <span className="ajak-maju"><Steps r={r} /></span>}
      </li>))}</ul><small>{tr`Sisa ajakan berhadiah: ${v.left} dari ${INVITE.monthly} dalam 30 hari.`}</small></div>}
    <Rules />
  </>
}
