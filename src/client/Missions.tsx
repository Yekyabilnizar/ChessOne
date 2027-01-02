import { tr } from './lang'
import { useEffect, useState } from 'react'
import { INVITE, MISSIONS, nextMissions } from '../shared/economy'
import { num, Price } from './Goods'
import { NotifAsk } from './Notif'
import { Offline } from './pages'
import { PassBand } from './Pass'
import { loadWallet, ripe, trade, useWallet } from './purse'
import { play } from './sound'
import { toast, useStore } from './store'
import { Bar, Icon, Modal } from './ui'

const need = (id: string) => MISSIONS.find((m) => m.id === id)?.need ?? 1
export const useRipe = () => ripe(useWallet(), need)

/** Misi harian: kemajuan dihitung server, hadiahnya Token One dan diambil sendiri oleh pemain. */
export function Missions({ onClose }: { onClose: () => void }) {
  const w = useWallet(), { net } = useStore(), [busy, setBusy] = useState(''), [now, setNow] = useState(Date.now())
  useEffect(() => { void loadWallet(); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  const left = w ? Math.max(0, nextMissions(w.day) - now) : 0, got = w ? w.missions.filter((m) => m.taken).length : 0
  useEffect(() => { if (w && !left) void loadWallet() }, [!left])
  return (
    <Modal title={tr`Misi harian`} onClose={onClose} className="misi">
      {net !== 'online' ? <Offline what={tr`Misi harian`} /> : !w ? <p className="empty">{tr`Memuat misi…`}</p> : <>
        <div className="misi-top"><Price kind="token" n={w.token} /><p>{tr`Berganti dalam ${Math.floor(left / 3600e3)} jam ${Math.floor(left / 60e3) % 60} menit.`}</p></div>
        <PassBand onClick={onClose} />
        <NotifAsk kind="daily" text={tr`Mau dikabari saat misi berganti?`} />
        <ul className="misi-list">{MISSIONS.map((m) => {
          const at = w.missions.find((x) => x.id === m.id), n = at?.n ?? 0, full = n >= m.need
          return (
            <li key={m.id} className={at?.taken ? 'taken' : full ? 'full' : ''}>
              <span className="misi-icon"><Icon n={m.icon} /></span>
              <div><b>{m.name}</b><span><Bar v={n / m.need} /><small>{n}/{m.need}</small></span></div>
              {at?.taken ? <span className="misi-done"><Icon n="check" /><span className="sr">{tr`Sudah diambil`}</span></span>
                : full ? <button type="button" className="btn gold slim" disabled={!!busy} aria-label={tr`Ambil ${m.token} Token One`} onClick={() => { setBusy(m.id); void trade('missions/claim', { id: m.id }).then((d) => { setBusy(''); if (d) { play('promote'); toast(tr`${num(m.token)} Token One masuk ke saldomu`) } }) }}><Price kind="token" n={m.token} /></button>
                  : m.go ? <a className="btn plain slim" href={`#${m.go}`} onClick={onClose}><Price kind="token" n={m.token} /></a> : <span className="misi-gift"><Price kind="token" n={m.token} /></span>}
            </li>
          )
        })}</ul>
        <p className="fine">{tr`${got} dari ${MISSIONS.length} sudah diambil. Pertandingan online dan ranked lawan bot dihitung, asalkan paling sedikit 5 langkah.`}</p>
        <a className="btn plain wide" href="#teman" onClick={onClose}><Icon n="users" />{tr`Ajak teman`}<Price kind="token" n={INVITE.token} /></a>
      </>}
    </Modal>
  )
}
