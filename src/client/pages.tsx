import { useState } from 'react'
import { ACHIEVEMENTS, cleanName, dayNumber, games, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type HistoryEntry, type Tally } from '../shared/progress'
import { dailyPuzzle } from '../shared/puzzles'
import { MiniBoard, Still } from './Board'
import { Person } from './Community'
import { CupList } from './Cups'
import { serverUrl } from './env'
import { savedGame } from './Game'
import { REASONS } from './Result'
import { Scene } from './Scene'
import { useCups, useFriends } from './social'
import { loginGoogle, logout, probe, setOf, update, useStore } from './store'
import { Bar, Confirm, Emblem, GoogleG, Icon, Medal, Modal } from './ui'

/* ---------- Beranda ---------- */
export function Home({ onClassic, onRanked, onResume }: { onClassic: () => void; onRanked: () => void; onResume: () => void }) {
  const { profile, net } = useStore(), friends = useFriends(), cups = useCups()
  const p = profile!
  const lv = levelProgress(p.xp), tier = tierIndex(p.cp), next = TIERS.find((t) => t.cp > p.cpPeak)
  const [saved] = useState(savedGame), [today] = useState(dayNumber)
  const daily = dailyPuzzle(today), solved = (p.puzzle?.last ?? 0) >= today, streak = puzzleStreak(p, today)
  const here = friends?.friends.filter((f) => f.status !== 'offline') ?? []
  return (
    <div className="home">
      <section className="tile hero">
        <Scene />
        <div className="hello">
          <h1>Halo, {p.name}</h1>
          <dl className="figures">
            <div><dt>Level</dt><dd>{lv.level}</dd><Bar v={lv.ratio} /></div>
            <div><dt>Chess Point</dt><dd>{p.cp}</dd></div>
            <div><dt>Tingkat</dt><dd>{TIERS[tier].name}</dd></div>
          </dl>
          {saved && <button type="button" className="btn white" onClick={onResume}><Icon n="start" />Lanjutkan pertandingan</button>}
        </div>
      </section>
      <button type="button" className="tile mode classic" onClick={onClassic}><span><b>Classic</b><small>Offline atau online, tanpa risiko poin.</small></span><Emblem n="knight" skin="jati" /></button>
      <button type="button" className="tile mode ranked" onClick={onRanked}><span><b>Ranked</b><small>Kejar Chess Point dan papan baru.</small></span><Emblem n="king" skin="majapahit" /></button>
      <a className="tile daily" href="#tekateki"><Still fen={daily.fen} skin={p.board} pieces={setOf(p)} flip={daily.you === 'b'} />
        <div><h2>Teka-teki hari ini</h2><p>{daily.you === 'w' ? 'Putih' : 'Hitam'} jalan, mat dalam {daily.mate}.</p><strong>{solved ? <><Icon n="check" />Terjawab</> : 'Coba pecahkan'}</strong>{streak > 0 && <small>{streak} hari beruntun</small>}</div></a>
      <section className="tile side-tile">
        <header><h2>Turnamen</h2><a href="#turnamen">Semua</a></header>
        {net !== 'online' ? <p>Tersedia saat tersambung ke internet.</p> : cups?.some((c) => c.status !== 'selesai') ? <CupList list={cups.filter((c) => c.status !== 'selesai').slice(0, 3)} /> : <><p>Buat turnamen sendiri untuk teman, klub, atau siapa saja.</p><a className="btn plain" href="#turnamen"><Icon n="cup" />Buat turnamen</a></>}
      </section>
      <section className="tile side-tile">
        <header><h2>Teman online</h2><a href="#teman">Semua</a></header>
        {net !== 'online' ? <p>Tersedia saat tersambung ke internet.</p> : here.length ? <ul className="people">{here.slice(0, 3).map((f) => <Person key={f.id} c={f} status={f.status} />)}</ul> : <><p>{friends?.friends.length ? 'Belum ada temanmu yang online.' : 'Tambahkan teman lalu tantang mereka langsung.'}</p><a className="btn plain" href="#teman"><Icon n="plus" />Tambah teman</a></>}
      </section>
      <section className="tile road">
        <header><div><h2>Perjalanan papan</h2><p>{next ? `${next.cp - p.cp} CP lagi untuk membuka papan ${next.skin.name}` : 'Semua papan sudah terbuka.'}</p></div><a className="btn plain" href="#lemari"><Icon n="hanger" />Buka Lemari</a></header>
        <ol>
          {TIERS.map((t) => {
            const open = p.cpPeak >= t.cp
            return <li key={t.name} className={open ? 'open' : ''}><MiniBoard skin={t.skin.id} /><span className="pin">{open ? <Icon n="check" /> : <Icon n="lock" />}</span><b>{t.name}</b><small>{t.cp} CP</small></li>
          })}
        </ol>
      </section>
    </div>
  )
}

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

export function ProfilePage() {
  const { profile, google, net, pending } = useStore()
  const p = profile!
  const [edit, setEdit] = useState(false), [name, setName] = useState(p.name), [bye, setBye] = useState(false), [all, setAll] = useState(false)
  const lv = levelProgress(p.xp), won = Object.keys(p.achievements).length, ok = cleanName(name)
  return (
    <div className="page profile">
      <section className="id">
        <a href="#lemari" aria-label="Ganti bingkai"><Medal cp={p.cp} frame={p.frame} /></a>
        <div className="id-main">
          {p.title && <span className="title">{titleName(p.title)}</span>}
          <h1>{p.name}<button type="button" className="round" aria-label="Ganti nama" onClick={() => { setName(p.name); setEdit(true) }}><Icon n="edit" /></button></h1>
          <p>Level {lv.level}, tingkat {TIERS[tierIndex(p.cp)].name}</p>
          <Bar v={lv.ratio} className="big" /><small>{lv.need - lv.into} XP lagi ke level {lv.level + 1}</small>
        </div>
        <div className="id-acts">
          {p.guest && google && <button type="button" className="btn white" onClick={() => void loginGoogle()}><GoogleG />Simpan ke akun Google</button>}
          <button type="button" className="btn ghost" onClick={() => setBye(true)}><Icon n="exit" />Keluar</button>
        </div>
      </section>
      {p.guest && <p className="note">{google ? 'Kamu masuk sebagai tamu. Hubungkan akun Google supaya kemajuanmu aman saat ganti perangkat.' : 'Kamu masuk sebagai tamu. Kemajuanmu tersimpan di perangkat ini.'}{pending.length > 0 && net !== 'online' && serverUrl ? ` ${pending.length} hasil offline akan dikirim saat tersambung.` : ''}</p>}
      <dl className="stats">
        {([['Chess Point', p.cp, 'cp'], ['Turnamen dijuarai', p.cups ?? 0, ''], ['Pertandingan', games(p), ''], ['Menang beruntun terbaik', p.bestStreak, '']] as const).map(([k, v, c]) => <div key={k} className={c}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="cols">
        <section className="card"><h2>Chess Point</h2><CpChart history={p.history} /></section>
        <section className="card"><h2>Hasil per mode</h2><Split name="Classic" t={p.stats.classic} /><Split name="Ranked" t={p.stats.ranked} /><p className="key"><i className="w" />Menang<i className="d" />Seri<i className="l" />Kalah</p></section>
      </div>
      <section>
        <h2>Pencapaian, {won} dari {ACHIEVEMENTS.length}</h2>
        <ul className="badges">
          {ACHIEVEMENTS.map((a) => {
            const on = !!p.achievements[a.id], g = !on && a.goal?.(p)
            return <li key={a.id} className={on ? 'on' : ''}><span className={`badge ${on ? 'on' : ''}`}><Emblem n={a.icon} /></span><div><b>{a.name}</b><small>{a.blurb}</small>{g && g[1] > 1 && <Bar v={g[0] / g[1]} />}</div></li>
          })}
        </ul>
      </section>
      <section>
        <h2>Riwayat pertandingan</h2>
        {p.history.length === 0 ? <p className="empty">Belum ada pertandingan. Mulai dari classic lawan komputer.</p> : <>
          <HistoryList list={p.history.slice(0, all ? undefined : 8)} user={p.id} />
          {p.history.length > 8 && <button type="button" className="btn ghost" onClick={() => setAll(!all)}>{all ? 'Tampilkan sedikit' : 'Tampilkan semua'}</button>}
        </>}
      </section>
      {edit && <Modal title="Ganti nama" onClose={() => setEdit(false)} className="small"><form onSubmit={(e) => { e.preventDefault(); if (ok) { update({ name: ok }); setEdit(false) } }}><label htmlFor="rename">Nama, 3 sampai 16 karakter</label><input id="rename" value={name} maxLength={16} autoFocus onChange={(e) => setName(e.target.value)} /><button type="submit" className="btn gold wide" disabled={!ok}>Simpan</button></form></Modal>}
      {bye && <Confirm title="Keluar dari akun?" text={p.guest ? 'Akun tamu tidak bisa dibuka lagi setelah keluar. Level, Chess Point, dan papanmu akan hilang.' : 'Kemajuanmu aman di akun Google.'} yes={p.guest ? 'Hapus dan keluar' : 'Keluar'} onNo={() => setBye(false)} onYes={logout} />}
    </div>
  )
}
