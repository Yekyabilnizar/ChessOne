import { tr } from './lang'
import { Fragment, lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BOT_LEVELS } from '../shared/engine'
import { CHAPTERS, chapterDone } from '../shared/lessons'
import { cleanName, CP_RULES, dayNumber, games, levelOf, mascotOf, TIERS, tierIndex, type Color, type Mode } from '../shared/progress'
import { CLASSIC_MINUTES, RANKED_MINUTES } from '../shared/protocol'
import { artUrl } from './art'
import { native, serverUrl } from './env'
import { setPlaying } from './fresh'
import { LocalGame, OnlineGame, RoomPage, savedGame, type LocalSetup } from './Game'
import { Arena, useStage, useWide } from './Arena'
import { Jaka } from './Jaka'
import { answer, cancelLobby, connect, disconnect, search, send, setQuiet, useLobby } from './net'
import { EmailLogin } from './Email'
import { Erased, eraseMarked, ErasePage, LegalLink, markErase } from './Erase'
import { holdInvite, InviteNote, useInviteLink } from './Ajak'
import { Community, PARTS, PlayerLayer, type Part } from './Community'
import { Lobby } from './Lobby'
import { LocalSelingan, OnlineSelingan, SelinganSheet, TableWait, type SelinganSetup } from './Selingan'
import type { Kind, Match } from '../shared/selingan'
import { Offline, ProfilePage } from './pages'
import { PuzzlePage } from './Puzzle'
import { LearnPage } from './Learn'
import { Replay } from './Replay'
import { useCups, useFriendSync, useFriends } from './social'
import { initMusic, playScene, syncMusic } from './music'
import { play } from './sound'
import { LangPicker } from './Settings'
import { UpdateNote } from './Update'
import { listenNotif, refreshNotif } from './kabar'
import { hush } from './voice'
import { finishGoogle, getState, loginGoogle, loginGuest, toast, useStore } from './store'
import { Big, GoogleG, Icon, LogoMark, Modal, Rank, Segments } from './ui'
import { Wardrobe } from './Wardrobe'
import { CollectionPage } from './Collection'
import { PassPage } from './Pass'
import { SeasonChip, SeasonEnd, SeasonPage, useSeasonSync } from './Season'
import { gradeOf, ripeGrades } from '../shared/collection'
import { KEEPS } from '../shared/economy'
import { unread, useInbox, useInboxSync } from './inbox'
import { useWalletSync } from './purse'
import { unreadUpdate, useUpdate } from './versi'
import { ShopTab, STALLS, type Stall } from './Shop'

/** Dimuat terpisah, karena hanya dibuka pengelola. */
const AdminPage = lazy(() => import('./Admin').then((m) => ({ default: m.AdminPage })))

const TABS = [['main', tr`Lobi`, 'crown'], ['tekateki', tr`Teka-teki`, 'puzzle'], ['komunitas', tr`Komunitas`, 'users'], ['shop', 'Shop', 'shop'], ['lemari', tr`Lemari`, 'hanger'], ['profil', tr`Profil`, 'user']] as const
type Tab = (typeof TABS)[number][0]
interface Route { tab: Tab; /** Halaman hapus akun, di luar semua tab. */ erase: boolean; /** Halaman Koleksi, bagian dari Lemari. */ album: boolean; /** Kelas catur, bagian dari Teka-teki: kosong untuk daftarnya, atau id satu pelajaran. */ learn: string | null; /** Halaman musim Ranked, bagian dari Lobi. */ season: boolean; /** Halaman Tiket Musim, dibuka dari Misi harian, Shop, dan halaman musim. */ pass: boolean; part: Part; stall: Stall; open: string | null; replay: string | null; /** Halaman admin: bagian yang dibuka, misalnya `pemain.ID`. */ admin: string | null }
/** Alamat seperti #lemari, #teman, #turnamen=KODE, #belajar=garpu, dan #putar=ID.PEMAIN. */
const routeNow = (): Route => {
  const [key, value] = location.hash.slice(1).split('='), part = PARTS.find((p) => p === key), stall = STALLS.find((s) => s === key)
  return { erase: key === 'hapus-akun', admin: key === 'admin' ? value ?? '' : null, album: key === 'koleksi', season: key === 'musim', pass: key === 'tiket', learn: key === 'belajar' ? value ?? '' : null, tab: key === 'belajar' ? 'tekateki' : part ? 'komunitas' : stall ? 'shop' : key === 'koleksi' ? 'lemari' : key === 'admin' ? 'profil' : TABS.find((t) => t[0] === key)?.[0] ?? 'main', part: part ?? 'turnamen', stall: stall ?? 'shop', open: (part === 'turnamen' || part === 'pesan') && value ? value : null, replay: key === 'putar' && value ? value : null }
}
const SEEK_MINUTES: [number, string][] = [[0, tr`Bebas`], ...CLASSIC_MINUTES.map((m): [number, string] => [m, tr`${m} menit`])]
const MINUTES: [number, string][] = CLASSIC_MINUTES.map((m) => [m, tr`${m} menit`])

function Login({ erase }: { /** Datang untuk menghapus akun, jadi harus masuk ke akun itu dulu. */ erase: boolean }) {
  const { google, email, net } = useStore()
  const [name, setName] = useState(''), [busy, setBusy] = useState(false), [step, setStep] = useState('email')
  const ok = cleanName(name), wide = useWide()
  useStage({ shot: 'lobi', board: 'jati', pieces: 'jati', scene: 'senja', mood: 'halo', ...(wide ? { x: .17, y: 0, far: 1.05 } : { far: 1.7, y: -.19 }) })
  return (
    <main className="login">
      <div className="login-box">
        <h1 className="logo"><LogoMark /><span>{tr`ChessOne`}</span></h1>
        <p>{tr`Catur klasik dan ranked, online maupun offline.`}</p>
        {erase ? <p className="note">{tr`Masuk dulu ke akun yang mau kamu hapus.`}</p> : <InviteNote />}
        {email && <EmailLogin onStep={setStep} />}
        {step === 'email' && google && <button type="button" className="btn white wide" onClick={() => { markErase(erase); void loginGoogle() }}><GoogleG />{tr`Masuk dengan Google`}</button>}
        {!google && !email && <p className="fine">{!serverUrl ? tr`Versi ini berjalan offline. Masuk sebagai tamu untuk mulai main.` : net === 'connecting' ? tr`Menghubungi server untuk login email…` : net === 'offline' ? tr`Kamu sedang offline. Login email tersedia saat tersambung.` : tr`Login email belum dinyalakan di server ini.`}</p>}
        {step === 'email' && !erase && <form className="asguest" onSubmit={(e) => { e.preventDefault(); if (ok) { setBusy(true); void loginGuest(ok) } }}>
          <label htmlFor="guest">{tr`Atau main sebagai tamu`}</label>
          <div className="join"><input id="guest" placeholder={tr`Nama panggilanmu`} value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /><button type="submit" className={`btn ${email ? 'plain' : 'gold'}`} disabled={!ok || busy}>{tr`Mulai`}</button></div>
        </form>}
        {serverUrl && <p className="fine legal-note">{tr`Dengan masuk atau bermain, kamu menyetujui`} <LegalLink to="syarat" /> {tr`dan`} <LegalLink to="privasi" />{tr`. Pemain di bawah 18 tahun perlu izin orang tua.`}</p>}
        <LangPicker />
      </div>
    </main>
  )
}

/** Menerima kode yang ditempel dengan spasi, atau seluruh tautan undangan. */
const tidy = (v: string) => (/gabung[=/](\w{5})/i.exec(v)?.[1] ?? v.replace(/[^a-z0-9]/gi, '').slice(0, 5)).toUpperCase()
const INVITED = 'chessone.undangan', SEATED = 'chessone.meja'
/** Kekuatan lawan digambarkan dengan bidak, dari pion sampai raja. */
const STRENGTH = ['jati-wp', 'jati-wn', 'parang-wb', 'bromo-wq', 'majapahit-wk']
function ClassicSheet({ onClose, onLocal }: { onClose: () => void; onLocal: (s: LocalSetup) => void }) {
  const { net, profile } = useStore()
  const [way, setWay] = useState<'bot' | 'duo' | 'online' | 'friend'>(net === 'online' ? 'online' : 'bot')
  const [level, setLevel] = useState(2), [color, setColor] = useState<Color | 'acak'>('acak'), [minutes, setMinutes] = useState<number>(10), [seek, setSeek] = useState<number>(0), [code, setCode] = useState('')
  const lvl = BOT_LEVELS[level - 1]
  const ways = [['online', 'majapahit-wn', tr`Cari lawan`], ['friend', 'candi-wr', tr`Undang teman`], ['bot', 'jati-bk', tr`Lawan komputer`], ['duo', 'pandan-wp', tr`Dua pemain`]] as const
  return (
    <Modal title="Classic" onClose={onClose}>
      {games(profile!) < 3 && !chapterDone(profile!, CHAPTERS[0]) && <a className="ke-kelas" href="#belajar" onClick={onClose}><Icon n="bulb" />{tr`Belum bisa catur? Belajar dulu, gratis.`}<Icon n="right" /></a>}
      <div className="ways">{ways.map(([id, piece, name]) => <button key={id} type="button" aria-pressed={way === id} onClick={() => setWay(id)}><Big n={piece} /><b>{name}</b></button>)}</div>
      {way === 'bot' && <>
        <div className="foe"><Jaka mood={level > 3 ? 'pikir' : 'santai'} /><div><b>{lvl.name}</b><p>{lvl.blurb}</p><small>{tr`Tingkat ${level} dari 5. Menang memberi ${20 + 15 * level} XP.`}</small></div></div>
        <div className="levels" role="group" aria-label={tr`Kekuatan lawan`}>{BOT_LEVELS.map((l, i) => <button key={l.name} type="button" aria-pressed={level === i + 1} onClick={() => setLevel(i + 1)}><Big n={STRENGTH[i]} />{l.name}</button>)}</div>
        <Segments label={tr`Warna bidakmu`} value={color} options={[['w', tr`Putih`], ['acak', tr`Acak`], ['b', tr`Hitam`]]} onChange={setColor} />
        <button type="button" className="btn gold wide" onClick={() => onLocal({ kind: 'bot', level, color: color === 'acak' ? (Math.random() < 0.5 ? 'w' : 'b') : color })}>{tr`Mulai`}</button>
      </>}
      {way === 'duo' && <><p>{tr`Bergantian di layar yang sama, tanpa internet. Mode ini tidak menambah XP.`}</p><button type="button" className="btn gold wide" onClick={() => onLocal({ kind: 'duo', level: 1, color: 'w' })}>{tr`Mulai`}</button></>}
      {(way === 'online' || way === 'friend') && (net !== 'online' ? <Offline what={tr`Main online`} /> : <>
        {way === 'online' ? <>
          <Segments label={tr`Waktu tiap pemain`} value={seek} options={SEEK_MINUTES} onChange={setSeek} />
          <button type="button" className="btn gold wide" onClick={() => { search('classic', seek); onClose() }}>{tr`Cari lawan`}</button>
        </> : <>
          <Segments label={tr`Waktu tiap pemain`} value={minutes} options={MINUTES} onChange={setMinutes} />
          <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'room', minutes }); onClose() }}>{tr`Buat kode baru`}</button>
          <form onSubmit={(e) => { e.preventDefault(); connect(); send({ t: 'join', code }) }}>
            <label htmlFor="code">{tr`Punya kode dari teman?`}</label>
            <div className="join"><input id="code" className="code" placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(tidy(e.target.value))} /><button type="submit" className="btn plain" disabled={code.trim().length !== 5}>{tr`Gabung`}</button></div>
          </form></>}
      </>)}
    </Modal>
  )
}

function RankedSheet({ onClose }: { onClose: () => void }) {
  const { net, profile } = useStore(), tier = tierIndex(profile!.cp)
  return (
    <Modal title="Ranked" onClose={onClose}>
      <div className="stake"><Rank tier={tier} live /><div><small>{tr`Chess Point yang dipertaruhkan`}</small><b>{profile!.cp}</b><p>{tr`Angka di bawah untuk lawan setara. Mengalahkan lawan yang lebih kuat memberi lebih banyak.`}</p></div></div>
      <SeasonChip onClick={onClose} />
      <dl className="taruhan" aria-label={tr`CP melawan lawan setara`}>{([[tr`Menang`, CP_RULES[tier][0]], [tr`Seri`, CP_RULES[tier][1]], [tr`Kalah`, CP_RULES[tier][2]]] as const).map(([k, v]) => <div key={k} className={v > 0 ? 'naik' : v < 0 ? 'turun' : ''}><dt>{k}</dt><dd>{v > 0 ? '+' : v < 0 ? '−' : ''}{Math.abs(v)}</dd></div>)}</dl>
      <ul className="facts"><li><Icon n="chart" />{tier < 5 ? tr`Sampai tingkat Benteng, CP naik cepat dan kalah hanya memotong sedikit` : tr`Mulai Menteri, menang memberi lebih sedikit CP dan kalah memotong lebih banyak`}</li><li><Icon n="bolt" />{tr`${RANKED_MINUTES} menit untuk tiap pemain`}</li><li><Icon n="star" />{tr`Menang 100 XP, seri 50, kalah 30`}</li><li><Icon n="board" />{tr`Papan baru terbuka di tiap tingkat dan tidak akan hilang`}</li></ul>
      {net !== 'online' ? <Offline what="Ranked" /> : <button type="button" className="btn red wide" onClick={() => { search('ranked'); onClose() }}>{tr`Cari lawan`}</button>}
    </Modal>
  )
}

const ROLL = ['besar-jati-wp', 'besar-banda-wn', 'besar-parang-wb', 'besar-candi-wr', 'besar-bromo-wq', 'besar-bima-wk']
/** Layar cari lawan: pemain di kiri, calon lawan yang masih berganti-ganti di kanan. */
function Waiting() {
  const { queue, dare, online, link } = useLobby(), { profile } = useStore()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  if (dare) return (
    <Modal title={tr`Menunggu ${dare.name}`} onClose={cancelLobby} className="small wait">
      <Jaka mood="pikir" /><p>{dare.away ? tr`${dare.name} sedang tidak membuka ChessOne, jadi notifikasi dikirim ke perangkatnya. Papannya terbuka begitu tantanganmu diterima.` : tr`Tantangan classic ${dare.minutes} menit sudah dikirim. Papannya terbuka begitu diterima.`}</p>
      <button type="button" className="btn plain wide" onClick={cancelLobby}>{tr`Batalkan`}</button>
    </Modal>
  )
  if (!queue) return null
  const s = Math.max(0, Math.floor((now - queue.since) / 1000)), ranked = queue.mode === 'ranked', me = profile!, tier = tierIndex(me.cp)
  return (
    <Modal title={tr`Mencari lawan`} onClose={cancelLobby} className={`cari ${ranked ? 'ranked' : ''}`}>
      <div className="cari-bg" aria-hidden><i className="lantai" />{Array.from({ length: 16 }, (_, i) => <i key={i} className="bara" style={{ '--i': i, '--j': (i * 7) % 16 } as CSSProperties} />)}</div>
      <div className="cari-arena">
        <div className="cari-me">{ranked ? <Rank tier={tier} live /> : <Big n="jati-wn" />}<b>{me.name}</b><small>{ranked ? `${TIERS[tier].name}, ${me.cp} CP` : tr`Level ${levelOf(me.xp)}`}</small></div>
        <div className="cari-mid"><i className="gelang" /><i className="gelang" /><i className="gelang" /><i className="radar" /><strong>{tr`VS`}</strong><time role="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</time></div>
        <div className="cari-foe" aria-hidden><span className="reel">{(ranked ? TIERS.map((_, i) => `pangkat-${i}`) : ROLL).map((n, i, all) => <img key={n} src={artUrl(n)} alt="" style={{ animationDelay: `${i * .7 - all.length * .7}s`, animationDuration: `${all.length * .7}s`, animationName: `putar-${all.length}` }} />)}</span><b>? ? ?</b><small>{tr`Calon lawanmu`}</small></div>
      </div>
      <div className="cari-foot"><h3>{ranked ? tr`Ranked, ${RANKED_MINUTES} menit` : tr`Classic`}</h3>
      <p>{link === 'on' ? (online > 1 ? tr`${online - 1} pemain lain sedang online dan melihat bahwa kamu mencari lawan.` : tr`Belum ada pemain lain yang online. Kamu langsung dipasangkan begitu ada yang mencari.`) : tr`Menyambungkan…`}</p>
      {queue.mode === 'ranked' && now >= queue.botAt && <><p>{tr`Tidak mau menunggu? Lawan bot dengan setengah Chess Point.`}</p><button type="button" className="btn red wide" onClick={() => send({ t: 'botfill' })}>{tr`Lawan bot sekarang`}</button></>}
      <button type="button" className="btn plain wide" onClick={cancelLobby}>{tr`Batal`}</button></div>
    </Modal>
  )
}

function Invite() {
  const { invite } = useLobby()
  if (!invite) return null
  return (
    <Modal title={tr`${invite.seat.name} menantangmu`} onClose={() => answer(false)} className="small wait">
      <Jaka mood="halo" /><p>{tr`Classic ${invite.minutes} menit. Level ${invite.seat.level}, ${invite.seat.cp} Chess Point.`}</p>
      <div className="row"><button type="button" className="btn plain" onClick={() => answer(false)}>{tr`Tolak`}</button><button type="button" className="btn gold" onClick={() => answer(true)}>{tr`Terima`}</button></div>
    </Modal>
  )
}

export function App() {
  const { profile, token, net, music, sound, voice, toast: note } = useStore()
  const lobby = useLobby()
  const [route, setRoute] = useState(routeNow), { tab } = route
  const friends = useFriends(), cups = useCups(), fresh = unread(useInbox()) + unreadUpdate(useUpdate()), incoming = friends?.incoming.length ?? 0
  // Kabar di menu utama: permintaan teman dan turnamen terbuka, teka-teki hari ini, dan hadiah koleksi.
  const openCups = cups?.filter((c) => c.status !== 'selesai').length ?? 0, online = friends?.friends.filter((f) => f.status !== 'offline').length ?? 0
  const pings: Record<string, [number, string]> = {
    komunitas: incoming + openCups + fresh ? [incoming + openCups + fresh, [fresh && tr`${fresh} pesan belum dibaca`, incoming && tr`${incoming} permintaan teman`, openCups && tr`${openCups} turnamen terbuka`].filter(Boolean).join(', ')] : [0, ''],
    tekateki: [profile && (profile.puzzle?.last ?? 0) < dayNumber() ? 1 : 0, tr`Teka-teki harian`],
    lemari: [profile && net === 'online' ? ripeGrades(profile).length : 0, tr`Hadiah koleksi siap diambil`],
  }
  useFriendSync(); useWalletSync(); useInboxSync(); useSeasonSync(); useInviteLink()
  const [sheet, setSheet] = useState<Mode | null>(null)
  const [invited, setInvited] = useState(() => sessionStorage.getItem(INVITED))
  const [fun, setFun] = useState<Kind | null>(null), [seated, setSeated] = useState(() => sessionStorage.getItem(SEATED))
  const [side, setSide] = useState<{ setup: SelinganSetup; resume?: Match } | null>(null), table = !!lobby.table?.match
  const [local, setLocal] = useState<{ setup: LocalSetup; resume: ReturnType<typeof savedGame>; key: number } | null>(null)

  useEffect(() => {
    const on = () => {
      const m = /^#login=([\w-]+)$/.exec(location.hash)
      if (m) { history.replaceState(null, '', eraseMarked() ? '#hapus-akun' : '#main'); markErase(false); void finishGoogle(m[1]) }
      // Tautan undangan: kodenya disimpan dulu, karena pemain baru harus masuk sebelum bisa bergabung.
      const j = /^#gabung=(\w{5})$/.exec(location.hash)
      if (j) { history.replaceState(null, '', '#main'); sessionStorage.setItem(INVITED, j[1].toUpperCase()); setInvited(j[1].toUpperCase()) }
      const a = /^#ajak=(\w{6})$/.exec(location.hash)
      if (a) { history.replaceState(null, '', '#main'); holdInvite(a[1].toUpperCase()) }
      const k = /^#meja=(\w{5})$/.exec(location.hash)
      if (k) { history.replaceState(null, '', '#main'); sessionStorage.setItem(SEATED, k[1].toUpperCase()); setSeated(k[1].toUpperCase()) }
      setRoute(routeNow())
      scrollTo(0, 0)
    }
    on()
    addEventListener('hashchange', on)
    listenNotif()
    if (native) void import('@capacitor/app').then(({ App: Native }) => {
      void Native.addListener('appUrlOpen', ({ url }) => {
        const code = /^chessone:\/\/auth\/?\?code=([\w-]+)$/.exec(url)?.[1]
        if (url.startsWith('chessone://auth?bayar')) { void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {}); location.hash = 'shop' }
        if (code) { void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {}); void finishGoogle(code) }
      })
    })
    const tap = (e: MouseEvent) => { if ((e.target as Element).closest?.('.btn, nav a, a.tile, .segments button, .seg, .tools .round, .ways button, .levels button, .slot, .item, .good, .pack, .tingkat, .kartu, .petak, .tiket-pita, .sl-doors button, .gerai a, .pelajaran a')) play('tap') }
    addEventListener('click', tap)
    const quiet = initMusic()
    return () => { quiet(); removeEventListener('hashchange', on); removeEventListener('click', tap) }
  }, [])
  // Koneksi tanding hanya dibuka saat masuk; server akan mengirim ulang pertandingan yang belum selesai.
  useEffect(() => { if (token && net === 'online') connect(); if (!token) disconnect() }, [token, net])
  useEffect(refreshNotif, [token, net])
  useEffect(() => { if (!invited || !token || net !== 'online') return; sessionStorage.removeItem(INVITED); setInvited(null); connect(); send({ t: 'join', code: invited }) }, [invited, token, net])
  // Kodenya baru dilupakan setelah beberapa detik, jadi halaman yang termuat ulang di tengah jalan tetap bergabung.
  useEffect(() => { if (!seated || !token || net !== 'online') return; setSeated(null); connect(); send({ t: 'sit', code: seated }); setTimeout(() => sessionStorage.removeItem(SEATED), 4000) }, [seated, token, net])
  // Maskot dan jasnya mengikuti pilihan di Lemari.
  useEffect(() => { void import('./jaka/stage').then((x) => x.choose(mascotOf(profile).id)) }, [profile?.mascot])
  useEffect(() => { const id = profile?.suit; void import('./jaka/stage').then((x) => x.wear(id)) }, [profile?.suit])
  useEffect(() => { if (lobby.game || table) { setSheet(null); setFun(null); setLocal(null); setSide(null) } }, [lobby.game?.id, table])

  // Keluar dari room tidak menutupnya: kodenya tetap berlaku dan bisa dibuka lagi dari lobi.
  const [left, setLeft] = useState<string | null>(null)
  const inRoom = !!lobby.wait || (!!lobby.room && left !== lobby.room.code)
  useEffect(() => { if (inRoom) { setSheet(null); scrollTo(0, 0) } }, [inRoom])
  useEffect(() => setPlaying(!!lobby.game || !!local || !!side || !!lobby.table || !!lobby.wait), [!!lobby.game, !!local, !!side, !!lobby.table, !!lobby.wait]) // room milik sendiri aman dimuat ulang, server menyimpannya

  const fighting = !!lobby.game || !!local || !!side || table
  useEffect(() => setQuiet(!!local || !!side), [!!local, !!side])
  useEffect(() => playScene(fighting ? 'tanding' : 'lobi'), [fighting])
  useEffect(syncMusic, [music])
  useEffect(() => { if (!sound || !voice) hush() }, [sound, voice])

  // Kabar naik tingkat koleksi. Di Magic Roulette ditunda sampai rodanya berhenti, supaya hasilnya tidak bocor.
  const grade = profile ? gradeOf(profile) : 0, before = useRef({ id: '', grade: 0 })
  useEffect(() => {
    const b = before.current, id = profile?.id ?? ''
    before.current = { id, grade }
    if (!id || b.id !== id || grade <= b.grade) return
    setTimeout(() => toast(tr`Tingkat koleksimu naik: ${KEEPS[grade - 1].name}. Ambil hadiahnya di Koleksi.`), location.hash === '#roulette' ? 7500 : 1200)
  }, [profile?.id, grade])

  const startLocal = (setup: LocalSetup, resume: ReturnType<typeof savedGame> = null) => { setSheet(null); scrollTo(0, 0); setLocal({ setup, resume, key: Date.now() }) }
  const [erased, setErased] = useState(false)
  let view
  if (route.replay && !lobby.game) view = <Replay id={route.replay} onExit={() => { location.hash = 'main' }} />
  else if (erased) view = <Erased onClose={() => { setErased(false); location.hash = 'main' }} />
  else if (!profile) view = <Login erase={route.erase} />
  else if (lobby.game) view = <OnlineGame key={lobby.game.id} onExit={() => scrollTo(0, 0)} onRequeue={() => setSheet(lobby.game!.mode)} />
  else if (table) view = <OnlineSelingan />
  else if (side) view = <LocalSelingan setup={side.setup} resume={side.resume} onExit={() => { setSide(null); scrollTo(0, 0) }} />
  else if (local) view = <LocalGame key={local.key} setup={local.setup} resume={local.resume} onExit={() => { setLocal(null); scrollTo(0, 0) }} onAgain={() => startLocal({ ...local.setup, color: local.setup.color === 'w' && local.setup.kind === 'bot' ? 'b' : 'w' })} />
  else if (route.admin !== null) view = <Suspense fallback={null}><AdminPage at={route.admin} /></Suspense>
  else if (route.erase) view = <ErasePage onDone={() => { setErased(true); scrollTo(0, 0) }} />
  else if (inRoom) view = <RoomPage onLeave={() => { if (lobby.room) { setLeft(lobby.room.code); toast(tr`Room tetap terbuka. Kodenya masih berlaku.`) } else cancelLobby() }} />
  else view = (
    <>
      <nav className="tabs">
        {[TABS.slice(0, 3), TABS.slice(3)].map((half, side) => <Fragment key={side}>
          {side === 1 && <a href="#main" className="logo"><LogoMark /><span>{tr`ChessOne`}</span></a>}
          <div className="tabs-half">
        {half.map(([id, name, icon]) => <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}><Icon n={icon} /><span>{name}</span>{pings[id]?.[0] > 0 ? <i className="ping" aria-label={pings[id][1]}>{pings[id][0]}</i> : id === 'komunitas' && online > 0 && <i className="ping on" aria-label={tr`${online} online`}>{online}</i>}</a>)}
            {side === 1 && <>
        <span className={`net ${net}`} title={net === 'online' ? 'Online' : undefined}>{net === 'online' ? <span className="sr">Online</span> : net === 'connecting' ? tr`Menyambung…` : 'Offline'}</span></>}
          </div>
        </Fragment>)}
      </nav>
      <main>
        {route.pass && <PassPage />}
        {route.season && <SeasonPage onRanked={() => setSheet('ranked')} />}
        {tab === 'main' && !route.season && !route.pass && <Lobby onSelingan={setFun} room={lobby.room?.code} onRoom={() => setLeft(null)} onPlay={setSheet} onResume={() => { const g = savedGame(); if (g) startLocal(g.setup, g) }} />}
        {tab === 'tekateki' && (route.learn === null ? <PuzzlePage /> : <LearnPage id={route.learn} />)}
        {tab === 'komunitas' && <Community part={route.part} open={route.open} onRanked={() => setSheet('ranked')} />}
        {tab === 'shop' && <ShopTab stall={route.stall} />}
        {tab === 'lemari' && (route.album ? <CollectionPage /> : <Wardrobe />)}
        {tab === 'profil' && <ProfilePage />}
      </main>
    </>
  )
  // Panggung tetap terpasang di antara lobi, garasi, dan profil; halaman lain dan pertandingan tidak memakainya.
  const staged = !erased && !((route.erase || route.admin !== null) && profile) && !(route.replay && !lobby.game) && !(profile && (fighting || inRoom)) && (!profile || (tab === 'main' && !route.season && !route.pass) || (tab === 'lemari' && !route.album) || tab === 'profil')
  return (
    <>
      {staged && <Arena />}
      {view}
      {profile && !lobby.game && !local && sheet === 'classic' && <ClassicSheet onClose={() => setSheet(null)} onLocal={(s) => startLocal(s)} />}
      {profile && !lobby.game && !local && sheet === 'ranked' && <RankedSheet onClose={() => setSheet(null)} />}
      {profile && !fighting && fun && <SelinganSheet kind={fun} onClose={() => setFun(null)} onLocal={(setup, resume) => { setFun(null); scrollTo(0, 0); setSide({ setup, resume }) }} />}
      {profile && tab === 'main' && !route.erase && !fighting && !inRoom && !route.replay && !sheet && !fun && !lobby.queue && !lobby.invite && !lobby.dare && <SeasonEnd />}
      {!route.erase && !fighting && !inRoom && !route.replay && !sheet && !fun && !lobby.queue && !lobby.invite && !lobby.dare && (!profile || tab === 'main') && <UpdateNote />}
      {getState().token && !lobby.game && !table && <><Waiting /><TableWait /><Invite /></>}
      {profile && !lobby.game && !table && <PlayerLayer />}
      {note && <div className="toast" role="status" popover="manual" ref={(e) => { if (e && !e.matches(':popover-open')) e.showPopover() }}>{note}</div>}
    </>
  )
}
