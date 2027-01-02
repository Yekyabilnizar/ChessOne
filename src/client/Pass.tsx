import { locale, tr } from './lang'
import { useEffect, useState, type CSSProperties } from 'react'
import { MISSIONS, type Deal, type Gift } from '../shared/economy'
import { GAME_POINTS, giftKey, LEVEL_POINTS, MISSION_POINTS, passLevel, passOf, passToken, ripeSlips, slip, STAGE, type Pass, type PassState, type Prize, type Track } from '../shared/pass'
import { owns, RARITIES, type Gear } from '../shared/progress'
import { seasonOf, themeOf } from '../shared/season'
import { artUrl } from './art'
import { FxDemo } from './FxDemo'
import { After, GearArt, KINDS, num, Price, Purse } from './Goods'
import { Offline } from './pages'
import { loadWallet, trade, useWallet } from './purse'
import { play } from './sound'
import { update, useStore } from './store'
import { Bar, Icon, Modal } from './ui'

const KIND: Partial<Record<Gear, string>> = { ...KINDS, title: tr`Gelar` }
const TRACKS: Track[] = ['gratis', 'emas']
const trackName = (t: Track) => (t === 'emas' ? tr`Jalur emas` : tr`Jalur gratis`)
const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' })
const daysLeft = (end: number) => Math.max(0, Math.floor((end - Date.now()) / 86400e3))
type Claimed = Deal & { got: Prize[] }

const GiftArt = ({ g, big }: { g: Gift; big?: boolean }) => (g.slot === 'title' ? <span className="gelar">{g.name}</span> : g.slot === 'fx' && big ? <FxDemo id={g.id} /> : <GearArt slot={g.slot} id={g.id} />)
const PrizeArt = ({ p }: { p: Prize }) => { const g = p.gifts?.[0]; return g ? <span className={`art of-${g.slot}`}><GiftArt g={g} /></span> : <span className="art of-token"><img src={artUrl('token-2')} alt="" loading="lazy" draggable={false} /></span> }
const prizeName = (p: Prize) => p.gifts?.[0].name ?? tr`${num(p.token!)} Token One`

/** Barang paling menonjol di satu babak: bukan gelar bila ada pilihan lain, lalu yang paling langka. */
const starOf = (pass: Pass, from: number, to: number) => pass.levels.slice(from, to).flatMap((l) => TRACKS.flatMap((t) => l[t]?.gifts ?? [])).sort((a, b) => Number(a.slot === 'title') - Number(b.slot === 'title') || b.rare - a.rare)[0]

/** Halaman Tiket Musim: kemajuan, semua hadiah di kedua jalur, dan cara mendapat poin. */
export function PassPage() {
  const { net } = useStore(), w = useWallet()
  useEffect(() => { if (net === 'online') void loadWallet() }, [net])
  const pass = w && passOf(w.pass.season)
  if (net !== 'online' || !w) return <div className="page tiket"><h1>{tr`Tiket Musim`}</h1>{net !== 'online' ? <Offline what={tr`Tiket Musim`} /> : <p className="empty">{tr`Memuat…`}</p>}</div>
  return (
    <div className="page tiket">
      {pass ? <Road pass={pass} s={w.pass} /> : <header className="hero"><div><h1>{tr`Tiket Musim`}</h1><p>{tr`Tiket untuk Musim ${w.pass.season} sedang disiapkan. Ranked dan misi harian tetap berjalan seperti biasa.`}</p></div></header>}
    </div>
  )
}

function Road({ pass, s }: { pass: Pass; s: PassState }) {
  const late = useWallet()!.pass.late, { end } = seasonOf(s.season), left = daysLeft(end), at = passLevel(pass, s.points), top = pass.levels.length, ripe = ripeSlips(s)
  const [open, setOpen] = useState<{ level: number; track: Track } | null>(null), [buying, setBuying] = useState(false), [won, setWon] = useState<Prize[] | null>(null), [busy, setBusy] = useState(false)
  const [stage, setStage] = useState(() => Math.floor(Math.min(at, top - 1) / STAGE)), first = stage * STAGE
  const claim = async (season: number, only?: { level: number; track: Track }) => {
    setBusy(true); const d = await trade<Claimed>('pass/claim', { season, ...only }); setBusy(false)
    if (d) { play('win'); setOpen(null); setWon(d.got) }
  }
  const into = at >= top ? LEVEL_POINTS : s.points - at * LEVEL_POINTS
  return <>
    <header className="hero tiket-top" style={{ '--latar': `url("${artUrl(`latar-${pass.latar}`)}")` } as CSSProperties}>
      <div>
        <p className="tiket-musim">{tr`Musim ${s.season}, ${themeOf(s.season).name}`}</p>
        <h1>{tr`Tiket Musim`}</h1>
        <p>{tr`Main, kumpulkan poin musim, dan ambil hadiah di tiap tingkat.`}</p>
        <div className="tiket-maju"><span className="tiket-angka"><small>{tr`Tingkat`}</small><b>{at}</b></span><div><Bar v={into / LEVEL_POINTS} className="big" /><small>{at >= top ? tr`Semua tingkat sudah terbuka` : tr`${LEVEL_POINTS - into} poin lagi ke tingkat ${at + 1}`}</small></div></div>
        <div className="row">
          {ripe.length > 0 && <button type="button" className="btn gold" disabled={busy} onClick={() => void claim(s.season)}><Icon n="gift" />{tr`Ambil semua (${ripe.length})`}</button>}
          {s.gold ? <span className="tiket-punya"><Icon n="check" />{tr`Jalur emas terbuka`}</span> : <button type="button" className={`btn ${ripe.length ? 'plain' : 'gold'}`} onClick={() => setBuying(true)}>{tr`Buka jalur emas`}<Price kind="koin" n={pass.price} /></button>}
        </div>
      </div>
      <aside><Purse /><small>{left > 0 ? tr`Berakhir ${date.format(end - 1)}, ${left} hari lagi` : tr`Berakhir hari ini pukul 24.00 WIB`}</small></aside>
    </header>
    {late && <div className="kosong tiket-lalu"><Icon n="gift" /><div><b>{tr`Hadiah Musim ${late.season} belum diambil`}</b><p>{tr`${ripeSlips(late).length} hadiah yang sudah kamu buka masih menunggu sampai musim ini berakhir.`}</p></div><button type="button" className="btn gold slim" disabled={busy} onClick={() => void claim(late.season)}>{tr`Ambil`}</button></div>}

    <section>
      <header className="bar-head"><h2>{pass.name}</h2><p>{pass.blurb} {tr`Ketuk hadiah untuk melihatnya lebih dekat.`}</p></header>
      <div className="tiket-babak" role="group" aria-label={tr`Pilih tingkat`}>{Array.from({ length: Math.ceil(top / STAGE) }, (_, i) => {
        const from = i * STAGE, to = Math.min(top, from + STAGE), n = ripe.filter((x) => x.level > from && x.level <= to).length, best = starOf(pass, from, to)
        return <button key={i} type="button" aria-pressed={i === stage} aria-label={tr`Tingkat ${from + 1} sampai ${to}, ${best.name}`} onClick={() => setStage(i)}><span className={`art of-${best.slot}`}><GiftArt g={best} /></span><b>{from + 1}–{to}</b>{n > 0 && <i className="ping">{n}</i>}</button>
      })}</div>
      <div className="jalur-kepala" aria-hidden><span>{tr`Jalur gratis`}</span><i /><span className="emas">{!s.gold && <Icon n="lock" />}{tr`Jalur emas`}</span></div>
      <ol className="tiket-jalur">{pass.levels.slice(first, first + STAGE).map((l, i) => {
        const level = first + i + 1, reached = level <= at
        return (
          <li key={level} className={reached ? 'sampai' : level === at + 1 ? 'kini' : ''}>
            {TRACKS.map((track) => {
              const p = l[track]
              if (!p) return <span key={track} className={`petak ${track} hampa`} aria-hidden />
              const got = s.taken.includes(slip(track, level)), ready = !got && reached && (track === 'gratis' || s.gold), state = got ? tr`Sudah diambil` : ready ? tr`Siap diambil` : reached ? tr`Perlu jalur emas` : tr`Terkunci`, more = (p.gifts?.length ?? 0) - 1 + (p.gifts && p.token ? 1 : 0)
              return (
                <button key={track} type="button" className={`petak ${track} r${p.gifts?.[0].rare ?? 0} ${got ? 'got' : ready ? 'ready' : ''}`} aria-label={`${trackName(track)}, ${tr`tingkat ${level}`}: ${prizeName(p)}. ${state}`} onClick={() => setOpen({ level, track })}>
                  <PrizeArt p={p} /><b>{p.gifts?.[0].slot === 'title' ? KIND.title : prizeName(p)}</b>{more > 0 && <small>{tr`dan ${more} lagi`}</small>}
                  {got ? <i className="tanda"><Icon n="check" /></i> : ready ? <i className="tanda siap"><Icon n="gift" /></i> : track === 'emas' && !s.gold ? <i className="tanda"><Icon n="lock" /></i> : null}
                </button>
              )
            })}
            <span className="simpul"><b>{level}</b></span>
          </li>
        )
      })}</ol>
    </section>

    <section>
      <header className="bar-head"><h2>{tr`Cara mendapat poin`}</h2><p>{tr`${LEVEL_POINTS} poin untuk tiap tingkat.`}</p></header>
      <div className="poin-musim">
        <div><h3>{tr`Misi harian, saat hadiahnya diambil`}</h3><ul>{MISSIONS.map((m) => <li key={m.id}><span>{m.name}</span><b>+{MISSION_POINTS[m.id]}</b></li>)}</ul></div>
        <div><h3>{tr`Pertandingan, sampai ${GAME_POINTS.cap} poin sehari`}</h3><ul><li><span>{tr`Menang online atau ranked`}</span><b>+{GAME_POINTS.online + GAME_POINTS.win}</b></li><li><span>{tr`Seri atau kalah online`}</span><b>+{GAME_POINTS.online}</b></li><li><span>{tr`Classic lawan komputer`}</span><b>+{GAME_POINTS.bot}</b></li></ul></div>
      </div>
      <p className="fine">{tr`Pertandingan dihitung bila paling sedikit 5 langkah. Hadiah menjadi milikmu selamanya, hanya mengubah tampilan, dan tidak bisa dijual. Yang sudah terbuka tetapi belum diambil masih bisa diambil selama satu musim berikutnya.`}</p>
    </section>

    {open && <PrizeModal key={open.track + open.level} pass={pass} s={s} {...open} busy={busy} onClose={() => setOpen(null)} onClaim={() => void claim(s.season, open)} onBuy={() => { setOpen(null); setBuying(true) }} />}
    {buying && <BuyModal pass={pass} s={s} left={left} onClose={() => setBuying(false)} />}
    {won && <WonModal got={won} onClose={() => setWon(null)} />}
  </>
}

const wear = (gifts: Gift[]) => { update(Object.fromEntries(gifts.map((g) => [g.slot, g.id]))); play('win') }

function PrizeModal({ pass, s, level, track, busy, onClose, onClaim, onBuy }: { pass: Pass; s: PassState; level: number; track: Track; busy: boolean; onClose: () => void; onClaim: () => void; onBuy: () => void }) {
  const p = useStore().profile!, prize = pass.levels[level - 1][track]!, [main, ...rest] = prize.gifts ?? [], got = s.taken.includes(slip(track, level)), reached = level <= passLevel(pass, s.points), need = level * LEVEL_POINTS
  const worn = prize.gifts?.every((g) => p[g.slot] === g.id)
  return (
    <Modal title={tr`${trackName(track)}, tingkat ${level}`} onClose={onClose} className={`beli r${main?.rare ?? 0}`}>
      {main ? <><div className={`pajang of-${main.slot}`}><i className="rays" aria-hidden /><GiftArt g={main} big /></div><div className="beli-text"><em>{RARITIES[main.rare]}, {KIND[main.slot]}</em><b>{main.name}</b><p>{main.blurb}</p></div></>
        : <><div className="pajang of-token"><img src={artUrl('token-3')} alt="" /></div><div className="beli-text"><b>{tr`${num(prize.token!)} Token One`}</b><p>{tr`Untuk membeli item dari pemain lain di Market.`}</p></div></>}
      {(rest.length > 0 || (main && prize.token)) && <ul className="ikut">{rest.map((g) => <li key={giftKey(g)} className={`r${g.rare}`}><span className="art">{g.slot === 'title' ? <Icon n="star" /> : <GiftArt g={g} />}</span><div><b>{g.name}</b><small>{KIND[g.slot]}</small></div></li>)}{prize.token && <li><span className="art"><img src={artUrl('token')} alt="" /></span><div><b>{tr`${num(prize.token)} Token One`}</b></div></li>}</ul>}
      {got ? (main ? <button type="button" className="btn gold wide" disabled={worn} onClick={() => { wear(prize.gifts!.filter((g) => owns(p, g.slot, g.id))); onClose() }}>{worn ? tr`Terpasang` : rest.length ? tr`Pasang semua` : tr`Pasang`}</button> : <p className="tiket-punya"><Icon n="check" />{tr`Sudah diambil`}</p>)
        : !reached ? <div className="kurang-poin"><Bar v={s.points / need} className="big" /><small>{tr`${num(s.points)} dari ${num(need)} poin`}{track === 'emas' && !s.gold && `. ${tr`Perlu jalur emas`}`}</small></div>
          : track === 'emas' && !s.gold ? <button type="button" className="btn gold wide" onClick={onBuy}>{tr`Buka jalur emas`}<Price kind="koin" n={pass.price} /></button>
            : <button type="button" className="btn gold wide" disabled={busy} onClick={onClaim}><Icon n="gift" />{tr`Ambil hadiah`}</button>}
    </Modal>
  )
}

/** Semua isi jalur emas, harganya, dan yang langsung didapat, sebelum pemain membayar. */
function BuyModal({ pass, s, left, onClose }: { pass: Pass; s: PassState; left: number; onClose: () => void }) {
  const coin = useWallet()!.coin, [busy, setBusy] = useState(false), at = passLevel(pass, s.points), short = coin < pass.price
  const list = pass.levels.flatMap((l, i) => (l.emas?.gifts ?? []).map((g) => ({ g, level: i + 1 }))), now = pass.levels.slice(0, at).filter((l) => l.emas).length, token = passToken(pass, 'emas'), spread = pass.levels.filter((l) => l.emas?.token).length
  return (
    <Modal title={tr`Buka jalur emas`} onClose={onClose} className="beli jalur-beli r2">
      <ul className="isi-emas">{list.map(({ g, level }) => <li key={giftKey(g)} className={`r${g.rare}`}><span className={`art of-${g.slot}`}>{g.slot === 'title' ? <Icon n="star" /> : <GiftArt g={g} />}</span><div><b>{g.name}</b><small>{KIND[g.slot]}, {tr`tingkat ${level}`}</small></div>{level <= at && <Icon n="check" />}</li>)}{token > 0 && <li><span className="art"><img src={artUrl('token')} alt="" /></span><div><b>{tr`${num(token)} Token One`}</b><small>{tr`Dibagi di ${spread} tingkat`}</small></div></li>}</ul>
      <p>{now ? tr`${now} hadiah langsung bisa diambil. Sisanya terbuka saat kamu mencapai tingkatnya.` : tr`Tiap hadiah terbuka saat kamu mencapai tingkatnya dengan bermain.`} {left > 0 ? tr`Sisa waktu musim ini ${left} hari.` : tr`Musim ini berakhir hari ini pukul 24.00 WIB.`} {tr`Tingkat yang belum tercapai saat musim berakhir tidak terbuka.`}</p>
      <After kind="koin" have={coin} cost={pass.price} />
      {short ? <a className="btn gold wide" href="#shop">{tr`Isi Coin One di Shop`}</a> : <button type="button" className="btn gold wide" disabled={busy} onClick={() => { setBusy(true); void trade('pass/buy', { season: s.season }).then((d) => { setBusy(false); if (d) { play('win'); onClose() } }) }}>{tr`Buka`}<Price kind="koin" n={pass.price} /></button>}
    </Modal>
  )
}

function WonModal({ got, onClose }: { got: Prize[]; onClose: () => void }) {
  const gifts = got.flatMap((p) => p.gifts ?? []), token = got.reduce((n, p) => n + (p.token ?? 0), 0), main = [...gifts].sort((a, b) => b.rare - a.rare)[0]
  // Satu barang untuk tiap jenis; yang paling langka yang dipasang.
  const best = [...new Map([...gifts].sort((a, b) => a.rare - b.rare).map((g) => [g.slot, g])).values()]
  return (
    <Modal title={tr`Jadi milikmu`} onClose={onClose} className={`beli done r${main?.rare ?? 0}`}>
      <div className={`pajang of-${main?.slot ?? 'token'}`}><i className="rays" aria-hidden />{main ? <GiftArt g={main} big /> : <img src={artUrl('token-3')} alt="" />}</div>
      {main && got.length === 1 && gifts.length === 1 && !token ? <div className="beli-text"><em>{RARITIES[main.rare]}, {KIND[main.slot]}</em><b>{main.name}</b></div>
        : <ul className="ikut">{gifts.map((g) => <li key={giftKey(g)} className={`r${g.rare}`}><span className={`art of-${g.slot}`}>{g.slot === 'title' ? <Icon n="star" /> : <GiftArt g={g} />}</span><div><b>{g.name}</b><small>{KIND[g.slot]}</small></div></li>)}{token > 0 && <li><span className="art"><img src={artUrl('token')} alt="" /></span><div><b>{tr`${num(token)} Token One`}</b></div></li>}</ul>}
      <div className="row"><button type="button" className="btn plain" onClick={onClose}>{tr`Tutup`}</button>{main && <button type="button" className="btn gold" onClick={() => { wear(best); onClose() }}>{best.length > 1 ? tr`Pasang semua` : tr`Pasang`}</button>}</div>
    </Modal>
  )
}

/** Jumlah hadiah Tiket Musim yang siap diambil, termasuk dari musim lalu. */
export const usePassRipe = () => { const s = useWallet()?.pass; return s ? ripeSlips(s).length + (s.late ? ripeSlips(s.late).length : 0) : 0 }

/** Pintu masuk ke Tiket Musim, dipasang di jendela Misi harian dan di Shop supaya lobi tetap lapang. */
export function PassBand({ onClick }: { onClick?: () => void }) {
  const s = useWallet()?.pass, pass = s && passOf(s.season), ripe = usePassRipe()
  if (!s || (!pass && !ripe)) return null
  const at = pass ? passLevel(pass, s.points) : 0, full = !!pass && at >= pass.levels.length
  return (
    <a className="tiket-pita" href="#tiket" onClick={onClick}>
      <span className="tiket-angka"><small>{tr`Tingkat`}</small><b>{at}</b></span>
      <span className="tiket-isi"><b>{tr`Tiket Musim ${s.season}`}</b>{pass && <Bar v={full ? 1 : (s.points % LEVEL_POINTS) / LEVEL_POINTS} />}<small>{ripe ? tr`${ripe} hadiah siap diambil` : full ? tr`Semua tingkat sudah terbuka` : tr`${LEVEL_POINTS - (s.points % LEVEL_POINTS)} poin lagi ke tingkat ${at + 1}`}</small></span>
      {ripe > 0 ? <i className="ping">{ripe}</i> : <Icon n="right" />}
    </a>
  )
}
