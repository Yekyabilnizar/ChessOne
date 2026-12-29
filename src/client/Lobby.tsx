import { useState } from 'react'
import { dayNumber, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type Mode } from '../shared/progress'
import { dailyPuzzle } from '../shared/puzzles'
import { useStage, useWide } from './Arena'
import { MiniBoard, Still } from './Board'
import { Person } from './Community'
import { savedGame } from './Game'
import { useCups, useFriends } from './social'
import { setOf, useStore } from './store'
import { Bar, Emblem, Icon, Medal } from './ui'

const KEY = 'chessone.mode'
/** Lobi: Jaka di panggung, kartu pemain, misi, dan tombol Mulai. */
export function Lobby({ onPlay, onResume }: { onPlay: (m: Mode) => void; onResume: () => void }) {
  const { profile, net } = useStore(), friends = useFriends(), cups = useCups(), wide = useWide()
  const p = profile!, lv = levelProgress(p.xp), next = TIERS.find((t) => t.cp > p.cpPeak)
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(KEY) === 'ranked' ? 'ranked' : 'classic'))
  const [saved] = useState(savedGame), [today] = useState(dayNumber)
  const daily = dailyPuzzle(today), solved = (p.puzzle?.last ?? 0) >= today, streak = puzzleStreak(p, today)
  const here = friends?.friends.filter((f) => f.status !== 'offline') ?? [], open = cups?.filter((c) => c.status !== 'selesai') ?? [], online = net === 'online'
  useStage({ shot: 'lobi', board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { far: 1.1, y: .035 } : { far: 1.42, y: -.075 }) })
  const pick = (m: Mode) => { setMode(m); localStorage.setItem(KEY, m) }
  return (
    <div className="lobby">
      <a className="callcard" href="#profil">
        <Medal cp={p.cp} frame={p.frame} />
        <span className="callcard-main"><b>{p.name}</b>{p.title && <small className="gilt">{titleName(p.title)}</small>}<span className="who-level"><i>Level {lv.level}</i><Bar v={lv.ratio} /></span></span>
        <span className="callcard-cp"><b>{p.cp}</b><small>{TIERS[tierIndex(p.cp)].name}</small></span>
      </a>

      <aside className="missions">
        <a className="hud mission" href="#tekateki">
          <Still fen={daily.fen} skin={p.board} pieces={setOf(p)} flip={daily.you === 'b'} /><Icon n="puzzle" />
          <span><b>Teka-teki harian</b><small>{solved ? 'Terjawab' : `Mat dalam ${daily.mate}`}{streak > 0 ? `, ${streak} hari beruntun` : ''}</small></span>{!solved && <i className="ping">1</i>}
        </a>
        <a className="hud mission" href="#turnamen">
          <Icon n="cup" /><span><b>Turnamen</b><small>{!online ? 'Butuh koneksi internet' : open.length ? `${open[0].name}, ${open[0].status === 'jalan' ? 'berjalan' : `${open[0].joined}/${open[0].size} pemain`}` : 'Buat turnamen sendiri'}</small></span>{open.length > 0 && <i className="ping">{open.length}</i>}
        </a>
        <a className="hud mission" href="#teman">
          <Icon n="users" /><span><b>Teman</b><small>{!online ? 'Butuh koneksi internet' : here.length ? `${here.length} online` : friends?.friends.length ? 'Belum ada yang online' : 'Tambah teman'}</small></span>{here.length > 0 && <i className="ping on">{here.length}</i>}
        </a>
        {wide && here.length > 0 && <ul className="people hud">{here.slice(0, 3).map((f) => <Person key={f.id} c={f} status={f.status} />)}</ul>}
        {next && <a className="hud mission reward" href="#lemari"><MiniBoard skin={next.skin.id} /><span><b>{next.skin.name}</b><small>{next.cp - p.cp} CP lagi</small><Bar v={p.cp / next.cp} /></span></a>}
      </aside>

      <section className="launch" aria-label="Main">
        {saved && <button type="button" className="hud resume" onClick={onResume}><Icon n="undo" />Lanjutkan pertandingan</button>}
        <div className="modes" role="group" aria-label="Pilih mode">
          <button type="button" aria-pressed={mode === 'classic'} onClick={() => pick('classic')}><Emblem n="knight" skin="jati" /><span><b>Classic</b><small>Tanpa risiko poin</small></span></button>
          <button type="button" aria-pressed={mode === 'ranked'} onClick={() => pick('ranked')}><Emblem n="king" skin="majapahit" /><span><b>Ranked</b><small>Kejar poin</small></span></button>
        </div>
        <button type="button" className="go" onClick={() => onPlay(mode)}>Mulai</button>
      </section>
    </div>
  )
}
