import { tr } from './lang'
import { useEffect, useState } from 'react'
import { inSlot, countOf, GIFTS, KEEPS, keyOf } from '../shared/economy'
import { PASS_GIFTS } from '../shared/pass'
import { gradeOf, honorOf, ripeGrades } from '../shared/collection'
import { ACHIEVEMENTS, badgeCount, FRAMES, MASCOTS, mascotOf, owns, RARITIES, rarity, SCENES, SUITS, TIERS, titleName, type Gear } from '../shared/progress'
import { prizeOf, SEASON_FRAMES } from '../shared/musim'
import { THEMES } from '../shared/season'
import { useStage, useWide } from './Arena'
import { artUrl } from './art'
import { FxDemo } from './FxDemo'
import { GearArt } from './Goods'
import type { Shot } from './jaka/arena'
import { play } from './sound'
import { setPieces, update, useStore } from './store'
import { Bar, Icon, Medal, Nama, Segments } from './ui'

const SLOTS: [Gear, string, Shot][] = [['mascot', tr`Maskot`, 'utuh'], ['suit', tr`Jas`, 'utuh'], ['board', tr`Papan`, 'papan'], ['pieces', tr`Bidak`, 'bidak'], ['fx', tr`Efek`, 'papan'], ['scene', tr`Latar`, 'lobi'], ['frame', tr`Bingkai`, 'dekat'], ['title', tr`Gelar`, 'dekat']]
interface Item { id: string; name: string; need: string; have: [number, number]; blurb?: string; /** Tempat mendapatkannya, dan jumlah yang dimiliki. */ go?: string; n?: number }

/** Garasi: semua perlengkapan pemain. Barang yang dipilih langsung dicoba di panggung, termasuk yang belum terbuka. */
export function Wardrobe() {
  const { profile, pieces: style } = useStore(), wide = useWide()
  const p = profile!
  const worn: Record<Gear, string> = { mascot: mascotOf(p).id, board: p.board, pieces: p.pieces || p.board, fx: p.fx ?? '', suit: p.suit || 'hitam', scene: p.scene || 'senja', frame: p.frame || 'polos', title: p.title ?? '' }
  const [slot, setSlot] = useState<Gear>('mascot')
  const [tried, setTried] = useState<Partial<Record<Gear, string>>>({})
  const look = { ...worn, ...tried }, [cheer, setCheer] = useState(false)
  // Maskot senang dan api membesar sebentar saat barang baru dipasang.
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(false), 2600); return () => clearTimeout(t) }, [cheer])
  const items: Record<Gear, Item[]> = {
    mascot: MASCOTS.map((m) => ({ ...m, need: '', have: [0, 0] })),
    suit: SUITS.map((s) => ({ id: s.id, name: s.name, need: tr`Level ${s.level}`, have: [0, 0] })),
    board: TIERS.map((t) => ({ id: t.skin.id, name: t.skin.name, blurb: t.skin.blurb, need: tr`Tingkat ${t.name}, ${t.cp} CP`, have: [p.cp, t.cp] })),
    pieces: TIERS.map((t) => ({ id: t.skin.id, name: t.skin.name, need: tr`Tingkat ${t.name}, ${t.cp} CP`, have: [p.cp, t.cp] })),
    fx: [{ id: '', name: tr`Cahaya emas`, blurb: tr`Efek bawaan: jejak dan cincin cahaya.`, need: '', have: [0, 0] }],
    scene: SCENES.map((s) => ({ id: s.id, name: s.name, blurb: s.blurb, need: tr`Level ${s.level}`, have: [0, 0] })),
    frame: FRAMES.map((f) => ({ id: f.id, name: f.name, need: tr`${f.badges} pencapaian`, have: [badgeCount(p), f.badges] })),
    title: [{ id: '', name: tr`Tanpa gelar`, need: '', have: [0, 0] }, ...ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, need: a.blurb, have: a.goal?.(p) ?? [0, 0] } as Item))],
  }
  // Barang koleksi menyusul di belakang barang yang terbuka lewat level, CP, dan pencapaian.
  for (const [id] of SLOTS) items[id].push(...inSlot(id).map((c) => ({ id: c.id, name: c.name, blurb: c.blurb, need: c.coin ? tr`Shop atau Market` : tr`Magic Roulette atau Market`, have: [0, 0] as [number, number], go: c.coin ? 'shop' : 'roulette', n: countOf(p, keyOf(c)) })))
  // Hadiah tingkat koleksi.
  for (const g of GIFTS) items[g.slot].push({ id: g.id, name: g.name, blurb: g.blurb, need: tr`Tingkat koleksi ${KEEPS[g.grade - 1].name}`, have: [0, 0], go: 'koleksi' })
  // Hadiah Tiket Musim.
  for (const g of PASS_GIFTS) items[g.slot].push({ id: g.id, name: g.name, blurb: g.blurb, need: g.track === 'emas' ? tr`Tiket Musim ${g.season}, jalur emas tingkat ${g.level}` : tr`Tiket Musim ${g.season}, tingkat ${g.level}`, have: [0, 0], go: 'tiket' })
  // Hadiah musim Ranked: semua bingkainya ditampilkan, gelarnya hanya yang sudah didapat.
  for (const f of SEASON_FRAMES) items.frame.push({ id: f.id, name: f.name, blurb: f.blurb, need: tr`Capai ${TIERS[f.from].name} di Musim ${THEMES.find((t) => t.id === f.theme)!.name}`, have: [0, 0], go: 'musim' })
  for (const s of p.musim ?? []) { const id = s.taken && prizeOf(s)?.title; if (id) items.title.push({ id, name: titleName(id)!, need: '', have: [0, 0] }) }
  const grade = gradeOf(p), ripe = ripeGrades(p).length
  const list = items[slot], cur = list.find((i) => i.id === look[slot])!, mine = owns(p, slot, look[slot]), on = worn[slot] === look[slot], rare = rarity(slot, cur.id)
  const shot = SLOTS.find((s) => s[0] === slot)![2]
  useStage({ shot, board: look.board, pieces: look.pieces, scene: look.scene, mood: cheer ? 'senang' : slot === 'suit' || slot === 'mascot' ? 'halo' : 'santai', heat: cheer ? 2 : 1, ...(wide ? { x: shot === 'bidak' ? -.1 : -.11, ...(shot === 'utuh' || shot === 'lobi' ? { far: 1.12, y: .035 } : shot === 'dekat' ? { far: 1.1 } : {}) } : { far: shot === 'dekat' ? 1.7 : shot === 'papan' ? 1.8 : 1.95, y: -.235 }) })
  // Maskot dan jas yang dicoba tampil selama halaman ini terbuka, lalu kembali ke yang terpasang.
  useEffect(() => {
    void import('./jaka/stage').then((s) => s.choose(mascotOf(look).id))
    return () => { void import('./jaka/stage').then((s) => s.choose(mascotOf(worn).id)) }
  }, [look.mascot, worn.mascot])
  useEffect(() => {
    const put = (id: string) => void import('./jaka/stage').then((s) => s.wear(id))
    put(look.suit); return () => put(worn.suit)
  }, [look.suit, worn.suit])

  return (
    <div className="garage">
      <h1 className="sr">{tr`Lemari`}</h1>
      <div className="slots" role="group" aria-label={tr`Perlengkapan`}>
        {SLOTS.map(([id, name]) => <button key={id} type="button" className={`slot r${rarity(id, look[id])}`} aria-pressed={slot === id} onClick={() => setSlot(id)}><span className="art"><GearArt slot={id} id={look[id]} /></span><span className="slot-text"><b>{name}</b><small>{items[id].find((i) => i.id === look[id])!.name}</small></span></button>)}
      </div>
      {(slot === 'frame' || slot === 'title') && <div className="nameplate"><Medal cp={p.cp} frame={look.frame} /><div><b><Nama h={honorOf(p)}>{p.name}</Nama></b>{look.title && <span className="title">{titleName(look.title)}</span>}</div></div>}
      {slot === 'fx' && <div className="nameplate peraga-lemari"><FxDemo key={look.fx} id={look.fx} skin={look.board} pieces={look.pieces} /></div>}
      <section className="closet">
        <header><h2>{SLOTS.find((s) => s[0] === slot)![1]}</h2><span>{tr`${list.filter((i) => owns(p, slot, i.id)).length} dari ${list.length} terbuka`}</span><a className="ke-koleksi" href="#koleksi"><img src={artUrl(`koleksi-${grade || 1}-kecil`)} alt="" />{tr`Koleksi`}{ripe > 0 && <i className="ping">{ripe}</i>}</a></header>
        {slot === 'pieces' && <Segments label={tr`Gaya bidak`} value={style} options={[['hd', tr`Bidak 3D`], ['2d', tr`Bidak 2D`]]} onChange={setPieces} />}
        <div className={`rack of-${slot}`} key={slot}>
          {list.map((i) => {
            const has = owns(p, slot, i.id)
            return (
              <button key={i.id} type="button" aria-pressed={look[slot] === i.id} className={`item r${rarity(slot, i.id)} ${has ? '' : 'locked'}`} onClick={() => setTried({ ...tried, [slot]: i.id })}>
                <span className="art"><GearArt slot={slot} id={i.id} /></span><b>{i.name}</b>{(i.n ?? 0) > 1 && <span className="owned">×{i.n}</span>}
                {worn[slot] === i.id ? <span className="flag"><Icon n="check" /><span className="sr">{tr`Dipakai`}</span></span> : !has && <span className="flag"><Icon n="lock" /><span className="sr">{tr`Terkunci: ${i.need}`}</span></span>}
              </button>
            )
          })}
        </div>
        <footer className={`wear r${rare}`}>
          <div><em>{RARITIES[rare]}</em><b>{cur.name}</b>{mine ? <small>{on ? tr`Sedang dipakai` : cur.blurb ?? tr`Sudah jadi milikmu`}</small> : <><small>{tr`Terbuka dengan: ${cur.need}`}</small>{cur.have[1] > 1 && <Bar v={cur.have[0] / cur.have[1]} />}</>}</div>
          {!mine && cur.go ? <a className="btn gilt" href={`#${cur.go}`}>{tr`Dapatkan`}</a> : <button type="button" className="btn gilt" disabled={!mine || on} onClick={() => { update({ [slot]: look[slot] }); setCheer(true); play('win') }}>{on ? tr`Terpasang` : mine ? tr`Pasang` : tr`Terkunci`}</button>}
        </footer>
      </section>
    </div>
  )
}
