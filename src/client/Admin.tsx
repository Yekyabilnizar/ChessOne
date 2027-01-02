/** Halaman admin, hanya untuk pengelola dan hanya berbahasa Indonesia. Setiap data dan tombolnya diperiksa lagi oleh server. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ADJUST_MAX, REASON_MAX, REASON_MIN, type AdminLedgerRow, type AdminLogRow, type AdminOrder, type AdminPlayer, type AdminPlayerView, type AdminSummary, type OrderStatus, type Page, type PlayerSort } from '../shared/admin'
import { levelOf } from '../shared/progress'
import { uuid } from './env'
import { Health } from './AdminHealth'
import { FairReview } from './Fair'
import { Money } from './Goods'
import { Offline } from './pages'
import { ledgerName } from './Shop'
import { attempt } from './social'
import { api, toast, useStore } from './store'
import { Icon, Modal, Segments } from './ui'
import './admin.css'

const num = (n: number) => n.toLocaleString('id-ID'), rp = (n: number) => `Rp${num(n)}`
const time = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const when = (at: string) => time.format(new Date(at))
const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const get = <T,>(path: string) => api<T>('GET', `/api/admin/${path}`)

/** Bagian halaman admin. Untuk menambah bagian, cukup tambah satu baris di sini; alamatnya #admin=id. */
const SECTIONS: { id: string; name: string; view: (key: string) => ReactNode }[] = [
  { id: 'ringkasan', name: 'Ringkasan', view: () => <Summary /> },
  { id: 'pemain', name: 'Pemain', view: (id) => (id ? <Player key={id} id={id} /> : <Players />) },
  { id: 'topup', name: 'Top up', view: () => <Orders /> },
  { id: 'error', name: 'Error', view: () => <Health /> },
  { id: 'laporan', name: 'Laporan', view: () => <FairReview /> },
  { id: 'catatan', name: 'Catatan', view: () => <Log /> },
]

export function AdminPage({ at }: { at: string }) {
  const { token, net } = useStore(), [ok, setOk] = useState<boolean | null>(null), [id, key = ''] = at.split('.')
  const now = SECTIONS.find((s) => s.id === id) ?? SECTIONS[0]
  useEffect(() => { if (token && net === 'online') void attempt(() => get<{ admin: boolean }>('me')).then((r) => r && setOk(r.admin)) }, [token, net])
  return (
    <main className="admin">
      <header className="adm-head"><h1>Admin</h1><a className="btn slim" href="#profil"><Icon n="left" />Kembali ke game</a></header>
      {net !== 'online' ? <Offline what="Halaman admin" /> : ok === null ? <p className="empty">Memuat…</p> : !ok ? <p className="note">Akun ini tidak punya akses ke halaman admin. Masuk dengan email yang diisi di ADMIN_EMAIL.</p> : <>
        <Segments label="Bagian admin" value={now.id} options={SECTIONS.map((s) => [s.id, s.name])} onChange={(v) => { location.hash = `admin=${v}` }} />
        {now.view(key)}
      </>}
    </main>
  )
}

/** Memuat satu data; `again` memuat ulang tanpa mengosongkan layar. */
function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null), [failed, setFailed] = useState(false), [n, setN] = useState(0)
  useEffect(() => { let gone = false; setFailed(false); void attempt(() => get<T>(path)).then((d) => { if (!gone) { if (d) setData(d); else setFailed(true) } }); return () => { gone = true } }, [path, n])
  return { data, failed, again: () => setN((x) => x + 1) }
}
const Wait = ({ failed, again }: { failed: boolean; again: () => void }) => failed ? <div className="empty"><p>Datanya belum bisa dimuat.</p><button type="button" className="btn slim" onClick={again}>Coba lagi</button></div> : <p className="empty">Memuat…</p>

/** Daftar berhalaman. `path` yang berubah memulai lagi dari atas. */
export function List<T>({ path, empty, row }: { path: string; empty: string; row: (r: T, again: () => void) => ReactNode }) {
  const [page, setPage] = useState({ path, n: 0 }), n = page.path === path ? page.n : 0
  const { data, failed, again } = useData<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${n}`)
  if (!data) return <Wait failed={failed} again={again} />
  return <>
    {data.rows.length ? <ul className="adm-list">{data.rows.map((r) => row(r, again))}</ul> : <p className="empty">{empty}</p>}
    {(n > 0 || data.more) && <div className="adm-pages"><button type="button" className="btn slim" disabled={!n} onClick={() => setPage({ path, n: n - 1 })}>Sebelumnya</button><span>Halaman {n + 1}</span><button type="button" className="btn slim" disabled={!data.more} onClick={() => setPage({ path, n: n + 1 })}>Berikutnya</button></div>}
  </>
}
const Delta = ({ coin, token }: { coin: number; token: number }) => <span className="adm-delta">{([['koin', coin], ['token', token]] as const).map(([k, v]) => v !== 0 && <em key={k} className={v > 0 ? 'naik' : 'turun'}>{v > 0 ? '+' : '−'}{num(Math.abs(v))}<Money kind={k} /></em>)}</span>
const Purse = ({ coin, token }: { coin: number; token: number }) => <span className="adm-delta"><em>{num(coin)}<Money kind="koin" /></em><em>{num(token)}<Money kind="token" /></em></span>

/* ---------- Ringkasan ---------- */
const PAY = { live: 'Pembayaran memakai uang asli.', sandbox: 'Pembayaran masih percobaan (sandbox), khusus penguji.', tutup: 'Top up tertutup karena Midtrans belum tersambung.' }
function Summary() {
  const { data: s, failed, again } = useData<AdminSummary>('summary')
  if (!s) return <Wait failed={failed} again={again} />
  const groups: [string, [string, string][]][] = [
    ['Pendapatan', [['Bulan ini', rp(s.income.month)], ['Seluruhnya', rp(s.income.total)], ['Pesanan lunas', num(s.income.orders)], ['Belum dibayar', num(s.waiting)]]],
    ['Pemain', [['Terdaftar', num(s.players.total)], ['Akun tersimpan', num(s.players.saved)], ['Baru, 7 hari', num(s.players.week)], ['Bermain, 24 jam', num(s.players.active)], ['Online sekarang', num(s.players.online)]]],
    ['Saldo semua pemain', [['Coin One', num(s.supply.coin)], ['Token One', num(s.supply.token)]]],
  ]
  return <>
    <p className="note">{PAY[s.pay]} Pendapatan hanya menghitung pesanan uang asli yang lunas, sebelum biaya Midtrans dan pengembalian dana.</p>
    {s.broken > 0 && <p className="note adm-awas">{num(s.broken)} pemain punya saldo yang tidak cocok dengan buku kasnya. Ini tidak seharusnya terjadi; periksa sebelum mengubah saldo siapa pun.</p>}
    {groups.map(([name, list]) => <section key={name} className="adm-group"><h2>{name}</h2><dl>{list.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>)}
  </>
}

/* ---------- Pemain ---------- */
/** Pencarian terakhir, supaya tetap ada saat kembali dari satu pemain. */
const last = { q: '', sort: 'baru' as PlayerSort }
function Players() {
  const [text, setText] = useState(last.q), [q, setQ] = useState(last.q), [sort, setSort] = useState(last.sort)
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t) }, [text])
  useEffect(() => { last.q = q; last.sort = sort }, [q, sort])
  return <>
    <form className="adm-cari" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()) }}>
      <label htmlFor="adm-q">Cari nama, kode teman, nomor pesanan, atau email lengkap</label>
      <input id="adm-q" type="search" value={text} maxLength={120} autoComplete="off" onChange={(e) => setText(e.target.value)} />
    </form>
    <Segments label="Urutan" value={sort} options={[['baru', 'Terbaru'], ['coin', 'Coin terbanyak'], ['token', 'Token terbanyak']]} onChange={setSort} />
    <List<AdminPlayer> path={`players?sort=${sort}&q=${encodeURIComponent(q)}`} empty="Tidak ada pemain yang cocok." row={(p) => (
      <li key={p.id}><a href={`#admin=pemain.${p.id}`}><div><b>{p.name}</b><small>{p.guest ? 'Tamu' : p.email ?? 'Akun Google'}, daftar {date.format(new Date(p.at))}</small></div><Purse coin={p.coin} token={p.token} /><Icon n="right" /></a></li>
    )} />
  </>
}
function Player({ id }: { id: string }) {
  const { data: p, failed, again } = useData<AdminPlayerView>(`player?id=${id}`)
  const [email, setEmail] = useState<string | null>(null), [edit, setEdit] = useState(false), [fresh, setFresh] = useState(0)
  const reload = () => { again(); setFresh((n) => n + 1) }
  if (!p) return <><Back /><Wait failed={failed} again={again} /></>
  const off = p.sum.coin !== p.coin || p.sum.token !== p.token
  return <>
    <Back />
    <section className="adm-player">
      <header><div><h2>{p.name}</h2><small>{p.guest ? 'Akun tamu, belum tersimpan' : p.email ? <>{email ?? p.email}{!email && <button type="button" className="adm-link" onClick={() => void attempt(() => api<{ email: string | null }>('POST', '/api/admin/email', { id })).then((r) => r && setEmail(r.email))}>Tampilkan email</button>}</> : 'Akun Google'}</small></div>
        <button type="button" className="btn gold" onClick={() => setEdit(true)}><Icon n="edit" />Ubah saldo</button></header>
      <dl>{([['Coin One', num(p.coin)], ['Token One', num(p.token)], ['Level', num(levelOf(p.xp))], ['Chess Point', num(p.cp)], ['Pertandingan', num(p.games)], ['Kode teman', p.code ?? 'Belum dibuat'], ['Daftar', when(p.at)], ['Terakhir bermain', p.lastGame ? when(p.lastGame) : 'Belum pernah']] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {off && <p className="note adm-awas">Saldonya tidak cocok dengan buku kas, yang jumlahnya {num(p.sum.coin)} Coin One dan {num(p.sum.token)} Token One.</p>}
    </section>
    <section><h2>Top up</h2><OrderList key={fresh} path={`orders?id=${id}`} empty="Belum pernah top up." onDone={reload} /></section>
    <section><h2>Riwayat saldo</h2><List<AdminLedgerRow> key={fresh} path={`ledger?id=${id}`} empty="Belum ada transaksi." row={(r) => (
      <li key={`${r.at}${r.kind}${r.note}${r.coin}${r.token}`}><div><b>{ledgerName(r)}</b><small>{when(r.at)}{r.reason && <>. Alasan: {r.reason}</>}</small></div><Delta coin={r.coin} token={r.token} /></li>
    )} /></section>
    {edit && <Adjust p={p} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload() }} />}
  </>
}
const Back = () => <a className="adm-back" href="#admin=pemain"><Icon n="left" />Semua pemain</a>

function Adjust({ p, onClose, onDone }: { p: AdminPlayer; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<'coin' | 'token'>('coin'), [way, setWay] = useState<1 | -1>(1), [text, setText] = useState(''), [reason, setReason] = useState(''), [busy, setBusy] = useState(false)
  // Tandanya hanya berganti bila isinya berubah, jadi menekan tombol lagi setelah koneksi putus tidak mengubah saldo dua kali.
  const sent = useRef({ what: '', ref: '' })
  const n = Number(text.replace(/\./g, '')) || 0, after = p[kind] + way * n, max = ADJUST_MAX[kind], why = reason.trim(), name = kind === 'coin' ? 'Coin One' : 'Token One'
  const wrong = n > max ? `Sekali ubah paling banyak ${num(max)} ${name}.` : after < 0 ? `Saldonya hanya ${num(p[kind])} ${name}.` : ''
  const go = async () => {
    const body = { id: p.id, [kind]: way * n, reason: why }, what = JSON.stringify(body)
    if (sent.current.what !== what) sent.current = { what, ref: uuid() }
    setBusy(true)
    const r = await attempt(() => api<AdminPlayerView>('POST', '/api/admin/adjust', { ...body, ref: sent.current.ref }))
    setBusy(false)
    if (r) { toast(`Saldo ${p.name} sekarang ${num(r[kind])} ${name}`); onDone() }
  }
  return (
    <Modal title="Ubah saldo" onClose={onClose} className="small">
      <form className="adm-ubah" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <Segments label="Mata uang" value={kind} options={[['coin', 'Coin One'], ['token', 'Token One']]} onChange={setKind} />
        <Segments label="Arah" value={way} options={[[1, 'Tambah'], [-1, 'Kurangi']]} onChange={setWay} />
        <label htmlFor="adm-n">Jumlah</label>
        <input id="adm-n" inputMode="numeric" autoComplete="off" value={text} onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 7); setText(d && num(Number(d))) }} />
        <label htmlFor="adm-why">Alasan, hanya terlihat di halaman admin</label>
        <input id="adm-why" maxLength={REASON_MAX} autoComplete="off" value={reason} onChange={(e) => setReason(e.target.value)} />
        <dl className="after"><div><dt>Saldo {p.name}</dt><dd>{num(p[kind])}</dd></div><div><dt>Setelah diubah</dt><dd>{num(after)}</dd></div></dl>
        {wrong && <p className="adm-salah" role="alert">{wrong}</p>}
        <button type="submit" className="btn gold wide" disabled={!n || !!wrong || why.length < REASON_MIN || busy}>{way > 0 ? 'Tambah' : 'Kurangi'} {n > 0 && num(n)} {name}</button>
      </form>
    </Modal>
  )
}

/* ---------- Top up ---------- */
const STATUS: Record<OrderStatus, string> = { menunggu: 'Belum dibayar', lunas: 'Lunas', batal: 'Batal' }
function OrderList({ path, empty, onDone, who }: { path: string; empty: string; onDone?: () => void; who?: boolean }) {
  const [busy, setBusy] = useState('')
  const check = async (o: AdminOrder, again: () => void) => {
    setBusy(o.id)
    const r = await attempt(() => api<{ status: OrderStatus; fresh: boolean }>('POST', '/api/admin/order', { id: o.id }))
    setBusy('')
    if (!r) return
    toast(r.fresh ? `Sudah dibayar. ${num(o.coin)} Coin One masuk ke saldo pemain.` : `Status di Midtrans: ${STATUS[r.status].toLowerCase()}`)
    again(); if (r.fresh) onDone?.()
  }
  return <List<AdminOrder> path={path} empty={empty} row={(o, again) => (
    <li key={o.id} className="adm-order"><div><b>{who && <>{o.user ? <a href={`#admin=pemain.${o.user}`}>{o.name}</a> : 'Akun dihapus'}, </>}{num(o.coin)} Coin One, {rp(o.price)}</b><small>{when(o.at)}{o.paidAt && `, lunas ${when(o.paidAt)}`}</small><small className="adm-id">{o.id}</small></div>
      <span className={`adm-status of-${o.status}`}>{STATUS[o.status]}{!o.live && ' (percobaan)'}</span>
      {o.status !== 'lunas' && <button type="button" className="btn slim" disabled={!!busy} onClick={() => void check(o, again)}>{busy === o.id ? 'Memeriksa…' : 'Periksa ke Midtrans'}</button>}</li>
  )} />
}
function Orders() {
  const [status, setStatus] = useState<OrderStatus | 'semua'>('semua')
  return <>
    <Segments label="Status pesanan" value={status} options={[['semua', 'Semua'], ['menunggu', 'Belum dibayar'], ['lunas', 'Lunas'], ['batal', 'Batal']]} onChange={setStatus} />
    <p className="fine">Pemain sudah membayar tetapi coinnya belum masuk? Tekan Periksa ke Midtrans. Coin masuk sendiri bila pembayarannya memang tercatat.</p>
    <OrderList who path={`orders?status=${status === 'semua' ? '' : status}`} empty="Tidak ada pesanan." />
  </>
}

/* ---------- Catatan ---------- */
const ACTION: Record<AdminLogRow['action'], string> = { saldo: 'Ubah saldo', pesanan: 'Periksa pesanan', email: 'Buka email', tinjau: 'Tinjau laporan' }
const Log = () => <>
  <p className="fine">Semua yang dilakukan lewat halaman ini. Catatannya tidak bisa diubah atau dihapus dari sini.</p>
  <List<AdminLogRow> path="log" empty="Belum ada catatan." row={(r) => (
    <li key={r.id}><div><b>{ACTION[r.action]}: {r.user ? <a href={`#admin=pemain.${r.user}`}>{r.name}</a> : 'akun yang sudah dihapus'}</b><small>{r.reason}</small><small>{when(r.at)}, oleh {r.admin ?? 'admin yang akunnya sudah dihapus'}</small></div><Delta coin={r.coin} token={r.token} /></li>
  )} />
</>
