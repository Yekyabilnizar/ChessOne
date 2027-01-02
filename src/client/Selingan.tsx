import { tr } from './lang'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { linkTo } from '../shared/tautan'
import { mascotOf } from '../shared/progress'
import { begin, choose, forced, go, HOME, KINDS, LAST, options, pause, ranking, roll, SIDES, sidesOf, span, type Kind, type Match } from '../shared/selingan'
import { artUrl } from './art'
import { native, serverUrl } from './env'
import { Act } from './Game'
import { calm, Jaka, type Mood } from './Jaka'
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
  try { const g = JSON.parse(localStorage.getItem(`${SAVE}.${kind}`) ?? 'null') as Saved | null; if (g && g.match.kind === kind && g.match.at.length === g.setup.seats && g.match.winner === null) { if (kind === 'ular') g.match.at = g.match.at.map(([p]) => [Math.max(1, p)]); return g } } catch { /* rusak: abaikan */ }
  return null
}
const keep = (kind: Kind, g: Saved | null) => { try { if (g) localStorage.setItem(`${SAVE}.${kind}`, JSON.stringify(g)); else localStorage.removeItem(`${SAVE}.${kind}`) } catch { /* abaikan */ } }

/** Mengundang teman ke meja lewat tautan atau kode. */
function share(kind: Kind, code: string) {
  const url = linkTo(serverUrl, kind, code), text = tr`Main ${tr(KINDS[kind].name)} denganku di ChessOne. Kode: ${code}`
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
          <div className="join"><input id="meja" className="code" placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode((/(?:meja=|\/(?:ludo|ular)\/)(\w{5})/i.exec(e.target.value)?.[1] ?? e.target.value.replace(/[^a-z0-9]/gi, '').slice(0, 5)).toUpperCase())} /><button type="submit" className="btn plain" disabled={code.length !== 5}>{tr`Gabung`}</button></div>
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
interface Play { match: Match; round: number; title: string; you: number; chairs: Chair[]; /** Kursi yang dikendalikan dari perangkat ini sekarang. */ mine: boolean; until: number | null; /** Kocokan sudah dikirim, hasilnya belum datang. */ waiting?: boolean; signal?: number | null | 'putus'; onRoll: () => void; /** Komputer sedang menggantikanmu karena lama diam. */ onBack?: () => void; onPick: (i: number) => void; onExit: () => void; again: { label: string; run: () => void; disabled?: boolean }; solo: boolean }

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

interface Line { id: number; seat: number; die: number; text: string; good?: boolean }
/** Satu baris catatan jalannya permainan, atau null bila kejadiannya belum selesai. */
function lineOf(m: Match, id: number, chairs: Chair[]): Line | null {
  const s = m.last
  if (!s || (s.piece === undefined && !s.pass)) return null
  const row = (text: string, good?: boolean): Line => ({ id, seat: s.seat, die: s.die, text, good })
  if (s.pass) return row(s.pass === 'tiga-enam' ? tr`giliran hangus` : tr`belum bisa jalan`)
  if (s.hits?.length) return row(tr`menangkap ${chairs[s.hits[0][0]].name}`, true)
  if (s.slide) return s.slide > s.to! ? row(tr`naik ke petak ${s.slide}`, true) : row(tr`turun ke petak ${s.slide}`)
  if (m.kind === 'ular') return row(tr`ke petak ${s.to!}`, m.winner !== null)
  return s.to === HOME ? row(tr`sampai di takhta`, true) : row(s.from === 0 ? tr`keluar dari markas` : tr`maju ${s.die} petak`)
}

/** Menampilkan kejadian satu per satu: yang berikutnya menunggu gerakan sebelumnya selesai, walau pesannya datang lebih cepat. */
function usePaced(match: Match, round: number) {
  const key = round * 1e6 + match.n, [cur, setCur] = useState({ m: match, prev: match, key, done: false })
  const q = useRef<{ m: Match; key: number }[]>([]), busy = useRef(0), shown = useRef({ m: match, key }), step = useRef(() => {})
  const finish = () => { clearTimeout(busy.current); setCur((c) => ({ ...c, done: true })); step.current() }
  step.current = () => {
    // Tertinggal jauh, misalnya kembali dari aplikasi lain: langsung ke keadaan terbaru.
    const item = q.current.length > 2 ? q.current.splice(0).at(-1) : q.current.shift()
    if (!item) { busy.current = 0; return }
    const prev = item.key === shown.current.key + 1 ? shown.current.m : item.m
    shown.current = item
    setCur({ ...item, prev, done: false })
    // Langkah bidak selesai saat papan melapor; batas waktunya hanya untuk berjaga-jaga.
    busy.current = window.setTimeout(finish, calm() || prev === item.m ? 250 : span(item.m.last) + (item.m.last?.piece === undefined ? 0 : 1500))
  }
  useEffect(() => { busy.current = window.setTimeout(finish, 400); return () => clearTimeout(busy.current) }, [])
  useEffect(() => { if (key === shown.current.key) return; q.current.push({ m: match, key }); if (!busy.current) step.current() }, [key])
  return { m: cur.m, /** Keadaan untuk papan nama: baru berubah setelah bidaknya sampai. */ hud: cur.done ? cur.m : cur.prev, still: cur.done && cur.key === key, key: cur.key, done: cur.done, walked: (m: Match) => { if (m === shown.current.m && !calm()) finish() } }
}

function Table(p: Play) {
  const { sound, profile } = useStore(), { m, hud, still, key, done, walked } = usePaced(p.match, p.round), sides = sidesOf(m.seats)
  const [, tick] = useState(0), [card, setCard] = useState(false), [rules, setRules] = useState(false)
  const [note, setNote] = useState<[string, Mood]>(() => remark(m, p.chairs)), [hold, setHold] = useState(false)
  useEffect(() => { hush(); play('start') }, [])
  useEffect(() => setNote(remark(hud, p.chairs)), [hud])
  const [log, setLog] = useState<Line[]>([]), logged = useRef(0)
  useEffect(() => setLog([]), [p.round])
  useEffect(() => { if (!done || logged.current === key) return; logged.current = key; const l = lineOf(m, key, p.chairs); if (l) setLog((a) => [l, ...a].slice(0, 40)) }, [done, key])
  const ended = done && m.winner !== null
  useEffect(() => {
    setCard(false)
    if (!ended) return
    const t = setTimeout(() => { play(p.solo && m.winner !== p.you ? 'lose' : 'win'); setCard(true) }, 700); return () => clearTimeout(t)
  }, [ended])
  useEffect(() => { if (!p.until) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [p.until])
  const over = hud.winner !== null, mine = p.mine && hud.turn === p.match.turn, canRoll = !over && mine && still && m.dice === null, picking = !over && mine && still && m.dice !== null && forced(m) === null ? m.turn : null
  // Tahan untuk mengocok, lepas untuk melempar; ketukan singkat langsung melempar. Spasi juga bisa.
  const rollRef = useRef(() => {}); rollRef.current = () => { setHold(false); if (canRoll) p.onRoll() }
  useEffect(() => { if (!canRoll) setHold(false) }, [canRoll])
  useEffect(() => { if (!hold) return; play('rattle'); const t = setInterval(() => { play('rattle'); navigator.vibrate?.(8) }, 110); return () => clearInterval(t) }, [hold])
  useEffect(() => {
    if (!canRoll) return
    const own = (e: KeyboardEvent) => e.key === ' ' && !(e.target as Element).closest('button, input, dialog, summary')
    const down = (e: KeyboardEvent) => { if (own(e)) { e.preventDefault(); setHold(true) } }, up = (e: KeyboardEvent) => { if (own(e)) rollRef.current() }
    addEventListener('keydown', down); addEventListener('keyup', up); return () => { removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [canRoll])
  const grip = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (canRoll && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); setHold(true) } },
    onPointerUp: () => { if (hold) rollRef.current() }, onPointerCancel: () => setHold(false), onContextMenu: (e: MouseEvent) => e.preventDefault(),
  }
  const left = p.until && still ? Math.max(0, Math.ceil((p.until - Date.now()) / 1000)) : null, name = p.chairs[hud.turn].name
  const status = p.onBack ? tr`Digantikan komputer` : over ? tr`Permainan selesai` : mine ? (picking !== null ? tr`Pilih pion yang jalan` : p.solo ? tr`Giliranmu` : tr`Giliran ${name}`) : tr`Giliran ${name}`
  return (
    <main className="game arena-of-classic sl-game" style={{ '--scene': `url("${artUrl(`latar-${profile?.scene || 'senja'}`)}")`, '--baki': `url("${artUrl('selingan-baki')}")` } as CSSProperties}>
      <header className="game-top">
        <button type="button" className="round" aria-label={tr`Keluar`} onClick={p.onExit}><Icon n="left" /></button>
        <h1>{p.title}</h1>
        {p.signal != null && <small className={`signal ${p.signal === 'putus' || p.signal > 400 ? 'bad' : p.signal > 180 ? 'mid' : ''}`}>{p.signal === 'putus' ? tr`Menyambung…` : `${p.signal} ms`}</small>}
        <MusicButton />
        <button type="button" className="round" aria-label={sound ? tr`Matikan suara` : tr`Nyalakan suara`} onClick={toggleSound}><Icon n={sound ? 'sound' : 'mute'} /></button>
      </header>
      <ol className="sl-seats" aria-label={tr`Pemain`}>{p.chairs.map((c, i) => (
        <li key={i} className={`side ${!over && hud.turn === i ? 'turn' : ''}`} aria-current={!over && hud.turn === i}>
          <span className="face"><img src={manUri(sides[i], hud.winner === i ? 'k' : 'p')} alt={tr(SIDES[sides[i]])} /></span>
          <div className="who"><b className={`sl-nama n${sides[i]}`}>{c.name}</b><small>{c.note ?? (m.kind === 'ludo' ? tr`${hud.at[i].filter((x) => x === HOME).length} dari ${hud.at[i].length} di takhta` : tr`Petak ${hud.at[i][0]}`)}</small>
            <span className="sl-laju" aria-hidden>{hud.at[i].map((x, k) => <i key={k} style={{ '--p': x / (m.kind === 'ludo' ? HOME : LAST) } as CSSProperties} />)}</span></div>
          {hud.turn === i && left !== null && !over && <time className={left < 6 ? 'low' : ''}>{left}</time>}
        </li>
      ))}</ol>
      <div className="table"><SelinganBoard key={Math.floor(key / 1e6)} match={m} you={p.you} turn={over ? null : hud.turn} picking={picking} onPick={p.onPick} onWalked={walked} /></div>
      <div className="coach"><p aria-live="polite">{note[0]}</p><Jaka mood={note[1]} say={note[0]} quiet look={[.7, .1]} /></div>
      <aside className="panel">
        <div className={`sl-tray ${mine && !over ? 'mine' : ''}`}>
          <span className={`sl-grip ${canRoll ? 'ready' : ''}`} {...grip}><Dice value={m.last?.die ?? 6} n={m.last && m.last.piece === undefined ? key : key - 1} shaking={hold || !!p.waiting} /></span>
          <div><b><span className={over || p.onBack || (p.solo && mine) ? '' : `sl-nama n${sides[hud.turn]}`}>{status}</span></b>
            {p.onBack ? <button type="button" className="btn gold wide" onClick={p.onBack}>{tr`Ambil alih`}</button>
              : <button type="button" className="btn gold wide sl-roll" disabled={!canRoll} title={tr`Tahan untuk mengocok, lepas untuk melempar`} {...grip} onClick={(e) => { if (e.detail === 0) rollRef.current() }}>{tr`Kocok dadu`}</button>}</div>
        </div>
        <div className="sl-log"><h2>{tr`Jalannya permainan`}</h2><ol>{log.map((l) => <li key={l.id} className={l.good ? 'good' : ''}><i>{l.die}</i><b><span className={`sl-nama n${sides[l.seat]}`}>{p.chairs[l.seat].name}</span></b><span>{l.text}</span></li>)}</ol></div>
        <div className="actions">
          {over ? <Act icon="cup" onClick={() => setCard(true)} label={tr`Lihat hasil`} /> : <Act icon="bulb" onClick={() => setRules(true)} label={tr`Cara main`} />}
          <Act icon="exit" onClick={p.onExit} label={tr`Keluar`} />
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
    const t = setTimeout(() => act((m) => (m.dice === null ? roll(m, die()) : go(m, must ?? choose(m)))), (match.last ? pause(match.last) : 1200) + (robot ? 300 : 0))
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
    <Table match={m} round={t.round} title={tr`${tr(KINDS[t.kind].name)} online`} you={t.you} solo waiting={sent === now && m.dice === null && m.turn === t.you} onBack={me.idle && m.winner === null ? () => send({ t: 'here' }) : undefined} mine={!me.idle && m.turn === t.you && sent !== now && link === 'on'} until={t.left === null ? null : t.at + t.left} signal={link === 'on' ? ping : 'putus'}
      chairs={t.seats.map((s) => ({ name: s.bot ? tr(s.name) : s.name, bot: s.bot, note: s.idle ? tr`Digantikan komputer` : s.away ? tr`Terputus, dijalankan komputer` : undefined }))}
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
  <div role="group" aria-label={tr`Permainan selingan`}>
    {(['ludo', 'ular'] as const).map((k) => <button key={k} type="button" className={`seg seg-${k === 'ludo' ? 1 : 4}`} onClick={() => onOpen(k)}><img src={manUri(k === 'ludo' ? 1 : 3)} alt="" /><b>{tr(KINDS[k].name)}</b></button>)}
  </div>
)
