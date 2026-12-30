import { useEffect, useState, type CSSProperties } from 'react'
import { dayNumber, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type Mode } from '../shared/progress'
import { dailyPuzzle } from '../shared/puzzles'
import { tapped, useStage, useWide } from './Arena'
import { MiniBoard, Still } from './Board'
import { Person } from './Community'
import { savedGame } from './Game'
import { useCups, useFriends } from './social'
import { search, useLobby } from './net'
import { setOf, useStore } from './store'
import { Bar, Big, Icon, Medal, tierTint } from './ui'

const KEY = 'chessone.mode'
/** Lobi: Jaka di panggung, kartu pemain, misi, dan tombol Mulai. */
export function Lobby({ onPlay, onResume, room, onRoom }: { /** Kode room yang masih terbuka. */ room?: string; onRoom: () => void; onPlay: (m: Mode) => void; onResume: () => void }) {
  const { profile, net } = useStore(), friends = useFriends(), cups = useCups(), wide = useWide(), { seeks } = useLobby()
  const p = profile!, lv = levelProgress(p.xp), next = TIERS.find((t) => t.cp > p.cpPeak)
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(KEY) === 'ranked' ? 'ranked' : 'classic'))
  const [saved] = useState(savedGame), [today] = useState(dayNumber)
  const daily = dailyPuzzle(today), solved = (p.puzzle?.last ?? 0) >= today, streak = puzzleStreak(p, today)
  const here = friends?.friends.filter((f) => f.status !== 'offline') ?? [], open = cups?.filter((c) => c.status !== 'selesai') ?? [], online = net === 'online'
  // Jaka mengajak bicara sesuai keadaan pemain. Ketuk dia untuk kalimat berikutnya.
  const lines = [
    saved && 'Pertandingan kita kemarin belum selesai.',
    !solved && `Ada teka-teki mat dalam ${daily.mate}. Berani coba?`,
    here.length > 0 && `${here[0].name} sedang online. Tantang saja.`,
    mode === 'ranked' ? 'Ranked? Aku suka nyalimu.' : 'Papan sudah siap. Kamu jalan dulu?',
    next && `${next.cp - p.cp} CP lagi, papan ${next.skin.name} jadi milikmu.`,
    !p.mascot && 'Mau ditemani Rara? Pilih maskotmu di Lemari.',
    streak > 1 && `${streak} hari beruntun. Jangan sampai putus.`,
  ].filter((x) => !!x) as string[]
  const [turn, setTurn] = useState(0), [talk, setTalk] = useState(false), line = lines[turn % lines.length]
  useEffect(() => {
    if (talk) { const t = setTimeout(() => { setTalk(false); setTurn((n) => n + 1) }, 6000); return () => clearTimeout(t) }
    const t = setTimeout(() => setTalk(true), turn ? 9000 : 2600); return () => clearTimeout(t)
  }, [talk, turn])
  useEffect(() => { tapped.run = () => { setTurn((n) => n + (talk ? 1 : 0)); setTalk(true) }; return () => { tapped.run = null } }, [talk])
  const tier = tierIndex(p.cp), above = TIERS[tier + 1]
  useStage({ shot: 'lobi', heat: mode === 'ranked' ? 1.7 : 1, say: talk ? line : undefined, board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { far: 1.1, y: .035 } : { far: 1.42, y: -.075 }) })
  const pick = (m: Mode) => { if (m !== mode) { setTurn(lines.findIndex((l) => l.startsWith('Ranked?') || l.startsWith('Papan sudah'))); setTalk(true) } setMode(m); localStorage.setItem(KEY, m) }
  return (
    <div className="lobby">
      <a className="callcard" href="#profil" style={tierTint(p.cp)}>
        <Medal cp={p.cp} frame={p.frame} />
        <span className="callcard-main"><b>{p.name}</b>{p.title && <small className="gilt">{titleName(p.title)}</small>}<span className="who-level"><i>Level {lv.level}</i><Bar v={lv.ratio} /></span></span>
        <span className="callcard-cp"><b>{p.cp}</b><small>{TIERS[tierIndex(p.cp)].name}</small></span>
      </a>

      <aside className="missions">
        <a className="hud mission m-teka" href="#tekateki">
          <Still fen={daily.fen} skin={p.board} pieces={setOf(p)} flip={daily.you === 'b'} /><Icon n="puzzle" />
          <span><b>Teka-teki harian</b><small>{solved ? 'Terjawab' : `Mat dalam ${daily.mate}`}{streak > 0 ? `, ${streak} hari beruntun` : ''}</small></span>{!solved && <i className="ping">1</i>}
        </a>
        <a className="hud mission m-piala" href="#turnamen">
          <Icon n="cup" /><span><b>Turnamen</b><small>{!online ? 'Butuh koneksi internet' : open.length ? `${open[0].name}, ${open[0].status === 'jalan' ? 'berjalan' : `${open[0].joined}/${open[0].size} pemain`}` : 'Buat turnamen sendiri'}</small></span>{open.length > 0 && <i className="ping">{open.length}</i>}
        </a>
        <a className="hud mission m-teman" href="#teman">
          <Icon n="users" /><span><b>Teman</b><small>{!online ? 'Butuh koneksi internet' : here.length ? `${here.length} online` : friends?.friends.length ? 'Belum ada yang online' : 'Tambah teman'}</small></span>{here.length > 0 && <i className="ping on">{here.length}</i>}
        </a>
        {wide && here.length > 0 && <ul className="people hud">{here.slice(0, 3).map((f) => <Person key={f.id} c={f} status={f.status} />)}</ul>}
        {!wide && next && <a className="hud mission reward" href="#lemari"><MiniBoard skin={next.skin.id} /><span><b>{next.skin.name}</b><small>{next.cp - p.cp} CP lagi</small><Bar v={p.cp / next.cp} /></span></a>}
      </aside>

      {talk && <p className="says" key={line}>{line}</p>}

      {wide && <a className="hud path" href="#profil">
        <span className="path-head"><b>{TIERS[tier].name}</b><small>{above ? `${above.cp - p.cp} CP lagi ke ${above.name}` : 'Tingkat tertinggi'}</small></span>
        <ol>{TIERS.map((t, i) => <li key={t.name} className={i < tier ? 'past' : i === tier ? 'now' : ''} style={{ '--v': i < tier ? 1 : i === tier && above ? (p.cp - t.cp) / (above.cp - t.cp) : 0 } as CSSProperties}><Medal cp={t.cp} /></li>)}</ol>
        {next && <span className="path-next"><MiniBoard skin={next.skin.id} /><span><b>Papan {next.skin.name}</b><small>Hadiah tingkat berikutnya</small></span></span>}
      </a>}

      <section className="launch" aria-label="Main">
        {seeks.slice(0, wide ? 3 : 1).map((s) => <button key={s.id} type="button" className="hud seek" onClick={() => search(s.mode, s.mode === 'ranked' ? 0 : s.minutes)}><i /><span><b>{s.mode === 'ranked' ? 'Ada yang mencari lawan ranked' : `${s.name} mencari lawan`}</b><small>{s.mode === 'ranked' ? `${s.minutes} menit, memperebutkan CP` : `Classic ${s.minutes ? `${s.minutes} menit` : 'waktu bebas'}, level ${s.level}`}</small></span><em>Lawan</em></button>)}
        {room && <button type="button" className="hud resume" onClick={onRoom}><Icon n="users" />Kembali ke room {room}</button>}
        {saved && <button type="button" className="hud resume" onClick={onResume}><Icon n="undo" />Lanjutkan pertandingan</button>}
        <div className="modes" role="group" aria-label="Pilih mode">
          <button type="button" aria-pressed={mode === 'classic'} onClick={() => pick('classic')}><Big n="jati-wn" /><span><b>Classic</b><small>Santai, dapat XP</small></span></button>
          <button type="button" aria-pressed={mode === 'ranked'} onClick={() => pick('ranked')}><Big n="majapahit-wk" /><span><b>Ranked</b><small>Rebut CP</small></span></button>
        </div>
        <button type="button" className={`go ${mode}`} onClick={() => onPlay(mode)}>Mulai</button>
      </section>
    </div>
  )
}
