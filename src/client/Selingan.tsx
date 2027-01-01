import { tr } from './lang'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { mascotOf } from '../shared/progress'
import { begin, choose, forced, go, HOME, KINDS, options, pause, ranking, roll, SIDES, sidesOf, type Kind, type Match } from '../shared/selingan'
import { artUrl } from './art'
import { native, serverUrl } from './env'
import { Act } from './Game'
import { Jaka, type Mood } from './Jaka'
import { MusicButton } from './MusicButton'
import { connect, send, useLobby } from './net'
import { Offline } from './pages'
import { Dice, manUri, SelinganBoard } from './SelinganBoard'
import { play } from './sound'
import { toast, toggleSound, useStore } from './store'
import { Big, Confirm, Icon, Modal, Segments } from './ui'
import { hush } from './voice'

/* ---------- Permainan di perangkat ini ---------- */
export interface SelinganSetup { kind: Kind; way: 'bot' | 'duo'; seats: number; pawns: number }
interface Saved { setup: SelinganSetup; match: Match }
const SAVE = 'chessone.selingan'
const read = (kind: Kind): Saved | null => {
  try { const g = JSON.parse(localStorage.getItem(`${SAVE}.${kind}`) ?? 'null') as Saved | null; if (g && g.match.kind === kind && g.match.at.length === g.setup.seats && g.match.winner === null) return g } catch { /* rusak: abaikan */ }
  return null
}
const keep = (kind: Kind, g: Saved | null) => { try { if (g) localStorage.setItem(`${SAVE}.${kind}`, JSON.stringify(g)); else localStorage.removeItem(`${SAVE}.${kind}`) } catch { /* abaikan */ } }

/** Mengundang teman ke meja lewat tautan atau kode. */
function share(kind: Kind, code: string) {
  const url = `${serverUrl}/#meja=${code}`, text = tr`Main ${tr(KINDS[kind].name)} denganku di ChessOne. Kode: ${code}`
  if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: 'ChessOne', text, url }).catch(() => {})
  else navigator.clipboard.writeText(`${text} ${url}`).then(() => toast(tr`Undangan disalin. Tempel di chat temanmu.`), () => toast(tr`Tidak bisa menyalin. Salin kodenya manual.`))
}

export function SelinganSheet({ kind, onClose, onLocal }: { kind: Kind; onClose: () => void; onLocal: (s: SelinganSetup, resume?: Match) => void }) {
  const { net } = useStore(), [saved] = useState(() => read(kind))
  const [way, setWay] = useState<'online' | 'friend' | 'bot' | 'duo'>('bot'), [size, setSize] = useState(4), [pawns, setPawns] = useState(2), [code, setCode] = useState('')
  const online = way === 'online' || way === 'friend', open = way === 'online'
  const ways = [['bot', 'jati-bk', tr`Lawan komputer`, 'Offline'], ['duo', 'pandan-wp', tr`Satu perangkat`, tr`2-4 orang`], ['online', 'majapahit-wn', tr`Cari lawan`, 'Online'], ['friend', 'candi-wr', tr`Undang teman`, tr`Pakai kode`]] as const
  return (
    <Modal title={tr(KINDS[kind].name)} onClose={onClose}>
      {saved && <button type="button" className="btn plain wide" onClick={() => onLocal(saved.setup, saved.match)}><Icon n="undo" />{tr`Lanjutkan permainan`}</button>}
      <div className="ways">{ways.map(([id, piece, name, sub]) => <button key={id} type="button" aria-pressed={way === id} onClick={() => { setWay(id); setSize(id === 'bot' ? 4 : 2) }}><Big n={piece} /><b>{name}</b><small>{sub}</small></button>)}</div>
      {online && net !== 'online' ? <Offline what={tr`Main online`} /> : <>
        <Segments label={tr`Jumlah pemain`} value={size} options={[2, 3, 4].map((n): [number, string] => [n, tr`${n} pemain`])} onChange={setSize} />
        {kind === 'ludo' && <Segments label={tr`Pion tiap pemain`} value={pawns} options={[[2, tr`Cepat, 2 pion`], [4, tr`Lengkap, 4 pion`]]} onChange={setPawns} />}
        {online ? <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'table', kind, size, pawns, open }); onClose() }}>{open ? tr`Cari lawan` : tr`Buat kode baru`}</button>
          : <button type="button" className="btn gold wide" onClick={() => onLocal({ kind, way: way as 'bot' | 'duo', seats: size, pawns })}>{tr`Mulai`}</button>}
        {way === 'friend' && <form onSubmit={(e) => { e.preventDefault(); connect(); send({ t: 'sit', code }); onClose() }}>
          <label htmlFor="meja">{tr`Punya kode dari teman?`}</label>
          <div className="join"><input id="meja" className="code" placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode((/meja=(\w{5})/i.exec(e.target.value)?.[1] ?? e.target.value.replace(/[^a-z0-9]/gi, '').slice(0, 5)).toUpperCase())} /><button type="submit" className="btn plain" disabled={code.length !== 5}>{tr`Gabung`}</button></div>
        </form>}
      </>}
      <details className="sl-rules"><summary>{tr`Cara main`}</summary><Rules kind={kind} /></details>
      <p className="fine">{tr`Permainan selingan. Tidak menambah XP dan tidak mengubah Chess Point.`}</p>
    </Modal>
  )
}
const Rules = ({ kind }: { kind: Kind }) => <ul className="facts">{KINDS[kind].rules.map((r) => <li key={r}><Icon n="check" />{tr(r)}</li>)}</ul>

/* ---------- Meja ---------- */
interface Chair { name: string; note?: string; bot: boolean }
interface Play { match: Match; round: number; title: string; you: number; chairs: Chair[]; /** Kursi yang dikendalikan dari perangkat ini sekarang. */ mine: boolean; until: number | null; signal?: number | null | 'putus'; onRoll: () => void; onPick: (i: number) => void; onExit: () => void; again: { label: string; run: () => void; disabled?: boolean }; solo: boolean }

/** Kalimat maskot untuk kejadian terakhir; hanya teks. */
function remark(m: Match, chairs: Chair[]): [string, Mood] {
  const s = m.last
  if (!s) return [m.kind === 'ludo' ? tr`Di sini pion juga bermimpi jadi menteri. Selamat bermain.` : tr`Papannya sama, tetapi kali ini dadu yang memutuskan.`, 'halo']
  const who = chairs[s.seat].name
  if (m.winner !== null) return [tr`${who} menang. Setelah ini, catur lagi?`, 'senang']
  if (s.pass === 'tiga-enam') return [tr`Enam tiga kali beruntun. Giliran ${who} hangus.`, 'kaget']
  if (s.pass) return [tr`${who} mendapat ${s.die}, belum ada pion yang bisa jalan.`, 'santai']
  if (s.hits?.length) return [tr`${who} menangkap pion ${chairs[s.hits[0][0]].name}. Kembali ke markas.`, 'kaget']
  if (s.slide) return s.slide > s.to! ? [tr`${who} naik tangga ke petak ${s.slide}.`, 'senang'] : [tr`${who} digigit ular, turun ke petak ${s.slide}.`, 'sedih']
  if (s.bounce) return [tr`Kelebihan angka. ${who} terpantul dari petak raja.`, 'kaget']
  if (m.kind === 'ludo' && s.to === HOME) return [tr`Pion ${who} sampai di takhta dan menjadi menteri.`, 'senang']
  return [tr`${who} mendapat ${s.die}.`, 'santai']
}

function Table(p: Play) {
  const { sound, profile } = useStore(), { match: m } = p, sides = sidesOf(m.seats)
  const [, tick] = useState(0), [card, setCard] = useState(false), [rules, setRules] = useState(false)
  // Tombol dan pilihan baru menyala setelah gerakan sebelumnya selesai di layar.
  const [settled, setSettled] = useState(-1), key = p.round * 1e6 + m.n, still = settled === key
  const [note, setNote] = useState<[string, Mood]>(() => remark(m, p.chairs))
  useEffect(() => { hush(); play('start') }, [])
  useEffect(() => {
    if (m.last && m.last.piece === undefined && m.n) play('tap')
    const t = setTimeout(() => { setSettled(key); setNote(remark(m, p.chairs)) }, m.last ? pause(m.last) - 100 : 500); return () => clearTimeout(t)
  }, [key])
  useEffect(() => {
    setCard(false)
    if (m.winner === null) return
    const t = setTimeout(() => { play(p.solo && m.winner !== p.you ? 'lose' : 'win'); setCard(true) }, pause(m.last) + 500); return () => clearTimeout(t)
  }, [m.winner, p.round])
  useEffect(() => { if (!p.until) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [p.until])
  const over = m.winner !== null, canRoll = !over && p.mine && still && m.dice === null, picking = !over && p.mine && still && m.dice !== null && forced(m) === null ? m.turn : null
  // Spasi atau Enter mengocok dadu.
  const rollRef = useRef(p.onRoll); rollRef.current = p.onRoll
  useEffect(() => {
    if (!canRoll) return
    const on = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as Element).closest('button, input, dialog')) { e.preventDefault(); rollRef.current() } }
    addEventListener('keydown', on); return () => removeEventListener('keydown', on)
  }, [canRoll])
  const left = p.until && still ? Math.max(0, Math.ceil((p.until - Date.now()) / 1000)) : null, name = p.chairs[m.turn].name
  const status = over ? tr`Permainan selesai` : p.mine ? (picking !== null ? tr`Pilih pion yang jalan` : p.solo ? tr`Giliranmu` : tr`Giliran ${name}`) : tr`Giliran ${name}`
  return (
    <main className="game arena-of-classic sl-game" style={{ '--scene': `url("${artUrl(`latar-${profile?.scene || 'senja'}`)}")` } as CSSProperties}>
      <header className="game-top">
        <button type="button" className="round" aria-label={tr`Keluar`} onClick={p.onExit}><Icon n="left" /></button>
        <h1>{p.title}</h1>
        {p.signal != null && <small className={`signal ${p.signal === 'putus' || p.signal > 400 ? 'bad' : p.signal > 180 ? 'mid' : ''}`}>{p.signal === 'putus' ? tr`Menyambung…` : `${p.signal} ms`}</small>}
        <MusicButton />
        <button type="button" className="round" aria-label={sound ? tr`Matikan suara` : tr`Nyalakan suara`} onClick={toggleSound}><Icon n={sound ? 'sound' : 'mute'} /></button>
      </header>
      <ol className="sl-seats" aria-label={tr`Pemain`}>{p.chairs.map((c, i) => (
        <li key={i} className={`side ${!over && m.turn === i ? 'turn' : ''}`} aria-current={!over && m.turn === i}>
          <span className="face"><img src={manUri(sides[i], m.winner === i ? 'k' : 'p')} alt={tr(SIDES[sides[i]])} /></span>
          <div className="who"><b className={`sl-nama n${sides[i]}`}>{c.name}</b><small>{c.note ?? (m.kind === 'ludo' ? tr`${m.at[i].filter((x) => x === HOME).length} dari ${m.at[i].length} di takhta` : tr`Petak ${m.at[i][0]}`)}</small></div>
          {m.turn === i && left !== null && !over && <time className={left < 6 ? 'low' : ''}>{left}</time>}
        </li>
      ))}</ol>
      <div className="table"><SelinganBoard key={p.round} match={m} skin={profile!.board} you={p.you} picking={picking} onPick={p.onPick} /></div>
      <div className="coach"><p aria-live="polite">{note[0]}</p><Jaka mood={note[1]} say={note[0]} quiet look={[.7, .1]} /></div>
      <aside className="panel">
        <div className={`sl-tray ${p.mine && !over ? 'mine' : ''}`}>
          <Dice value={m.last?.die ?? 6} n={m.last && m.last.piece === undefined ? m.n : m.n - 1} />
          <div><b><span className={over || (p.solo && p.mine) ? '' : `sl-nama n${sides[m.turn]}`}>{status}</span></b><button type="button" className="btn gold wide" disabled={!canRoll} onClick={p.onRoll}>{tr`Kocok dadu`}</button></div>
        </div>
        <div className="sl-how"><h2>{tr`Cara main`}</h2><Rules kind={m.kind} /></div>
        <div className={`actions ${over ? '' : 'sl-tips'}`}>
          {over ? <Act icon="cup" onClick={() => setCard(true)}>{tr`Lihat hasil`}</Act> : <Act icon="bulb" onClick={() => setRules(true)}>{tr`Cara main`}</Act>}
          <Act icon="exit" onClick={p.onExit}>{tr`Keluar`}</Act>
        </div>
      </aside>
      {rules && <Modal title={tr(KINDS[m.kind].name)} onClose={() => setRules(false)}><Rules kind={m.kind} /></Modal>}
      {over && card && <Modal className={`result ${p.solo && m.winner !== p.you ? 'loss' : 'win'}`} title={p.solo ? (m.winner === p.you ? tr`Kamu menang` : tr`Kamu kalah`) : tr`${p.chairs[m.winner!].name} menang`} onClose={() => setCard(false)}>
        <div className="result-top"><i className="rays" aria-hidden /><Jaka mood={p.solo && m.winner !== p.you ? 'santai' : 'senang'} /></div>
        <ol className="sl-rank">{ranking(m).map((i, r) => <li key={i} className={r ? '' : 'top'}><i>{r + 1}</i><img src={manUri(sides[i], r ? 'p' : 'k')} alt="" /><b><span className={`sl-nama n${sides[i]}`}>{p.chairs[i].name}</span></b><small>{m.kind === 'ludo' ? tr`${m.at[i].filter((x) => x === HOME).length} dari ${m.at[i].length} di takhta` : tr`Petak ${m.at[i][0]}`}</small></li>)}</ol>
        <div className="row"><button type="button" className="btn plain" onClick={p.onExit}><Icon n="home" />{tr`Beranda`}</button><button type="button" className="btn gold" disabled={p.again.disabled} onClick={p.again.run}>{p.again.label}</button></div>
      </Modal>}
    </main>
  )
}

const first = (s: SelinganSetup): Match => ({ ...begin(s.kind, s.seats, s.pawns), turn: Math.floor(Math.random() * s.seats) })
export function LocalSelingan({ setup, resume, onExit }: { setup: SelinganSetup; resume?: Match; onExit: () => void }) {
  const { profile } = useStore(), bot = setup.way === 'bot'
  const [match, setMatch] = useState<Match>(() => resume ?? first(setup)), [round, setRound] = useState(1)
  const chairs: Chair[] = sidesOf(setup.seats).map((side, i) => !bot ? { name: tr(SIDES[side]), bot: false } : i === 0 ? { name: profile!.name, bot: false } : { name: [mascotOf(profile).name, tr`Bot Gajah`, tr`Bot Benteng`][i - 1], bot: true })
  const act = (f: (m: Match) => Match) => setMatch((m) => (m.winner === null ? f(m) : m)), die = () => 1 + Math.floor(Math.random() * 6)
  useEffect(() => keep(setup.kind, match.winner === null && match.n ? { setup, match } : null), [match])
  useEffect(() => {
    if (match.winner !== null) return
    const robot = chairs[match.turn].bot, must = forced(match)
    if (!robot && must === null) return
    const t = setTimeout(() => act((m) => (m.dice === null ? roll(m, die()) : go(m, must ?? choose(m)))), (match.last ? pause(match.last) : 1200) + (robot ? 350 : 0))
    return () => clearTimeout(t)
  }, [match])
  return <Table match={match} round={round} title={tr(KINDS[setup.kind].name)} you={0} chairs={chairs} mine={!chairs[match.turn].bot} until={null} solo={bot} onExit={onExit}
    onRoll={() => act((m) => roll(m, die()))} onPick={(i) => act((m) => (options(m).includes(i) ? go(m, i) : m))} again={{ label: tr`Main lagi`, run: () => { setMatch(first(setup)); setRound(round + 1) } }} />
}

export function OnlineSelingan() {
  const { table, link, epoch, ping } = useLobby(), t = table!, m = t.match!, [ask, setAsk] = useState(false)
  /** Perintah yang sudah dikirim untuk keadaan ini, supaya tombolnya tidak ditekan dua kali. */
  const [sent, setSent] = useState(''), now = `${t.round}.${m.n}.${epoch}`, me = t.seats[t.you]
  const humans = t.seats.filter((s) => !s.bot && !s.away).length
  const leave = () => send({ t: 'stand' })
  return <>
    <Table match={m} round={t.round} title={tr`${tr(KINDS[t.kind].name)} online`} you={t.you} solo mine={m.turn === t.you && sent !== now && link === 'on'} until={t.left === null ? null : t.at + t.left} signal={link === 'on' ? ping : 'putus'}
      chairs={t.seats.map((s) => ({ name: s.bot ? tr(s.name) : s.name, bot: s.bot, note: s.away ? tr`Terputus, dijalankan komputer` : undefined }))}
      onRoll={() => { setSent(now); send({ t: 'roll', n: m.n }) }} onPick={(piece) => { setSent(now); send({ t: 'step', n: m.n, piece }) }}
      onExit={() => (m.winner === null ? setAsk(true) : leave())} again={{ label: me.again && humans > 1 ? tr`Menunggu lawan…` : tr`Main lagi`, disabled: me.again, run: () => send({ t: 'again' }) }} />
    {ask && m.winner === null && <Confirm title={tr`Keluar dari meja?`} text={tr`Komputer akan meneruskan pionmu, dan kamu tidak bisa kembali ke permainan ini.`} yes={tr`Keluar`} onNo={() => setAsk(false)} onYes={leave} />}
  </>
}

/** Menunggu kursi terisi. */
export function TableWait() {
  const { table: t, link } = useLobby()
  if (!t || t.match) return null
  const host = t.you === 0
  return (
    <Modal title={t.open ? tr`Mencari lawan` : tr`Meja ${tr(KINDS[t.kind].name)}`} onClose={() => send({ t: 'stand' })} className="small wait">
      {!t.open && <output>{t.code}</output>}
      <ol className="sl-rank">{Array.from({ length: t.size }, (_, i) => { const s = t.seats[i]; return <li key={i} className={s ? '' : 'empty-seat'}><i>{i + 1}</i><img src={manUri(sidesOf(t.size)[i])} alt="" /><b>{s ? <span className={`sl-nama n${sidesOf(t.size)[i]}`}>{s.name}</span> : tr`Kursi ini kosong`}</b>{s?.away && <small>{tr`Sedang tidak online`}</small>}</li> })}</ol>
      <p>{link !== 'on' ? tr`Menyambungkan…` : t.open ? tr`${tr(KINDS[t.kind].name)} dimulai begitu semua kursi terisi.` : tr`Bagikan kodenya. Permainan dimulai begitu semua kursi terisi.`}</p>
      {!t.open && <button type="button" className="btn gold wide" onClick={() => share(t.kind, t.code)}><Icon n="share" />{tr`Bagikan undangan`}</button>}
      {host && <button type="button" className={`btn wide ${t.open ? 'gold' : 'plain'}`} onClick={() => send({ t: 'fill' })}>{tr`Mulai sekarang, sisanya komputer`}</button>}
      <button type="button" className="btn plain wide" onClick={() => send({ t: 'stand' })}>{tr`Batal`}</button>
    </Modal>
  )
}

/** Pintu masuk kecil di lobi; catur tetap pilihan utamanya. */
export const SelinganDoors = ({ onOpen }: { onOpen: (k: Kind) => void }) => (
  <div className="sl-doors" role="group" aria-label={tr`Permainan selingan`}>
    {(['ludo', 'ular'] as const).map((k) => <button key={k} type="button" onClick={() => onOpen(k)}><img src={manUri(k === 'ludo' ? 1 : 3)} alt="" /><b>{tr(KINDS[k].name)}</b></button>)}
  </div>
)
