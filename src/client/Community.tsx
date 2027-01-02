import { SeasonChip } from './Season'
import { locale, tr } from './lang'
import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, levelOf, TIERS, tierIndex, titleName, type Card } from '../shared/progress'
import { KEEPS } from '../shared/economy'
import { CLASSIC_MINUTES, CLUB_LIMIT, CRESTS, type Club, type ClubRow, type Clubs, type PlayerView, type Ranks, type Status } from '../shared/protocol'
import { CupsTab } from './Cups'
import { artUrl } from './art'
import { InvitedBy, InviteTile, useInvites } from './Ajak'
import { connect, send } from './net'
import { NotifAsk } from './Notif'
import { HistoryList, Offline } from './pages'
import { MessagesTab } from './Pesan'
import { ReportButton } from './Report'
import { addFriend, attempt, removeFriend, useFriends } from './social'
import { api, toast, useStore } from './store'
import { Confirm, Emblem, Grade, Hero, Icon, Medal, Modal, Nama, Segments } from './ui'

export const STATUS: Record<Status, string> = { online: 'Online', playing: tr`Sedang bertanding`, offline: tr`Tidak online` }
export const PARTS = ['turnamen', 'teman', 'pesan', 'klub', 'peringkat'] as const
export type Part = (typeof PARTS)[number]
/** Pemain yang sedang dibuka profilnya; dipakai dari halaman mana pun. */
let openPlayer: (id: string) => void = () => {}
export const showPlayer = (id: string) => openPlayer(id)

const FACE: Record<Part, { title: string; text: string; look: string; piece: string }> = {
  turnamen: { title: tr`Turnamen`, text: tr`Adakan sendiri atau ikut punya orang lain. Undian dan klasemennya berjalan otomatis.`, look: 'piala', piece: 'majapahit-wk' },
  teman: { title: tr`Teman`, text: tr`Lihat siapa yang sedang online, lalu tantang langsung.`, look: 'teman', piece: 'banda-wn' },
  pesan: { title: tr`Pesan`, text: tr`Mengobrol dengan teman dan anggota klubmu, dan baca kabar dari ChessOne.`, look: 'teman', piece: 'parang-wb' },
  klub: { title: tr`Klub`, text: tr`Kumpulkan poin bersama anggota klubmu setiap pekan.`, look: 'klub', piece: 'candi-wr' },
  peringkat: { title: tr`Peringkat`, text: tr`Pemain dengan Chess Point tertinggi di musim ini.`, look: 'puncak', piece: 'jati-bk' },
}
export function Community({ part, open, onRanked }: { part: Part; open: string | null; onRanked: () => void }) {
  const { net } = useStore(), incoming = useFriends()?.incoming.length ?? 0
  return (
    <div className={`page community ${open ? 'inside' : ''}`}>
      {!open && <Hero {...FACE[part]}><Segments label={tr`Bagian komunitas`} value={part} options={[['turnamen', tr`Turnamen`], ['teman', incoming ? tr`Teman (${incoming})` : tr`Teman`], ['pesan', tr`Pesan`], ['klub', tr`Klub`], ['peringkat', tr`Peringkat`]]} onChange={(p) => { location.hash = p }} /></Hero>}
      {net !== 'online' ? <Offline what={tr`Komunitas`} /> : part === 'turnamen' ? <CupsTab open={open} /> : part === 'teman' ? <FriendsTab /> : part === 'pesan' ? <MessagesTab open={open} /> : part === 'klub' ? <ClubsTab /> : <RanksTab onRanked={onRanked} />}
    </div>
  )
}

export const Person = ({ c, status, children }: { c: Card; status?: Status; children?: React.ReactNode }) => (
  <li>
    <button type="button" className="person" onClick={() => showPlayer(c.id)}>
      <span className={`with-dot ${status ?? ''}`}><Medal cp={c.cp} frame={c.frame} /></span>
      <span className="person-text"><b><Nama h={c.honor}>{c.name}</Nama><Grade n={c.grade} /></b><small>{status ? STATUS[status] : titleName(c.title) ?? tr`Level ${levelOf(c.xp)}, ${TIERS[tierIndex(c.cp)].name}`}</small></span>
    </button>
    {children}
  </li>
)
const dare = (c: { id: string; name: string }) => <button type="button" className="btn plain slim" onClick={() => challenge(c)}>{tr`Tantang`}</button>
let challenge: (c: { id: string; name: string }) => void = () => {}

/* ---------- Teman ---------- */
function FriendsTab() {
  const data = useFriends(), [invites, reload] = useInvites()
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false)
  if (!data) return <p className="empty">{tr`Memuat teman…`}</p>
  const order: Status[] = ['online', 'playing', 'offline']
  const list = [...data.friends].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
  return (
    <div className="two">
      <section>
        {invites?.mine && <InvitedBy r={invites.mine} />}
        <NotifAsk kind="challenge" text={tr`Mau dikabari saat teman menantangmu?`} />
        {data.incoming.length > 0 && <><h2>{tr`Ingin berteman`}</h2><ul className="people">{data.incoming.map((c) => <Person key={c.id} c={c}><button type="button" className="btn gold slim" onClick={() => void addFriend({ id: c.id })}>{tr`Terima`}</button><button type="button" className="round" aria-label={tr`Tolak ${c.name}`} onClick={() => void removeFriend(c.id)}><Icon n="close" /></button></Person>)}</ul></>}
        <h2>{tr`Temanmu${list.length > 0 && `, ${list.length}`}`}</h2>
        {list.length ? <ul className="people">{list.map((c) => <Person key={c.id} c={c} status={c.status}>{(c.status === 'online' || (c.status === 'offline' && c.reach)) && dare(c)}</Person>)}</ul> : <p className="empty">{tr`Belum ada teman di sini. Bagikan kodemu, atau buka profil pemain dari Peringkat.`}</p>}
        {data.outgoing.length > 0 && <><h2>{tr`Menunggu jawaban`}</h2><ul className="people">{data.outgoing.map((c) => <Person key={c.id} c={c}><button type="button" className="btn ghost slim" onClick={() => void removeFriend(c.id)}>{tr`Batalkan`}</button></Person>)}</ul></>}
      </section>
      <aside className="tile">
        <InviteTile code={data.code} v={invites} />
        <form onSubmit={(e) => { e.preventDefault(); setBusy(true); void addFriend({ code }).then((ok) => { setBusy(false); if (ok) { setCode(''); toast(tr`Permintaan terkirim`); reload() } }) }}>
          <label htmlFor="fcode">{tr`Punya kode dari teman?`}</label>
          <div className="join"><input id="fcode" className="code" placeholder="ABC234" maxLength={6} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={busy || code.trim().length !== 6}>{tr`Tambah`}</button></div>
        </form>
      </aside>
    </div>
  )
}

/* ---------- Klub ---------- */
const Crest = ({ n }: { n: string }) => <span className="crest"><img src={artUrl(CRESTS.includes(n as any) ? n : CRESTS[0])} alt="" /></span>
function ClubsTab() {
  const [data, setData] = useState<Clubs | null>(null), [open, setOpen] = useState<string | null>(null), [q, setQ] = useState(''), [make, setMake] = useState(false)
  const load = () => attempt(() => api<Clubs>('GET', `/api/clubs?q=${encodeURIComponent(q)}`)).then((d) => { if (d) setData(d) })
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t) }, [q])
  if (!data) return <p className="empty">{tr`Memuat klub…`}</p>
  const id = open ?? data.mine
  if (id && !(open === '')) return <ClubView id={id} mine={data.mine} onBack={() => setOpen('')} onChange={(m) => { setData({ ...data, mine: m }); setOpen(m ? null : ''); void load() }} />
  return (
    <section>
      <div className="find"><input type="search" aria-label={tr`Cari klub`} placeholder={tr`Cari nama klub`} value={q} maxLength={24} onChange={(e) => setQ(e.target.value)} />{data.mine ? <button type="button" className="btn plain" onClick={() => setOpen(null)}>{tr`Klubku`}</button> : <button type="button" className="btn gold" onClick={() => setMake(true)}><Icon n="plus" />{tr`Buat klub`}</button>}</div>
      {data.top.length ? <ul className="clubs">{data.top.map((c) => <li key={c.id}><button type="button" onClick={() => setOpen(c.id)}><Crest n={c.crest} /><b>{c.name}</b><small>{c.blurb || tr`Klub catur`}</small><ClubFigures c={c} /></button></li>)}</ul>
        : <p className="empty">{q ? tr`Tidak ada klub dengan nama itu.` : tr`Belum ada klub. Buat yang pertama dan ajak komunitasmu.`}</p>}
      {make && <MakeClub onClose={() => setMake(false)} onMade={(c) => { setMake(false); setOpen(null); setData({ ...data, mine: c.id }) }} />}
    </section>
  )
}
const ClubFigures = ({ c }: { c: ClubRow }) => <dl><div><dt>{tr`Anggota`}</dt><dd>{c.members}</dd></div><div><dt>{tr`Total CP`}</dt><dd>{c.cp}</dd></div><div><dt>{tr`Poin pekan ini`}</dt><dd>{c.week}</dd></div></dl>

function ClubView({ id, mine, onBack, onChange }: { id: string; mine: string | null; onBack: () => void; onChange: (mine: string | null) => void }) {
  const me = useStore().profile!
  const [c, setC] = useState<Club | null>(null), [by, setBy] = useState<'cp' | 'week'>('cp'), [bye, setBye] = useState(false), [kick, setKick] = useState<Card | null>(null)
  useEffect(() => { setC(null); void attempt(() => api<Club>('GET', `/api/club?id=${id}`)).then((d) => (d ? setC(d) : onBack())) }, [id])
  if (!c) return <p className="empty">{tr`Membuka klub…`}</p>
  const roster = [...c.roster].sort((a, b) => (by === 'cp' ? b.cp - a.cp : b.week - a.week)), inside = mine === c.id
  return (
    <section>
      <div className="club-head tile">
        <Crest n={c.crest} /><div><h2>{c.name}</h2><p>{c.blurb || tr`Klub catur`}</p><ClubFigures c={c} /></div>
        <div className="club-acts">
          {inside ? <button type="button" className="btn ghost" onClick={() => setBye(true)}>{tr`Keluar klub`}</button> : !mine && <button type="button" className="btn gold" disabled={c.members >= CLUB_LIMIT} onClick={() => void attempt(() => api<Club>('POST', '/api/clubs/join', { id })).then((d) => { if (d) { setC(d); onChange(d.id); toast(tr`Kamu bergabung dengan ${d.name}`) } })}>{tr`Gabung`}</button>}
          <button type="button" className="btn plain" onClick={onBack}>{tr`Semua klub`}</button>
        </div>
      </div>
      <header className="bar-head"><h2>{tr`Anggota`}</h2><Segments label={tr`Urutkan`} value={by} options={[['cp', tr`Chess Point`], ['week', tr`Pekan ini`]]} onChange={setBy} /></header>
      <ol className="people ranked-list">{roster.map((r) => (
        <Person key={r.id} c={r} status={r.status}>
          {r.id === c.owner && <span className="title">{tr`Ketua`}</span>}
          <strong>{by === 'cp' ? r.cp : r.week}<small>{by === 'cp' ? ' CP' : ' poin'}</small></strong>
          {inside && r.id !== me.id && (r.status === 'online' || (r.status === 'offline' && r.reach)) && dare(r)}
          {c.owner === me.id && r.id !== me.id && <button type="button" className="round" aria-label={tr`Keluarkan ${r.name}`} onClick={() => setKick(r)}><Icon n="close" /></button>}
        </Person>))}</ol>
      {bye && <Confirm title={tr`Keluar dari klub?`} text={c.members === 1 ? tr`Kamu anggota terakhir, jadi klub ini akan dihapus.` : c.owner === me.id ? tr`Anggota terlama akan menjadi ketua yang baru.` : tr`Kamu bisa bergabung lagi kapan saja.`} yes={tr`Keluar`} onNo={() => setBye(false)} onYes={() => { setBye(false); void attempt(() => api('POST', '/api/clubs/leave')).then((ok) => { if (ok) onChange(null) }) }} />}
      {kick && <Confirm title={tr`Keluarkan ${kick.name}?`} text={tr`Pemain ini bisa bergabung lagi kalau klub masih ada tempat.`} yes={tr`Keluarkan`} onNo={() => setKick(null)} onYes={() => { const k = kick; setKick(null); void attempt(() => api<Club>('POST', '/api/clubs/kick', { id: k.id })).then((d) => { if (d) setC(d) }) }} />}
    </section>
  )
}

function MakeClub({ onClose, onMade }: { onClose: () => void; onMade: (c: Club) => void }) {
  const [name, setName] = useState(''), [blurb, setBlurb] = useState(''), [crest, setCrest] = useState<string>(CRESTS[0]), [busy, setBusy] = useState(false)
  return (
    <Modal title={tr`Buat klub`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); setBusy(true); void attempt(() => api<Club>('POST', '/api/clubs', { name, blurb, crest })).then((c) => { setBusy(false); if (c) onMade(c) }) }}>
        <label htmlFor="cname">{tr`Nama klub`}</label><input id="cname" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} />
        <label htmlFor="cblurb">{tr`Keterangan singkat, boleh kosong`}</label><input id="cblurb" value={blurb} maxLength={120} onChange={(e) => setBlurb(e.target.value)} />
        <label id="lcrest">{tr`Lambang`}</label><div className="crests" role="group" aria-labelledby="lcrest">{CRESTS.map((n, i) => <button key={n} type="button" aria-label={tr`Lambang ${i + 1}`} aria-pressed={crest === n} onClick={() => setCrest(n)}><Crest n={n} /></button>)}</div>
        <button type="submit" className="btn gold wide" disabled={busy || name.trim().length < 3}>{tr`Buat klub`}</button>
      </form>
    </Modal>
  )
}

/* ---------- Peringkat ---------- */
function RanksTab({ onRanked }: { onRanked: () => void }) {
  const [kind, setKind] = useState<'all' | 'week'>('all'), [data, setData] = useState<Ranks | null>(null)
  useEffect(() => { let off = false; setData(null); void attempt(() => api<Ranks>('GET', `/api/leaderboard?kind=${kind}`)).then((d) => { if (!off) setData(d ?? { top: [], rank: null }) }); return () => { off = true } }, [kind])
  const week = kind === 'week', unit = week ? tr`poin` : 'CP'
  return (
    <section>
      <header className="bar-head"><p>{week ? tr`Menang online 3 poin, seri 1 poin. Mulai lagi setiap Senin.` : tr`Berdasarkan Chess Point dari ranked, diatur ulang tiap musim.`}{data?.rank ? tr` Kamu di peringkat ${data.rank}.` : ''}</p><Segments label={tr`Jenis peringkat`} value={kind} options={[['all', tr`Chess Point`], ['week', tr`Pekan ini`]]} onChange={setKind} /></header>
      {!week && <SeasonChip />}
      {!data ? <p className="empty">{tr`Memuat peringkat…`}</p> : !data.top.length ? <div className="empty"><p>{tr`${week ? tr`Belum ada kemenangan online pekan ini.` : tr`Belum ada yang punya Chess Point.`} Jadilah yang pertama!`}</p><button type="button" className="btn gold" onClick={onRanked}>{tr`Main ranked`}</button></div>
        : <>
          {data.top.length >= 3 && <ol className="podium">{[1, 0, 2].map((i) => { const r = data.top[i]; return <li key={r.id} className={`p${i + 1}`}><button type="button" onClick={() => showPlayer(r.id)}><Medal cp={r.cp} frame={r.frame} /><b><Nama h={r.honor}>{r.name}</Nama></b><small>{r.points} {unit}</small><i>{i + 1}</i></button></li> })}</ol>}
          <ol className="people ranked-list" start={data.top.length >= 3 ? 4 : 1} style={{ counterReset: `n ${data.top.length >= 3 ? 3 : 0}` }}>{data.top.slice(data.top.length >= 3 ? 3 : 0).map((r) => <Person key={r.id} c={r}>{r.me && <span className="title">{tr`Kamu`}</span>}<strong>{r.points}<small> {unit}</small></strong></Person>)}</ol>
        </>}
    </section>
  )
}

/* ---------- Profil pemain lain dan tantangan ---------- */
const since = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
export function PlayerLayer() {
  const { net } = useStore(), friends = useFriends()
  const [id, setId] = useState<string | null>(null), [v, setV] = useState<PlayerView | null>(null), [foe, setFoe] = useState<{ id: string; name: string } | null>(null), [minutes, setMinutes] = useState<number>(10)
  openPlayer = setId; challenge = setFoe
  useEffect(() => { if (!id) return setV(null); let off = false; void attempt(() => api<PlayerView>('GET', `/api/player?id=${encodeURIComponent(id)}`)).then((d) => { if (off) return; if (d) setV(d); else setId(null) }); return () => { off = true } }, [id, friends])
  const close = () => setId(null)
  return <>
    {id && !v && <Modal title={tr`Membuka profil…`} onClose={close} className="small"><p>{tr`Sebentar.`}</p></Modal>}
    {id && v && <Modal title={v.card.name} onClose={close} className="player">
      <div className={`player-top ${(v.card.honor ?? 0) >= 6 ? 'mulia' : ''}`}><span className={`with-dot ${v.status}`}><Medal cp={v.card.cp} frame={v.card.frame} /></span><div>{v.card.title && <span className="title">{titleName(v.card.title)}</span>}{!v.hall && !!v.card.grade && <span className="kol-kecil"><Grade n={v.card.grade} />{KEEPS[v.card.grade - 1].name}</span>}{v.hall && <span className="ukiran"><Icon n="cup" />{tr`${KEEPS[v.hall.grade - 1].name} nomor ${v.hall.no} di Dinding Pusaka`}</span>}<p>{tr`Level ${levelOf(v.card.xp)}, tingkat ${TIERS[tierIndex(v.card.cp)].name}`}</p><small>{tr`${STATUS[v.status]}. Bergabung ${since.format(new Date(v.createdAt))}.`}</small></div></div>
      {v.relation !== 'self' && net === 'online' && <div className="row">
        {v.chat && <a className="btn plain" href={`#pesan=${v.card.id}`} onClick={close}><Icon n="chat" />{tr`Kirim pesan`}</a>}
        {v.relation === 'none' && <button type="button" className="btn gold" onClick={() => void addFriend({ id: v.card.id })}><Icon n="plus" />{tr`Tambah teman`}</button>}
        {v.relation === 'sent' && <button type="button" className="btn plain" onClick={() => void removeFriend(v.card.id)}>{tr`Batalkan permintaan`}</button>}
        {v.relation === 'incoming' && <button type="button" className="btn gold" onClick={() => void addFriend({ id: v.card.id })}>{tr`Terima pertemanan`}</button>}
        {v.relation === 'friend' && <><button type="button" className="btn ghost" onClick={() => void removeFriend(v.card.id)}>{tr`Hapus teman`}</button><button type="button" className="btn gold" disabled={v.status === 'playing' || (v.status === 'offline' && !v.reach)} onClick={() => { close(); setFoe(v.card) }}>{tr`Tantang`}</button></>}
      </div>}
      <dl className="quick"><div><dt>{tr`Chess Point`}</dt><dd>{v.card.cp}</dd></div><div><dt>{tr`Pertandingan`}</dt><dd>{(['classic', 'ranked'] as const).reduce((n, k) => n + v.stats[k].win + v.stats[k].draw + v.stats[k].loss, 0)}</dd></div><div><dt>{tr`Menang`}</dt><dd>{v.stats.classic.win + v.stats.ranked.win}</dd></div></dl>
      {v.club && <p className="club-line"><Crest n={v.club.crest} />{tr`Anggota klub`}{' '}<b>{v.club.name}</b></p>}
      {v.achievements.length > 0 && <div className="earned">{ACHIEVEMENTS.filter((a) => v.achievements.includes(a.id)).map((a) => <span key={a.id} className="badge on" title={a.name}><Emblem n={a.icon} /></span>)}</div>}
      {v.history.length > 0 && <><h3>{tr`Pertandingan terakhir`}</h3><HistoryList list={v.history.slice(0, 5)} user={v.card.id} onOpen={close} /></>}
      {v.relation !== 'self' && net === 'online' && <ReportButton key={v.card.id} who={{ id: v.card.id }} name={v.card.name} />}
    </Modal>}
    {foe && <Modal title={tr`Tantang ${foe.name}`} onClose={() => setFoe(null)} className="small">
      <p>{tr`Pertandingan classic. Menaikkan XP, tidak mengubah Chess Point.`}</p>
      <Segments label={tr`Waktu tiap pemain`} value={minutes} options={CLASSIC_MINUTES.map((m) => [m, tr`${m} menit`] as [number, string])} onChange={setMinutes} />
      <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'challenge', to: foe.id, minutes }); setFoe(null) }}>{tr`Kirim tantangan`}</button>
    </Modal>}
  </>
}
