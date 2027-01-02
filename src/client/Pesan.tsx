import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CHAT_MAX, SYSTEM, type ChatLine, type ChatRow, type ChatView, type Inbox, type Notice } from '../shared/protocol'
import { showPlayer, STATUS } from './Community'
import { fromServer, lang, locale, tr } from './lang'
import { useLobby } from './net'
import { NotifAsk } from './Notif'
import { loadInbox, markSeen, unread, useInbox } from './inbox'
import { ReportButton } from './Report'
import { attempt, useFriends } from './social'
import { api, toast } from './store'
import { UpdateNews } from './Update'
import { newer, unreadUpdate, useUpdate } from './versi'
import { Confirm, Icon, Medal, Modal, Nama } from './ui'

const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }), long = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
const today = (d: Date) => d.toDateString() === new Date().toDateString()
const brief = (at: string) => { const d = new Date(at); return (today(d) ? clock : date).format(d) }
const textOf = (v: Notice['body']) => (typeof v === 'string' ? fromServer(v) : v[lang])
const Crown = () => <span className="cap"><Icon n="crown" /></span>

/** Tombol Pesan di lobi, dengan jumlah yang belum dibaca. */
export function InboxButton() {
  const n = unread(useInbox()) + unreadUpdate(useUpdate())
  return <a href="#pesan" className="round" aria-label={n ? tr`Pesan, ${n} belum dibaca` : tr`Pesan`} title={tr`Pesan`}><Icon n="mail" />{n > 0 && <i className="ping">{n > 99 ? '99+' : n}</i>}</a>
}

/** Halaman Pesan: daftar percakapan di kiri dan isinya di kanan; di HP satu per satu. */
export function MessagesTab({ open }: { open: string | null }) {
  const inbox = useInbox(), update = useUpdate(), [pick, setPick] = useState(false)
  useEffect(() => { void loadInbox() }, [])
  if (!inbox) return <p className="empty">{tr`Memuat pesan…`}</p>
  const news = inbox.notices[0]
  return (
    <div className={`pesan ${open ? 'buka' : ''}`}>
      <section className="pesan-daftar" aria-label={tr`Percakapan`}>
        <NotifAsk kind="chat" text={tr`Mau dikabari saat ada pesan baru?`} />
        <button type="button" className="btn gold" onClick={() => setPick(true)}><Icon n="edit" />{tr`Tulis pesan`}</button>
        <ul className="people">
          <li><a className="person" href={`#pesan=${SYSTEM}`} aria-current={open === SYSTEM ? 'page' : undefined}>
            <Crown /><span className="person-text"><b>ChessOne</b><small>{newer(update) ? tr`Versi baru sudah ada` : news ? (news.title ? news.title[lang] : textOf(news.body)) : tr`Pembaruan dan kabar akunmu`}</small></span>
            <Tail at={news?.at} n={inbox.unread + unreadUpdate(update)} />
          </a></li>
          {inbox.chats.map((c) => <Row key={c.card.id} c={c} on={open === c.card.id} />)}
        </ul>
        {inbox.chats.length === 0 && <p className="empty">{tr`Belum ada percakapan dengan pemain lain.`}</p>}
        {inbox.blocked.length > 0 && <Blocked list={inbox.blocked} />}
      </section>
      {open === SYSTEM ? <System inbox={inbox} /> : open ? <Talk key={open} id={open} /> : <p className="pesan-kosong empty">{tr`Pilih percakapan untuk membacanya.`}</p>}
      {pick && <Pick onClose={() => setPick(false)} />}
    </div>
  )
}
const Tail = ({ at, n }: { at?: string; n: number }) => <span className="ekor">{at && <time dateTime={at}>{brief(at)}</time>}{n > 0 && <i className="ping" aria-label={tr`${n} belum dibaca`}>{n > 99 ? '99+' : n}</i>}</span>
const Row = ({ c, on }: { c: ChatRow; on: boolean }) => (
  <li><a className="person" href={`#pesan=${c.card.id}`} aria-current={on ? 'page' : undefined}>
    <span className={`with-dot ${c.card.status ?? ''}`}><Medal cp={c.card.cp} frame={c.card.frame} /></span>
    <span className="person-text"><b><Nama h={c.card.honor}>{c.card.name}</Nama></b><small>{c.last.mine ? tr`Kamu: ${c.last.text}` : c.last.text}</small></span>
    <Tail at={c.last.at} n={c.unread} />
  </a></li>
)
const setBlock = (id: string, on: boolean) => attempt(() => api('POST', '/api/chat/block', { id, on })).then((ok) => { if (ok) void loadInbox(); return !!ok })
const Blocked = ({ list }: { list: Inbox['blocked'] }) => (
  <details className="blokir"><summary>{tr`Diblokir, ${list.length}`}</summary>
    <ul>{list.map((c) => <li key={c.id}><span>{c.name}</span><button type="button" className="btn plain slim" onClick={() => void setBlock(c.id, false)}>{tr`Buka blokir`}</button></li>)}</ul>
  </details>
)
/** Memilih teman untuk memulai percakapan. */
function Pick({ onClose }: { onClose: () => void }) {
  const list = useFriends()?.friends ?? []
  return (
    <Modal title={tr`Tulis pesan`} onClose={onClose} className="small">
      {list.length ? <ul className="people pilih">{list.map((c) => <li key={c.id}><a className="person" href={`#pesan=${c.id}`} onClick={onClose}><span className={`with-dot ${c.status}`}><Medal cp={c.cp} frame={c.frame} /></span><span className="person-text"><b>{c.name}</b><small>{STATUS[c.status]}</small></span></a></li>)}</ul>
        : <><p>{tr`Kamu bisa berkirim pesan dengan teman dan anggota klubmu. Tambah teman dulu, ya.`}</p><a className="btn gold wide" href="#teman" onClick={onClose}>{tr`Cari teman`}</a></>}
    </Modal>
  )
}

const Head = ({ children }: { children: React.ReactNode }) => <header><a href="#pesan" className="round kembali" aria-label={tr`Kembali ke daftar pesan`}><Icon n="left" /></a>{children}</header>

function System({ inbox }: { inbox: Inbox }) {
  const update = newer(useUpdate())
  useEffect(() => {
    const read = () => { if (!document.hidden && inbox.unread) markSeen(SYSTEM) }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [inbox.unread])
  return (
    <section className="obrolan" aria-label="ChessOne">
      <Head><Crown /><span className="person-text"><b>ChessOne</b><small>{tr`Pembaruan dan kabar akunmu`}</small></span></Head>
      <div className="isi">
        <UpdateNews />
        {inbox.notices.length === 0 && !update && <p className="empty">{tr`Belum ada kabar.`}</p>}
        {inbox.notices.map((n) => <article key={n.id} className="kabar">{n.title && <h3>{n.title[lang]}</h3>}<p>{textOf(n.body)}</p><footer><time dateTime={n.at}>{brief(n.at)}</time>{n.url?.startsWith('#') && <a href={n.url}>{tr`Buka`}<Icon n="right" /></a>}</footer></article>)}
      </div>
    </section>
  )
}

const merge = (a: ChatLine[], b: ChatLine[]) => [...new Map([...a, ...b].map((l) => [l.id, l])).values()].sort((x, y) => x.id - y.id)
function Talk({ id }: { id: string }) {
  const { chats, social, epoch } = useLobby(), [v, setV] = useState<ChatView | null>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false)
  const box = useRef<HTMLDivElement>(null), /** Jarak dari bawah yang dipertahankan saat pesan lama dimuat di atas. */ hold = useRef<number | null>(null), off = useRef(false)
  const load = () => attempt(() => api<ChatView>('GET', `/api/chat?id=${encodeURIComponent(id)}`)).then((d) => {
    if (off.current) return
    if (!d) { setV((old) => { if (!old) location.hash = 'pesan'; return old }); return }
    // Halaman lama yang sudah dimuat tetap ada, kecuali tertinggal lebih dari satu halaman.
    setV((old) => { const joined = !!old && old.lines.length > 0 && (!d.more || d.lines[0].id <= old.lines.at(-1)!.id); return joined ? { ...d, lines: merge(old.lines, d.lines), more: old.more } : d })
  })
  useEffect(() => { off.current = false; void load(); return () => { off.current = true } }, [chats, social, epoch])
  const last = v?.lines.at(-1)?.id ?? 0, heard = v?.lines.findLast((l) => !l.mine)?.id ?? 0
  useEffect(() => {
    const read = () => { if (!document.hidden && heard) markSeen(id, heard) }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [heard])
  useLayoutEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight }, [last])
  useLayoutEffect(() => { const b = box.current; if (b && hold.current !== null) { b.scrollTop = b.scrollHeight - hold.current; hold.current = null } }, [v?.lines[0]?.id])
  if (!v) return <section className="obrolan"><p className="empty">{tr`Membuka percakapan…`}</p></section>
  const older = () => void attempt(() => api<ChatView>('GET', `/api/chat?id=${encodeURIComponent(id)}&before=${v.lines[0].id}`)).then((d) => {
    if (!d || off.current) return
    const b = box.current; hold.current = b ? b.scrollHeight - b.scrollTop : null
    setV((old) => old && { ...old, lines: merge(d.lines, old.lines), more: d.more })
  })
  const say = () => {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    void attempt(() => api<ChatLine>('POST', '/api/chat', { to: id, text: body })).then((l) => {
      if (l) void loadInbox()
      if (off.current) return
      setBusy(false)
      if (l) { setText(''); setV((old) => old && { ...old, lines: merge(old.lines, [l]) }) } else void load()
    })
  }
  const block = (on: boolean) => { setAsk(false); void setBlock(id, on).then((ok) => { if (ok && !off.current) { void load(); toast(on ? tr`${v.card.name} diblokir` : tr`Blokir dibuka`) } }) }
  return (
    <section className="obrolan" aria-label={v.card.name}>
      <Head>
        <button type="button" className="person" onClick={() => showPlayer(id)}><span className={`with-dot ${v.card.status}`}><Medal cp={v.card.cp} frame={v.card.frame} /></span><span className="person-text"><b><Nama h={v.card.honor}>{v.card.name}</Nama></b><small>{STATUS[v.card.status]}</small></span></button>
        {!v.blocked && <button type="button" className="btn ghost slim" onClick={() => setAsk(true)}>{tr`Blokir`}</button>}
      </Head>
      <div className="isi" ref={box} role="log" tabIndex={0} aria-label={tr`Isi percakapan`}>
        {v.more && <button type="button" className="btn plain slim" onClick={older}>{tr`Pesan sebelumnya`}</button>}
        {v.lines.length === 0 && <p className="empty">{tr`Belum ada pesan. Sapa duluan!`}</p>}
        {v.lines.map((l, i) => { const d = new Date(l.at), prev = v.lines[i - 1]; return <Fragment key={l.id}>
          {(!prev || new Date(prev.at).toDateString() !== d.toDateString()) && <h3 className="hari">{today(d) ? tr`Hari ini` : long.format(d)}</h3>}
          <p className={`gelembung ${l.mine ? 'saya' : ''}`}>{l.text}<time dateTime={l.at}>{clock.format(d)}</time></p>
        </Fragment> })}
      </div>
      {v.lines.some((l) => !l.mine) && <div className="lapor-baris"><ReportButton who={{ id }} name={v.card.name} /></div>}
      {v.open ? <form onSubmit={(e) => { e.preventDefault(); say() }}>
        <textarea rows={1} aria-label={tr`Tulis pesan`} placeholder={tr`Tulis pesan`} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); say() } }} />
        <button type="submit" className="btn gold" disabled={busy || !text.trim()}>{tr`Kirim`}</button>
      </form> : v.blocked ? <div className="tutup"><p>{tr`Kamu memblokir pemain ini.`}</p><button type="button" className="btn plain slim" onClick={() => block(false)}>{tr`Buka blokir`}</button></div>
        : <div className="tutup"><p>{tr`Kalian perlu berteman atau satu klub untuk saling berkirim pesan.`}</p></div>}
      {ask && <Confirm title={tr`Blokir ${v.card.name}?`} text={tr`Kalian tidak lagi berteman, dan pemain ini tidak bisa mengirim pesan, menantang, atau menambahkanmu. Dia tidak diberi tahu.`} yes={tr`Blokir`} onNo={() => setAsk(false)} onYes={() => block(true)} />}
    </section>
  )
}
