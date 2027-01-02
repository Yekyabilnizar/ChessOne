import { locale, nameOf, tr } from './lang'
import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, cleanName, CP_RULES, games, levelProgress, rarity, TIERS, tierIndex, titleName, type HistoryEntry, type Tally } from '../shared/progress'
import { gradeOf, honorOf } from '../shared/collection'
import { KEEPS } from '../shared/economy'
import { useStage, useWide } from './Arena'
import { SeasonChip } from './Season'
import { serverUrl } from './env'
import { SettingsButton } from './Settings'
import { REASONS } from './Result'
import { EmailLogin } from './Email'
import { api, eraseAccount, loginGoogle, logout, probe, setOf, update, useStore } from './store'
import { Bar, Confirm, Emblem, GoogleG, Grade, Icon, Medal, Modal, Nama, Rank, Segments } from './ui'

/** Riwayat yang bisa dibuka untuk diputar ulang. */
export function HistoryList({ list, user, onOpen }: { list: HistoryEntry[]; user: string; onOpen?: () => void }) {
  return (
    <ul className="history">
      {list.map((h) => (
        <li key={h.id}><a href={`#putar=${h.id}.${user}`} onClick={onOpen}><span className={`tag ${h.result}`}>{h.result === 'win' ? tr`Menang` : h.result === 'draw' ? tr`Seri` : tr`Kalah`}</span>
          <div><b>{nameOf(h.opponent)}</b><small>{tr`${h.mode === 'ranked' ? 'Ranked' : 'Classic'}, ${REASONS[h.reason]}, ${Math.ceil(h.plies / 2)} langkah, ${day.format(new Date(h.at))}`}</small></div>
          <span className="delta">{tr`+${h.xp} XP`}{h.mode === 'ranked' && <b>{tr`${h.cp >= 0 ? '+' : '−'}${Math.abs(h.cp)} CP`}</b>}</span><Icon n="right" /></a></li>
      ))}
    </ul>
  )
}
export function Offline({ what }: { what: string }) {
  const { net } = useStore()
  return (
    <div className="empty">
      <p>{!serverUrl ? tr`${what} butuh server ChessOne, dan versi ini hanya untuk main offline.` : net === 'connecting' ? tr`Menghubungi server. Ini bisa memakan waktu sampai satu menit…` : tr`${what} butuh koneksi internet. Main classic tetap bisa tanpa koneksi.`}</p>
      {serverUrl && net === 'offline' && <button type="button" className="btn gold" onClick={() => void probe()}>{tr`Coba lagi`}</button>}
    </div>
  )
}

/* ---------- Profil ---------- */
const pct = (t: Tally) => { const n = t.win + t.draw + t.loss; return n ? Math.round((t.win / n) * 100) : 0 }
function Split({ name, t }: { name: string; t: Tally }) {
  const n = t.win + t.draw + t.loss
  return (
    <div className="split">
      <div><b>{name}</b><span>{n ? tr`${pct(t)}% menang dari ${n}` : tr`Belum pernah main`}</span></div>
      <span className="stack">{n > 0 && ([['w', t.win], ['d', t.draw], ['l', t.loss]] as const).map(([k, v]) => v > 0 && <i key={k} className={k} style={{ flexGrow: v }}>{v}</i>)}</span>
    </div>
  )
}
function CpChart({ history }: { history: HistoryEntry[] }) {
  const r = history.filter((h) => h.mode === 'ranked').reverse()
  if (!r.length) return <p className="empty">{tr`Grafik Chess Point muncul setelah kamu main ranked.`}</p>
  const v = [r[0].cpAfter - r[0].cp, ...r.map((h) => h.cpAfter)]
  const lo = Math.min(...v), hi = Math.max(...v, lo + 20), W = 600, H = 180
  const pt = v.map((y, i) => [12 + (i / (v.length - 1)) * (W - 76), H - 22 - ((y - lo) / (hi - lo)) * (H - 48)])
  const d = pt.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L'), end = pt.at(-1)!
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr`Chess Point dari ${v[0]} menjadi ${v.at(-1)} dalam ${r.length} pertandingan ranked terakhir`}>
      <path d={`M12 ${H - 22}H${W - 64}`} className="axis" /><path d={`M${d}L${end[0]} ${H - 22}L12 ${H - 22}Z`} className="area" /><path d={`M${d}`} className="line" />
      {pt.slice(1).map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r={i === pt.length - 2 ? 7 : 3.5}><title>{tr`${r[i].result === 'win' ? tr`Menang` : r[i].result === 'draw' ? tr`Seri` : tr`Kalah`} lawan ${nameOf(r[i].opponent)}: ${r[i].cpAfter} CP`}</title></circle>)}
      <text x={end[0] + 14} y={end[1] + 7}>{v.at(-1)}</text><text x="12" y={H - 3} className="tick">{tr`${r.length} pertandingan ranked terakhir`}</text>
    </svg>
  )
}
const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Tautan ke halaman admin, hanya untuk akun yang diizinkan server. */
function AdminLink() {
  const { token, net } = useStore(), [on, setOn] = useState(false)
  useEffect(() => { setOn(false); if (token && net === 'online') void api<{ admin: boolean }>('GET', '/api/admin/me').then((r) => setOn(r.admin), () => {}) }, [token, net])
  return on && <a className="btn plain" href="#admin"><Icon n="lock" />{tr`Halaman admin`}</a>
}

type Tab = 'ringkasan' | 'pencapaian' | 'riwayat'
/** Kartu pemain: Jaka di panggung dengan papan nama, lalu tingkat, angka penting, dan pencapaian. */
export function ProfilePage() {
  const { profile, google, email, net, pending } = useStore(), wide = useWide()
  const p = profile!, grade = gradeOf(p)
  const [tab, setTab] = useState<Tab>('ringkasan'), [edit, setEdit] = useState(false), [name, setName] = useState(p.name), [bye, setBye] = useState(false), [mail, setMail] = useState(false)
  const lv = levelProgress(p.xp), won = Object.keys(p.achievements).length, ok = cleanName(name), tier = tierIndex(p.cp), next = TIERS[tier + 1]
  const sum = (['win', 'draw', 'loss'] as const).map((k) => p.stats.classic[k] + p.stats.ranked[k]), all = { win: sum[0], draw: sum[1], loss: sum[2] }
  useStage({ shot: 'dekat', board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { x: -.22, far: 1.12 } : { far: 1.75, y: -.225 }) })
  return (
    <div className="career">
      <header className="nameplate">
        <Medal cp={p.cp} frame={p.frame} />
        <div>
          {p.title && <span className="title">{titleName(p.title)}</span>}
          <h1><Nama h={honorOf(p)}>{p.name}</Nama><button type="button" className="round" aria-label={tr`Ganti nama`} onClick={() => { setName(p.name); setEdit(true) }}><Icon n="edit" /></button></h1>
          <span className="who-level"><i>{tr`Level ${lv.level}`}</i><Bar v={lv.ratio} /><small>{tr`${lv.need - lv.into} XP lagi`}</small></span>
          <a className="kol-kecil" href="#koleksi">{grade ? <><Grade n={grade} />{tr`Koleksi: ${KEEPS[grade - 1].name}`}</> : tr`Mulai koleksi`}</a>
        </div>
        <a className="btn slim" href="#lemari"><Icon n="hanger" />{tr`Ubah penampilan`}</a>
      </header>
      <section className="dossier">
        <Segments label={tr`Bagian profil`} value={tab} options={[['ringkasan', tr`Ringkasan`], ['pencapaian', tr`Pencapaian ${won}/${ACHIEVEMENTS.length}`], ['riwayat', tr`Riwayat`]]} onChange={setTab} />
        {tab === 'ringkasan' && <>
          <div className="rank">
            <Rank tier={tier} live />
            <div><small>{tr`Tingkat`}</small><b>{TIERS[tier].name}</b><strong>{p.cp}<small>{tr`Chess Point`}</small></strong>{next ? <><Bar v={(p.cp - TIERS[tier].cp) / (next.cp - TIERS[tier].cp)} className="big" /><small>{tr`${next.cp - p.cp} CP lagi ke ${next.name}`}</small></> : <small>{tr`Tingkat tertinggi`}</small>}</div>
          </div>
          <SeasonChip />
          <ol className="ladder" aria-label={tr`Semua tingkat`}>{TIERS.map((t, i) => <li key={t.name} className={i === tier ? 'now' : p.cpPeak >= t.cp ? 'open' : ''}><Rank tier={i} /><small>{t.name}</small><em title={tr`CP saat menang dan kalah`}><b>+{CP_RULES[i][0]}</b> <i>−{-CP_RULES[i][2]}</i></em></li>)}</ol>
          <p className="ladder-note">{tr`Angka hijau CP saat menang, merah saat kalah, melawan lawan setara. Makin tinggi tingkatnya, makin sulit naik.`}</p>
          <dl className="stats">
            {([[tr`Menang`, `${pct(all)}%`], [tr`Pertandingan`, games(p)], [tr`Beruntun terbaik`, p.bestStreak], [tr`Piala turnamen`, p.cups ?? 0], [tr`CP tertinggi`, p.cpPeak], [tr`Teka-teki terjawab`, p.puzzle?.solved ?? 0], [tr`Pencapaian`, `${won}/${ACHIEVEMENTS.length}`], [tr`Level`, lv.level]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {p.history.length > 0 && <div className="form"><h2>{tr`Performa terakhir`}</h2><ol>{p.history.slice(0, 10).reverse().map((h) => <li key={h.id} className={h.result} title={`${h.opponent}, ${day.format(new Date(h.at))}`}>{h.result === 'win' ? tr`M` : h.result === 'draw' ? tr`S` : tr`K`}</li>)}</ol></div>}
          <div className="slab paper"><h2>{tr`Hasil per mode`}</h2><Split name="Classic" t={p.stats.classic} /><Split name="Ranked" t={p.stats.ranked} /><p className="key"><i className="w" />{tr`Menang`}<i className="d" />{tr`Seri`}<i className="l" />{tr`Kalah`}</p></div>
          <div className="slab"><h2>{tr`Grafik Chess Point`}</h2><CpChart history={p.history} /></div>
          {p.guest && <p className="note">{google || email ? tr`Kamu masuk sebagai tamu. Simpan ke email supaya kemajuanmu aman saat ganti perangkat.` : tr`Kamu masuk sebagai tamu. Kemajuanmu tersimpan di perangkat ini.`}{pending.length > 0 && net !== 'online' && serverUrl ? tr` ${pending.length} hasil offline akan dikirim saat tersambung.` : ''}</p>}
          {p.email && <p className="note">{tr`Akun ini tersimpan di`}{' '}<b>{p.email}</b>{tr`. Masuk dengan email itu di perangkat lain untuk melanjutkan.`}</p>}
          <div className="acts">
            <SettingsButton full />
            {p.email && <AdminLink />}
            {email && !p.email && <button type="button" className="btn gold" onClick={() => setMail(true)}><Icon n="mail" />{tr`Simpan ke email`}</button>}
            {p.guest && google && <button type="button" className="btn white" onClick={() => void loginGoogle()}><GoogleG />{tr`Simpan ke akun Google`}</button>}
            <button type="button" className="btn ghost" onClick={() => setBye(true)}><Icon n="exit" />{tr`Keluar`}</button>
          </div>
        </>}
        {tab === 'pencapaian' && <ul className="badges">
          {[...ACHIEVEMENTS].sort((a, b) => Number(!!p.achievements[b.id]) - Number(!!p.achievements[a.id])).map((a) => {
            const on = !!p.achievements[a.id], g = !on && a.goal?.(p)
            return <li key={a.id} className={`r${rarity('title', a.id)} ${on ? 'on' : ''}`}><span className={`badge ${on ? 'on' : ''}`}><Emblem n={a.icon} /></span><div><b>{a.name}</b><small>{a.blurb}</small>{g && g[1] > 1 && <Bar v={g[0] / g[1]} />}</div></li>
          })}
        </ul>}
        {tab === 'riwayat' && (p.history.length === 0 ? <p className="empty">{tr`Belum ada pertandingan. Mulai dari classic lawan komputer.`}</p> : <HistoryList list={p.history} user={p.id} />)}
      </section>
      {edit && <Modal title={tr`Ganti nama`} onClose={() => setEdit(false)} className="small"><form onSubmit={(e) => { e.preventDefault(); if (ok) { update({ name: ok }); setEdit(false) } }}><label htmlFor="rename">{tr`Nama, 3 sampai 16 karakter`}</label><input id="rename" value={name} maxLength={16} autoFocus onChange={(e) => setName(e.target.value)} /><button type="submit" className="btn gold wide" disabled={!ok}>{tr`Simpan`}</button></form></Modal>}
      {mail && <Modal title={tr`Simpan ke email`} onClose={() => setMail(false)} className="small"><p>{tr`Level, Chess Point, dan isi Lemarimu ikut ke mana pun kamu masuk. Bila email ini sudah punya akun ChessOne, akun itu yang dibuka.`}</p><EmailLogin onDone={() => setMail(false)} /></Modal>}
      {bye && <Confirm title={tr`Keluar dari akun?`} text={p.guest ? tr`Akun tamu tidak bisa dibuka lagi setelah keluar. Level, Chess Point, dan papanmu akan hilang.` : p.email ? tr`Kemajuanmu aman. Masuk lagi kapan saja dengan ${p.email}.` : tr`Kemajuanmu aman di akun Google.`} yes={p.guest ? tr`Hapus dan keluar` : tr`Keluar`} onNo={() => setBye(false)} onYes={() => { if (p.guest && net === 'online') void eraseAccount().catch(logout); else logout() }} />}
    </div>
  )
}
