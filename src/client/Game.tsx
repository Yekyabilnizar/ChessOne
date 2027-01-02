import { lang, tr } from './lang'
import { Chess, type Move } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { linkTo } from '../shared/tautan'
import { BOT_LEVELS } from '../shared/engine'
import { KEEPS } from '../shared/economy'
import { levelOf, mascotOf, naturalEnd, tierIndex, titleName, uciToMove, type Color, type EndReason, type Gain, type Mode, type Result } from '../shared/progress'
import { EMOTES } from '../shared/protocol'
import { artUrl, pieceUri } from './art'
import { Board } from './Board'
import { native, serverUrl, uuid } from './env'
import { Jaka, type Mood } from './Jaka'
import { cancelLobby, leaveGame, probe, send, useLobby } from './net'
import { ResultCard } from './Result'
import { play } from './sound'
import { MusicButton } from './MusicButton'
import { getState, recordOffline, setOf, toast, toggleSound, useStore } from './store'
import { hush } from './voice'
import { think } from './think'
import { landing } from './fx'
import { Big, bigTier, Confirm, Grade, Icon, Medal, Nama, Rank } from './ui'

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const bigFor = (cp: number, c: Color) => (c === 'w' ? bigTier(cp) : 'jati-bk')
const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)]

export function replay(ucis: string[]) {
  const chess = new Chess()
  const moves: Move[] = ucis.map((u) => chess.move(uciToMove(u)))
  return { chess, moves }
}
/** Memainkan bunyi yang sesuai setiap kali ada langkah baru. */
export function useMoveSound(moves: Move[]) {
  const seen = useRef(moves.length)
  useEffect(() => {
    const m = moves.at(-1)
    if (moves.length > seen.current && m) {
      const wait = landing.in
      play(m.captured ? 'capture' : 'move', wait)
      if (m.isKingsideCastle() || m.isQueensideCastle()) play('move', wait + 0.1)
      if (m.promotion) play('promote', wait + 0.05)
      if (/[+#]/.test(m.san)) play('check', wait + 0.06)
    }
    seen.current = moves.length
  }, [moves])
}

interface SideInfo { /** Bidak besar di layar pembuka. */ big?: string; /** Tingkat, bila pembukanya memakai lambang. */ rank?: number; color: Color; name: string; /** Gelar dan keistimewaan koleksi, terlihat oleh kedua pemain. */ title?: string; honor?: number; sub: string; avatar: ReactNode; clock?: number; busy?: boolean; /** Efek gerak. */ fx?: string }
function Side({ s, moves, turn, skin, at }: { at: 'foe-seat' | 'my-seat'; s: SideInfo; moves: Move[]; turn: boolean; skin: string }) {
  const taken = moves.filter((m) => m.color === s.color && m.captured).map((m) => m.captured!).sort((a, b) => WORTH[a] - WORTH[b])
  const total = (c: Color) => moves.reduce((n, m) => n + (m.color === c ? (m.captured ? WORTH[m.captured] : 0) + (m.promotion ? WORTH[m.promotion] - 1 : 0) : 0), 0)
  const lead = total(s.color) - total(other(s.color))
  return (
    <div className={`side ${at} ${turn ? 'turn' : ''}`}>
      <span className="face">{s.avatar}</span>
      <div className="who"><b><Nama h={s.honor}>{s.name}</Nama></b><small>{s.title ? `${s.sub}, ${s.title}` : s.sub}</small></div>
      <div className="taken">{taken.map((t, i) => <img key={i} alt="" src={pieceUri(t, other(s.color), skin)} />)}{lead > 0 && <em>+{lead}</em>}</div>
      {s.clock !== undefined && <time className={s.clock < 30000 ? 'low' : ''}>{fmt(s.clock)}</time>}
      {s.busy && <span className="dots" aria-label={tr`sedang berpikir`}><i /><i /><i /></span>}
    </div>
  )
}
/** Satu pemain di layar pembuka. Mulai Kurator ada sambutan emas, mulai Empu Pusaka ditambah lentera. */
const Entrance = ({ s }: { s: SideInfo }) => {
  const h = s.honor ?? 0
  return (
    <div className={h >= 5 ? 'sambut' : ''}>
      {h >= 5 && <span className="cahaya"><i />{h >= 7 && Array.from({ length: 14 }, (_, i) => <em key={i} style={{ '--i': i, '--j': (i * 5) % 14 } as CSSProperties} />)}</span>}
      {s.rank === undefined ? <Big n={s.big!} /> : <Rank tier={s.rank} live />}
      <b><Nama h={h}>{s.name}</Nama></b>{h >= 5 && <span className="gelar"><Grade n={h} />{s.title ?? KEEPS[h - 1].name}</span>}<small>{s.sub}</small>
    </div>
  )
}
const fmt = (ms: number) => {
  const s = Math.max(0, ms) / 1000
  return s < 10 ? s.toFixed(1).replace('.', lang === 'id' ? ',' : '.') : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`
}

interface LayoutProps {
  /** Waktu tanggap sambungan (ms) untuk pertandingan online. */
  net?: number | null | 'putus'
  title: string; /** Warna ruang tanding. */ look: Mode
  chess: Chess; moves: Move[]; skin: string; pieces: string; bottom: SideInfo; top: SideInfo; movable: Color | null
  hint?: { from: string; to: string } | null
  onMove: (uci: string) => void
  mood: Mood; say: string; actions: ReactNode; over: boolean; onExit: () => void; children?: ReactNode; below?: ReactNode; /** Belum dimulai: daftar langkah disembunyikan. */ bare?: boolean
}
function Layout(p: LayoutProps) {
  const { sound, profile } = useStore()
  const [ply, setPly] = useState<number | null>(null)
  const list = useRef<HTMLOListElement>(null)
  // Pembuka hanya untuk pertandingan yang benar-benar baru, lalu dilepas dari halaman.
  const [intro, setIntro] = useState(!p.bare && p.moves.length === 0)
  useEffect(() => { if (intro) play('start'); const t = setTimeout(() => setIntro(false), 2100); return () => clearTimeout(t) }, [])
  // Selama pertandingan maskot tidak bersuara, termasuk sisa ucapan dari lobi.
  useEffect(() => { if (!p.bare) hush() }, [])
  useMoveSound(p.moves)
  useEffect(() => { setPly(null) }, [p.moves.length])
  useEffect(() => { const l = list.current; if (l) { l.scrollTop = l.scrollHeight; l.scrollLeft = l.scrollWidth } }, [p.moves.length])
  const n = ply ?? p.moves.length
  const shown = useMemo(() => (ply === null ? { chess: p.chess, moves: p.moves } : replay(p.moves.slice(0, ply).map((m) => m.lan))), [ply, p.chess, p.moves])
  const go = (v: number) => setPly(v >= p.moves.length ? null : Math.max(0, v))
  // Jam berdetak lima kali per detik. Papan dan daftar langkah menerima nilai yang tetap sama, jadi tidak ikut dihitung ulang.
  const act = useRef(p.onMove); act.current = p.onMove
  const onMove = useCallback((uci: string) => act.current(uci), [])
  const fx = useMemo(() => ({ [p.top.color]: p.top.fx, [p.bottom.color]: p.bottom.fx }), [p.top.color, p.top.fx, p.bottom.fx])
  const rows = useMemo(() => p.moves.map((m, i) => <li key={i}>{i % 2 === 0 && <i>{i / 2 + 1}</i>}<button type="button" aria-current={n === i + 1} onClick={() => go(i + 1)}>{m.san}</button></li>), [p.moves, n])
  const turn = p.over || p.bare ? null : p.chess.turn()
  // Jaka melirik petak langkah terakhir. Di layar lebar papan ada di kirinya, di HP ada di atasnya.
  const to = p.moves.at(-1)?.to, flip = p.bottom.color === 'b' ? -1 : 1
  const col = to ? flip * ('abcdefgh'.indexOf(to[0]) - 3.5) / 3.5 : 0, row = to ? flip * (Number(to[1]) - 4.5) / 3.5 : 0
  const look: [number, number] | undefined = !to ? undefined : matchMedia('(min-width: 940px)').matches ? [-.75 + col * .25, -.15 + row * .4] : [.2 + col * .5, .55 + row * .2]
  return (
    <main className={`game arena-of-${p.look}`} style={{ '--scene': `url("${artUrl(`latar-${profile?.scene || 'senja'}`)}")` } as CSSProperties}>
      <header className="game-top">
        <button type="button" className="round" aria-label={tr`Keluar`} onClick={p.onExit}><Icon n="left" /></button>
        <h1>{p.title}</h1>
        {p.net != null && <small className={`signal ${p.net === 'putus' || p.net > 400 ? 'bad' : p.net > 180 ? 'mid' : ''}`}>{p.net === 'putus' ? tr`Menyambung…` : `${p.net} ms`}</small>}
        <MusicButton />
        <button type="button" className="round" aria-label={sound ? tr`Matikan suara` : tr`Nyalakan suara`} onClick={toggleSound}><Icon n={sound ? 'sound' : 'mute'} /></button>
      </header>
      <Side at="foe-seat" s={p.top} moves={p.moves} turn={turn === p.top.color} skin={p.pieces} />
      <div className="table"><Board chess={shown.chess} moves={shown.moves} skin={p.skin} pieces={p.pieces} fx={fx} flip={p.bottom.color === 'b'} movable={ply === null ? p.movable : null} hint={ply === null ? p.hint : null} onMove={onMove} /></div>
      <Side at="my-seat" s={p.bottom} moves={p.moves} turn={turn === p.bottom.color} skin={p.pieces} />
      <div className="coach"><p aria-live="polite">{p.say}</p><Jaka mood={p.mood} say={p.say} quiet={!p.bare} look={look} /></div>
      <aside className="panel">
        {p.below}
        {!p.bare && <div className="moves">
          <div className="sheet-head" aria-hidden><b /><span><i />{tr`Putih`}</span><span className="b"><i />{tr`Hitam`}</span></div>
          <ol ref={list}>
            {p.moves.length === 0 && <li className="none">{tr`Langkah akan tercatat di sini`}</li>}
            {rows}
          </ol>
          <div className="nav"><button type="button" aria-label={tr`Langkah sebelumnya`} disabled={n === 0} onClick={() => go(n - 1)}><Icon n="left" /></button><button type="button" aria-label={tr`Langkah berikutnya`} disabled={ply === null} onClick={() => go(n + 1)}><Icon n="right" /></button></div>
        </div>}
        <div className="actions">{p.actions}</div>
      </aside>
      {intro && p.top.big && p.bottom.big && <div className="versus" aria-hidden>
        <Entrance s={p.bottom} />
        <strong>{tr`VS`}</strong>
        <Entrance s={p.top} />
      </div>}
      {p.children}
    </main>
  )
}
/** Tombol aksi di bawah papan: ikon saja, namanya untuk pembaca layar. `n` angka kecil di samping ikon. */
export const Act = ({ icon, label, n, onClick, disabled }: { icon: string; label: string; n?: number; onClick: () => void; disabled?: boolean }) => <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon n={icon} />{n !== undefined && <i>{n}</i>}</button>

/* ---------- Main offline ---------- */
export interface LocalSetup { kind: 'bot' | 'duo'; level: number; color: Color }
interface SavedGame { setup: LocalSetup; moves: string[]; hints: number }
const SAVE = 'chessone.game'
export const savedGame = (): SavedGame | null => {
  try { const g = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); if (g?.moves?.length) { replay(g.moves); return g } } catch { /* rusak: abaikan */ }
  return null
}
/** Penyimpanan bisa diblokir atau penuh; permainan harus tetap jalan. */
const keep = (g: SavedGame | null) => { try { if (g) localStorage.setItem(SAVE, JSON.stringify(g)); else localStorage.removeItem(SAVE) } catch { /* abaikan */ } }
const HINTS = 3
export interface Over { result: Result | null; winner: Color | null; reason: EndReason; mode: Mode; gain: Gain | null; replay: string | null }

export function LocalGame({ setup, resume, onExit, onAgain }: { setup: LocalSetup; resume: SavedGame | null; onExit: () => void; onAgain: () => void }) {
  const { profile } = useStore()
  const [ucis, setUcis] = useState<string[]>(resume?.moves ?? [])
  const [hints, setHints] = useState(resume?.hints ?? HINTS)
  const [hint, setHint] = useState<{ from: string; to: string } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [over, setOver] = useState<Over | null>(null)
  const [card, setCard] = useState(false)
  const [ask, setAsk] = useState(false)
  const [say, setSay] = useState(setup.kind === 'duo' ? tr`Putih jalan lebih dulu. Selamat bertanding.` : tr`Selamat bertanding. Kuasai pusat papan sejak awal.`)
  const [mood, setMood] = useState<Mood>('halo')
  const { chess, moves } = useMemo(() => replay(ucis), [ucis])
  const bot = setup.kind === 'bot', lvl = BOT_LEVELS[setup.level - 1], you = setup.color
  const live = useRef(ucis); live.current = ucis
  const me = profile!

  const finish = useCallback((winner: Color | null, reason: EndReason, list: string[]) => {
    keep(null)
    const result: Result | null = !bot ? null : winner === null ? 'draw' : winner === you ? 'win' : 'loss'
    const id = uuid(), gain = result && recordOffline({
      id, mode: 'classic', versus: 'bot', botLevel: setup.level, color: you, result, reason,
      opponent: { name: `${mascotOf(getState().profile).name} ${lvl.name}`, cp: 0 }, moves: list, at: new Date().toISOString(),
    })
    setOver({ result, winner, reason, mode: 'classic', gain, replay: result && !gain?.void ? `${id}.${me.id}` : null })
    setMood(result === 'win' ? 'sedih' : result === 'loss' ? 'senang' : 'santai')
    setSay(result === 'win' ? tr`Permainan yang bagus. Kamu pantas menang.` : result === 'loss' ? tr`Kali ini aku unggul. Tinjau langkahmu, lalu coba lagi.` : result === 'draw' ? tr`Seri. Pertandingan yang seimbang.` : tr`Pertandingan selesai.`)
    play(result === 'loss' ? 'lose' : 'win')
    setTimeout(() => setCard(true), 1400)
  }, [bot, you, setup.level, lvl.name, me.id])

  const push = useCallback((uci: string) => {
    const next = [...live.current, uci]
    live.current = next
    setHint(null)
    setUcis(next)
    const { chess: c, moves: ms } = replay(next)
    const m = ms.at(-1)!, end = naturalEnd(c)
    if (end) return finish(end.winner, end.reason, next)
    if (!bot) return
    const mine = m.color === you
    if (c.inCheck()) { setMood(mine ? 'kaget' : 'senang'); setSay(mine ? pick([tr`Skak yang bagus.`, tr`Rajaku terancam.`]) : pick([tr`Skak. Amankan rajamu.`, tr`Skak.`])) }
    else if (m.captured && WORTH[m.captured] >= 3) { setMood(mine ? 'sedih' : 'senang'); setSay(mine ? pick([tr`Pertukaran yang bagus untukmu.`, tr`Aku kehilangan perwira.`]) : pick([tr`Perwiramu tidak terlindungi.`, tr`Aku unggul materi di sini.`])) }
    else if (mine) { setMood('pikir'); setSay(pick([tr`Aku hitung dulu variasinya.`, tr`Langkah yang menarik.`, tr`Sedang menganalisis posisi.`])) }
    else { setMood('santai'); setSay(pick([tr`Giliranmu.`, tr`Periksa dulu ancamannya.`, tr`Bagaimana rencanamu?`])) }
  }, [bot, you, finish])

  useEffect(() => { if (!over && ucis.length) keep({ setup, moves: ucis, hints }) }, [ucis, hints, over, setup])

  useEffect(() => {
    if (!bot || over || chess.turn() === you || chess.isGameOver()) return
    let off = false
    setThinking(true)
    const fens = moves.map((m) => m.before)
    void Promise.all([think(chess.fen(), fens, setup.level), new Promise((r) => setTimeout(r, 550))]).then(([m]) => {
      if (off || !m) return
      setThinking(false)
      push(m.from + m.to + (m.promotion ?? ''))
    })
    return () => { off = true; setThinking(false) }
  }, [ucis, over])

  const undo = () => {
    const back = bot ? (chess.turn() === you ? 2 : 1) : 1
    setHint(null); setUcis(ucis.slice(0, Math.max(0, ucis.length - back))); setMood('santai'); setSay(tr`Langkah diulang.`)
  }
  const help = async () => {
    setHints(hints - 1)
    const at = ucis
    const m = await think(chess.fen(), moves.map((x) => x.before), 4)
    if (m && live.current === at) { setHint(m); setSay(tr`Coba petak yang menyala.`) }
  }
  const strict = bot && setup.level === 5
  const mine: SideInfo = { big: bot ? bigFor(me.cp, you) : 'jati-wn', color: you, fx: me.fx, name: bot ? me.name : you === 'w' ? tr`Putih` : tr`Hitam`, sub: bot ? tr`Level ${levelOf(me.xp)}` : tr`Pemain 1`, avatar: bot ? <Medal cp={me.cp} frame={me.frame} /> : <img src={pieceUri('k', you, setOf(me))} alt="" /> }
  const foe: SideInfo = { big: bot ? (you === 'w' ? 'jati-bk' : 'majapahit-wk') : 'bima-bn', color: other(you), fx: bot ? undefined : me.fx, name: bot ? `${mascotOf(getState().profile).name} ${lvl.name}` : tr`Hitam`, sub: bot ? tr`Tingkat ${setup.level} dari 5` : tr`Pemain 2`, avatar: bot ? <Jaka frame="wajah" mood={mood} /> : <img src={pieceUri('k', other(you), setOf(me))} alt="" />, busy: thinking }
  const myTurn = !over && (!bot || chess.turn() === you)
  return (
    <Layout look="classic" title={bot ? tr`Classic lawan komputer` : tr`Dua pemain`} chess={chess} moves={moves} skin={me.board} pieces={setOf(me)} bottom={mine} top={foe} movable={myTurn ? chess.turn() : null} hint={hint}
      onMove={push} mood={mood} say={say} over={!!over} onExit={onExit}
      actions={over ? <Act icon="cup" onClick={() => setCard(true)} label={tr`Lihat hasil`} /> : <>
        {!strict && <Act icon="undo" onClick={undo} disabled={!myTurn || ucis.length < (bot ? 2 : 1)} label={tr`Ulangi`} />}
        {bot && !strict && <Act icon="bulb" onClick={help} disabled={!myTurn || hints < 1} label={tr`Petunjuk ${hints}`} n={hints} />}
        <Act icon="flag" onClick={() => setAsk(true)} disabled={ucis.length < 1} label={tr`Menyerah`} />
      </>}>
      {ask && <Confirm title={tr`Menyerah?`} text={bot ? tr`Pertandingan ini akan tercatat sebagai kekalahan.` : tr`${chess.turn() === 'w' ? tr`Putih` : tr`Hitam`} menyerah dan lawannya menang.`} yes={tr`Menyerah`} onNo={() => setAsk(false)} onYes={() => { setAsk(false); finish(bot ? other(you) : other(chess.turn()), 'resign', ucis) }} />}
      {over && card && <ResultCard over={over} onClose={() => setCard(false)} onHome={onExit} again={{ label: tr`Main lagi`, run: onAgain }} />}
    </Layout>
  )
}

/* ---------- Room undangan ---------- */
const START = new Chess()
/** Papan sudah tertata dan pemain langsung duduk di room; pertandingan mulai sendiri begitu temannya masuk. */
export function RoomPage({ onLeave }: { onLeave: () => void }) {
  const { profile } = useStore(), { room, wait, link } = useLobby(), me = profile!, at = room ?? wait!, mins = at.minutes * 60000
  const copy = (text: string, ok: string) => navigator.clipboard.writeText(text).then(() => toast(ok), () => toast(tr`Tidak bisa menyalin. Salin kodenya manual.`))
  const share = () => {
    const url = linkTo(serverUrl, 'gabung', at.code), text = tr`Main catur ${at.minutes} menit denganku di ChessOne. Kode: ${at.code}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: 'ChessOne', text, url }).catch(() => {})
    else void copy(`${text} ${url}`, tr`Undangan disalin. Tempel di chat temanmu.`)
  }
  const say = link !== 'on' ? tr`Menyambungkan lagi. Kodenya tetap berlaku.` : room ? tr`Kita tunggu temanmu di sini. Papannya jalan sendiri begitu dia masuk.` : tr`Kodenya benar. ${wait!.name} sedang tidak membuka ChessOne, minta dia membukanya lagi.`
  return (
    <Layout look="classic" title={room ? tr`Room kamu` : tr`Room ${wait!.name}`} chess={START} moves={[]} skin={me.board} pieces={setOf(me)} movable={null} onMove={() => {}} mood={room ? 'santai' : 'pikir'} say={say} over={false} bare onExit={onLeave}
      bottom={{ color: 'w', name: me.name, sub: tr`Level ${levelOf(me.xp)}`, avatar: <Medal cp={me.cp} frame={me.frame} />, clock: mins }}
      top={{ color: 'b', name: room ? tr`Menunggu teman` : wait!.name, sub: room ? tr`Kursi ini kosong` : tr`Sedang tidak online`, avatar: <Icon n="user" />, clock: mins }}
      below={room && <section className="invite"><h2>{tr`Undang temanmu`}</h2><output>{room.code}</output><button type="button" className="btn gold wide" onClick={share}><Icon n="share" />{tr`Bagikan undangan`}</button><p>{tr`Temanmu cukup membuka tautannya, atau memasukkan kode ini di Classic, Undang teman.`}</p></section>}
      actions={<>{room && <Act icon="copy" onClick={() => void copy(room.code, tr`Kode disalin`)} label={tr`Salin kode`} />}<Act icon="close" onClick={cancelLobby} label={room ? tr`Tutup room` : tr`Batalkan`} /></>} />
  )
}

/* ---------- Main online ---------- */
export function OnlineGame({ onExit, onRequeue }: { onExit: () => void; onRequeue: () => void }) {
  const { profile } = useStore()
  const { game, gain, emote, link, epoch, ping } = useLobby()
  const g = game!
  /** Langkah sendiri yang belum dikonfirmasi server; hanya berlaku pada posisi saat dikirim. */
  const [sent, setSent] = useState<{ id: string; uci: string; ply: number; epoch: number } | null>(null)
  const [ask, setAsk] = useState(false)
  const [card, setCard] = useState(false)
  const [talk, setTalk] = useState(false)
  const [bubble, setBubble] = useState<string | null>(null)
  const [, tick] = useState(0)
  const list = useMemo(() => (sent && !g.over && sent.id === g.id && sent.ply === g.moves.length ? [...g.moves, sent.uci] : g.moves), [g.moves, sent, g.over])
  const { chess, moves } = useMemo(() => replay(list), [list])
  const you = g.you, me = you === 'w' ? g.white : g.black, foe = you === 'w' ? g.black : g.white

  useEffect(() => {
    if (!sent) return
    if (g.over || sent.id !== g.id || g.moves.length !== sent.ply) return setSent(null)
    // Tersambung ulang sebelum langkah ini sampai: kirim lagi.
    if (link === 'on' && sent.epoch !== epoch) { setSent({ ...sent, epoch }); send({ t: 'move', id: g.id, uci: sent.uci }) }
  }, [game])
  useEffect(() => {
    if (!sent) return
    // Belum dikonfirmasi: bila server masih menjawab berarti langkahnya ditolak, bila tidak sambungan diperbarui dan langkah dikirim lagi.
    const t = setTimeout(() => void probe(2500).then((ok) => { if (ok) setSent((s) => (s === sent ? null : s)) }), 1500)
    return () => clearTimeout(t)
  }, [sent])
  useEffect(() => { if (g.over) return; const t = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(t) }, [g.over])
  useEffect(() => { setCard(false); if (!g.over) return; play(g.over.winner === other(you) ? 'lose' : 'win'); const t = setTimeout(() => setCard(true), 1400); return () => clearTimeout(t) }, [!!g.over, g.id])
  useEffect(() => { if (!emote) return; setBubble(tr(EMOTES[emote.n])); const t = setTimeout(() => setBubble(null), 3500); return () => clearTimeout(t) }, [emote])

  const turn = chess.turn()
  const clock = (c: Color) => g.clocks[c] - (!g.over && !g.paused && c === (g.moves.length % 2 ? 'b' : 'w') ? Date.now() - g.at : 0)
  const result: Result | null = g.over && (g.over.winner === null ? 'draw' : g.over.winner === you ? 'win' : 'loss')
  const say = link !== 'on' ? tr`Koneksi terputus. Menyambungkan lagi…`
    : result === 'win' ? tr`Kemenangan yang bagus.` : result === 'loss' ? tr`Tinjau langkahmu, lalu coba lagi.` : result === 'draw' ? tr`Seri. Pertandingan yang seimbang.`
    : g.opponentAway ? tr`Lawanmu terputus. Tunggu sebentar, kamu menang bila dia tidak kembali.`
    : chess.inCheck() && turn === you ? tr`Rajamu diskak!` : turn === you ? tr`Giliranmu. Lihat dulu ancamannya.` : tr`Lawan sedang berpikir…`
  const mood: Mood = link !== 'on' ? 'kaget' : result ? (result === 'loss' ? 'sedih' : 'senang') : chess.inCheck() ? 'kaget' : turn === you ? 'santai' : 'pikir'
  const seat = (s: typeof me, c: Color): SideInfo => ({ big: bigFor(s.cp, c), rank: g.mode === 'ranked' && !s.bot ? tierIndex(s.cp) : undefined, color: c, fx: s.fx, name: s.name, title: titleName(s.title) ?? undefined, honor: s.honor, sub: s.bot ? tr`Bot tingkat ${s.level}` : tr`Level ${s.level}${g.mode === 'ranked' ? `, ${s.cp} CP` : ''}`, avatar: s.bot ? <Jaka frame="wajah" mood={mood === 'sedih' ? 'senang' : 'santai'} /> : <Medal cp={s.cp} frame={s.frame} />, clock: clock(c) })
  const exit = () => (g.over ? (leaveGame(), onExit()) : setAsk(true))
  const rematchLabel = g.rematch.offeredBy === you ? tr`Menunggu lawan…` : g.rematch.offeredBy ? tr`Terima tanding ulang` : tr`Tanding ulang`
  return (
    <Layout look={g.cup ? 'ranked' : g.mode} title={g.cup ? g.cup.name : g.mode === 'ranked' ? 'Ranked' : tr`Classic online`} chess={chess} moves={moves} skin={profile!.board} pieces={setOf(profile!)} bottom={seat(me, you)} top={seat(foe, other(you))}
      movable={!g.over && turn === you ? you : null} net={g.over ? undefined : link === 'on' ? ping : 'putus'} onMove={(u) => { setSent({ id: g.id, uci: u, ply: g.moves.length, epoch }); send({ t: 'move', id: g.id, uci: u }) }} mood={mood} say={say} over={!!g.over} onExit={exit}
      below={<>
        {bubble && <p className="emote"><b>{foe.name}</b> {bubble}</p>}
        {g.drawOffer === other(you) && !g.over && <div className="offer"><span>{tr`${foe.name} menawarkan seri`}</span><button type="button" onClick={() => send({ t: 'draw' })}>{tr`Terima`}</button><button type="button" onClick={() => send({ t: 'nodraw' })}>{tr`Tolak`}</button></div>}
        {talk && <div className="talk">{EMOTES.map((e, i) => <button key={e} type="button" onClick={() => { send({ t: 'emote', n: i }); setTalk(false); toast(tr`Terkirim: ${tr(e)}`) }}>{tr(e)}</button>)}</div>}
      </>}
      actions={g.over ? <Act icon="cup" onClick={() => setCard(true)} label={tr`Lihat hasil`} /> : <>
        {!foe.bot && <Act icon="chat" onClick={() => setTalk(!talk)} label={tr`Sapa`} />}
        {!foe.bot && <Act icon="shake" onClick={() => send({ t: 'draw' })} disabled={g.drawOffer === you || g.moves.length < 2} label={g.drawOffer === you ? tr`Ditawarkan` : tr`Seri`} />}
        <Act icon="flag" onClick={() => setAsk(true)} label={tr`Menyerah`} />
      </>}>
      {ask && !g.over && <Confirm title={tr`Menyerah?`} text={g.mode === 'ranked' ? tr`Kamu akan kalah dan kehilangan Chess Point.` : tr`Pertandingan ini akan tercatat sebagai kekalahan.`} yes={tr`Menyerah`} onNo={() => setAsk(false)} onYes={() => { setAsk(false); send({ t: 'resign' }) }} />}
      {g.over && card && <ResultCard over={{ result, winner: g.over.winner, reason: g.over.reason, mode: g.mode, gain, replay: gain && !gain.void ? `${g.id}.${profile!.id}` : null }} onClose={() => setCard(false)} foe={foe.bot ? undefined : { game: g.id, name: foe.name }} onHome={() => { leaveGame(); onExit() }}
        again={g.cup ? { label: tr`Ke turnamen`, run: () => { const c = g.cup!.id; leaveGame(); onExit(); location.hash = `turnamen=${c}` } } : g.rematch.possible ? { label: rematchLabel, disabled: g.rematch.offeredBy === you, run: () => send({ t: 'rematch' }) } : { label: g.mode === 'ranked' ? tr`Cari lawan lagi` : tr`Cari lawan baru`, run: () => { leaveGame(); cancelLobby(); onRequeue() } }} />}
    </Layout>
  )
}
