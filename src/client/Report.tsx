import { tr } from './lang'
import { useState } from 'react'
import { REPORT_NOTE, REPORT_REASONS, type ReportReason } from '../shared/fair'
import { attempt } from './social'
import { api, toast } from './store'
import { Icon, Modal } from './ui'

const REASONS: Record<ReportReason, [string, string]> = {
  mesin: [tr`Memakai bantuan mesin`, tr`Langkahnya seperti dipilihkan program catur`],
  sengaja: [tr`Sengaja kalah atau mengatur hasil`, tr`Misalnya saling memberi kemenangan`],
  nama: [tr`Nama tidak pantas`, tr`Menghina, jorok, atau menyamar sebagai orang lain`],
  pesan: [tr`Pesan yang mengganggu`, tr`Menghina, mengancam, atau mengirim berulang-ulang`],
  lain: [tr`Alasan lain`, tr`Jelaskan di catatan`],
}
/** Tombol lapor. `who` adalah pertandingan bersama pemain itu, atau id pemainnya bila dilaporkan dari profil. */
export function ReportButton({ who, name }: { who: { game: string } | { id: string }; name: string }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState<ReportReason | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false)
  const go = async () => {
    setBusy(true)
    const ok = await attempt(() => api('POST', '/api/report', { ...who, reason, note }))
    setBusy(false)
    if (ok) { setOpen(false); setSent(true); toast(tr`Laporan terkirim. Terima kasih.`) }
  }
  return <>
    <button type="button" className="lapor" disabled={sent} onClick={() => setOpen(true)}><Icon n="flag" />{sent ? tr`Sudah dilaporkan` : tr`Laporkan ${name}`}</button>
    {open && <Modal title={tr`Laporkan`} onClose={() => setOpen(false)} className="small">
      <form className="lapor-isi" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <fieldset><legend>{tr`Apa yang dilakukan ${name}?`}</legend>{REPORT_REASONS.map((r) => <label key={r}><input type="radio" name="alasan" checked={reason === r} onChange={() => setReason(r)} /><span><b>{REASONS[r][0]}</b><small>{REASONS[r][1]}</small></span></label>)}</fieldset>
        <label htmlFor="lapor-catatan">{reason === 'lain' ? tr`Catatan` : tr`Catatan, boleh kosong`}</label><input id="lapor-catatan" value={note} maxLength={REPORT_NOTE} autoComplete="off" onChange={(e) => setNote(e.target.value)} />
        <p className="fine">{tr`Laporan dibaca pengelola ChessOne. Pemain ini tidak diberi tahu.`}</p>
        <button type="submit" className="btn gold wide" disabled={busy || !reason || (reason === 'lain' && note.trim().length < 3)}>{tr`Kirim laporan`}</button>
      </form>
    </Modal>}
  </>
}
