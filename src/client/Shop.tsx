import { CHAPTERS } from '../shared/lessons'
import { locale, tr } from './lang'
import { useEffect, useState } from 'react'
import { COIN_PACKS, COLLECTION, collectible, keyOf, MISSIONS, shopToken, TOKEN_PACKS, type CoinPack, type LedgerRow, type TokenPack } from '../shared/economy'
import { artUrl } from './art'
import { LegalLink } from './Erase'
import { After, GoodCard, GoodModal, num, Price, Purse } from './Goods'
import { MarketPage } from './Market'
import { Offline } from './pages'
import { PassBand } from './Pass'
import { openPay, topup, trade, useOrder, useWallet } from './purse'
import { RoulettePage } from './Roulette'
import { play } from './sound'
import { native } from './env'
import { attempt } from './social'
import { api, toast, useStore } from './store'
import { Info, Modal, Segments } from './ui'

export const STALLS = ['shop', 'roulette', 'market'] as const
export type Stall = (typeof STALLS)[number]
const FACE: Record<Stall, { title: string; text: string; art: string }> = {
  shop: { title: 'Shop', text: tr`Isi Coin One, tukar ke Token One, atau langsung pilih item.`, art: 'koin-5' },
  roulette: { title: 'Magic Roulette', text: '', art: '' },
  market: { title: 'Market', text: tr`Jual beli item dengan pemain lain memakai Token One.`, art: 'token-4' },
}
/** Tiga menu ekonomi dalam satu tab: Shop, Magic Roulette, dan Market. */
export function ShopTab({ stall }: { stall: Stall }) {
  const { net } = useStore(), f = FACE[stall]
  const [log, setLog] = useState(false)
  const nav = <div className="toko-nav"><Segments label={tr`Bagian toko`} value={stall} options={[['shop', 'Shop'], ['roulette', 'Magic Roulette'], ['market', 'Market']]} onChange={(s) => { location.hash = s }} /><div className="toko-purse"><Purse />{net === 'online' && <button type="button" className="round" aria-label={tr`Riwayat saldo`} onClick={() => setLog(true)}><HistoryGlyph /></button>}</div></div>
  return (
    <div className={`page toko at-${stall}`}>
      {stall !== 'roulette' && <header className="hero"><div><div className="judul"><h1>{f.title}</h1><Info>{f.text}</Info></div></div><img className="tumpuk" src={artUrl(f.art)} alt="" draggable={false} /></header>}
      {stall === 'roulette' ? <RoulettePage nav={nav} /> : <>{nav}{net !== 'online' ? <Offline what={f.title} /> : stall === 'shop' ? <ShopPage /> : <MarketPage />}</>}
      {log && <LedgerModal onClose={() => setLog(false)} />}
    </div>
  )
}
const HistoryGlyph = () => <svg className="icon" viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500M4.500 4v4h4M12 8v4.500l3 1.800" /></svg>

const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`
function ShopPage() {
  const w = useWallet(), { profile } = useStore()
  const [busy, setBusy] = useState(''), [swap, setSwap] = useState<TokenPack | null>(null), [item, setItem] = useState<string | null>(null), [by, setBy] = useState<'coin' | 'token'>('coin')
  const coin = w?.coin ?? 0, token = w?.token ?? 0, goods = COLLECTION.filter((c) => c.coin), cur = item ? collectible(item)! : null
  const kind = by === 'coin' ? 'koin' : 'token', have = by === 'coin' ? coin : token, cost = cur ? (by === 'coin' ? cur.coin! : shopToken(cur)) : 0
  const { order, forget } = useOrder(), [pack, setPack] = useState<CoinPack | null>(null)
  // Kembali dari halaman bayar dengan tombol kembali memulihkan halaman apa adanya, jadi tombolnya dibuka lagi.
  useEffect(() => { const back = () => setBusy(''); addEventListener('pageshow', back); return () => removeEventListener('pageshow', back) }, [])
  const pay = (p: CoinPack) => { setBusy(p.id); void topup(p.id).then((r) => { if (r !== 'bayar' || native) setBusy(''); if (r) setPack(null); if (r === 'masuk') { play('promote'); toast(tr`Coin One masuk ke saldomu`) } }) }
  return <>
    <PassBand />
    <section>
      <header className="bar-head"><h2>{tr`Top up Coin One`}</h2><Info>{tr`Untuk membeli item di Shop dan memutar Magic Roulette.`}</Info></header>
      {!w?.topup ? <p className="note">{tr`Pembayaran sedang disiapkan, jadi top up belum dibuka.`}</p> : profile!.guest && <p className="note">{tr`Simpan akunmu ke email atau Google di Profil sebelum top up, supaya Coin One tidak hilang.`}</p>}
      {w?.topup && w.sandbox && <p className="note">{tr`Mode percobaan: halaman bayarnya contoh dan tidak memakai uang asli.`}</p>}
      {order && <div className="kosong menunggu"><img src={artUrl('koin')} alt="" /><div><b>{tr`Menunggu pembayaran`}</b><p>{tr`${num(order.coin)} Coin One seharga ${rupiah(order.price)}. Coin masuk otomatis setelah pembayaranmu diterima.`}</p><div className="row">{order.url && <button type="button" className="btn gold slim" onClick={() => void openPay(order.url!)}>{tr`Lanjutkan bayar`}</button>}<button type="button" className="btn plain slim" onClick={forget}>{tr`Sembunyikan`}</button></div></div></div>}
      <ul className="packs">{COIN_PACKS.map((p, i) => (
        <li key={p.id}><button type="button" className="pack" disabled={!w?.topup || !!busy} onClick={() => setPack(p)}>
          <img src={artUrl(`koin-${i + 1}`)} alt="" loading="lazy" draggable={false} />
          <b>{num(p.coin)}</b><small>{p.bonus ? tr`+${num(p.bonus)} bonus` : 'Coin One'}</small><span className="pack-price">{rupiah(p.price)}</span>
        </button></li>
      ))}</ul>
    </section>
    <section>
      <header className="bar-head"><h2>{tr`Tukar ke Token One`}</h2><Info>{tr`Untuk Market dan item di Shop. Token One tidak bisa ditukar kembali ke Coin One.`}</Info></header>
      <ul className="packs of-token">{TOKEN_PACKS.map((p, i) => (
        <li key={p.id}><button type="button" className="pack" onClick={() => setSwap(p)}>
          <img src={artUrl(`token-${i + 1}`)} alt="" loading="lazy" draggable={false} />
          <b>{num(p.token)}</b><small>Token One</small><span className="pack-price"><Price kind="koin" n={p.coin} was={coin < p.coin} /></span>
        </button></li>
      ))}</ul>
    </section>
    <section>
      <header className="bar-head"><h2>{tr`Item`}</h2><Info>{tr`Bayar dengan Coin One atau Token One. Langsung masuk ke Lemari, dan boleh kamu jual lagi di Market.`}</Info></header>
      <div className="goods">{goods.map((c) => <GoodCard key={keyOf(c)} c={c} onClick={() => { setItem(keyOf(c)); setBy(coin < c.coin! && token >= shopToken(c) ? 'token' : 'coin') }}><span className="dua-harga"><Price kind="koin" n={c.coin!} was={coin < c.coin!} /><Price kind="token" n={shopToken(c)} was={token < shopToken(c)} /></span></GoodCard>)}</div>
    </section>
    <p className="fine">{tr`Coin One dan Token One hanya berlaku di ChessOne dan tidak bisa diuangkan.`}</p>

    {cur && <GoodModal key={item} item={item!} title={tr`Beli item`} onClose={() => setItem(null)} act={{ label: have < cost ? (by === 'coin' ? tr`Coin One belum cukup` : tr`Token One belum cukup`) : <>{tr`Beli`}<Price kind={kind} n={cost} /></>, disabled: have < cost, run: () => trade('shop/item', { item, by }) }}>
      <Segments label={tr`Bayar dengan`} value={by} options={[['coin', 'Coin One'], ['token', 'Token One']]} onChange={setBy} />
      <After kind={kind} have={have} cost={cost} />
    </GoodModal>}
    {pack && <Modal title={tr`Top up Coin One`} onClose={() => setPack(null)} className="small tukar">
      <div className="tukar-row"><Price kind="koin" n={pack.coin + pack.bonus} /></div>
      <dl className="after"><div><dt>{tr`Harga`}</dt><dd><b>{rupiah(pack.price)}</b></dd></div><div><dt>{tr`Saldo setelahnya`}</dt><dd><Price kind="koin" n={coin + pack.coin + pack.bonus} /></dd></div></dl>
      <p>{tr`Pembayaran dibuka di halaman Midtrans. Coin One tidak bisa diuangkan kembali.`}</p>
      <p className="fine">{tr`Dengan membayar, kamu menyetujui`} <LegalLink to="syarat" />{tr`. Pemain di bawah 18 tahun perlu izin orang tua.`}</p>
      <button type="button" className="btn gold wide" disabled={profile!.guest || !!busy} onClick={() => pay(pack)}>{profile!.guest ? tr`Simpan akunmu dulu` : tr`Bayar ${rupiah(pack.price)}`}</button>
    </Modal>}
    {swap && <Modal title={tr`Tukar ke Token One`} onClose={() => setSwap(null)} className="small tukar">
      <div className="tukar-row"><Price kind="koin" n={swap.coin} /><i aria-hidden /><Price kind="token" n={swap.token} /></div>
      <p>{tr`Penukaran ini tidak bisa dibatalkan.`}</p><After kind="koin" have={coin} cost={swap.coin} />
      <button type="button" className="btn gold wide" disabled={coin < swap.coin || !!busy} onClick={() => { setBusy(swap.id); void trade('shop/token', { pack: swap.id }).then((d) => { setBusy(''); if (d) { play('promote'); toast(tr`${num(swap.token)} Token One masuk ke saldomu`); setSwap(null) } }) }}>{coin < swap.coin ? tr`Coin One belum cukup` : tr`Tukar`}</button>
    </Modal>}
  </>
}
const when = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
/** Keterangan satu baris buku kas. */
export const ledgerName = (r: LedgerRow) => {
  const c = collectible(r.note)?.name ?? ''
  return { topup: tr`Top up`, tukar: tr`Tukar ke Token One`, shop: c, roulette: tr`Magic Roulette, ${r.note} putaran`, misi: MISSIONS.find((m) => m.id === r.note)?.name ?? tr`Misi harian`, musim: tr`Hadiah Musim ${r.note}`, kelas: tr`Kelas catur: ${tr(CHAPTERS.find((x) => x.id === r.note)?.name ?? '')}`, beli: tr`Membeli ${c}`, jual: tr`${c} laku`, ajak: tr`Ajak teman: ${r.note}`, tiket: r.coin < 0 ? tr`Jalur emas Musim ${r.note}` : tr`Hadiah Tiket Musim ${r.note}`, admin: tr`Penyesuaian dari admin` }[r.kind]
}
function LedgerModal({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<LedgerRow[] | null>(null)
  useEffect(() => { void attempt(() => api<LedgerRow[]>('GET', '/api/ledger')).then((r) => (r ? setRows(r) : onClose())) }, [])
  const signed = (n: number) => `${n > 0 ? '+' : '−'}${num(Math.abs(n))}`
  return (
    <Modal title={tr`Riwayat saldo`} onClose={onClose}>
      {!rows ? <p className="empty">{tr`Memuat…`}</p> : !rows.length ? <p className="empty">{tr`Belum ada transaksi. Mulai dari misi harian.`}</p>
        : <ul className="kas">{rows.map((r, i) => <li key={i}><div><b>{ledgerName(r)}</b><small>{when.format(new Date(r.at))}</small></div><span>{r.coin !== 0 && <em className={r.coin > 0 ? 'naik' : ''}>{signed(r.coin)}<img className="keping" src={artUrl('koin-kecil')} alt="Coin One" /></em>}{r.token !== 0 && <em className={r.token > 0 ? 'naik' : ''}>{signed(r.token)}<img className="keping" src={artUrl('token-kecil')} alt="Token One" /></em>}</span></li>)}</ul>}
    </Modal>
  )
}
