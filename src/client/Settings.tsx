import { useState } from 'react'
import { mascotOf } from '../shared/progress'
import { LegalLink } from './Erase'
import { lang, setLang, tr, type Lang } from './lang'
import { NotifSettings } from './Notif'
import { toggleMusic, toggleSound, toggleVoice, useStore } from './store'
import { UpdateRow } from './Update'
import { Icon, Modal, Segments } from './ui'

/** Nama bahasa ditulis dalam bahasanya sendiri supaya selalu bisa ditemukan. */
const LANGS: [Lang, string][] = [['id', 'Indonesia'], ['en', 'English']]
export const LangPicker = () => <div className="lang" role="group" aria-label="Bahasa / Language">{LANGS.map(([id, name]) => <button key={id} type="button" lang={id} aria-pressed={lang === id} onClick={() => setLang(id)}>{name}</button>)}</div>

export function SettingsButton({ full }: { full?: boolean }) {
  const [open, setOpen] = useState(false)
  return <>
    {full ? <button type="button" className="btn plain" onClick={() => setOpen(true)}><Icon n="gear" />{tr`Pengaturan`}</button>
      : <button type="button" className="round" aria-label={`${tr`Pengaturan`}, Bahasa / Language`} onClick={() => setOpen(true)}><Icon n="gear" /></button>}
    {open && <Settings onClose={() => setOpen(false)} />}
  </>
}
function Settings({ onClose }: { onClose: () => void }) {
  const { sound, music, voice, profile } = useStore(), name = mascotOf(profile).name
  const Switch = ({ label, on, flip, note }: { label: string; on: boolean; flip: () => void; note?: string }) => <div><span className="label">{label}</span><Segments label={label} value={on ? 'on' : 'off'} options={[['on', tr`Nyala`], ['off', tr`Mati`]]} onChange={(v) => { if ((v === 'on') !== on) flip() }} />{note && <small>{note}</small>}</div>
  return (
    <Modal title={tr`Pengaturan`} onClose={onClose} className="small">
      <div className="settings">
        <div><span className="label">{lang === 'id' ? 'Bahasa / Language' : 'Language / Bahasa'}</span><Segments label="Bahasa / Language" value={lang} options={LANGS} onChange={setLang} /></div>
        {Switch({ label: tr`Musik`, on: music, flip: toggleMusic })}
        {Switch({ label: tr`Efek suara`, on: sound, flip: toggleSound })}
        {Switch({ label: tr`Suara ${name}`, on: voice, flip: toggleVoice, note: tr`${name} berbicara dalam bahasa Inggris, di luar pertandingan.` })}
        <NotifSettings />
        <UpdateRow />
        <div className="legal"><LegalLink to="privasi" /><LegalLink to="syarat" /><a href="#hapus-akun" onClick={onClose}>{tr`Hapus akun`}</a></div>
      </div>
    </Modal>
  )
}
