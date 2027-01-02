import { locale, tr } from './lang'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { collectible, countOf, drawable, eventsNow, NO_PITY, ODDS, SPIN_COST, SURE_EPIC, SURE_LEGEND, type ItemKey, type RouletteView, type SpinResult } from '../shared/economy'
import { RARITIES } from '../shared/progress'
import { artUrl } from './art'
import { GearArt, KINDS, Price, Showcase, WearButton } from './Goods'
import { calm } from './Jaka'
import { Offline } from './pages'
import { emblem } from './pusaka'
import { trade, useWallet } from './purse'
import { play } from './sound'
import { attempt } from './social'
import { api, useStore } from './store'
import { Bar, Icon, Modal } from './ui'

const STEP = 30, TURN_MS = 5600
const at = (deg: number, r: number) => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r].map((v) => v.toFixed(2)).join(' ')
const wedge = (i: number) => `M0 0L${at(i * STEP - STEP / 2, 100)}A100 100 0 0 1 ${at(i * STEP + STEP / 2, 100)}Z`

/** Roda kecil untuk pintu masuk di Lobi. */
export const MiniWheel = () => (
  <svg viewBox="-50 -50 100 100" aria-hidden><circle r="47" fill="#14120e" stroke="url(#mw)" strokeWidth="5" /><defs><linearGradient id="mw" x2="0" y2="1"><stop stopColor="#fdeabf" /><stop offset="1" stopColor="#a87223" /></linearGradient></defs>
    {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 0L${at(i * STEP - 15, 43)}A43 43 0 0 1 ${at(i * STEP + 15, 43)}Z`} fill={['#6b4d1c', '#1a1b1f', '#3c2c5c', '#1a1b1f'][i % 4]} stroke="#c99a4b" strokeWidth=".8" />)}
    <circle r="13" fill="url(#mw)" stroke="#5d4217" /><path d="M0-36-6-50H6Z" fill="#fdeabf" stroke="#5d4217" />
  </svg>
)

/** Roda dua belas barang. Hasilnya sudah ditentukan server; roda hanya berputar menuju barang itu. */
function Wheel({ pool, angle, turning }: { pool: ItemKey[]; angle: number; turning: boolean }) {
  return (
    <div className={`roda ${turning ? 'turning' : ''}`}>
      <div className="roda-rim" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
      <div className="roda-disc" style={{ transform: `rotate(${angle}deg)`, transitionDuration: turning ? `${TURN_MS}ms` : '0s' }}>
        <svg viewBox="-100 -100 200 200" aria-hidden>
          <defs>{[0, 1, 2, 3].map((r) => <radialGradient key={r} id={`rw${r}`} cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset=".2" stopColor="#0d0e10" /><stop offset="1" stopColor={['#24262b', '#1d2c3a', '#30234a', '#57401a'][r]} /></radialGradient>)}</defs>
          {pool.map((k, i) => <path key={k} d={wedge(i)} fill={`url(#rw${collectible(k)!.rare})`} stroke="#c99a4b" strokeWidth=".55" />)}
          {pool.map((k, i) => <path key={k} className={`tepi r${collectible(k)!.rare}`} d={`M${at(i * STEP - STEP / 2 + 1.2, 97)}A97 97 0 0 1 ${at(i * STEP + STEP / 2 - 1.2, 97)}`} fill="none" strokeWidth="2.4" />)}
        </svg>
        {pool.map((k, i) => { const c = collectible(k)!; return <span key={k} className="hadiah" style={{ transform: `rotate(${i * STEP}deg)` }}><span className={`art of-${c.slot}`}><GearArt slot={c.slot} id={c.id} /></span></span> })}
      </div>
      <div className="roda-hub" aria-hidden><img src={artUrl('koin')} alt="" /></div>
      <svg className="roda-jarum" viewBox="0 0 40 52" aria-hidden><path d="M20 51 5 17a16.500 16.500 0 1 1 30 0Z" fill="url(#jr)" stroke="#5d4217" strokeWidth="1.500" /><circle cx="20" cy="15" r="5.500" fill="#14120e" stroke="#fbe6b4" /><defs><linearGradient id="jr" x2="0" y2="1"><stop stopColor="#fdeabf" /><stop offset="1" stopColor="#b57d2a" /></linearGradient></defs></svg>
    </div>
  )
}

/** Bundel yang terakhir dilihat, diingat selama aplikasi terbuka. */
let chosen = eventsNow()[0]?.id ?? ''
const legends = (pool: ItemKey[]) => pool.filter((k) => collectible(k)!.rare === 3)

export function RoulettePage({ nav }: { nav: ReactNode }) {
  const { net, profile } = useStore(), w = useWallet(), bundles = eventsNow()
  const [id, setId] = useState(chosen), [views, setViews] = useState<Record<string, RouletteView>>({}), [seen, setSeen] = useState<ItemKey | null>(null), [angle, setAngle] = useState(0), [turning, setTurning] = useState(false), [busy, setBusy] = useState(false)
  const [won, setWon] = useState<ItemKey[] | null>(null), [grand, setGrand] = useState<{ keys: ItemKey[]; full: boolean } | null>(null), [odds, setOdds] = useState(false), [poor, setPoor] = useState(false)
  const land = useRef<(() => void) | null>(null), timers = useRef<number[]>([])
  const load = (b = id) => attempt(() => api<RouletteView>('GET', `/api/roulette?event=${b}`)).then((v) => { if (v?.event) setViews((all) => ({ ...all, [v.event!]: v })) })
  useEffect(() => { chosen = id; if (net === 'online') void load() }, [net, id])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const ev = bundles.find((e) => e.id === id) ?? bundles[0], view = ev && views[ev.id], pity = view?.pity ?? NO_PITY, coin = w?.coin ?? 0

  const go = async (n: 1 | 10) => {
    if (busy || !ev) return
    if (coin < SPIN_COST[n]) return setPoor(true)
    setBusy(true); setWon(null)
    const d = await trade<SpinResult>('roulette/spin', { n, event: ev.id })
    if (!d) return setBusy(false)
    // Untuk sepuluh putaran, roda berhenti di barang yang paling langka.
    const best = [...d.won].sort((a, b) => collectible(b)!.rare - collectible(a)!.rare)[0], i = ev.pool.indexOf(best), slow = !calm()
    const to = angle + 360 * 7 + ((-i * STEP - angle) % 360 - 360) % 360 + (Math.random() - .5) * 18
    const done = () => { timers.current.forEach(clearTimeout); timers.current = []; land.current = null; setTurning(false); setAngle(to); setBusy(false); setWon(d.won)
      const top = [...new Set(d.won.filter((k) => collectible(k)!.rare === 3))]
      if (top.length) setGrand({ keys: top, full: legends(ev.pool).every((k) => countOf(d.profile, k) > 0) && top.some((k) => countOf(d.profile, k) === d.won.filter((x) => x === k).length) })
      play(collectible(best)!.rare >= 2 ? 'win' : 'promote'); void load() }
    land.current = done
    if (!slow) return done()
    setTurning(true); setAngle(to)
    // Detak jarum melambat bersama roda.
    for (let k = 0; k < 34; k++) timers.current.push(window.setTimeout(() => play('tap'), TURN_MS * (1 - (1 - k / 34) ** .36) * .97))
    timers.current.push(window.setTimeout(done, TURN_MS + 250))
  }
  const pick = (b: string) => { if (busy || b === id) return; play('tap'); setId(b); setAngle(0) }
  return (
    <section className="roulette" style={{ '--langit': `url("${artUrl(`bundel-${ev?.id ?? 'gerhana'}`)}")` } as CSSProperties}>
      {nav}
      {net !== 'online' ? <Offline what="Magic Roulette" /> : !ev ? <p className="empty">{tr`Belum ada event. Tunggu event berikutnya.`}</p> : <><div className="bundel" role="group" aria-label={tr`Pilih bundel`}>{bundles.map((b) => {
        const l = legends(b.pool), n = profile ? l.filter((k) => countOf(profile, k) > 0).length : 0
        return <button key={b.id} type="button" aria-pressed={b === ev} disabled={busy && b !== ev} onClick={(e) => { pick(b.id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' }) }}><img src={artUrl(`bundel-${b.id}`)} alt="" draggable={false} /><span><b>{b.name}</b><small>{n === l.length ? tr`Lengkap` : tr`${n} dari ${l.length} Legendaris`}</small></span></button>
      })}</div><div className="roulette-in">
        <div className="roulette-stage" onClick={() => land.current?.()}><Wheel pool={ev.pool} angle={angle} turning={turning} /></div>
        <div className="roulette-side">
          <div className="roulette-title"><small>Magic Roulette</small><h1>{ev.name}</h1><p>{ev.blurb}</p>
            {ev.end && <p className="sampai">{tr`Sampai ${new Date(ev.end).toLocaleDateString(locale, { day: 'numeric', month: 'long' })}`}</p>}</div>
          <ul className="utama">{legends(ev.pool).map((k) => { const c = collectible(k)!; return <li key={k} className="r3"><button type="button" onClick={() => setSeen(k)}><span className={`art of-${c.slot}`}><GearArt slot={c.slot} id={c.id} /></span><span><em>{KINDS[c.slot]}</em><b>{c.name}</b></span>{profile && countOf(profile, k) > 0 && <span className="flag"><Icon n="check" /><span className="sr">{tr`Sudah jadi milikmu`}</span></span>}</button></li> })}</ul>
          <div className="jamin">
            <div><span>{tr`Epik atau lebih`}</span><b>{tr`paling lambat ${SURE_EPIC - pity.epic} putaran lagi`}</b><Bar v={pity.epic / (SURE_EPIC - 1)} /></div>
            <div><span>{RARITIES[3]}</span><b>{tr`paling lambat ${SURE_LEGEND - pity.legend} putaran lagi`}</b><Bar v={pity.legend / (SURE_LEGEND - 1)} /></div>
          </div>
          <div className="putar">
            <button type="button" className="btn plain" disabled={busy} onClick={() => void go(1)}><b>{tr`Putar 1×`}</b><Price kind="koin" n={SPIN_COST[1]} /></button>
            <button type="button" className="btn gold" disabled={busy} onClick={() => void go(10)}><b>{tr`Putar 10×`}</b><Price kind="koin" n={SPIN_COST[10]} /></button>
          </div>
          <button type="button" className="peluang" onClick={() => setOdds(true)}>{tr`Lihat peluang dan riwayat`}<Icon n="right" /></button>
        </div>
      </div></>}

      {grand && <Reveal event={ev!.id} {...grand} onDone={() => setGrand(null)} />}
      {won && !grand && <Prize won={won} onClose={() => setWon(null)} onAgain={() => void go(won.length === 10 ? 10 : 1)} />}
      {seen && (() => { const c = collectible(seen)!; return <Modal title={tr`Legendaris bundel ini`} onClose={() => setSeen(null)} className="beli r3"><Showcase c={c} /><div className="beli-text"><em>{RARITIES[3]}, {KINDS[c.slot]}</em><b>{c.name}</b><p>{c.blurb}</p>{c.slot === 'fx' && <p className="fine">{tr`Lawan ikut melihatnya, dan skakmat ditutup dengan pertunjukan satu papan.`}</p>}</div><button type="button" className="btn plain wide" onClick={() => setSeen(null)}>{tr`Tutup`}</button></Modal> })()}
      {poor && <Modal title={tr`Coin One belum cukup`} onClose={() => setPoor(false)} className="small"><p>{tr`Magic Roulette hanya memakai Coin One, yang didapat dari top up di Shop.`}</p><a className="btn gold wide" href="#shop">{tr`Ke Shop`}</a></Modal>}
      {odds && ev && <Modal title={tr`Peluang`} onClose={() => setOdds(false)}>
        {[3, 2, 1, 0].map((r) => { const list = ev.pool.filter((k) => collectible(k)!.rare === r), can = drawable(ev, r, (k) => !!profile && countOf(profile, k) > 0); return <div key={r} className={`odds r${r}`}><header><b>{RARITIES[r]}</b><strong>{ODDS[r]}%</strong></header><ul>{list.map((k) => <li key={k}><span>{collectible(k)!.name}</span><em>{(can.includes(k) ? ODDS[r] / can.length : 0).toLocaleString(locale, { maximumFractionDigits: 2 })}%</em></li>)}</ul></div> })}
        <p className="fine">{tr`Peluang ini berlaku untuk tiap putaran. Epik atau lebih dijamin paling lambat di putaran ke-${SURE_EPIC}, dan Legendaris di putaran ke-${SURE_LEGEND}, dihitung sejak terakhir kali kamu mendapatkannya. Jaminan tiap bundel dihitung sendiri-sendiri. Legendaris yang belum kamu punya keluar lebih dulu, jadi tiga Legendaris pertama dari satu bundel selalu berbeda. Item lain bisa muncul lagi dan boleh dijual di Market.`}</p>
        {view && view.history.length > 0 && <><h3>{tr`${Math.min(50, view.history.length)} hasil terakhirmu`}</h3><ul className="jejak">{view.history.map((h, i) => <li key={i} className={`r${collectible(h.item)?.rare ?? 0}`}>{collectible(h.item)?.name}</li>)}</ul></>}
      </Modal>}
    </section>
  )
}

/** Adegan satu layar penuh untuk tiap Legendaris, sebelum daftar hasilnya. */
function Reveal({ event, keys, full, onDone }: { event: string; keys: ItemKey[]; full: boolean; onDone: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [i, setI] = useState(0), c = collectible(keys[i])!, last = i === keys.length - 1
  useEffect(() => { box.current?.showModal() }, [])
  useEffect(() => { const t = setTimeout(() => play('win'), calm() ? 0 : 1100); return () => clearTimeout(t) }, [i])
  return (
    <dialog ref={box} className="agung" aria-label={c.name} style={{ '--langit': `url("${artUrl(`bundel-${event}`)}")` } as CSSProperties} onCancel={(e) => { e.preventDefault(); onDone() }}>
      <div className="agung-in" key={i}>
        <i className="agung-sinar" aria-hidden /><img className="agung-lambang" src={emblem(event)} alt="" />
        <Showcase c={c} />
        <div className="agung-text"><em>{RARITIES[3]}, {KINDS[c.slot]}</em><h2>{c.name}</h2><p>{c.blurb}</p>{full && last && <strong>{tr`Bundel lengkap. Ketiga Legendarisnya sudah milikmu.`}</strong>}</div>
        <button type="button" className="btn gold" autoFocus onClick={() => (last ? onDone() : setI(i + 1))}>{tr`Lanjut`}</button>
      </div>
    </dialog>
  )
}

function Prize({ won, onClose, onAgain }: { won: ItemKey[]; onClose: () => void; onAgain: () => void }) {
  const one = won.length === 1, c = collectible(won[0])!, top = Math.max(...won.map((k) => collectible(k)!.rare))
  return (
    <Modal title={one ? tr`Kamu mendapat` : tr`Sepuluh hasilmu`} onClose={onClose} className={`beli done r${top} ${one ? '' : 'ten'}`}>
      {one ? <><Showcase c={c} /><div className="beli-text"><em>{RARITIES[c.rare]}, {KINDS[c.slot]}</em><b>{c.name}</b><p>{c.blurb}</p></div></>
        : <ul className="sepuluh">{won.map((k, i) => { const g = collectible(k)!; return <li key={i} className={`r${g.rare}`} style={{ '--i': i } as CSSProperties}><span className={`art of-${g.slot}`}><GearArt slot={g.slot} id={g.id} /></span><small>{g.name}</small></li> })}</ul>}
      <p className="fine">{tr`Sudah masuk ke Lemari.`}</p>
      <div className="row"><button type="button" className="btn plain" onClick={onAgain}>{tr`Putar lagi`}<Price kind="koin" n={SPIN_COST[one ? 1 : 10]} /></button>{one ? <WearButton c={c} onDone={onClose} /> : <a className="btn gold" href="#lemari">{tr`Buka Lemari`}</a>}</div>
    </Modal>
  )
}
