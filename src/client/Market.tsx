import { tr } from './lang'
import { useEffect, useState } from 'react'
import { collectible, COLLECTION, countOf, keyOf, LISTING_LIMIT, MARKET_FEE, netOf, PRICE_MAX, PRICE_MIN, type ItemSlot, type Listing, type MarketView } from '../shared/economy'
import { RARITIES } from '../shared/progress'
import { After, GearArt, GoodCard, GoodModal, KINDS, num, Price } from './Goods'
import { useLobby } from './net'
import { trade, useWallet } from './purse'
import { play } from './sound'
import { attempt } from './social'
import { api, toast, useStore } from './store'
import { Icon, Modal, Segments } from './ui'

export function MarketPage() {
  const p = useStore().profile!, w = useWallet(), { wallets } = useLobby()
  const [slot, setSlot] = useState<ItemSlot | ''>(''), [view, setView] = useState<MarketView | null>(null), [buy, setBuy] = useState<Listing | null>(null), [sell, setSell] = useState(false), [busy, setBusy] = useState(false)
  const load = () => attempt(() => api<MarketView>('GET', `/api/market?slot=${slot}`)).then((v) => { if (v) setView(v) })
  useEffect(() => { void load() }, [slot, wallets])
  const token = w?.token ?? 0, mine = COLLECTION.filter((c) => countOf(p, keyOf(c)) > 0), cur = buy && collectible(buy.item)!
  const pull = (l: Listing) => { setBusy(true); void trade('market/cancel', { id: l.id }).then((d) => { setBusy(false); if (d) toast(tr`Item kembali ke Lemarimu`); void load() }) }
  return <>
    {p.guest && <p className="note">{tr`Simpan akunmu ke email atau Google di Profil untuk mulai jual beli.`}</p>}
    <div className="market-bar">
      <Segments label={tr`Jenis item`} value={slot} options={[['', tr`Semua`], ...(Object.entries(KINDS) as [ItemSlot, string][])]} onChange={setSlot} />
      <button type="button" className="btn gold" disabled={p.guest} onClick={() => setSell(true)}><Icon n="plus" />{tr`Jual item`}</button>
    </div>
    {!view ? <p className="empty">{tr`Memuat Market…`}</p> : <>
      {view.mine.length > 0 && <section><header className="bar-head"><h2>{tr`Sedang kamu jual`}</h2><p>{tr`${view.mine.length} dari ${LISTING_LIMIT} tempat terpakai`}</p></header>
        <ul className="lapak">{view.mine.map((l) => { const c = collectible(l.item)!; return <li key={l.id} className={`r${c.rare}`}><span className={`art of-${c.slot}`}><GearArt slot={c.slot} id={c.id} /></span><div><b>{c.name}</b><Price kind="token" n={l.price} /></div><button type="button" className="btn plain slim" disabled={busy} onClick={() => pull(l)}>{tr`Tarik`}</button></li> })}</ul></section>}
      <section><h2>{tr`Dijual pemain lain`}</h2>
        {view.list.length ? <div className="goods">{view.list.map((l) => <GoodCard key={l.id} c={collectible(l.item)!} note={tr`oleh ${l.seller}`} onClick={() => setBuy(l)}><Price kind="token" n={l.price} was={token < l.price} /></GoodCard>)}</div>
          : <div className="kosong"><img src={`${import.meta.env.BASE_URL}art/token.webp`} alt="" /><div><b>{slot ? tr`Belum ada ${KINDS[slot]} yang dijual` : tr`Market masih sepi`}</b><p>{tr`Jadilah penjual pertama. Item dari Shop dan Magic Roulette bisa dijual di sini.`}</p></div></div>}
      </section>
    </>}
    {buy && cur && <GoodModal key={buy.id} item={buy.item} title={tr`Beli dari ${buy.seller}`} onClose={() => { setBuy(null); void load() }} act={{ label: p.guest ? tr`Simpan akunmu dulu` : token < buy.price ? tr`Token One belum cukup` : <>{tr`Beli`}<Price kind="token" n={buy.price} /></>, disabled: p.guest || token < buy.price, run: () => trade('market/buy', { id: buy.id, price: buy.price }) }}>
      <After kind="token" have={token} cost={buy.price} />
    </GoodModal>}
    {sell && <SellModal mine={mine.map(keyOf)} prices={view?.prices ?? {}} onClose={() => { setSell(false); void load() }} />}
  </>
}

function SellModal({ mine, prices, onClose }: { mine: string[]; prices: MarketView['prices']; onClose: () => void }) {
  const p = useStore().profile!
  const [key, setKey] = useState(mine.length === 1 ? mine[0] : ''), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const c = key ? collectible(key)! : null, price = Number(text), ok = Number.isInteger(price) && price >= PRICE_MIN && price <= PRICE_MAX, at = prices[key]
  const last = c && countOf(p, key) === 1 && p[c.slot] === c.id
  if (!mine.length) return <Modal title={tr`Jual item`} onClose={onClose} className="small"><p>{tr`Kamu belum punya item yang bisa dijual. Dapatkan dari Shop, Magic Roulette, atau Market. Item yang terbuka lewat level dan Chess Point tidak bisa dijual.`}</p><a className="btn gold wide" href="#shop" onClick={onClose}>{tr`Ke Shop`}</a></Modal>
  return (
    <Modal title={tr`Jual item`} onClose={onClose} className="jual">
      <div className="pilih" role="group" aria-label={tr`Pilih item`}>{mine.map((k) => { const g = collectible(k)!; return <button key={k} type="button" className={`r${g.rare}`} aria-pressed={k === key} onClick={() => setKey(k)}><span className={`art of-${g.slot}`}><GearArt slot={g.slot} id={g.id} /></span><small>{g.name}</small>{countOf(p, k) > 1 && <span className="owned">×{countOf(p, k)}</span>}</button> })}</div>
      {c && <form onSubmit={(e) => { e.preventDefault(); setBusy(true); void trade('market/sell', { item: key, price }).then((d) => { setBusy(false); if (d) { play('promote'); toast(tr`${c.name} sekarang dijual di Market`); onClose() } }) }}>
        <div className="beli-text"><em>{RARITIES[c.rare]}, {KINDS[c.slot]}</em><b>{c.name}</b></div>
        {(at?.low || at?.last) && <dl className="after"><div><dt>{tr`Termurah sekarang`}</dt><dd>{at.low ? <Price kind="token" n={at.low} /> : '–'}</dd></div><div><dt>{tr`Terakhir laku`}</dt><dd>{at.last ? <Price kind="token" n={at.last} /> : '–'}</dd></div></dl>}
        <label htmlFor="harga">{tr`Harga dalam Token One`}</label>
        <input id="harga" inputMode="numeric" autoComplete="off" placeholder={tr`Paling sedikit ${PRICE_MIN}`} value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 7))} />
        <p className="fine">{ok ? tr`Kamu menerima ${num(netOf(price))} Token One setelah potongan Market ${MARKET_FEE * 100}%.` : tr`Potongan Market ${MARKET_FEE * 100}% dari harga, hanya saat itemnya laku.`}</p>
        {last && <p className="note">{tr`Item ini sedang kamu pakai. Kalau dijual, pemakaiannya dilepas.`}</p>}
        <button type="submit" className="btn gold wide" disabled={!ok || busy}>{tr`Jual di Market`}</button>
      </form>}
    </Modal>
  )
}
