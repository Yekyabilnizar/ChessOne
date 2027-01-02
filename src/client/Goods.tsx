import { locale, tr } from './lang'
import { useState, type ReactNode } from 'react'
import { collectible, countOf, keyOf, type Collectible, type ItemSlot } from '../shared/economy'
import { ACHIEVEMENTS, RARITIES, suitColor, type Gear } from '../shared/progress'
import { artUrl, hdPiece } from './art'
import { MiniBoard } from './Board'
import { FxDemo } from './FxDemo'
import { emblem } from './pusaka'
import { useWallet } from './purse'
import { play } from './sound'
import { update, useStore } from './store'
import { Emblem, Icon, Medal, Modal } from './ui'

export const num = (n: number) => n.toLocaleString(locale)
export const KINDS: Record<ItemSlot, string> = { board: tr`Papan`, pieces: tr`Bidak`, fx: tr`Efek`, suit: tr`Jas`, scene: tr`Latar`, frame: tr`Bingkai` }
export const Money = ({ kind }: { kind: 'koin' | 'token' }) => <img className="keping" src={artUrl(`${kind}-kecil`)} alt={kind === 'koin' ? 'Coin One' : 'Token One'} draggable={false} />
/** Harga atau jumlah dengan gambar kepingnya. */
export const Price = ({ kind, n, was }: { kind: 'koin' | 'token'; n: number; was?: boolean }) => <span className={`harga ${was ? 'kurang' : ''}`}><Money kind={kind} /><b>{num(n)}</b></span>

/** Saldo pemain. Ketuk Coin One untuk ke Shop, Token One untuk ke Market. */
export function Purse() {
  const w = useWallet()
  if (!w) return null
  return (
    <div className="purse">
      <a href="#shop" aria-label={tr`${num(w.coin)} Coin One`}><Money kind="koin" /><b>{num(w.coin)}</b><Icon n="plus" /></a>
      <a href="#market" aria-label={tr`${num(w.token)} Token One`}><Money kind="token" /><b>{num(w.token)}</b></a>
    </div>
  )
}

/** Saldo sekarang dan sisanya setelah membayar. */
export const After = ({ kind, have, cost }: { kind: 'koin' | 'token'; have: number; cost: number }) => (
  <dl className="after"><div><dt>{tr`Saldomu`}</dt><dd><Price kind={kind} n={have} /></dd></div><div><dt>{have >= cost ? tr`Sisa` : tr`Kurang`}</dt><dd><Price kind={kind} n={Math.abs(have - cost)} was={have < cost} /></dd></div></dl>
)

/** Gambar satu barang perlengkapan, dipakai di Lemari, Shop, Magic Roulette, dan Market. */
export function GearArt({ slot, id }: { slot: Gear; id: string }) {
  const cp = useStore().profile?.cp ?? 0
  return (
    slot === 'mascot' ? <img className="bust" alt="" src={artUrl(`${id}-santai`)} />
      : slot === 'board' ? <MiniBoard skin={id} />
        : slot === 'pieces' ? <span className="duo"><img alt="" loading="lazy" src={hdPiece('n', 'w', id)} /><img alt="" loading="lazy" src={hdPiece('k', 'b', id)} /></span>
          : slot === 'fx' ? <img className="lambang-fx" alt="" src={emblem(id)} />
          : slot === 'suit' ? <Swatch color={suitColor(id)} />
            : slot === 'scene' ? <img className="view" alt="" loading="lazy" src={artUrl(`latar-${id}`)} />
              : slot === 'frame' ? <Medal cp={cp} frame={id} />
                : id ? <span className="badge on"><Emblem n={ACHIEVEMENTS.find((a) => a.id === id)!.icon} /></span> : <span className="badge"><Icon n="close" /></span>
  )
}
const Swatch = ({ color }: { color: string }) => (
  <svg viewBox="0 0 80 80" aria-hidden><path d="M8 80V46c0-9 6-14 14-17l12-5h12l12 5c8 3 14 8 14 17v34Z" fill={color} /><path d="M34 24 40 62 46 24Z" fill="#f4f2ec" /><path d="m32 24-9 6 17 40V62Zm16 0 9 6-17 40V62Z" fill="#0b0c0e" /><path d="m33 25 7 4 7-4v9l-7-4-7 4Z" fill="#0b0c0e" /></svg>
)

/** Kartu barang koleksi. Isi tombolnya diberikan lewat `children`. */
export function GoodCard({ c, onClick, note, children }: { c: Collectible; onClick: () => void; note?: ReactNode; children?: ReactNode }) {
  const n = countOf(useStore().profile!, keyOf(c))
  return (
    <button type="button" className={`good r${c.rare}`} onClick={onClick}>
      <span className={`art of-${c.slot}`}><GearArt slot={c.slot} id={c.id} /></span>
      {n > 0 && <span className="owned">{tr`Punya ${n}`}</span>}
      <span className="good-text"><em>{RARITIES[c.rare]}</em><b>{c.name}</b>{note && <small>{note}</small>}</span>
      <span className="good-foot">{children}</span>
    </button>
  )
}

/** Barang dalam ukuran besar; efek gerak diperagakan di papan. */
export const Showcase = ({ c }: { c: Collectible }) => <div className={`pajang of-${c.slot}`}><i className="rays" aria-hidden />{c.slot === 'fx' ? <FxDemo id={c.id} /> : <GearArt slot={c.slot} id={c.id} />}</div>

/** Jendela satu barang: gambar besar, keterangan, lalu tindakannya. Setelah berhasil, barangnya bisa langsung dipasang. */
export function GoodModal({ item, title, onClose, children, act }: { item: string; title: string; onClose: () => void; children?: ReactNode; act: { label: ReactNode; run: () => Promise<unknown>; disabled?: boolean } }) {
  const c = collectible(item)!, [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  return (
    <Modal title={done ? tr`Jadi milikmu` : title} onClose={onClose} className={`beli r${c.rare} ${done ? 'done' : ''}`}>
      <Showcase c={c} />
      <div className="beli-text"><em>{RARITIES[c.rare]}, {KINDS[c.slot]}</em><b>{c.name}</b><p>{c.blurb}</p></div>
      {done ? <div className="row"><button type="button" className="btn plain" onClick={onClose}>{tr`Tutup`}</button><WearButton c={c} onDone={onClose} /></div>
        : <>{children}<button type="button" className="btn gold wide" disabled={busy || act.disabled} onClick={() => { setBusy(true); void act.run().then((ok) => { setBusy(false); if (ok) { play('promote'); setDone(true) } }) }}>{act.label}</button></>}
    </Modal>
  )
}
export function WearButton({ c, onDone }: { c: Collectible; onDone?: () => void }) {
  const p = useStore().profile!, on = p[c.slot] === c.id
  return <button type="button" className="btn gold" disabled={on} onClick={() => { update({ [c.slot]: c.id }); play('win'); onDone?.() }}>{on ? tr`Terpasang` : tr`Pasang`}</button>
}
