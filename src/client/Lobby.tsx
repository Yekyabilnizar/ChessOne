import { tr } from './lang'
import { useEffect, useState } from 'react'
import { nextLesson } from '../shared/lessons'
import { dayNumber, games, levelProgress, puzzleStreak, TIERS, tierIndex, titleName, type Mode } from '../shared/progress'
import { gradeOf, honorOf, ripeGrades } from '../shared/collection'
import { KEEPS } from '../shared/economy'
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
import { SelinganDoors } from './Selingan'
import type { Kind } from '../shared/selingan'
import { MiniWheel } from './Roulette'
import { Missions, useRipe } from './Missions'
import { usePassRipe } from './Pass'
import { useWallet } from './purse'
import { InboxButton } from './Pesan'
import { MusicButton } from './MusicButton'
import { SettingsButton } from './Settings'
import { SeasonChip } from './Season'
import { again } from './voice'
import { setOf, useStore } from './store'
import { Bar, Big, Icon, Medal, Nama, Rank } from './ui'

const KEY = 'chessone.mode'
/** Nama menu: lengkap dengan keterangan di laptop, pendek di HP. */
const Label = ({ long, short = long, note }: { long: string; short?: string; note: string }) => <span className="teks"><b className="panjang">{long}</b><b className="pendek">{short}</b><small>{note}</small></span>
/** Panel lobi yang diciutkan pemain, diingat di perangkat ini. 'hp' adalah bar gabungan di HP. */
type Panel = 'kegiatan' | 'toko' | 'hp'
const FOLD = 'chessone.lipat'
const readFold = (): Panel[] => { try { const v = JSON.parse(localStorage.getItem(FOLD) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
/** Kepala panel: judul, jumlah kabar saat diciutkan, dan panah. */
const Fold = ({ name, shut, pings = 0, live = 0, onClick }: { name: string; shut: boolean; pings?: number; live?: number; onClick: () => void }) => <button type="button" className="gagang" aria-expanded={!shut} title={shut ? tr`Buka ${name}` : tr`Ciutkan ${name}`} onClick={onClick}><b>{name}</b>{shut && live > 0 && <i className="ping on">{live}</i>}{shut && pings > 0 && <i className="ping">{pings}</i>}<Icon n="left" /></button>
/** Lobi: Jaka di panggung, kartu pemain, misi, dan tombol Mulai. */
export function Lobby({ onPlay, onResume, onSelingan, room, onRoom }: { /** Membuka Ludo atau Ular Tangga. */ onSelingan: (k: Kind) => void; /** Kode room yang masih terbuka. */ room?: string; onRoom: () => void; onPlay: (m: Mode) => void; onResume: () => void }) {
  const { profile, net } = useStore(), friends = useFriends(), cups = useCups(), wide = useWide(), { seeks } = useLobby()
  const p = profile!, lv = levelProgress(p.xp), next = TIERS.find((t) => t.cp > p.cpPeak)
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(KEY) === 'ranked' ? 'ranked' : 'classic'))
  const [saved] = useState(savedGame), [today] = useState(dayNumber)
  const daily = dailyPuzzle(today), solved = (p.puzzle?.last ?? 0) >= today, streak = puzzleStreak(p, today)
  const here = friends?.friends.filter((f) => f.status !== 'offline') ?? [], open = cups?.filter((c) => c.status !== 'selesai') ?? [], online = net === 'online'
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
  const ripe = ripeGrades(p).length, grade = gradeOf(p)
  const gifts = useRipe() + usePassRipe(), wallet = useWallet(), [misi, setMisi] = useState(false)
  const [folds, setFolds] = useState(readFold), shut = (k: Panel) => folds.includes(k)
  const fold = (k: Panel) => { const v = shut(k) ? folds.filter((x) => x !== k) : [...folds, k]; setFolds(v); try { localStorage.setItem(FOLD, JSON.stringify(v)) } catch { /* penyimpanan diblokir */ } }
  const news = gifts + (solved ? 0 : 1) + open.length, goods = online ? ripe : 0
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
        <div className="perkakas"><Purse /><div className="tools"><InboxButton /><MusicButton /><SettingsButton /></div></div>
        <nav className={`menu-lobi${!wide && shut('hp') ? ' ciut' : ''}`} aria-label={tr`Menu lobi`}>
          <div className="lipat">
          {wide && <Fold name={tr`Kegiatan`} shut={shut('kegiatan')} pings={news} live={here.length} onClick={() => fold('kegiatan')} />}
          {!shut(wide ? 'kegiatan' : 'hp') && <div className="daftar">
            <button type="button" onClick={() => setMisi(true)}>
              <span className="gbr"><img src={artUrl('token')} alt="" /></span><Label long={tr`Misi harian`} short={tr`Misi`} note={!online ? tr`Butuh koneksi internet` : gifts ? tr`${gifts} hadiah siap diambil` : wallet ? tr`${wallet.missions.filter((m) => m.taken).length} dari ${wallet.missions.length} selesai` : tr`Dapat Token One`} />{gifts > 0 && <i className="ping">{gifts}</i>}
            </button>
            <a href="#tekateki">
              <span className="gbr"><Still fen={daily.fen} skin={p.board} pieces={setOf(p)} flip={daily.you === 'b'} /></span><Label long={tr`Teka-teki harian`} short={tr`Teka-teki`} note={`${solved ? tr`Terjawab` : tr`Mat dalam ${daily.mate}`}${streak > 0 ? tr`, ${streak} hari beruntun` : ''}`} />{!solved && <i className="ping">1</i>}
            </a>
            <a href="#turnamen">
              <span className="gbr"><Big n="parang-bk" /></span><Label long={tr`Turnamen`} note={!online ? tr`Butuh koneksi internet` : open.length ? `${open[0].name}, ${open[0].status === 'jalan' ? tr`berjalan` : tr`${open[0].joined}/${open[0].size} pemain`}` : tr`Buat turnamen sendiri`} />{open.length > 0 && <i className="ping">{open.length}</i>}
            </a>
            <a href="#teman">
              <span className="gbr"><Big n="banda-wn" /></span><Label long={tr`Teman`} note={!online ? tr`Butuh koneksi internet` : here.length ? tr`${here.length} online` : friends?.friends.length ? tr`Belum ada yang online` : tr`Ajak, dapat Token One`} />{here.length > 0 && <i className="ping on">{here.length}</i>}
            </a>
          </div>}
          </div>
          <div className="lipat">
          {wide && <Fold name={tr`Toko dan koleksi`} shut={shut('toko')} pings={goods} onClick={() => fold('toko')} />}
          {!shut(wide ? 'toko' : 'hp') && <div className="rak-toko">
            <a href="#shop" className="di-tab"><span className="gbr"><img src={artUrl('koin-2')} alt="" /></span><b>Shop</b></a>
            <a href="#roulette"><span className="gbr"><MiniWheel /></span><b>Roulette</b></a>
            <a href="#market"><span className="gbr"><img src={artUrl('token-2')} alt="" /></span><b>Market</b></a>
            <a href="#koleksi"><span className="gbr"><img src={artUrl(`koleksi-${grade || 1}-kecil`)} alt="" /></span><b>{tr`Koleksi`}</b>{online && ripe > 0 && <i className="ping">{ripe}</i>}</a>
          </div>}
          </div>
          {!wide && <Fold name={tr`Menu`} shut={shut('hp')} pings={news + goods} live={here.length} onClick={() => fold('hp')} />}
        </nav>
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
            <button type="button" className="seg seg-2" aria-pressed={mode === 'classic'} onClick={() => pick('classic')}><Big n="jati-wn" /><b>{tr`Classic`}</b><small>{tr`Dapat XP`}</small></button>
            <button type="button" className="seg seg-3" aria-pressed={mode === 'ranked'} onClick={() => pick('ranked')}><Big n="majapahit-wk" /><b>{tr`Ranked`}</b><small>{tr`Rebut CP`}</small></button>
            <button type="button" className="seg seg-0" onClick={() => onPlay(mode)}><Icon n="crown" /><b>{tr`Mulai`}</b><small>{mode === 'ranked' ? tr`Ranked, ${RANKED_MINUTES} menit` : 'Classic'}</small></button>
          </div>
          <SelinganDoors onOpen={onSelingan} />
        </div>
      </section>
    </div>
  )
}
