import { useEffect, useState } from 'react'
import { BOT_LEVELS } from '../shared/engine'
import { cleanName, type Color, type Mode } from '../shared/progress'
import { CLASSIC_MINUTES, RANKED_MINUTES } from '../shared/protocol'
import { native, serverUrl } from './env'
import { LocalGame, OnlineGame, savedGame, type LocalSetup } from './Game'
import { Jaka } from './Jaka'
import { cancelLobby, connect, disconnect, send, useLobby } from './net'
import { Collection, Home, Leaderboard, Offline, ProfilePage } from './pages'
import { Scene } from './Scene'
import { play } from './sound'
import { finishGoogle, getState, loginGoogle, loginGuest, toast, useStore } from './store'
import { GoogleG, Icon, Modal, Segments } from './ui'

const TABS = [['main', 'Main', 'home'], ['koleksi', 'Koleksi', 'board'], ['peringkat', 'Peringkat', 'cup'], ['profil', 'Profil', 'user']] as const
type Tab = (typeof TABS)[number][0]
const tabNow = (): Tab => TABS.find((t) => t[0] === location.hash.slice(1))?.[0] ?? 'main'
const MINUTES: [number, string][] = CLASSIC_MINUTES.map((m) => [m, `${m} menit`])

function Login() {
  const { google, net } = useStore()
  const [name, setName] = useState(''), [busy, setBusy] = useState(false)
  const ok = cleanName(name)
  return (
    <main className="login">
      <Scene mood="senang" />
      <div className="login-box">
        <h1 className="logo">ChessOne</h1>
        <p>Main catur bareng Jaka, di mana saja, dengan atau tanpa internet.</p>
        {google ? <button type="button" className="btn white wide" onClick={() => void loginGoogle()}><GoogleG />Masuk dengan Google</button>
          : <p className="fine">{!serverUrl ? 'Versi ini berjalan offline. Masuk sebagai tamu untuk mulai main.' : net === 'connecting' ? 'Menghubungi server untuk login Google…' : net === 'offline' ? 'Kamu sedang offline. Login Google tersedia saat tersambung.' : 'Login Google belum dinyalakan di server ini.'}</p>}
        <form onSubmit={(e) => { e.preventDefault(); if (ok) { setBusy(true); void loginGuest(ok) } }}>
          <label htmlFor="guest">Atau masuk sebagai tamu</label>
          <div className="join"><input id="guest" placeholder="Nama panggilanmu" value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /><button type="submit" className="btn gold" disabled={!ok || busy}>Mulai</button></div>
        </form>
      </div>
    </main>
  )
}

function ClassicSheet({ onClose, onLocal }: { onClose: () => void; onLocal: (s: LocalSetup) => void }) {
  const { net } = useStore()
  const [way, setWay] = useState<'bot' | 'duo' | 'online' | 'friend'>('bot')
  const [level, setLevel] = useState(2), [color, setColor] = useState<Color | 'acak'>('acak'), [minutes, setMinutes] = useState<number>(10), [code, setCode] = useState('')
  const lvl = BOT_LEVELS[level - 1]
  const ways = [['bot', 'user', 'Lawan Jaka', 'Offline'], ['duo', 'shake', 'Dua pemain', 'Satu perangkat'], ['online', 'globe', 'Cari lawan', 'Online'], ['friend', 'chat', 'Main bareng teman', 'Pakai kode']] as const
  return (
    <Modal title="Classic" onClose={onClose}>
      <div className="ways">{ways.map(([id, icon, name, sub]) => <button key={id} type="button" aria-pressed={way === id} onClick={() => setWay(id)}><Icon n={icon} /><b>{name}</b><small>{sub}</small></button>)}</div>
      {way === 'bot' && <>
        <div className="foe"><Jaka mood={level > 3 ? 'pikir' : 'senang'} /><div><b>{lvl.name}</b><p>{lvl.blurb}</p><small>Menang memberi {20 + 15 * level} XP</small></div></div>
        <label htmlFor="level">Kekuatan lawan</label>
        <input id="level" type="range" min={1} max={5} value={level} aria-valuetext={lvl.name} onChange={(e) => setLevel(Number(e.target.value))} />
        <Segments label="Warna bidakmu" value={color} options={[['w', 'Putih'], ['acak', 'Acak'], ['b', 'Hitam']]} onChange={setColor} />
        <button type="button" className="btn gold wide" onClick={() => onLocal({ kind: 'bot', level, color: color === 'acak' ? (Math.random() < 0.5 ? 'w' : 'b') : color })}>Mulai</button>
      </>}
      {way === 'duo' && <><p>Bergantian di layar yang sama, tanpa internet. Mode ini tidak menambah XP.</p><button type="button" className="btn gold wide" onClick={() => onLocal({ kind: 'duo', level: 1, color: 'w' })}>Mulai</button></>}
      {(way === 'online' || way === 'friend') && (net !== 'online' ? <Offline what="Main online" /> : <>
        <Segments label="Waktu tiap pemain" value={minutes} options={MINUTES} onChange={setMinutes} />
        {way === 'online' ? <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'queue', mode: 'classic', minutes }); onClose() }}>Cari lawan</button> : <>
          <button type="button" className="btn gold wide" onClick={() => { connect(); send({ t: 'room', minutes }); onClose() }}>Buat kode baru</button>
          <form onSubmit={(e) => { e.preventDefault(); connect(); send({ t: 'join', code }) }}>
            <label htmlFor="code">Punya kode dari teman?</label>
            <div className="join"><input id="code" className="code" placeholder="ABCDE" maxLength={5} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={code.trim().length !== 5}>Gabung</button></div>
          </form></>}
      </>)}
    </Modal>
  )
}

function RankedSheet({ onClose }: { onClose: () => void }) {
  const { net, profile } = useStore()
  return (
    <Modal title="Ranked" onClose={onClose}>
      <div className="foe red"><Jaka mood="pikir" /><div><b>{profile!.cp} Chess Point</b><p>Menang menambah CP, kalah menguranginya. Mengalahkan lawan yang lebih kuat memberi lebih banyak.</p></div></div>
      <ul className="facts"><li><Icon n="bolt" />{RANKED_MINUTES} menit untuk tiap pemain</li><li><Icon n="star" />Menang 100 XP, seri 50, kalah 30</li><li><Icon n="board" />Papan baru terbuka di tiap tingkat dan tidak akan hilang</li></ul>
      {net !== 'online' ? <Offline what="Ranked" /> : <button type="button" className="btn red wide" onClick={() => { connect(); send({ t: 'queue', mode: 'ranked' }); onClose() }}>Cari lawan</button>}
    </Modal>
  )
}

function Waiting() {
  const { queue, room, online, link } = useLobby()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  if (room) return (
    <Modal title="Ajak temanmu" onClose={cancelLobby} className="small wait">
      <Jaka mood="senang" /><p>Minta temanmu memilih Classic, Main bareng teman, lalu memasukkan kode ini.</p><output>{room.code}</output>
      <button type="button" className="btn gold wide" onClick={() => navigator.clipboard.writeText(room.code).then(() => toast('Kode disalin'), () => toast('Tidak bisa menyalin. Salin kodenya manual.'))}><Icon n="copy" />Salin kode</button>
    </Modal>
  )
  if (!queue) return null
  const s = Math.max(0, Math.floor((now - queue.since) / 1000))
  return (
    <Modal title="Mencari lawan" onClose={cancelLobby} className="small wait">
      <Jaka mood="pikir" /><p>{link === 'on' ? `Sudah ${s} detik. ${online > 1 ? `${online} pemain sedang online.` : 'Belum ada pemain lain yang online.'}` : 'Menyambungkan…'}</p>
      {queue.mode === 'ranked' && now >= queue.botAt && <><p>Tidak mau menunggu? Lawan bot dengan setengah Chess Point.</p><button type="button" className="btn red wide" onClick={() => send({ t: 'botfill' })}>Lawan bot sekarang</button></>}
      <button type="button" className="btn plain wide" onClick={cancelLobby}>Batal</button>
    </Modal>
  )
}

export function App() {
  const { profile, token, net, toast: note } = useStore()
  const lobby = useLobby()
  const [tab, setTab] = useState<Tab>(tabNow)
  const [sheet, setSheet] = useState<Mode | null>(null)
  const [local, setLocal] = useState<{ setup: LocalSetup; resume: ReturnType<typeof savedGame>; key: number } | null>(null)

  useEffect(() => {
    const on = () => {
      const m = /^#login=([\w-]+)$/.exec(location.hash)
      if (m) { history.replaceState(null, '', '#main'); void finishGoogle(m[1]) }
      setTab(tabNow())
      scrollTo(0, 0)
    }
    on()
    addEventListener('hashchange', on)
    if (native) void import('@capacitor/app').then(({ App: Native }) => {
      void Native.addListener('appUrlOpen', ({ url }) => {
        const code = /^chessone:\/\/auth\/?\?code=([\w-]+)$/.exec(url)?.[1]
        if (code) { void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {}); void finishGoogle(code) }
      })
    })
    const tap = (e: MouseEvent) => { if ((e.target as Element).closest?.('.btn, nav a, .mode, .segments button')) play('tap') }
    addEventListener('click', tap)
    return () => { removeEventListener('hashchange', on); removeEventListener('click', tap) }
  }, [])
  // Koneksi tanding hanya dibuka saat masuk; server akan mengirim ulang pertandingan yang belum selesai.
  useEffect(() => { if (token && net === 'online') connect(); if (!token) disconnect() }, [token, net])
  useEffect(() => { if (lobby.game) { setSheet(null); setLocal(null) } }, [lobby.game?.id])

  const startLocal = (setup: LocalSetup, resume: ReturnType<typeof savedGame> = null) => { setSheet(null); scrollTo(0, 0); setLocal({ setup, resume, key: Date.now() }) }
  let view
  if (!profile) view = <Login />
  else if (lobby.game) view = <OnlineGame key={lobby.game.id} onExit={() => scrollTo(0, 0)} onRequeue={() => setSheet(lobby.game!.mode)} />
  else if (local) view = <LocalGame key={local.key} setup={local.setup} resume={local.resume} onExit={() => { setLocal(null); scrollTo(0, 0) }} onAgain={() => startLocal({ ...local.setup, color: local.setup.color === 'w' && local.setup.kind === 'bot' ? 'b' : 'w' })} />
  else view = (
    <>
      <nav className="tabs">
        <a href="#main" className="logo">ChessOne</a>
        {TABS.map(([id, name, icon]) => <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}><Icon n={icon} /><span>{name}</span></a>)}
        <span className={`net ${net}`}>{net === 'online' ? 'Online' : net === 'connecting' ? 'Menyambung…' : 'Offline'}</span>
      </nav>
      <main>
        {tab === 'main' && <Home onClassic={() => setSheet('classic')} onRanked={() => setSheet('ranked')} onResume={() => { const g = savedGame(); if (g) startLocal(g.setup, g) }} />}
        {tab === 'koleksi' && <Collection />}
        {tab === 'peringkat' && <Leaderboard onRanked={() => setSheet('ranked')} />}
        {tab === 'profil' && <ProfilePage />}
      </main>
    </>
  )
  return (
    <>
      {view}
      {profile && !lobby.game && !local && sheet === 'classic' && <ClassicSheet onClose={() => setSheet(null)} onLocal={(s) => startLocal(s)} />}
      {profile && !lobby.game && !local && sheet === 'ranked' && <RankedSheet onClose={() => setSheet(null)} />}
      {getState().token && !lobby.game && <Waiting />}
      {note && <div className="toast" role="status" popover="manual" ref={(e) => { if (e && !e.matches(':popover-open')) e.showPopover() }}>{note}</div>}
    </>
  )
}
