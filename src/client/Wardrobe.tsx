import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, badgeCount, FRAMES, owns, skinUnlocked, SUITS, TIERS, titleName, type Gear } from '../shared/progress'
import { hdPiece } from './art'
import { MiniBoard } from './Board'
import { Jaka } from './Jaka'
import { setPieces, update, useStore } from './store'
import { Bar, Emblem, Icon, Medal, Segments } from './ui'

const TABS: [Gear, string][] = [['board', 'Papan'], ['pieces', 'Bidak'], ['suit', 'Jas Jaka'], ['frame', 'Bingkai'], ['title', 'Gelar']]
interface Item { id: string; name: string; need: string; have: [number, number]; blurb?: string }

/** Lemari: semua barang pemain. Barang yang dipilih langsung dicoba di pratinjau, termasuk yang belum terbuka. */
export function Wardrobe() {
  const { profile, pieces: style } = useStore()
  const p = profile!
  const worn: Record<Gear, string> = { board: p.board, pieces: p.pieces || p.board, suit: p.suit || 'hitam', frame: p.frame || 'polos', title: p.title ?? '' }
  const [slot, setSlot] = useState<Gear>('board')
  const [tried, setTried] = useState<Partial<Record<Gear, string>>>({})
  const look = { ...worn, ...tried }
  const items: Record<Gear, Item[]> = {
    board: TIERS.map((t) => ({ id: t.skin.id, name: t.skin.name, blurb: t.skin.blurb, need: `Tingkat ${t.name}, ${t.cp} CP`, have: [p.cp, t.cp] })),
    pieces: TIERS.map((t) => ({ id: t.skin.id, name: t.skin.name, need: `Tingkat ${t.name}, ${t.cp} CP`, have: [p.cp, t.cp] })),
    suit: SUITS.map((s) => ({ id: s.id, name: s.name, need: `Level ${s.level}`, have: [0, 0] })),
    frame: FRAMES.map((f) => ({ id: f.id, name: f.name, need: `${f.badges} pencapaian`, have: [badgeCount(p), f.badges] })),
    title: [{ id: '', name: 'Tanpa gelar', need: '', have: [0, 0] }, ...ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, need: a.blurb, have: a.goal?.(p) ?? [0, 0] } as Item))],
  }
  const cur = items[slot].find((i) => i.id === look[slot])!, mine = owns(p, slot, look[slot]), on = worn[slot] === look[slot]
  const suit = SUITS.find((s) => s.id === look.suit)!
  // Jas yang dicoba dipakai Jaka selama halaman ini terbuka, lalu kembali ke jas yang terpasang.
  useEffect(() => {
    void import('./jaka/stage').then((s) => s.wear(suit.id === 'hitam' ? null : suit.color))
    return () => { const w = SUITS.find((s) => s.id === worn.suit)!; void import('./jaka/stage').then((s) => s.wear(w.id === 'hitam' ? null : w.color)) }
  }, [suit.id, worn.suit])
  const owned = items[slot].filter((i) => owns(p, slot, i.id)).length

  return (
    <div className="page wardrobe">
      <header className="bar-head"><h1>Lemari</h1><Segments label="Gaya bidak" value={style} options={[['hd', 'Bidak 3D'], ['2d', 'Bidak 2D']]} onChange={setPieces} /></header>
      <section className="fitting">
        <div className="mirror">
          <MiniBoard skin={look.board} pieces={look.pieces} />
          <div className="mirror-side">
            <Jaka mood={slot === 'suit' ? 'halo' : 'santai'} />
            <div className="tagline"><Medal cp={p.cp} frame={look.frame} /><div><b>{p.name}</b>{look.title && <span className="title">{titleName(look.title)}</span>}</div></div>
          </div>
        </div>
        <div className="closet">
          <div className="chips" role="group" aria-label="Isi Lemari">{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={slot === id} onClick={() => setSlot(id)}>{name}</button>)}</div>
          <p className="count">{owned} dari {items[slot].length} terbuka</p>
          <div className={`rack of-${slot}`}>
            {items[slot].map((i) => {
              const has = owns(p, slot, i.id)
              return (
                <button key={i.id} type="button" aria-pressed={look[slot] === i.id} className={has ? '' : 'locked'} onClick={() => setTried({ ...tried, [slot]: i.id })}>
                  <span className="art">
                    {slot === 'board' && <MiniBoard skin={i.id} />}
                    {slot === 'pieces' && <><img alt="" loading="lazy" src={hdPiece('n', 'w', i.id)} /><img alt="" loading="lazy" src={hdPiece('k', 'b', i.id)} /></>}
                    {slot === 'suit' && <Swatch color={SUITS.find((s) => s.id === i.id)!.color} />}
                    {slot === 'frame' && <Medal cp={p.cp} frame={i.id} />}
                    {slot === 'title' && (i.id ? <span className={`badge ${has ? 'on' : ''}`}><Emblem n={ACHIEVEMENTS.find((a) => a.id === i.id)!.icon} /></span> : <span className="badge"><Icon n="close" /></span>)}
                  </span>
                  <b>{i.name}</b>
                  <small>{worn[slot] === i.id ? 'Dipakai' : has ? 'Terbuka' : <><Icon n="lock" />{i.need}</>}</small>
                </button>
              )
            })}
          </div>
          <div className="wear">
            <div><b>{cur.name}</b>{mine ? <small>{on ? 'Sedang dipakai' : cur.blurb ?? 'Sudah jadi milikmu'}</small> : <><small>Terbuka dengan: {cur.need}</small>{cur.have[1] > 1 && <Bar v={cur.have[0] / cur.have[1]} />}</>}</div>
            <button type="button" className="btn gold" disabled={!mine || on} onClick={() => update({ [slot]: look[slot] })}>{on ? 'Terpasang' : mine ? 'Pasang' : 'Terkunci'}</button>
          </div>
        </div>
      </section>
    </div>
  )
}
const Swatch = ({ color }: { color: string }) => (
  <svg viewBox="0 0 80 80" aria-hidden><path d="M8 80V46c0-9 6-14 14-17l12-5h12l12 5c8 3 14 8 14 17v34Z" fill={color} /><path d="M34 24 40 62 46 24Z" fill="#f4f2ec" /><path d="m32 24-9 6 17 40V62Zm16 0 9 6-17 40V62Z" fill="#0b0c0e" /><path d="m33 25 7 4 7-4v9l-7-4-7 4Z" fill="#0b0c0e" /></svg>
)
/** Berapa barang yang sudah terbuka, untuk ringkasan di beranda. */
export const nextBoard = (cpPeak: number) => TIERS.find((t) => !skinUnlocked({ cpPeak }, t.skin.id))
