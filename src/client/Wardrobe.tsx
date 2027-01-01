import { tr } from './lang'
import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, badgeCount, FRAMES, MASCOTS, mascotOf, owns, RARITIES, rarity, SCENES, SUITS, TIERS, titleName, type Gear } from '../shared/progress'
import { useStage, useWide } from './Arena'
import { artUrl, hdPiece } from './art'
import { MiniBoard } from './Board'
import type { Shot } from './jaka/arena'
import { play } from './sound'
import { setPieces, update, useStore } from './store'
import { Bar, Emblem, Icon, Medal, Segments } from './ui'

const SLOTS: [Gear, string, Shot][] = [['mascot', tr`Maskot`, 'utuh'], ['suit', tr`Jas`, 'utuh'], ['board', tr`Papan`, 'papan'], ['pieces', tr`Bidak`, 'bidak'], ['scene', tr`Latar`, 'lobi'], ['frame', tr`Bingkai`, 'dekat'], ['title', tr`Gelar`, 'dekat']]
interface Item { id: string; name: string; need: string; have: [number, number]; blurb?: string }

/** Garasi: semua perlengkapan pemain. Barang yang dipilih langsung dicoba di panggung, termasuk yang belum terbuka. */
export function Wardrobe() {
  const { profile, pieces: style } = useStore(), wide = useWide()
  const p = profile!
  const worn: Record<Gear, string> = { mascot: mascotOf(p).id, board: p.board, pieces: p.pieces || p.board, suit: p.suit || 'hitam', scene: p.scene || 'senja', frame: p.frame || 'polos', title: p.title ?? '' }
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
    scene: SCENES.map((s) => ({ id: s.id, name: s.name, blurb: s.blurb, need: tr`Level ${s.level}`, have: [0, 0] })),
    frame: FRAMES.map((f) => ({ id: f.id, name: f.name, need: tr`${f.badges} pencapaian`, have: [badgeCount(p), f.badges] })),
    title: [{ id: '', name: tr`Tanpa gelar`, need: '', have: [0, 0] }, ...ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, need: a.blurb, have: a.goal?.(p) ?? [0, 0] } as Item))],
  }
  const art = (kind: Gear, id: string) => (
    kind === 'mascot' ? <img className="bust" alt="" src={artUrl(`${id}-santai`)} />
      : kind === 'board' ? <MiniBoard skin={id} />
      : kind === 'pieces' ? <span className="duo"><img alt="" loading="lazy" src={hdPiece('n', 'w', id)} /><img alt="" loading="lazy" src={hdPiece('k', 'b', id)} /></span>
        : kind === 'suit' ? <Swatch color={SUITS.find((s) => s.id === id)!.color} />
          : kind === 'scene' ? <img className="view" alt="" loading="lazy" src={artUrl(`latar-${id}`)} />
            : kind === 'frame' ? <Medal cp={p.cp} frame={id} />
              : id ? <span className="badge on"><Emblem n={ACHIEVEMENTS.find((a) => a.id === id)!.icon} /></span> : <span className="badge"><Icon n="close" /></span>
  )
  const list = items[slot], cur = list.find((i) => i.id === look[slot])!, mine = owns(p, slot, look[slot]), on = worn[slot] === look[slot], rare = rarity(slot, cur.id)
  const suit = SUITS.find((s) => s.id === look.suit)!, shot = SLOTS.find((s) => s[0] === slot)![2]
  useStage({ shot, board: look.board, pieces: look.pieces, scene: look.scene, mood: cheer ? 'senang' : slot === 'suit' || slot === 'mascot' ? 'halo' : 'santai', heat: cheer ? 2 : 1, ...(wide ? { x: shot === 'bidak' ? -.1 : -.11, ...(shot === 'utuh' || shot === 'lobi' ? { far: 1.12, y: .035 } : shot === 'dekat' ? { far: 1.1 } : {}) } : { far: shot === 'dekat' ? 1.7 : shot === 'papan' ? 1.8 : 1.95, y: -.235 }) })
  // Maskot dan jas yang dicoba tampil selama halaman ini terbuka, lalu kembali ke yang terpasang.
  useEffect(() => {
    void import('./jaka/stage').then((s) => s.choose(mascotOf(look).id))
    return () => { void import('./jaka/stage').then((s) => s.choose(mascotOf(worn).id)) }
  }, [look.mascot, worn.mascot])
  useEffect(() => {
    void import('./jaka/stage').then((s) => s.wear(suit.id === 'hitam' ? null : suit.color))
    return () => { const w = SUITS.find((s) => s.id === worn.suit)!; void import('./jaka/stage').then((s) => s.wear(w.id === 'hitam' ? null : w.color)) }
  }, [suit.id, worn.suit])

  return (
    <div className="garage">
      <h1 className="sr">{tr`Lemari`}</h1>
      <div className="slots" role="group" aria-label={tr`Perlengkapan`}>
        {SLOTS.map(([id, name]) => <button key={id} type="button" className={`slot r${rarity(id, look[id])}`} aria-pressed={slot === id} onClick={() => setSlot(id)}><span className="art">{art(id, look[id])}</span><span className="slot-text"><b>{name}</b><small>{items[id].find((i) => i.id === look[id])!.name}</small></span></button>)}
      </div>
      {(slot === 'frame' || slot === 'title') && <div className="nameplate"><Medal cp={p.cp} frame={look.frame} /><div><b>{p.name}</b>{look.title && <span className="title">{titleName(look.title)}</span>}</div></div>}
      <section className="closet">
        <header><h2>{SLOTS.find((s) => s[0] === slot)![1]}</h2><span>{tr`${list.filter((i) => owns(p, slot, i.id)).length} dari ${list.length} terbuka`}</span></header>
        {slot === 'pieces' && <Segments label={tr`Gaya bidak`} value={style} options={[['hd', tr`Bidak 3D`], ['2d', tr`Bidak 2D`]]} onChange={setPieces} />}
        <div className={`rack of-${slot}`} key={slot}>
          {list.map((i) => {
            const has = owns(p, slot, i.id)
            return (
              <button key={i.id} type="button" aria-pressed={look[slot] === i.id} className={`item r${rarity(slot, i.id)} ${has ? '' : 'locked'}`} onClick={() => setTried({ ...tried, [slot]: i.id })}>
                <span className="art">{art(slot, i.id)}</span><b>{i.name}</b>
                {worn[slot] === i.id ? <span className="flag"><Icon n="check" /><span className="sr">{tr`Dipakai`}</span></span> : !has && <span className="flag"><Icon n="lock" /><span className="sr">{tr`Terkunci: ${i.need}`}</span></span>}
              </button>
            )
          })}
        </div>
        <footer className={`wear r${rare}`}>
          <div><em>{RARITIES[rare]}</em><b>{cur.name}</b>{mine ? <small>{on ? tr`Sedang dipakai` : cur.blurb ?? tr`Sudah jadi milikmu`}</small> : <><small>{tr`Terbuka dengan: ${cur.need}`}</small>{cur.have[1] > 1 && <Bar v={cur.have[0] / cur.have[1]} />}</>}</div>
          <button type="button" className="btn gilt" disabled={!mine || on} onClick={() => { update({ [slot]: look[slot] }); setCheer(true); play('win') }}>{on ? tr`Terpasang` : mine ? tr`Pasang` : tr`Terkunci`}</button>
        </footer>
      </section>
    </div>
  )
}
const Swatch = ({ color }: { color: string }) => (
  <svg viewBox="0 0 80 80" aria-hidden><path d="M8 80V46c0-9 6-14 14-17l12-5h12l12 5c8 3 14 8 14 17v34Z" fill={color} /><path d="M34 24 40 62 46 24Z" fill="#f4f2ec" /><path d="m32 24-9 6 17 40V62Zm16 0 9 6-17 40V62Z" fill="#0b0c0e" /><path d="m33 25 7 4 7-4v9l-7-4-7 4Z" fill="#0b0c0e" /></svg>
)
