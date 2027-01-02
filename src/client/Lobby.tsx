import { tr } from './lang'
import { useEffect, useState } from 'react'
import { nextLesson } from '../shared/lessons'
import { dayNumber, games, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type Mode } from '../shared/progress'
import { gradeOf, honorOf } from '../shared/collection'
import { KEEPS } from '../shared/economy'
import { dailyPuzzle } from '../shared/puzzles'
import { tapped, useStage, useWide } from './Arena'
import { Person } from './Community'
import { savedGame } from './Game'
import { useFriends } from './social'
import { search, useLobby } from './net'
import { artUrl } from './art'
import { Purse } from './Goods'
import { SelinganDoors } from './Selingan'
import type { Kind } from '../shared/selingan'
import { Missions, useRipe } from './Missions'
import { usePassRipe } from './Pass'
import { InboxButton } from './Pesan'
import { SettingsButton } from './Settings'
import { SeasonChip } from './Season'
import { again } from './voice'
import { setOf, useStore } from './store'
import { Bar, Big, Icon, Medal, Nama, Rank } from './ui'

const KEY = 'chessone.mode'
/** Lobi: Jaka di panggung, kartu pemain, misi, dan tombol Mulai. */
export function Lobby({ onPlay, onResume, onSelingan, room, onRoom }: { /** Membuka Ludo atau Ular Tangga. */ onSelingan: (k: Kind) => void; /** Kode room yang masih terbuka. */ room?: string; onRoom: () => void; onPlay: (m: Mode) => void; onResume: () => void }) {
  const { profile } = useStore(), friends = useFriends(), wide = useWide(), { seeks } = useLobby()
  const p = profile!, lv = levelProgress(p.xp), next = TIERS.find((t) => t.cp > p.cpPeak)
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(KEY) === 'ranked' ? 'ranked' : 'classic'))
  const [saved] = useState(savedGame), [today] = useState(dayNumber)
  const daily = dailyPuzzle(today), solved = (p.puzzle?.last ?? 0) >= today, streak = puzzleStreak(p, today)
  const here = friends?.friends.filter((f) => f.status !== 'offline') ?? []
  // Jaka mengajak bicara sesuai keadaan pemain. Ketuk dia untuk kalimat berikutnya.
  const pupil = !!nextLesson(p), newbie = pupil && !p.kelas && games(p) === 0
  const lines = [
    newbie && tr`Baru kenal catur? Ayo belajar bersamaku.`,
    saved && tr`Pertandingan kita kemarin belum selesai.`,
    !solved && tr`Ada teka-teki mat dalam ${daily.mate}. Berani coba?`,
    here.length > 0 && tr`${here[0].name} sedang online. Tantang saja.`,
    mode === 'ranked' ? tr`Ranked? Aku suka nyalimu.` : tr`Papan sudah siap. Kamu jalan dulu?`,
    next && tr`${next.cp - p.cp} CP lagi, papan ${next.skin.name} jadi milikmu.`,
    !p.mascot && tr`Mau ditemani Rara? Pilih maskotmu di Lemari.`,
    pupil && !!p.kelas && tr`Pelajaran berikutnya sudah siap. Mau lanjut?`,
    streak > 1 && tr`${streak} hari beruntun. Jangan sampai putus.`,
  ].filter((x) => !!x) as string[]
  const [turn, setTurn] = useState(0), [talk, setTalk] = useState(false), line = lines[turn % lines.length]
  useEffect(() => {
    if (talk) { const t = setTimeout(() => { setTalk(false); setTurn((n) => n + 1) }, 6000); return () => clearTimeout(t) }
    const t = setTimeout(() => setTalk(true), turn ? 9000 : 2600); return () => clearTimeout(t)
  }, [talk, turn])
  useEffect(() => { tapped.run = () => { again(); setTurn((n) => n + (talk ? 1 : 0)); setTalk(true) }; return () => { tapped.run = null } }, [talk])
  const grade = gradeOf(p)
  const gifts = useRipe() + usePassRipe(), [misi, setMisi] = useState(false)
  const tier = tierIndex(p.cp), above = TIERS[tier + 1]
  useStage({ shot: 'lobi', heat: mode === 'ranked' ? 1.7 : 1, say: talk ? line : undefined, board: p.board, pieces: setOf(p), scene: p.scene || 'senja', ...(wide ? { far: 1.05, y: .05 } : { far: innerHeight < 700 ? 1.85 : 1.6, y: -.03 }) })
  const pick = (m: Mode) => { if (m !== mode) { setTurn(lines.findIndex((l) => l === tr`Ranked? Aku suka nyalimu.` || l === tr`Papan sudah siap. Kamu jalan dulu?`)); setTalk(true) } setMode(m); localStorage.setItem(KEY, m) }
  return (
    <div className="lobby">
      <a className="banner" href="#profil">
        <Medal cp={p.cp} frame={p.frame} /><Rank tier={tier} live />
        <span className="banner-name"><b><Nama h={honorOf(p)}>{p.name}</Nama></b>{p.title && <small>{titleName(p.title)}</small>}</span>
        <span className="who-level"><i>{tr`Level ${lv.level}`}</i><Bar v={lv.ratio} /></span>
        <span className="banner-cp"><b>{p.cp}</b><small>{TIERS[tier].name}</small></span>
        <small className="tier-line">{above ? tr`${above.cp - p.cp} CP lagi ke ${above.name}` : tr`Tingkat tertinggi`}</small>
        <span className="path" aria-hidden>{TIERS.map((t, i) => <i key={t.name} className={i < tier ? 'past' : i === tier ? 'now' : ''}><Rank tier={i} /></i>)}</span>
        {grade > 0 && <span className="segel"><img src={artUrl(`koleksi-${grade}`)} alt={tr`Tingkat koleksi ${KEEPS[grade - 1].name}`} draggable={false} /></span>}
      </a>

      <div className="sisi">
        <div className="perkakas"><Purse /><div className="tools">
          <button type="button" className="round" aria-label={gifts ? tr`Misi harian, ${gifts} hadiah siap diambil` : tr`Misi harian`} title={tr`Misi harian`} onClick={() => setMisi(true)}><Icon n="tasks" />{gifts > 0 && <i className="ping">{gifts}</i>}</button>
          {!wide && <a className="round" href="#tekateki" aria-label={tr`Teka-teki harian`} title={tr`Teka-teki harian`}><Icon n="puzzle" />{!solved && <i className="ping">1</i>}</a>}
          <InboxButton />
          <SettingsButton />
        </div></div>
        {wide && here.length > 0 && <ul className="people hud">{here.slice(0, 3).map((f) => <Person key={f.id} c={f} status={f.status} />)}</ul>}
      </div>

      {misi && <Missions onClose={() => setMisi(false)} />}
      {talk && (line === tr`Baru kenal catur? Ayo belajar bersamaku.` || line === tr`Pelajaran berikutnya sudah siap. Mau lanjut?` ? <a className="says" key={line} href="#belajar">{line}<b>{tr`Mulai belajar`}<Icon n="right" /></b></a> : <p className="says" key={line}>{line}</p>)}

      <section className="launch" aria-label={tr`Main`}>
        {seeks.slice(0, wide ? 3 : 1).map((s) => <button key={s.id} type="button" className="hud seek" onClick={() => search(s.mode, s.mode === 'ranked' ? 0 : s.minutes)}><i /><span><b>{s.mode === 'ranked' ? tr`Ada yang mencari lawan ranked` : tr`${s.name} mencari lawan`}</b><small>{s.mode === 'ranked' ? tr`${s.minutes} menit, memperebutkan CP` : tr`Classic ${s.minutes ? tr`${s.minutes} menit` : tr`waktu bebas`}, level ${s.level}`}</small></span><em>{tr`Lawan`}</em></button>)}
        {room && <button type="button" className="hud resume" onClick={onRoom}><Icon n="users" />{tr`Kembali ke room ${room}`}</button>}
        {saved && <button type="button" className="hud resume" onClick={onResume}><Icon n="undo" />{tr`Lanjutkan pertandingan`}</button>}
        <SeasonChip />
        <div className="sarang">
          <div role="group" aria-label={tr`Pilih mode`}>
            <button type="button" className="seg seg-2" aria-pressed={mode === 'classic'} onClick={() => pick('classic')}><Big n="jati-wn" /><b>{tr`Classic`}</b></button>
            <button type="button" className="seg seg-3" aria-pressed={mode === 'ranked'} onClick={() => pick('ranked')}><Big n="majapahit-wk" /><b>{tr`Ranked`}</b></button>
            <button type="button" className="seg seg-0" onClick={() => onPlay(mode)}><Icon n="crown" /><b>{tr`Mulai`}</b></button>
          </div>
          <SelinganDoors onOpen={onSelingan} />
        </div>
      </section>
    </div>
  )
}
