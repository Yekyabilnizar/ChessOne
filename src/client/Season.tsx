import { locale, tr } from './lang'
import { useEffect, useRef, useState } from 'react'
import { openSeason, prizeAt, prizeOf, RESET_CAP, resetCp, SEASON_GAMES, standing, type PastSeason, type SeasonPrize } from '../shared/musim'
import { TIERS, tierIndex, titleName } from '../shared/progress'
import type { Champions } from '../shared/protocol'
import { seasonAt, seasonOf, themeOf } from '../shared/season'
import { artUrl } from './art'
import { Person } from './Community'
import { GearArt, num, Price } from './Goods'
import { Offline } from './pages'
import { PassBand } from './Pass'
import { trade } from './purse'
import { attempt } from './social'
import { play } from './sound'
import { api, sync, update, useStore } from './store'
import { Bar, Icon, Info, Medal, Modal, Rank } from './ui'

/** Tanggal musim selalu menurut WIB, sama dengan jam bergantinya. */
const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
const seasonName = (no: number) => tr`Musim ${themeOf(no).name}`

/** Musim sekarang, diperbarui selama halaman terbuka. */
function useSeason() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t) }, [])
  const s = seasonAt(now), left = s.end - now, d = Math.floor(left / 864e5), h = Math.floor(left / 36e5)
  return { ...s, soon: d < 7, short: d > 0 ? tr`${d} hari` : h > 0 ? tr`${h} jam` : tr`${Math.max(1, Math.ceil(left / 6e4))} menit`, left: d > 0 ? tr`${d} hari lagi` : h > 0 ? tr`${h} jam lagi` : tr`${Math.max(1, Math.ceil(left / 6e4))} menit lagi` }
}
/** Dipasang sekali di App: memuat ulang profil begitu musimnya berganti, karena CP diatur ulang oleh server. */
export function useSeasonSync() {
  const { profile, net } = useStore(), no = profile && standing(profile).no
  useEffect(() => {
    if (!no || net !== 'online') return
    const t = setInterval(() => { if (!document.hidden && seasonAt().no > no) void sync() }, 20000)
    return () => clearInterval(t)
  }, [no, net])
}

/** Tanda kecil musim yang sedang berjalan, menuju halamannya. */
export function SeasonChip({ onClick }: { onClick?: () => void }) {
  const s = useSeason()
  return <a className={`musim-chip ${s.soon ? 'segera' : ''}`} href="#musim" onClick={onClick}><img src={artUrl(`bingkai-musim-${themeOf(s.no).id}`)} alt="" draggable={false} /><b>{seasonName(s.no)}</b><small><Icon n="clock" />{s.short}</small></a>
}
/** Lambang rank di dalam bingkai musim. */
const Crest = ({ no, tier }: { no: number; tier: number }) => <span className="musim-crest"><Rank tier={tier} live /><img src={artUrl(`bingkai-${prizeAt(no, tier).frames.at(-1)?.id ?? `musim-${themeOf(no).id}`}`)} alt="" draggable={false} /></span>
const Gifts = ({ g }: { g: SeasonPrize }) => (
  <ul className="ikut">
    {g.frames.map((f) => <li key={f.id} className={`r${f.rare}`}><span className="art of-frame"><GearArt slot="frame" id={f.id} /></span><div><b>{f.name}</b><small>{f.blurb}</small></div></li>)}
    <li><span className="art"><Icon n="star" /></span><div><b>{titleName(g.title)}</b><small>{tr`Gelar`}</small></div></li>
    <li><span className="art"><img src={artUrl('token')} alt="" /></span><div><b>{tr`${num(g.token)} Token One`}</b><small>{tr`Untuk jual beli di Market`}</small></div></li>
  </ul>
)

/** Halaman musim: sisa waktu, hadiah tiap rank, aturan pergantian, juara, dan riwayat musim pemain. */
export function SeasonPage({ onRanked }: { onRanked: () => void }) {
  const { profile, net } = useStore(), p = profile!, s = useSeason(), me = standing(p), tier = tierIndex(me.peak), enough = me.games >= SEASON_GAMES
  const [open, setOpen] = useState<number | null>(null), [champ, setChamp] = useState<Champions | null>(null), past = [...(p.musim ?? [])].reverse()
  // Di HP hadiahnya digeser ke samping; mulai dari rank pemain.
  const rail = useRef<HTMLOListElement>(null)
  useEffect(() => { const r = rail.current, at = r?.children[tier] as HTMLElement | undefined; if (r && at) r.scrollLeft = at.offsetLeft - r.offsetLeft - 14 }, [tier])
  useEffect(() => { if (net !== 'online') return; let off = false; void attempt(() => api<Champions>('GET', '/api/season')).then((d) => { if (d && !off) setChamp(d) }); return () => { off = true } }, [net, s.no])
  return (
    <div className="page koleksi musim">
      <header className="hero kol-top">
        <div>
          <a className="back" href="#main" aria-label={tr`Lobi`} title={tr`Lobi`}><Icon n="left" /></a>
          <h1>{seasonName(s.no)}</h1>
          <p>{tr`Musim ${s.no}, ${date.format(s.start)} sampai ${date.format(s.end - 1)}`}</p>
          <div className="kol-points"><b>{s.left}</b></div>
          <small>{me.games ? tr`Rank tertinggimu musim ini: ${TIERS[tier].name}, ${me.peak} CP` : tr`Kamu belum main Ranked di musim ini`}</small>
          <Bar v={me.games / SEASON_GAMES} className="big" />
          <small>{enough ? tr`Hadiahmu aman. Naik lagi untuk hadiah yang lebih besar.` : tr`${me.games} dari ${SEASON_GAMES} pertandingan Ranked untuk mendapat hadiah`}</small>
          <button type="button" className="btn gold" onClick={onRanked}>{tr`Main Ranked`}</button>
        </div>
        <span className="kol-lambang"><Crest no={s.no} tier={tier} /></span>
      </header>
      <PassBand />

      <section>
        <header className="bar-head"><h2>{tr`Hadiah musim ini`}</h2><Info>{tr`Mengikuti rank tertinggi yang kamu capai di musim ini, walau CP-mu turun lagi setelahnya.`}</Info></header>
        <ol className="tangga" ref={rail}>{TIERS.map((t, i) => {
          const g = prizeAt(s.no, i), f = g.frames.at(-1), now = i === tier && me.games > 0, done = i < tier && me.games > 0
          return (
            <li key={t.name}><button type="button" className={`tingkat r${f?.rare ?? 0} ${now ? 'ready' : done ? '' : 'jauh'}`} onClick={() => setOpen(i)}>
              <span className="tingkat-top"><Rank tier={i} /><b>{t.name}</b><small>{tr`${num(t.cp)} CP`}</small></span>
              <span className="art of-frame">{f ? <Medal cp={t.cp} frame={f.id} /> : <img className="musim-token" src={artUrl('token')} alt="" />}</span>
              <span className="tingkat-text"><b>{f?.name ?? titleName(g.title)}</b><small>{f ? tr`dan gelar ${titleName(g.title)}` : tr`Gelar`}</small><Price kind="token" n={g.token} /></span>
              <span className="tingkat-foot">{now ? <><Icon n="check" />{tr`Rank tertinggimu`}</> : done ? <><Icon n="check" />{tr`Terlewati`}</> : <><Icon n="lock" />{t.cp > me.peak ? tr`${num(t.cp - me.peak)} CP lagi` : tr`Main Ranked dulu`}</>}</span>
            </button></li>
          )
        })}</ol>
      </section>

      <section>
        <header className="bar-head"><h2>{tr`Saat musim berganti`}</h2><p>{tr`Musim berikutnya, ${themeOf(s.no + 1).name}, mulai ${date.format(s.end)} pukul 00.00 WIB.`}</p></header>
        <ul className="facts">
          <li><Icon n="chart" /><span>{tr`CP menjadi setengahnya, paling tinggi ${num(RESET_CAP)}.`}{p.cp > 0 && ' '}{p.cp > 0 && tr`CP-mu sekarang ${num(p.cp)}, jadi mulai lagi dari ${num(resetCp(p.cp))}.`}</span></li>
          <li><Icon n="board" />{tr`Papan, CP tertinggi, pencapaian, level, dan riwayatmu tidak berubah.`}</li>
          <li><Icon n="gift" />{tr`Hadiahnya diambil di lobi setelah musim berakhir, dan menjadi milikmu selamanya.`}</li>
        </ul>
      </section>

      <section>
        <header className="bar-head"><h2>{champ?.no ? tr`Juara ${seasonName(champ.no)}` : tr`Juara musim lalu`}</h2><Info>{tr`Sepuluh pemain dengan CP tertinggi saat musim berakhir.`}</Info></header>
        {net !== 'online' ? <Offline what={tr`Peringkat`} /> : !champ?.top.length ? <p className="empty">{champ ? tr`Belum ada musim yang selesai. Nama pertama di sini bisa jadi namamu.` : tr`Sebentar.`}</p>
          : <ol className="people ranked-list" style={{ counterReset: 'n 0' }}>{champ.top.map((c) => <Person key={c.id} c={c}><strong>{num(c.final)}<small> CP</small></strong></Person>)}</ol>}
      </section>

      {past.length > 0 && <section>
        <header className="bar-head"><h2>{tr`Musim yang kamu jalani`}</h2></header>
        <ul className="musim-lalu">{past.map((x) => <li key={x.no}><Rank tier={tierIndex(x.peak)} /><div><b>{seasonName(x.no)}</b><small>{date.format(seasonOf(x.no).start)}</small></div><span><b>{TIERS[tierIndex(x.peak)].name}</b><small>{x.place ? tr`Peringkat akhir ${x.place}` : tr`${x.games} pertandingan`}</small></span></li>)}</ul>
      </section>}
      {open !== null && <Modal title={tr`Hadiah ${TIERS[open].name}`} onClose={() => setOpen(null)} className="musim-hadiah"><div className="musim-top"><Crest no={s.no} tier={open} /></div><Gifts g={prizeAt(s.no, open)} /><p className="fine">{tr`Capai ${num(TIERS[open].cp)} CP dan selesaikan ${SEASON_GAMES} pertandingan Ranked sebelum ${date.format(s.end)}.`}</p></Modal>}
    </div>
  )
}

/** Layar akhir musim: muncul di lobi sampai hadiahnya diambil. */
export function SeasonEnd() {
  const { profile, net } = useStore(), s = profile && openSeason(profile), [later, setLater] = useState(0)
  // Musim yang baru diambil tetap ditampilkan sampai pemain menutupnya.
  const [done, setDone] = useState<PastSeason | null>(null), x = done ?? s
  if (!x || net !== 'online' || later === x.no) return null
  return <EndCard key={x.no} s={x} done={!!done} onDone={() => setDone(x)} onClose={() => { if (!done) setLater(x.no); setDone(null) }} />
}
function EndCard({ s, done, onDone, onClose }: { s: PastSeason; done: boolean; onDone: () => void; onClose: () => void }) {
  const g = prizeOf(s), tier = tierIndex(s.peak), [busy, setBusy] = useState(false), frame = g?.frames.at(-1)
  const take = () => { setBusy(true); void trade('season/claim', { no: s.no }).then((d) => { setBusy(false); if (!d) return; if (!g) return onClose(); play('win'); onDone() }) }
  return (
    <Modal title={done ? tr`Jadi milikmu` : tr`${seasonName(s.no)} berakhir`} onClose={onClose} className="musim-hadiah akhir">
      <div className="musim-top"><i className="rays" aria-hidden /><Crest no={s.no} tier={tier} /></div>
      <div className="musim-hasil"><small>{tr`Rank tertinggimu`}</small><b>{TIERS[tier].name}</b><p>{s.place ? tr`${num(s.peak)} CP, peringkat akhir ${s.place}` : tr`${num(s.peak)} CP`}</p></div>
      {g ? <Gifts g={g} /> : <p className="note">{tr`Kamu menyelesaikan ${s.games} dari ${SEASON_GAMES} pertandingan Ranked, jadi belum ada hadiah. Musim baru, kesempatan baru.`}</p>}
      {!done && <dl className="musim-cp"><div><dt>{tr`CP akhir musim`}</dt><dd>{num(s.cp)}</dd></div><Icon n="right" /><div><dt>{tr`CP musim baru`}</dt><dd>{num(s.next)}</dd></div></dl>}
      {done ? <div className="row"><button type="button" className="btn plain" onClick={onClose}>{tr`Tutup`}</button><button type="button" className="btn gold" onClick={() => { update({ title: g!.title, ...(frame && { frame: frame.id }) }); play('win'); onClose() }}>{frame ? tr`Pasang semua` : tr`Pasang`}</button></div>
        : <button type="button" className="btn gold wide" disabled={busy} onClick={take}>{g ? <><Icon n="gift" />{tr`Ambil hadiah`}</> : tr`Mulai musim baru`}</button>}
    </Modal>
  )
}
