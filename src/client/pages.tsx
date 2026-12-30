import { useState } from 'react'
import { ACHIEVEMENTS, cleanName, games, levelProgress, rarity, TIERS, tierIndex, titleName, type HistoryEntry, type Tally } from '../shared/progress'
import { useStage, useWide } from './Arena'
import { serverUrl } from './env'
import { REASONS } from './Result'
import { EmailLogin } from './Email'
import { loginGoogle, logout, probe, setOf, update, useStore } from './store'
import { Bar, Big, bigTier, Confirm, Emblem, GoogleG, Icon, Medal, Modal, Segments, tierTint } from './ui'

/** Riwayat yang bisa dibuka untuk diputar ulang. */
export function HistoryList({ list, user, onOpen }: { list: HistoryEntry[]; user: string; onOpen?: () => void }) {
  return (
    <ul className="history">
      {list.map((h) => (
        <li key={h.id}><a href={`#putar=${h.id}.${user}`} onClick={onOpen}><span className={`tag ${h.result}`}>{h.result === 'win' ? 'Menang' : h.result === 'draw' ? 'Seri' : 'Kalah'}</span>
          <div><b>{h.opponent}</b><small>{h.mode === 'ranked' ? 'Ranked' : 'Classic'}, {REASONS[h.reason]}, {Math.ceil(h.plies / 2)} langkah, {day.format(new Date(h.at))}</small></div>
          <span className="delta">+{h.xp} XP{h.mode === 'ranked' && <b>{h.cp >= 0 ? '+' : '−'}{Math.abs(h.cp)} CP</b>}</span><Icon n="right" /></a></li>
      ))}
    </ul>
  )
}
export function Offline({ what }: { what: string }) {
  const { net } = useStore()
  return (
    <div className="empty">
      <p>{!serverUrl ? `${what} butuh server ChessOne, dan versi ini hanya untuk main offline.` : net === 'connecting' ? 'Menghubungi server. Ini bisa memakan waktu sampai satu menit…' : `${what} butuh koneksi internet. Main classic tetap bisa tanpa koneksi.`}</p>
      {serverUrl && net === 'offline' && <button type="button" className="btn gold" onClick={() => void probe()}>Coba lagi</button>}
    </div>
  )
}

/* ---------- Profil ---------- */
const pct = (t: Tally) => { const n = t.win + t.draw + t.loss; return n ? Math.round((t.win / n) * 100) : 0 }
function Split({ name, t }: { name: string; t: Tally }) {
  const n = t.win + t.draw + t.loss
  return (
    <div className="split">
      <div><b>{name}</b><span>{n ? `${pct(t)}% menang dari ${n}` : 'Belum pernah main'}</span></div>
      <span className="stack">{n > 0 && ([['w', t.win], ['d', t.draw], ['l', t.loss]] as const).map(([k, v]) => v > 0 && <i key={k} className={k} style={{ flexGrow: v }}>{v}</i>)}</span>
    </div>
  )
}
function CpChart({ history }: { history: HistoryEntry[] }) {
  const r = history.filter((h) => h.mode === 'ranked').reverse()
  if (!r.length) return <p className="empty">Grafik Chess Point muncul setelah kamu main ranked.</p>
  const v = [r[0].cpAfter - r[0].cp, ...r.map((h) => h.cpAfter)]
  const lo = Math.min(...v), hi = Math.max(...v, lo + 20), W = 600, H = 180
  const pt = v.map((y, i) => [12 + (i / (v.length - 1)) * (W - 76), H - 22 - ((y - lo) / (hi - lo)) * (H - 48)])
  const d = pt.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L'), end = pt.at(-1)!
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chess Point dari ${v[0]} menjadi ${v.at(-1)} dalam ${r.length} pertandingan ranked terakhir`}>
      <path d={`M12 ${H - 22}H${W - 64}`} className="axis" /><path d={`M${d}L${end[0]} ${H - 22}L12 ${H - 22}Z`} className="area" /><path d={`M${d}`} className="line" />
      {pt.slice(1).map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r={i === pt.length - 2 ? 7 : 3.5}><title>{`${r[i].result === 'win' ? 'Menang' : r[i].result === 'draw' ? 'Seri' : 'Kalah'} lawan ${r[i].opponent}: ${r[i].cpAfter} CP`}</title></circle>)}
      <text x={end[0] + 14} y={end[1] + 7}>{v.at(-1)}</text><text x="12" y={H - 3} className="tick">{r.length} pertandingan ranked terakhir</text>
    </svg>
  )
}
const day = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

type Tab = 'ringkasan' | 'pencapaian' | 'riwayat'
/** Kartu pemain: Jaka di panggung dengan papan nama, lalu tingkat, angka penting, dan pencapaian. */
export function ProfilePage() {
  const { profile, google, email, net, pending } = useStore(), wide = useWide()
  const p = profile!
  const [tab, setTab] = useState<Tab>('ringkasan'), [edit, setEdit] = useState(false), [name, setName] = useState(p.name), [bye, setBye] = useState(false), [mail, setMail] = useState(false)
  const lv = levelProgress(p.xp), won = Object.keys(p.achievements).length, ok = cleanName(name), tier = tierIndex(p.cp), next = TIERS[tier + 1]
  const sum = (['win', 'draw', 'loss'] as const).map((k) => p.stats.classic[k] + p.stats.ranked[k]), all = { win: sum[0], draw: sum[1], loss: sum[2] }
  useStage({ shot: 'dekat', board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { x: -.22, far: 1.12 } : { far: 1.75, y: -.225 }) })
  return (
    <div className="career" style={tierTint(p.cp)}>
      <header className="nameplate">
        <Medal cp={p.cp} frame={p.frame} />
        <div>
          {p.title && <span className="title">{titleName(p.title)}</span>}
          <h1>{p.name}<button type="button" className="round" aria-label="Ganti nama" onClick={() => { setName(p.name); setEdit(true) }}><Icon n="edit" /></button></h1>
          <span className="who-level"><i>Level {lv.level}</i><Bar v={lv.ratio} /><small>{lv.need - lv.into} XP lagi</small></span>
        </div>
        <a className="btn slim" href="#lemari"><Icon n="hanger" />Ubah penampilan</a>
      </header>
      <section className="dossier">
        <Segments label="Bagian profil" value={tab} options={[['ringkasan', 'Ringkasan'], ['pencapaian', `Pencapaian ${won}/${ACHIEVEMENTS.length}`], ['riwayat', 'Riwayat']]} onChange={setTab} />
        {tab === 'ringkasan' && <>
          <div className="rank">
            <Big n={bigTier(p.cp)} />
            <div><small>Tingkat</small><b>{TIERS[tier].name}</b><strong>{p.cp}<small>Chess Point</small></strong>{next ? <><Bar v={(p.cp - TIERS[tier].cp) / (next.cp - TIERS[tier].cp)} className="big" /><small>{next.cp - p.cp} CP lagi ke {next.name}</small></> : <small>Tingkat tertinggi</small>}</div>
          </div>
          <ol className="ladder" aria-label="Semua tingkat">{TIERS.map((t, i) => <li key={t.name} className={i === tier ? 'now' : p.cpPeak >= t.cp ? 'open' : ''}><Medal cp={t.cp} /><small>{t.name}</small></li>)}</ol>
          <dl className="stats">
            {([['Menang', `${pct(all)}%`], ['Pertandingan', games(p)], ['Beruntun terbaik', p.bestStreak], ['Piala turnamen', p.cups ?? 0], ['CP tertinggi', p.cpPeak], ['Teka-teki terjawab', p.puzzle?.solved ?? 0], ['Pencapaian', `${won}/${ACHIEVEMENTS.length}`], ['Level', lv.level]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {p.history.length > 0 && <div className="form"><h2>Performa terakhir</h2><ol>{p.history.slice(0, 10).reverse().map((h) => <li key={h.id} className={h.result} title={`${h.opponent}, ${day.format(new Date(h.at))}`}>{h.result === 'win' ? 'M' : h.result === 'draw' ? 'S' : 'K'}</li>)}</ol></div>}
          <div className="slab paper"><h2>Hasil per mode</h2><Split name="Classic" t={p.stats.classic} /><Split name="Ranked" t={p.stats.ranked} /><p className="key"><i className="w" />Menang<i className="d" />Seri<i className="l" />Kalah</p></div>
          <div className="slab"><h2>Grafik Chess Point</h2><CpChart history={p.history} /></div>
          {p.guest && <p className="note">{google || email ? 'Kamu masuk sebagai tamu. Simpan ke email supaya kemajuanmu aman saat ganti perangkat.' : 'Kamu masuk sebagai tamu. Kemajuanmu tersimpan di perangkat ini.'}{pending.length > 0 && net !== 'online' && serverUrl ? ` ${pending.length} hasil offline akan dikirim saat tersambung.` : ''}</p>}
          {p.email && <p className="note">Akun ini tersimpan di <b>{p.email}</b>. Masuk dengan email itu di perangkat lain untuk melanjutkan.</p>}
          <div className="acts">
            {email && !p.email && <button type="button" className="btn gold" onClick={() => setMail(true)}><Icon n="mail" />Simpan ke email</button>}
            {p.guest && google && <button type="button" className="btn white" onClick={() => void loginGoogle()}><GoogleG />Simpan ke akun Google</button>}
            <button type="button" className="btn ghost" onClick={() => setBye(true)}><Icon n="exit" />Keluar</button>
          </div>
        </>}
        {tab === 'pencapaian' && <ul className="badges">
          {[...ACHIEVEMENTS].sort((a, b) => Number(!!p.achievements[b.id]) - Number(!!p.achievements[a.id])).map((a) => {
            const on = !!p.achievements[a.id], g = !on && a.goal?.(p)
            return <li key={a.id} className={`r${rarity('title', a.id)} ${on ? 'on' : ''}`}><span className={`badge ${on ? 'on' : ''}`}><Emblem n={a.icon} /></span><div><b>{a.name}</b><small>{a.blurb}</small>{g && g[1] > 1 && <Bar v={g[0] / g[1]} />}</div></li>
          })}
        </ul>}
        {tab === 'riwayat' && (p.history.length === 0 ? <p className="empty">Belum ada pertandingan. Mulai dari classic lawan komputer.</p> : <HistoryList list={p.history} user={p.id} />)}
      </section>
      {edit && <Modal title="Ganti nama" onClose={() => setEdit(false)} className="small"><form onSubmit={(e) => { e.preventDefault(); if (ok) { update({ name: ok }); setEdit(false) } }}><label htmlFor="rename">Nama, 3 sampai 16 karakter</label><input id="rename" value={name} maxLength={16} autoFocus onChange={(e) => setName(e.target.value)} /><button type="submit" className="btn gold wide" disabled={!ok}>Simpan</button></form></Modal>}
      {mail && <Modal title="Simpan ke email" onClose={() => setMail(false)} className="small"><p>Level, Chess Point, dan isi Lemarimu ikut ke mana pun kamu masuk. Bila email ini sudah punya akun ChessOne, akun itu yang dibuka.</p><EmailLogin onDone={() => setMail(false)} /></Modal>}
      {bye && <Confirm title="Keluar dari akun?" text={p.guest ? 'Akun tamu tidak bisa dibuka lagi setelah keluar. Level, Chess Point, dan papanmu akan hilang.' : p.email ? `Kemajuanmu aman. Masuk lagi kapan saja dengan ${p.email}.` : 'Kemajuanmu aman di akun Google.'} yes={p.guest ? 'Hapus dan keluar' : 'Keluar'} onNo={() => setBye(false)} onYes={logout} />}
    </div>
  )
}
