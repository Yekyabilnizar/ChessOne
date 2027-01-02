import { tr } from './lang'
import { useEffect, useState } from 'react'
import { collectible, KEEPS, type Gift } from '../shared/economy'
import { album, COLLECT_POINTS, collectPoints, copies, gradeAt, ripeGrades, taken, type Entry } from '../shared/collection'
import { owns, RARITIES, type Gear } from '../shared/progress'
import { artUrl } from './art'
import { GearArt, KINDS, num } from './Goods'
import { Offline } from './pages'
import { trade } from './purse'
import { play } from './sound'
import { attempt } from './social'
import { showPlayer } from './Community'
import type { Engraving } from '../shared/protocol'
import { api, update, useStore } from './store'
import { Bar, Grade, Icon, Medal, Modal, Nama, Segments } from './ui'

const KIND: Partial<Record<Gear, string>> = { ...KINDS, title: tr`Gelar` }

/** Halaman Koleksi: tingkat sekarang, hadiah tiap tingkat, lalu album semua barang yang dihitung. */
export function CollectionPage() {
  const p = useStore().profile!, points = collectPoints(p), grade = gradeAt(points), next = KEEPS[grade], from = grade ? KEEPS[grade - 1].need : 0
  const ripe = ripeGrades(p), [open, setOpen] = useState<number | null>(null)
  return (
    <div className="page koleksi">
      <header className="hero kol-top">
        <div>
          <a className="back" href="#lemari"><Icon n="left" />{tr`Lemari`}</a>
          <h1>{grade ? KEEPS[grade - 1].name : tr`Koleksi`}</h1>
          <p>{grade ? tr`Tingkat koleksi ${grade} dari ${KEEPS.length}` : tr`Kumpulkan item, naikkan tingkatnya, dan buka hadiah khusus di tiap tingkat.`}</p>
          <div className="kol-points"><b>{num(points)}</b><small>{tr`poin koleksi`}</small></div>
          <Bar v={next ? (points - from) / (next.need - from) : 1} className="big" />
          <small>{next ? tr`${num(next.need - points)} poin lagi ke ${next.name}` : tr`Tingkat tertinggi`}</small>
          {ripe.length > 0 && <button type="button" className="btn gold" onClick={() => setOpen(ripe[0])}><Icon n="gift" />{tr`Ambil hadiah (${ripe.length})`}</button>}
        </div>
        <span className={`kol-lambang ${grade ? '' : 'redup'}`}><img src={artUrl(`koleksi-${grade || 1}`)} alt="" draggable={false} /></span>
      </header>

      <section>
        <header className="bar-head"><h2>{tr`Hadiah tiap tingkat`}</h2><p>{tr`Hanya bisa didapat dari koleksi, dan tetap milikmu walau poinmu turun.`}</p></header>
        <ol className="tangga">{KEEPS.map((k, i) => {
          const g = i + 1, main = k.gifts[0], got = taken(p, g), ready = !got && grade >= g
          return (
            <li key={k.name}><button type="button" className={`tingkat r${main.rare} ${got ? 'got' : ready ? 'ready' : 'jauh'}`} onClick={() => setOpen(g)}>
              <span className="tingkat-top"><Grade n={g} /><b>{k.name}</b><small>{tr`${num(k.need)} poin`}</small></span>
              <span className={`art of-${main.slot}`}><GiftArt g={main} /></span>
              <span className="tingkat-text"><em>{KIND[main.slot]}</em><b>{main.name}</b>{k.gifts.length + (k.perks?.length ?? 0) > 1 && <small>{tr`dan ${k.gifts.length - 1 + (k.perks?.length ?? 0)} hadiah lain`}</small>}</span>
              <span className="tingkat-foot">{got ? <><Icon n="check" />{tr`Sudah diambil`}</> : ready ? <><Icon n="gift" />{tr`Ambil hadiah`}</> : <><Icon n="lock" />{tr`${num(k.need - points)} poin lagi`}</>}</span>
            </button></li>
          )
        })}</ol>
      </section>

      <Hall />
      <Album />

      <section>
        <header className="bar-head"><h2>{tr`Poin tiap item`}</h2><p>{tr`Makin langka itemnya, makin besar poinnya.`}</p></header>
        <table className="poin"><thead><tr><th scope="col"><span className="sr">{tr`Asal item`}</span></th>{RARITIES.map((r, i) => <th key={r} scope="col" className={`r${i}`}>{r}</th>)}</tr></thead>
          <tbody>{([['pusaka', tr`Shop, Roulette, Market`], ['main', tr`Dari bermain`]] as const).map(([k, name]) => <tr key={k}><th scope="row">{name}</th>{COLLECT_POINTS[k].map((n, i) => <td key={i}>{num(n)}</td>)}</tr>)}</tbody></table>
        <p className="fine">{tr`Setiap salinan dihitung, jadi item kembar dari roulette tetap menambah poin. Item yang kamu jual di Market membawa pergi poinnya.`}</p>
      </section>
      {open && <GiftModal key={open} grade={open} points={points} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Gelar tidak punya gambar sendiri, jadi ditampilkan sebagai papan nama. */
const GiftArt = ({ g }: { g: Gift }) => (g.slot === 'title' ? <span className="gelar">{g.name}</span> : <GearArt slot={g.slot} id={g.id} />)

function GiftModal({ grade, points, onClose }: { grade: number; points: number; onClose: () => void }) {
  const { profile, net } = useStore(), p = profile!, k = KEEPS[grade - 1], [main, ...rest] = k.gifts, [busy, setBusy] = useState(false), [fresh, setFresh] = useState(false)
  const got = taken(p, grade), ready = !got && points >= k.need, worn = k.gifts.every((g) => p[g.slot] === g.id)
  return (
    <Modal title={fresh ? tr`Jadi milikmu` : tr`Hadiah ${k.name}`} onClose={onClose} className={`beli hadiah-kol r${main.rare} ${fresh ? 'done' : ''}`}>
      <div className={`pajang of-${main.slot}`}><i className="rays" aria-hidden /><GiftArt g={main} /></div>
      <div className="beli-text"><em>{RARITIES[main.rare]}, {KIND[main.slot]}</em><b>{main.name}</b><p>{main.blurb}</p></div>
      {rest.length + (k.perks?.length ?? 0) > 0 && <ul className="ikut">{rest.map((g) => <li key={g.slot + g.id} className={`r${g.rare}`}><span className={`art of-${g.slot}`}>{g.slot === 'title' ? <Icon n="star" /> : <GiftArt g={g} />}</span><div><b>{g.name}</b><small>{KIND[g.slot]}</small></div></li>)}{k.perks?.map((x) => <li key={x.name} className="r3"><span className="art"><Icon n={x.icon} /></span><div><b>{x.name}</b><small>{x.blurb}</small></div></li>)}</ul>}
      {got ? <div className="row"><button type="button" className="btn plain" onClick={onClose}>{tr`Tutup`}</button><button type="button" className="btn gold" disabled={worn} onClick={() => { update(Object.fromEntries(k.gifts.map((g) => [g.slot, g.id]))); play('win'); onClose() }}>{worn ? tr`Terpasang` : rest.length ? tr`Pasang semua` : tr`Pasang`}</button></div>
        : ready ? net !== 'online' ? <Offline what={tr`Mengambil hadiah`} /> : <button type="button" className="btn gold wide" disabled={busy} onClick={() => { setBusy(true); void trade('collection/claim', { grade }).then((d) => { setBusy(false); if (d) { play('win'); setFresh(true) } }) }}><Icon n="gift" />{tr`Ambil hadiah`}</button>
          : <div className="kurang-poin"><Bar v={points / k.need} className="big" /><small>{tr`${num(points)} dari ${num(k.need)} poin`}</small></div>}
    </Modal>
  )
}

/** Dinding Pusaka: nama pemain yang mencapai tiga tingkat teratas, dengan nomor urut yang tetap. */
function Hall() {
  const { net, profile } = useStore(), [list, setList] = useState<Engraving[] | null>(null), got = profile!.kolektor?.length
  useEffect(() => { if (net !== 'online') return; let off = false; void attempt(() => api<Engraving[]>('GET', '/api/collection/hall')).then((d) => { if (d && !off) setList(d) }); return () => { off = true } }, [net, got])
  return (
    <section>
      <header className="bar-head"><h2>{tr`Dinding Pusaka`}</h2><p>{tr`Nama di sini terukir selamanya, sesuai urutan siapa yang lebih dulu sampai.`}</p></header>
      {net !== 'online' ? <Offline what={tr`Dinding Pusaka`} /> : <ol className="dinding">{[8, 7, 6].map((g) => { const own = list?.filter((e) => e.engraved === g) ?? []; return (
        <li key={g} className={`g${g}`}><header><Grade n={g} /><b>{KEEPS[g - 1].name}</b></header>
          {own.length ? <ol>{own.map((e) => <li key={e.no}><button type="button" className={e.id === profile!.id ? 'aku' : ''} onClick={() => showPlayer(e.id)}><i>{e.no}</i><Medal cp={e.cp} frame={e.frame} /><Nama h={e.honor}>{e.name}</Nama></button></li>)}</ol>
            : <p>{list ? tr`Nomor 1 masih kosong. Jadilah yang pertama.` : tr`Sebentar.`}</p>}
        </li>) })}</ol>}
    </section>
  )
}

function Album() {
  const p = useStore().profile!, [slot, setSlot] = useState<Gear | ''>('')
  const all = album(), mine = (e: Entry) => owns(p, e.slot, e.id)
  const list = all.filter((e) => !slot || e.slot === slot).sort((a, b) => b.points - a.points)
  const kinds = (Object.entries(KINDS) as [Gear, string][]).filter(([k]) => all.some((e) => e.slot === k))
  return (
    <section>
      <header className="bar-head"><h2>{tr`Album`}</h2><p>{tr`${list.filter(mine).length} dari ${list.length} item terkumpul`}</p></header>
      <Segments label={tr`Jenis item`} value={slot} options={[['', tr`Semua`], ...kinds]} onChange={setSlot} />
      <div className="album">{list.map((e) => {
        const n = copies(p, e), has = n > 0, c = collectible(`${e.slot}.${e.id}`)
        return (
          <a key={e.slot + e.id} className={`kartu r${e.rare} ${has ? '' : 'belum'}`} href={has || !c ? '#lemari' : c.coin ? '#shop' : '#roulette'}>
            <span className={`art of-${e.slot}`}><GearArt slot={e.slot} id={e.id} /></span>{n > 1 && <span className="owned">×{n}</span>}<b>{e.name}</b>
            <small>{has ? <Icon n="check" /> : null}{tr`${num(e.points * Math.max(1, n))} poin`}</small>
            <span className="sr">{has ? tr`Sudah jadi milikmu` : tr`Belum punya`}</span>
          </a>
        )
      })}</div>
    </section>
  )
}
