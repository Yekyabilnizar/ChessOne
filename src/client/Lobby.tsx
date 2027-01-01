import { tr } from './lang'
import { useEffect, useState } from 'react'
import { dayNumber, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type Mode } from '../shared/progress'
import { RANKED_MINUTES } from '../shared/protocol'
import { dailyPuzzle } from '../shared/puzzles'
import { tapped, useStage, useWide } from './Arena'
import { Still } from './Board'
import { Person } from './Community'
import { savedGame } from './Game'
import { useCups, useFriends } from './social'
import { search, useLobby } from './net'
import { artUrl } from './art'
import { Purse } from './Goods'
import { MiniWheel } from './Roulette'
import { Missions, useRipe } from './Missions'
import { useWallet } from './purse'
import { MusicButton } from './MusicButton'
import { SettingsButton } from './Settings'
import { again } from './voice'
import { setOf, useStore } from './store'
import { Bar, Big, Icon, Medal, Rank } from './ui'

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
    saved && tr`Pertandingan kita kemarin belum selesai.`,
    !solved && tr`Ada teka-teki mat dalam ${daily.mate}. Berani coba?`,
    here.length > 0 && tr`${here[0].name} sedang online. Tantang saja.`,
    mode === 'ranked' ? tr`Ranked? Aku suka nyalimu.` : tr`Papan sudah siap. Kamu jalan dulu?`,
    next && tr`${next.cp - p.cp} CP lagi, papan ${next.skin.name} jadi milikmu.`,
    !p.mascot && tr`Mau ditemani Rara? Pilih maskotmu di Lemari.`,
    streak > 1 && tr`${streak} hari beruntun. Jangan sampai putus.`,
  ].filter((x) => !!x) as string[]
  const [turn, setTurn] = useState(0), [talk, setTalk] = useState(false), line = lines[turn % lines.length]
  useEffect(() => {
    if (talk) { const t = setTimeout(() => { setTalk(false); setTurn((n) => n + 1) }, 6000); return () => clearTimeout(t) }
    const t = setTimeout(() => setTalk(true), turn ? 9000 : 2600); return () => clearTimeout(t)
  }, [talk, turn])
  useEffect(() => { tapped.run = () => { again(); setTurn((n) => n + (talk ? 1 : 0)); setTalk(true) }; return () => { tapped.run = null } }, [talk])
  const gifts = useRipe(), wallet = useWallet(), [misi, setMisi] = useState(false)
  const tier = tierIndex(p.cp), above = TIERS[tier + 1]
  useStage({ shot: 'lobi', heat: mode === 'ranked' ? 1.7 : 1, say: talk ? line : undefined, board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { far: .92, y: .1 } : { far: innerHeight < 700 ? 1.85 : 1.6, y: -.03 }) })
  const pick = (m: Mode) => { if (m !== mode) { setTurn(lines.findIndex((l) => l === tr`Ranked? Aku suka nyalimu.` || l === tr`Papan sudah siap. Kamu jalan dulu?`)); setTalk(true) } setMode(m); localStorage.setItem(KEY, m) }
  return (
    <div className="lobby">
      <a className="banner" href="#profil">
        <Medal cp={p.cp} frame={p.frame} /><Rank tier={tier} live />
        <span className="banner-name"><b>{p.name}</b>{p.title && <small>{titleName(p.title)}</small>}</span>
        <span className="who-level"><i>{tr`Level ${lv.level}`}</i><Bar v={lv.ratio} /></span>
        <span className="banner-cp"><b>{p.cp}</b><small>{TIERS[tier].name}</small></span>
        <small className="tier-line">{above ? tr`${above.cp - p.cp} CP lagi ke ${above.name}` : tr`Tingkat tertinggi`}</small>
        <span className="path" aria-hidden>{TIERS.map((t, i) => <i key={t.name} className={i < tier ? 'past' : i === tier ? 'now' : ''}><Rank tier={i} /></i>)}</span>
      </a>

      <Purse />
      <nav className="gerai" aria-label={tr`Toko`}>
        <a href="#shop"><img src={artUrl('koin-2')} alt="" /><span>Shop</span></a>
        <a href="#roulette"><MiniWheel /><span>Roulette</span></a>
        <a href="#market"><img src={artUrl('token-2')} alt="" /><span>Market</span></a>
      </nav>
      <div className="tools"><MusicButton /><SettingsButton /></div>
      <aside className="missions">
        <button type="button" className="mission" onClick={() => setMisi(true)}>
          <Icon n="gift" /><img className="big hadiah-misi" src={artUrl('token')} alt="" /><span><b>{tr`Misi harian`}</b><small>{!online ? tr`Butuh koneksi internet` : gifts ? tr`${gifts} hadiah siap diambil` : wallet ? tr`${wallet.missions.filter((m) => m.taken).length} dari ${wallet.missions.length} selesai` : tr`Dapat Token One`}</small></span>{gifts > 0 && <i className="ping">{gifts}</i>}
        </button>
        <a className="mission" href="#tekateki">
          <Still fen={daily.fen} skin={p.board} pieces={setOf(p)} flip={daily.you === 'b'} /><Icon n="puzzle" />
          <span><b>{tr`Teka-teki harian`}</b><small>{solved ? tr`Terjawab` : tr`Mat dalam ${daily.mate}`}{streak > 0 ? tr`, ${streak} hari beruntun` : ''}</small></span>{!solved && <i className="ping">1</i>}
        </a>
        <a className="mission" href="#turnamen">
          <Icon n="cup" /><Big n="parang-bk" /><span><b>{tr`Turnamen`}</b><small>{!online ? tr`Butuh koneksi internet` : open.length ? `${open[0].name}, ${open[0].status === 'jalan' ? tr`berjalan` : tr`${open[0].joined}/${open[0].size} pemain`}` : tr`Buat turnamen sendiri`}</small></span>{open.length > 0 && <i className="ping">{open.length}</i>}
        </a>
        <a className="mission" href="#teman">
          <Icon n="users" /><Big n="banda-wn" /><span><b>{tr`Teman`}</b><small>{!online ? tr`Butuh koneksi internet` : here.length ? tr`${here.length} online` : friends?.friends.length ? tr`Belum ada yang online` : tr`Tambah teman`}</small></span>{here.length > 0 && <i className="ping on">{here.length}</i>}
        </a>
        {wide && here.length > 0 && <ul className="people hud">{here.slice(0, 3).map((f) => <Person key={f.id} c={f} status={f.status} />)}</ul>}
      </aside>

      {misi && <Missions onClose={() => setMisi(false)} />}
      {talk && <p className="says" key={line}>{line}</p>}

      <section className="launch" aria-label={tr`Main`}>
        {seeks.slice(0, wide ? 3 : 1).map((s) => <button key={s.id} type="button" className="hud seek" onClick={() => search(s.mode, s.mode === 'ranked' ? 0 : s.minutes)}><i /><span><b>{s.mode === 'ranked' ? tr`Ada yang mencari lawan ranked` : tr`${s.name} mencari lawan`}</b><small>{s.mode === 'ranked' ? tr`${s.minutes} menit, memperebutkan CP` : tr`Classic ${s.minutes ? tr`${s.minutes} menit` : tr`waktu bebas`}, level ${s.level}`}</small></span><em>{tr`Lawan`}</em></button>)}
        {room && <button type="button" className="hud resume" onClick={onRoom}><Icon n="users" />{tr`Kembali ke room ${room}`}</button>}
        {saved && <button type="button" className="hud resume" onClick={onResume}><Icon n="undo" />{tr`Lanjutkan pertandingan`}</button>}
        <div className="altar" role="group" aria-label={tr`Pilih mode`}>
          <button type="button" className="niche" aria-pressed={mode === 'classic'} onClick={() => pick('classic')}><Big n="jati-wn" /><span><b>{tr`Classic`}</b><small>{tr`Dapat XP`}</small></span></button>
          <button type="button" className="niche" aria-pressed={mode === 'ranked'} onClick={() => pick('ranked')}><Big n="majapahit-wk" /><span><b>{tr`Ranked`}</b><small>{tr`Rebut CP`}</small></span></button>
          <button type="button" className="go" onClick={() => onPlay(mode)}><b>{tr`Mulai`}</b><small>{mode === 'ranked' ? tr`Ranked, ${RANKED_MINUTES} menit` : 'Classic'}</small></button>
        </div>
      </section>
    </div>
  )
}
