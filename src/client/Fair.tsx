/** Bagian Laporan di halaman admin: pemain yang dilaporkan atau yang polanya mirip mesin. Hanya berbahasa Indonesia. */
import { useState } from 'react'
import { REPORT_NOTE, type FairCase, type FairCheck, type ReportReason, type Verdict } from '../shared/fair'
import { List, when } from './Admin'
import { attempt } from './social'
import { api, toast } from './store'
import { Segments } from './ui'

const REASON: Record<ReportReason, string> = { mesin: 'Memakai bantuan mesin', sengaja: 'Sengaja kalah atau mengatur hasil', nama: 'Nama tidak pantas', pesan: 'Pesan yang mengganggu', lain: 'Alasan lain' }
const VERDICT: Record<Verdict, string> = { bersih: 'Bersih', pantau: 'Pantau', curang: 'Curang' }
const RESULT: Record<string, string> = { win: 'menang', draw: 'seri', loss: 'kalah' }
const dec = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 })
const game = (id: string, user: string) => `#putar=${id}.${user}`

export function FairReview() {
  const [state, setState] = useState<Verdict | 'baru'>('baru')
  return <>
    <Segments label="Status tinjauan" value={state} options={[['baru', 'Perlu ditinjau'], ['pantau', 'Dipantau'], ['curang', 'Curang'], ['bersih', 'Bersih']]} onChange={setState} />
    <p className="fine">Tanda mirip mesin hanya petunjuk, karena pemain yang kuat bisa ikut tertandai. Buka beberapa pertandingannya sebelum memutuskan. Keputusan di sini hanya dicatat dan tidak mengubah akun pemain.</p>
    <List<FairCase> path={`fair?verdict=${state === 'baru' ? '' : state}`} empty={state === 'baru' ? 'Tidak ada yang perlu ditinjau.' : 'Belum ada pemain di sini.'} row={(c, again) => <Case key={c.id} c={c} onDone={again} />} />
  </>
}

function Case({ c, onDone }: { c: FairCase; onDone: () => void }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const n = c.checks.reduce((t, k) => t + k.n, 0), lost = c.checks.reduce((t, k) => t + k.lost * k.n, 0) / n, same = c.checks.reduce((t, k) => t + k.same, 0) / n
  const decide = async (verdict: Verdict) => {
    setBusy(true)
    const ok = await attempt(() => api('POST', '/api/admin/fair', { id: c.id, verdict, note }))
    setBusy(false)
    if (ok) { toast(`${c.name} ditandai ${VERDICT[verdict].toLowerCase()}`); onDone() }
  }
  return (
    <li className="adm-tinjau">
      <header><b><a href={`#admin=pemain.${c.id}`}>{c.name}</a></b><small>{c.cp} CP</small>{c.flagged && <em>Mirip mesin</em>}{c.people > 0 && <em>{c.people} pelapor</em>}</header>
      {c.verdict && <p className="fine">Keputusan terakhir: {VERDICT[c.verdict.verdict]}, {when(c.verdict.at)}.{c.verdict.note && ` ${c.verdict.note}`}</p>}
      {c.reports.length > 0 && <ul>{c.reports.map((r, i) => <li key={i}><span>{REASON[r.reason]}{r.note && `: ${r.note}`}</span><small>{r.by}, {when(r.at)}{r.game && <>. <a href={game(r.game, c.id)}>Lihat pertandingan</a></>}</small></li>)}</ul>}
      {n > 0 ? <details><summary>{c.checks.length} pertandingan diperiksa: membuang rata-rata {dec(lost)}% peluang menang tiap langkah</summary>
        <p className="fine">Pemain biasa membuang sekitar 2 sampai 10%, mesin catur sekitar 1% atau kurang. {Math.round(same * 100)}% langkahnya sama dengan pilihan mesin; pemain biasa sekitar 32%.</p>
        <ul>{c.checks.map((k) => <Check key={k.game} k={k} user={c.id} />)}</ul>
      </details> : <p className="fine">Belum ada pertandingan yang selesai diperiksa.</p>}
      <form onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={`catatan-${c.id}`}>Catatan keputusan, boleh kosong</label><input id={`catatan-${c.id}`} value={note} maxLength={REPORT_NOTE} autoComplete="off" onChange={(e) => setNote(e.target.value)} />
        <div className="row">{(['bersih', 'pantau', 'curang'] as const).map((v) => <button key={v} type="button" className="btn slim" disabled={busy} onClick={() => void decide(v)}>{VERDICT[v]}</button>)}</div>
      </form>
    </li>
  )
}
const Check = ({ k, user }: { k: FairCheck; user: string }) => <li><span><a href={game(k.game, user)}>{k.mode === 'ranked' ? 'Ranked' : 'Classic'} lawan {k.foe}</a>, {RESULT[k.result]}{k.clean && <em>Mirip mesin</em>}</span>
  <small>{when(k.at)}. {k.n} langkah dinilai, membuang {dec(k.lost)}% per langkah, {k.slips} keliru{k.pace !== null && `, biasanya berpikir ${dec(k.pace / 1000)} detik`}.</small></li>
