import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, levelOf, TIERS, tierIndex, titleName, type Card } from '../shared/progress'
import { CLASSIC_MINUTES, CLUB_LIMIT, CRESTS, type Club, type ClubRow, type Clubs, type PlayerView, type Ranks, type Status } from '../shared/protocol'
import { CupsTab } from './Cups'
import { artUrl } from './art'
import { native, serverUrl } from './env'
import { connect, send } from './net'
import { HistoryList, Offline } from './pages'
import { addFriend, attempt, removeFriend, useFriends } from './social'
import { api, toast, useStore } from './store'
import { Confirm, Emblem, Hero, Icon, Medal, Modal, Segments, tierTint, tint } from './ui'

const STATUS: Record<Status, string> = { online: 'Online', playing: 'Sedang bertanding', offline: 'Tidak online' }
export const PARTS = ['turnamen', 'teman', 'klub', 'peringkat'] as const
export type Part = (typeof PARTS)[number]
/** Pemain yang sedang dibuka profilnya; dipakai dari halaman mana pun. */
let openPlayer: (id: string) => void = () => {}
export const showPlayer = (id: string) => openPlayer(id)

const FACE: Record<Part, { title: string; text: string; look: string; piece: string }> = {
  turnamen: { title: 'Turnamen', text: 'Adakan sendiri atau ikut punya orang lain. Undian dan klasemennya berjalan otomatis.', look: 'piala', piece: 'majapahit-wk' },
  teman: { title: 'Teman', text: 'Lihat siapa yang sedang online, lalu tantang langsung.', look: 'teman', piece: 'banda-wn' },
  klub: { title: 'Klub', text: 'Kumpulkan poin bersama anggota klubmu setiap pekan.', look: 'klub', piece: 'candi-wr' },
  peringkat: { title: 'Peringkat', text: 'Pemain dengan Chess Point tertinggi di ChessOne.', look: 'puncak', piece: 'jati-bk' },
}
export function Community({ part, open, onRanked }: { part: Part; open: string | null; onRanked: () => void }) {
  const { net } = useStore(), incoming = useFriends()?.incoming.length ?? 0
  return (
    <div className={`page community ${open ? 'inside' : ''}`}>
      {!open && <Hero {...FACE[part]}><Segments label="Bagian komunitas" value={part} options={[['turnamen', 'Turnamen'], ['teman', incoming ? `Teman (${incoming})` : 'Teman'], ['klub', 'Klub'], ['peringkat', 'Peringkat']]} onChange={(p) => { location.hash = p }} /></Hero>}
      {net !== 'online' ? <Offline what="Komunitas" /> : part === 'turnamen' ? <CupsTab open={open} /> : part === 'teman' ? <FriendsTab /> : part === 'klub' ? <ClubsTab /> : <RanksTab onRanked={onRanked} />}
    </div>
  )
}

export const Person = ({ c, status, children }: { c: Card; status?: Status; children?: React.ReactNode }) => (
  <li>
    <button type="button" className="person" onClick={() => showPlayer(c.id)}>
      <span className={`with-dot ${status ?? ''}`}><Medal cp={c.cp} frame={c.frame} /></span>
      <span className="person-text"><b>{c.name}</b><small>{status ? STATUS[status] : titleName(c.title) ?? `Level ${levelOf(c.xp)}, ${TIERS[tierIndex(c.cp)].name}`}</small></span>
    </button>
    {children}
  </li>
)
const dare = (c: { id: string; name: string }) => <button type="button" className="btn plain slim" onClick={() => challenge(c)}>Tantang</button>
let challenge: (c: { id: string; name: string }) => void = () => {}

/* ---------- Teman ---------- */
function FriendsTab() {
  const data = useFriends()
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false)
  if (!data) return <p className="empty">Memuat teman…</p>
  const order: Status[] = ['online', 'playing', 'offline']
  const list = [...data.friends].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
  const invite = () => {
    const text = `Tambahkan aku di ChessOne dengan kode ${data.code}: ${serverUrl}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ text }).catch(() => {})
    else navigator.clipboard.writeText(text).then(() => toast('Ajakan disalin'), () => toast(`Kode temanmu ${data.code}`))
  }
  return (
    <div className="two">
      <section>
        {data.incoming.length > 0 && <><h2>Ingin berteman</h2><ul className="people">{data.incoming.map((c) => <Person key={c.id} c={c}><button type="button" className="btn gold slim" onClick={() => void addFriend({ id: c.id })}>Terima</button><button type="button" className="round" aria-label={`Tolak ${c.name}`} onClick={() => void removeFriend(c.id)}><Icon n="close" /></button></Person>)}</ul></>}
        <h2>Temanmu{list.length > 0 && `, ${list.length}`}</h2>
        {list.length ? <ul className="people">{list.map((c) => <Person key={c.id} c={c} status={c.status}>{c.status === 'online' && dare(c)}</Person>)}</ul> : <p className="empty">Belum ada teman di sini. Bagikan kodemu, atau buka profil pemain dari Peringkat.</p>}
        {data.outgoing.length > 0 && <><h2>Menunggu jawaban</h2><ul className="people">{data.outgoing.map((c) => <Person key={c.id} c={c}><button type="button" className="btn ghost slim" onClick={() => void removeFriend(c.id)}>Batalkan</button></Person>)}</ul></>}
      </section>
      <aside className="tile">
        <h2>Kode temanmu</h2><output>{data.code}</output>
        <button type="button" className="btn gold wide" onClick={invite}><Icon n="share" />Bagikan ajakan</button>
        <form onSubmit={(e) => { e.preventDefault(); setBusy(true); void addFriend({ code }).then((ok) => { setBusy(false); if (ok) { setCode(''); toast('Permintaan terkirim') } }) }}>
          <label htmlFor="fcode">Punya kode dari teman?</label>
          <div className="join"><input id="fcode" className="code" placeholder="ABC234" maxLength={6} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={busy || code.trim().length !== 6}>Tambah</button></div>
        </form>
      </aside>
    </div>
  )
}

/* ---------- Klub ---------- */
const Crest = ({ n }: { n: string }) => <span className="crest" style={tint(n.split('-')[0])}><img src={artUrl(CRESTS.includes(n as any) ? n : CRESTS[0])} alt="" /></span>
function ClubsTab() {
  const [data, setData] = useState<Clubs | null>(null), [open, setOpen] = useState<string | null>(null), [q, setQ] = useState(''), [make, setMake] = useState(false)
  const load = () => attempt(() => api<Clubs>('GET', `/api/clubs?q=${encodeURIComponent(q)}`)).then((d) => { if (d) setData(d) })
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t) }, [q])
  if (!data) return <p className="empty">Memuat klub…</p>
  const id = open ?? data.mine
  if (id && !(open === '')) return <ClubView id={id} mine={data.mine} onBack={() => setOpen('')} onChange={(m) => { setData({ ...data, mine: m }); setOpen(m ? null : ''); void load() }} />
  return (
    <section>
      <div className="find"><input type="search" aria-label="Cari klub" placeholder="Cari nama klub" value={q} maxLength={24} onChange={(e) => setQ(e.target.value)} />{data.mine ? <button type="button" className="btn plain" onClick={() => setOpen(null)}>Klubku</button> : <button type="button" className="btn gold" onClick={() => setMake(true)}><Icon n="plus" />Buat klub</button>}</div>
      {data.top.length ? <ul className="clubs">{data.top.map((c) => <li key={c.id}><button type="button" onClick={() => setOpen(c.id)}><Crest n={c.crest} /><b>{c.name}</b><small>{c.blurb || 'Klub catur'}</small><ClubFigures c={c} /></button></li>)}</ul>
        : <p className="empty">{q ? 'Tidak ada klub dengan nama itu.' : 'Belum ada klub. Buat yang pertama dan ajak komunitasmu.'}</p>}
      {make && <MakeClub onClose={() => setMake(false)} onMade={(c) => { setMake(false); setOpen(null); setData({ ...data, mine: c.id }) }} />}
    </section>
  )
}
const ClubFigures = ({ c }: { c: ClubRow }) => <dl><div><dt>Anggota</dt><dd>{c.members}</dd></div><div><dt>Total CP</dt><dd>{c.cp}</dd></div><div><dt>Poin pekan ini</dt><dd>{c.week}</dd></div></dl>

function ClubView({ id, mine, onBack, onChange }: { id: string; mine: string | null; onBack: () => void; onChange: (mine: string | null) => void }) {
  const me = useStore().profile!
  const [c, setC] = useState<Club | null>(null), [by, setBy] = useState<'cp' | 'week'>('cp'), [bye, setBye] = useState(false), [kick, setKick] = useState<Card | null>(null)
  useEffect(() => { setC(null); void attempt(() => api<Club>('GET', `/api/club?id=${id}`)).then((d) => (d ? setC(d) : onBack())) }, [id])
  if (!c) return <p className="empty">Membuka klub…</p>
  const roster = [...c.roster].sort((a, b) => (by === 'cp' ? b.cp - a.cp : b.week - a.week)), inside = mine === c.id
  return (
    <section>
      <div className="club-head tile" style={tint(c.crest.split('-')[0])}>
        <Crest n={c.crest} /><div><h2>{c.name}</h2><p>{c.blurb || 'Klub catur'}</p><ClubFigures c={c} /></div>
        <div className="club-acts">
          {inside ? <button type="button" className="btn ghost" onClick={() => setBye(true)}>Keluar klub</button> : !mine && <button type="button" className="btn gold" disabled={c.members >= CLUB_LIMIT} onClick={() => void attempt(() => api<Club>('POST', '/api/clubs/join', { id })).then((d) => { if (d) { setC(d); onChange(d.id); toast(`Kamu bergabung dengan ${d.name}`) } })}>Gabung</button>}
          <button type="button" className="btn plain" onClick={onBack}>Semua klub</button>
        </div>
      </div>
      <header className="bar-head"><h2>Anggota</h2><Segments label="Urutkan" value={by} options={[['cp', 'Chess Point'], ['week', 'Pekan ini']]} onChange={setBy} /></header>
      <ol className="people ranked-list">{roster.map((r) => (
        <Person key={r.id} c={r} status={r.status}>
          {r.id === c.owner && <span className="title">Ketua</span>}
          <strong>{by === 'cp' ? r.cp : r.week}<small>{by === 'cp' ? ' CP' : ' poin'}</small></strong>
          {inside && r.id !== me.id && r.status === 'online' && dare(r)}
          {c.owner === me.id && r.id !== me.id && <button type="button" className="round" aria-label={`Keluarkan ${r.name}`} onClick={() => setKick(r)}><Icon n="close" /></button>}
        </Person>))}</ol>
      {bye && <Confirm title="Keluar dari klub?" text={c.members === 1 ? 'Kamu anggota terakhir, jadi klub ini akan dihapus.' : c.owner === me.id ? 'Anggota terlama akan menjadi ketua yang baru.' : 'Kamu bisa bergabung lagi kapan saja.'} yes="Keluar" onNo={() => setBye(false)} onYes={() => { setBye(false); void attempt(() => api('POST', '/api/clubs/leave')).then((ok) => { if (ok) onChange(null) }) }} />}
      {kick && <Confirm title={`Keluarkan ${kick.name}?`} text="Pemain ini bisa bergabung lagi kalau klub masih ada tempat." yes="Keluarkan" onNo={() => setKick(null)} onYes={() => { const k = kick; setKick(null); void attempt(() => api<Club>('POST', '/api/clubs/kick', { id: k.id })).then((d) => { if (d) setC(d) }) }} />}
    </section>
  )
}

function MakeClub({ onClose, onMade }: { onClose: () => void; onMade: (c: Club) => void }) {
  const [name, setName] = useState(''), [blurb, setBlurb] = useState(''), [crest, setCrest] = useState<string>(CRESTS[0]), [busy, setBusy] = useState(false)
  return (
    <Modal title="Buat klub" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); setBusy(true); void attempt(() => api<Club>('POST', '/api/clubs', { name, blurb, crest })).then((c) => { setBusy(false); if (c) onMade(c) }) }}>
        <label htmlFor="cname">Nama klub</label><input id="cname" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} />
        <label htmlFor="cblurb">Keterangan singkat, boleh kosong</label><input id="cblurb" value={blurb} maxLength={120} onChange={(e) => setBlurb(e.target.value)} />
        <label id="lcrest">Lambang</label><div className="crests" role="group" aria-labelledby="lcrest">{CRESTS.map((n, i) => <button key={n} type="button" aria-label={`Lambang ${i + 1}`} aria-pressed={crest === n} onClick={() => setCrest(n)}><Crest n={n} /></button>)}</div>
        <button type="submit" className="btn gold wide" disabled={busy || name.trim().length < 3}>Buat klub</button>
      </form>
    </Modal>
  )
}

/* ---------- Peringkat ---------- */
function RanksTab({ onRanked }: { onRanked: () => void }) {
  const [kind, setKind] = useState<'all' | 'week'>('all'), [data, setData] = useState<Ranks | null>(null)
  useEffect(() => { let off = false; setData(null); void attempt(() => api<Ranks>('GET', `/api/leaderboard?kind=${kind}`)).then((d) => { if (!off) setData(d ?? { top: [], rank: null }) }); return () => { off = true } }, [kind])
  const week = kind === 'week', unit = week ? 'poin' : 'CP'
  return (
    <section>
      <header className="bar-head"><p>{week ? 'Menang online 3 poin, seri 1 poin. Mulai lagi setiap Senin.' : 'Berdasarkan Chess Point dari ranked.'}{data?.rank ? ` Kamu di peringkat ${data.rank}.` : ''}</p><Segments label="Jenis peringkat" value={kind} options={[['all', 'Chess Point'], ['week', 'Pekan ini']]} onChange={setKind} /></header>
      {!data ? <p className="empty">Memuat peringkat…</p> : !data.top.length ? <div className="empty"><p>{week ? 'Belum ada kemenangan online pekan ini.' : 'Belum ada yang punya Chess Point.'} Jadilah yang pertama!</p><button type="button" className="btn gold" onClick={onRanked}>Main ranked</button></div>
        : <>
          {data.top.length >= 3 && <ol className="podium">{[1, 0, 2].map((i) => { const r = data.top[i]; return <li key={r.id} className={`p${i + 1}`}><button type="button" style={tierTint(r.cp)} onClick={() => showPlayer(r.id)}><Medal cp={r.cp} frame={r.frame} /><b>{r.name}</b><small>{r.points} {unit}</small><i>{i + 1}</i></button></li> })}</ol>}
          <ol className="people ranked-list" start={data.top.length >= 3 ? 4 : 1} style={{ counterReset: `n ${data.top.length >= 3 ? 3 : 0}` }}>{data.top.slice(data.top.length >= 3 ? 3 : 0).map((r) => <Person key={r.id} c={r}>{r.me && <span className="title">Kamu</span>}<strong>{r.points}<small> {unit}</small></strong></Person>)}</ol>
        </>}
    </section>
  )
}

/* ---------- Profil pemain lain dan tantangan ---------- */
const since = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' })
export function PlayerLayer() {
  const { net } = useStore(), friends = useFriends()
  const [id, setId] = useState<string | null>(null), [v, setV] = useState<PlayerView | null>(null), [foe, setFoe] = useState<{ id: string; name: string } | null>(null), [minutes, setMinutes] = useState<number>(10)
  openPlayer = setId; challenge = setFoe
  useEffect(() => { if (!id) return setV(null); let off = false; void attempt(() => api<PlayerView>('GET', `/api/player?id=${encodeURIComponent(id)}`)).then((d) => { if (off) return; if (d) setV(d); else setId(null) }); return () => { off = true } }, [id, friends])
  const close = () => setId(null)
  return <>
    {id && !v && <Modal title="Membuka profil…" onClose={close} className="small"><p>Sebentar.</p></Modal>}
    {id && v && <Modal title={v.card.name} onClose={close} className="player">
      <div className="player-top"><span className={`with-dot ${v.status}`}><Medal cp={v.card.cp} frame={v.card.frame} /></span><div>{v.card.title && <span className="title">{titleName(v.card.title)}</span>}<p>Level {levelOf(v.card.xp)}, tingkat {TIERS[tierIndex(v.card.cp)].name}</p><small>{STATUS[v.status]}. Bergabung {since.format(new Date(v.createdAt))}.</small></div></div>
      {v.relation !== 'self' && net === 'online' && <div className="row">
        {v.relation === 'none' && <button type="button" className="btn gold" onClick={() => void addFriend({ id: v.card.id })}><Icon n="plus" />Tambah teman</button>}
        {v.relation === 'sent' && <button type="button" className="btn plain" onClick={() => void removeFriend(v.card.id)}>Batalkan permintaan</button>}
        {v.relation === 'incoming' && <button type="button" className="btn gold" onClick={() => void addFriend({ id: v.card.id })}>Terima pertemanan</button>}
        {v.relation === 'friend' && <><button type="button" className="btn ghost" onClick={() => void removeFriend(v.card.id)}>Hapus teman</button><button type="button" className="btn gold" disabled={v.status !== 'online'} onClick={() => { close(); setFoe(v.card) }}>Tantang</button></>}
      </div>}
      <dl className="quick"><div><dt>Chess Point</dt><dd>{v.card.cp}</dd></div><div><dt>Pertandingan</dt><dd>{(['classic', 'ranked'] as const).reduce((n, k) => n + v.stats[k].win + v.stats[k].draw + v.stats[k].loss, 0)}</dd></div><div><dt>Menang</dt><dd>{v.stats.classic.win + v.stats.ranked.win}</dd></div></dl>
      {v.club && <p className="club-line"><Crest n={v.club.crest} />Anggota klub <b>{v.club.name}</b></p>}
      {v.achievements.length > 0 && <div className="earned">{ACHIEVEMENTS.filter((a) => v.achievements.includes(a.id)).map((a) => <span key={a.id} className="badge on" title={a.name}><Emblem n={a.icon} /></span>)}</div>}
      {v.history.length > 0 && <><h3>Pertandingan terakhir</h3><HistoryList list={v.history.slice(0, 5)} user={v.card.id} onOpen={close} /></>}
    </Modal>}
    {foe && <Modal title={`Tantang ${foe.name}`} onClose={() => setFoe(null)} className="small">
      <p>Pertandingan classic. Menaikkan XP, tidak mengubah Chess Point.</p>
      <Segments label="Waktu tiap pemain" value={minutes} options={CLASSIC_MINUTES.map((m) => [m, `${m} menit`] as [number, string])} onChange={setMinutes} />
      <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'challenge', to: foe.id, minutes }); setFoe(null) }}>Kirim tantangan</button>
    </Modal>}
  </>
}
