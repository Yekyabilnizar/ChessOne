import { locale, tr } from './lang'
import { useState, type ReactNode } from 'react'
import { collectible, countOf, giftOf, GIFTS, keyOf, type Collectible, type ItemSlot, type Motif } from '../shared/economy'
import { readTitle } from '../shared/musim'
import { pointsOf } from '../shared/collection'
import { passGift } from '../shared/pass'
import { ACHIEVEMENTS, RARITIES, special, suitColor, type Gear } from '../shared/progress'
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
          : slot === 'suit' ? <Swatch color={suitColor(id)} motif={special('suit', id)?.motif} />
            : slot === 'scene' ? <img className="view" alt="" loading="lazy" src={artUrl(`latar-${id}`)} />
              : slot === 'frame' ? <Medal cp={cp} frame={id} />
                : id ? <span className="badge on">{readTitle(id) ? <img src={artUrl(`pangkat-${readTitle(id)!.tier}-kecil`)} alt="" /> : giftOf('title', id) ? <img src={artUrl(`koleksi-${GIFTS.find((g) => g.slot === 'title' && g.id === id)!.grade}-kecil`)} alt="" /> : passGift('title', id) ? <Icon n="star" /> : <Emblem n={ACHIEVEMENTS.find((a) => a.id === id)!.icon} />}</span> : <span className="badge"><Icon n="close" /></span>
  )
}
const Swatch = ({ color, motif }: { color: string; motif?: Motif }) => (
  <svg viewBox="0 0 80 80" aria-hidden><path d="M8 80V46c0-9 6-14 14-17l12-5h12l12 5c8 3 14 8 14 17v34Z" fill={color} />{motif && <><defs>{motif === 'larik' ? <pattern id="m-larik" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M2.5 0V5" stroke="#d9a94f" strokeWidth=".7" /></pattern> : motif === 'parang' ? <pattern id="m-parang" width="12" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><g fill="none" stroke="#e2b45f" strokeWidth=".8"><path d="M.4 0V6M8.600 0V6" strokeWidth=".5" /><path d="M1 5.600C4.200 5.600 3.800 .8 8 .8M2 7.300C5 6.500 5 3.200 8 2.600M2 1.300C5 .5 5 -2.800 8 -3.400" strokeLinecap="round" /></g><path d="m10.300 1.700 1 1.300-1 1.300-1-1.300Z" fill="#e2b45f" /></pattern> : <pattern id="m-kawung" width="10" height="10" patternUnits="userSpaceOnUse"><g fill="none" stroke="#e2b45f" strokeWidth=".7">{[45, 135, 225, 315].map((a) => <path key={a} d="M0 -1C2.300 -2.600 2.300 -4.600 0 -6.200C-2.300 -4.600 -2.300 -2.600 0 -1ZM0 -2.600V-4.400" transform={`translate(5 5) rotate(${a})`} />)}</g></pattern>}</defs><path d="M8 80V46c0-9 6-14 14-17l12-5h12l12 5c8 3 14 8 14 17v34Z" fill={`url(#m-${motif})`} /></>}<path d="M34 24 40 62 46 24Z" fill="#f4f2ec" /><path d="m32 24-9 6 17 40V62Zm16 0 9 6-17 40V62Z" fill="#0b0c0e" /><path d="m33 25 7 4 7-4v9l-7-4-7 4Z" fill="#0b0c0e" /></svg>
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
      <div className="beli-text"><em>{RARITIES[c.rare]}, {KINDS[c.slot]}</em><b>{c.name}</b><p>{c.blurb}</p><small className="plus-poin">{tr`+${num(pointsOf(item))} poin koleksi`}</small></div>
      {done ? <div className="row"><button type="button" className="btn plain" onClick={onClose}>{tr`Tutup`}</button><WearButton c={c} onDone={onClose} /></div>
        : <>{children}<button type="button" className="btn gold wide" disabled={busy || act.disabled} onClick={() => { setBusy(true); void act.run().then((ok) => { setBusy(false); if (ok) { play('promote'); setDone(true) } }) }}>{act.label}</button></>}
    </Modal>
  )
}
export function WearButton({ c, onDone }: { c: Collectible; onDone?: () => void }) {
  const p = useStore().profile!, on = p[c.slot] === c.id
  return <button type="button" className="btn gold" disabled={on} onClick={() => { update({ [c.slot]: c.id }); play('win'); onDone?.() }}>{on ? tr`Terpasang` : tr`Pasang`}</button>
}
