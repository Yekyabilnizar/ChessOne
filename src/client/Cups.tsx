import { locale, tr } from './lang'
import { useEffect, useState } from 'react'
import type { CupView } from '../shared/protocol'
import { ACCESS, CUP_MIN, CUP_MINUTES, CUP_SIZES, CUP_WINDOWS, findMatch, FORMATS, roundsOf, sides, type Access, type CupMatch, type CupState, type Format } from '../shared/tourney'
import { artUrl } from './art'
import { Person, showPlayer } from './Community'
import { native, serverUrl } from './env'
import { connect, useLobby } from './net'
import { attempt, loadCups, useCups } from './social'
import { api, toast, useStore } from './store'
import { Big, Confirm, Icon, Modal, Segments } from './ui'

const when = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const cupTime = (iso: string) => when.format(new Date(iso))
const STATE: Record<CupState['status'], string> = { buka: tr`Pendaftaran dibuka`, jalan: tr`Sedang berjalan`, selesai: tr`Selesai`, batal: tr`Dibatalkan` }
const ACCESS_NAME: Record<Access, string> = { umum: tr`Umum`, kode: tr`Pakai kode`, klub: tr`Klubku` }
const go = (id: string | null) => { location.hash = id ? `turnamen=${id}` : 'turnamen' }

export function CupsTab({ open }: { open: string | null }) {
  const list = useCups(), [make, setMake] = useState(false), [code, setCode] = useState('')
  useEffect(() => { if (!open) void loadCups() }, [open])
  if (open) return <CupPage key={open} id={open} />
  const rows = (mine: boolean) => list!.filter((c) => c.mine === mine)
  return (
    <section className="stack-lg">
      <div className="cup-start">
        <div className="tile cup-new"><img className="cup-view" alt="" src={artUrl('latar-senja')} /><h2>{tr`Adakan turnamenmu sendiri`}</h2><p>{tr`Pilih format, waktu, jumlah pemain, dan jadwalnya. Undian, papan, dan klasemen berjalan otomatis.`}</p><button type="button" className="btn gilt" onClick={() => setMake(true)}><Icon n="plus" />{tr`Buat turnamen`}</button></div>
        <form className="tile" onSubmit={(e) => { e.preventDefault(); go(code.trim().toUpperCase()) }}>
          <h2>{tr`Punya undangan?`}</h2><label htmlFor="ccode">{tr`Kode turnamen`}</label>
          <div className="join"><input id="ccode" className="code" placeholder="ABC234" maxLength={6} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={code.trim().length !== 6}>{tr`Buka`}</button></div>
        </form>
      </div>
      {!list ? <p className="empty">{tr`Memuat turnamen…`}</p> : <>
        {rows(true).length > 0 && <div><h2>{tr`Turnamenmu`}</h2><CupList list={rows(true)} /></div>}
        <div><h2>{tr`Turnamen umum dan klub`}</h2>{rows(false).length ? <CupList list={rows(false)} /> : <p className="empty">{tr`Belum ada turnamen lain. Buat satu lalu ajak temanmu.`}</p>}</div>
      </>}
      {make && <MakeCup onClose={() => setMake(false)} />}
    </section>
  )
}
export const CupList = ({ list }: { list: NonNullable<ReturnType<typeof useCups>> }) => (
  <ul className="cups">{list.map((c) => <li key={c.id}><a href={`#turnamen=${c.id}`}><span className="cup-icon"><Icon n="cup" /></span>
    <span className="person-text"><b>{c.name}</b><small>{tr`${FORMATS[c.format].name}, ${c.minutes} menit, oleh ${c.host}`}</small></span>
    <span className={`state ${c.status}`}>{c.status === 'selesai' ? tr`Juara: ${c.champion ?? '-'}` : c.status === 'jalan' ? tr`Berjalan` : tr`${c.joined}/${c.size} pemain`}{c.status === 'buka' && c.startAt && <small>{cupTime(c.startAt)}</small>}</span></a></li>)}</ul>
)

function MakeCup({ onClose }: { onClose: () => void }) {
  const [r, setR] = useState({ name: '', blurb: '', format: 'gugur' as Format, minutes: 10 as number, window: 1440 as number, size: 8 as number, rounds: 4, access: 'umum' as Access, startAt: '' }), [busy, setBusy] = useState(false)
  const put = (x: Partial<typeof r>) => setR({ ...r, ...x })
  return (
    <Modal title={tr`Buat turnamen`} onClose={onClose}>
      <form className="cup-form" onSubmit={(e) => { e.preventDefault(); setBusy(true); void attempt(() => api<CupView>('POST', '/api/cups', { ...r, startAt: r.startAt ? new Date(r.startAt).toISOString() : null })).then((c) => { setBusy(false); if (c) { onClose(); go(c.id) } }) }}>
        <div><label htmlFor="tname">{tr`Nama turnamen`}</label><input id="tname" value={r.name} maxLength={32} autoFocus onChange={(e) => put({ name: e.target.value })} /></div>
        <div><span className="label">{tr`Format`}</span><Segments label={tr`Format`} value={r.format} options={(Object.keys(FORMATS) as Format[]).map((f) => [f, FORMATS[f].name] as [Format, string])} onChange={(format) => put({ format })} /><small>{FORMATS[r.format].blurb}</small></div>
        {r.format === 'swiss' && <div><label htmlFor="trounds">{tr`Jumlah ronde: ${r.rounds}`}</label><input id="trounds" type="range" min={3} max={7} value={r.rounds} onChange={(e) => put({ rounds: Number(e.target.value) })} /></div>}
        <div><span className="label">{tr`Pemain paling banyak`}</span><Segments label={tr`Pemain paling banyak`} value={r.size} options={CUP_SIZES.map((n) => [n, String(n)] as [number, string])} onChange={(size) => put({ size })} /></div>
        <div><span className="label">{tr`Menit tiap pemain`}</span><Segments label={tr`Menit tiap pemain`} value={r.minutes} options={CUP_MINUTES.map((n) => [n, String(n)] as [number, string])} onChange={(minutes) => put({ minutes })} /></div>
        <div><span className="label">{tr`Batas waktu tiap ronde`}</span><Segments label={tr`Batas waktu tiap ronde`} value={r.window} options={CUP_WINDOWS.map(([n, t]) => [n, t] as [number, string])} onChange={(window) => put({ window })} /><small>{tr`Kedua pemain harus bertanding sebelum batas ini. Yang tidak hadir dianggap kalah.`}</small></div>
        <div><span className="label">{tr`Siapa yang boleh ikut`}</span><Segments label={tr`Siapa yang boleh ikut`} value={r.access} options={ACCESS.map((a) => [a, ACCESS_NAME[a]] as [Access, string])} onChange={(access) => put({ access })} /></div>
        <div><label htmlFor="tstart">{tr`Jadwal mulai, boleh kosong`}</label><input id="tstart" type="datetime-local" value={r.startAt} onChange={(e) => put({ startAt: e.target.value })} /><small>{tr`Kalau kosong, kamu yang menekan tombol mulai.`}</small></div>
        <div><label htmlFor="tblurb">{tr`Keterangan atau hadiah, boleh kosong`}</label><input id="tblurb" value={r.blurb} maxLength={160} onChange={(e) => put({ blurb: e.target.value })} /></div>
        <button type="submit" className="btn gilt wide" disabled={busy || r.name.trim().length < 3}>{tr`Buat turnamen`}</button>
      </form>
    </Modal>
  )
}

const roundName = (s: CupState, i: number) => {
  const left = roundsOf(s) - i
  return s.rules.format !== 'gugur' ? tr`Ronde ${i + 1}` : left === 1 ? tr`Final` : left === 2 ? tr`Semifinal` : left === 3 ? tr`Perempat final` : tr`${2 ** left} besar`
}
const num = (n: number) => String(n).replace('.5', '½').replace(/^0½/, '½')

function CupPage({ id }: { id: string }) {
  const me = useStore().profile!, { cups, link } = useLobby()
  const [v, setV] = useState<CupView | null>(null), [gone, setGone] = useState(''), [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<'mundur' | 'batal' | null>(null), [rule, setRule] = useState<CupMatch | null>(null), [round, setRound] = useState<number | null>(null)
  const load = () => api<CupView>('GET', `/api/cup?id=${encodeURIComponent(id)}`).then(setV, (e) => setGone(e?.status ? e.message : tr`Tidak bisa menghubungi server.`))
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 20000); return () => clearInterval(t) }, [id, cups])
  const act = (path: string, body: object = {}) => { setBusy(true); return attempt(() => api<CupView>('POST', `/api/cups/${path}`, { id: v!.id, ...body })).then((d) => { setBusy(false); if (d) setV(d); else void load(); return d }) }
  if (!v) return <div className="empty"><p>{gone || tr`Membuka turnamen…`}</p><button type="button" className="btn plain" onClick={() => go(null)}>{tr`Semua turnamen`}</button></div>

  const host = v.owner === me.id, inside = v.players.includes(me.id), out = v.gone.includes(me.id), ko = v.rules.format === 'gugur'
  const name = (x: string | null) => (x ? v.cards[x]?.name ?? tr`Pemain` : tr`Lolos otomatis`)
  const mine = v.status === 'jalan' && !out ? findMatch(v, me.id) : null, foe = mine && (mine.w === me.id ? mine.b : mine.w), ready = !!mine?.ready.includes(me.id)
  const share = () => {
    const url = `${serverUrl}/#turnamen=${v.code ?? v.id}`, text = tr`Ikut ${v.rules.name} di ChessOne${v.code ? tr`, kode ${v.code}` : ''}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: v.rules.name, text, url }).catch(() => {})
    else navigator.clipboard.writeText(`${text}: ${url}`).then(() => toast(tr`Undangan disalin`), () => toast(tr`Tidak bisa menyalin di perangkat ini.`))
  }
  const shownRound = Math.min(round ?? v.rounds.length - 1, v.rounds.length - 1)
  return (
    <section className="stack-lg cup">
      <header className="tile cup-head"><Big n="majapahit-wk" />
        <a className="back" href="#turnamen"><Icon n="left" />{tr`Semua turnamen`}</a>
        <div><span className={`state ${v.status}`}>{STATE[v.status]}</span><h2>{v.rules.name}</h2><p>{v.rules.blurb || FORMATS[v.rules.format].blurb}</p></div>
        <ul className="rules"><li>{FORMATS[v.rules.format].name}</li><li>{tr`${v.rules.minutes} menit`}</li><li>{tr`${v.players.length}${v.status === 'buka' ? `/${v.rules.size}` : ''} pemain`}</li><li>{tr`Ronde ${CUP_WINDOWS.find((w) => w[0] === v.rules.window)?.[1]}`}</li>{v.club && <li>{tr`Klub ${v.club.name}`}</li>}<li>{tr`Panitia ${name(v.owner)}`}</li>{v.status === 'buka' && v.rules.startAt && <li>{tr`Mulai ${cupTime(v.rules.startAt)}`}</li>}</ul>
        <div className="acts">
          {v.status === 'buka' && !inside && <button type="button" className="btn gilt" disabled={busy || v.players.length >= v.rules.size} onClick={() => void api<CupView>('POST', '/api/cups/join', { id }).then((d) => { setV(d); toast(tr`Kamu terdaftar`) }, (e) => toast(e.message))}>{tr`Ikut turnamen`}</button>}
          {v.status === 'buka' && host && <button type="button" className="btn gold" disabled={busy || v.players.length < CUP_MIN} onClick={() => void act('start')}>{v.players.length < CUP_MIN ? tr`Butuh ${CUP_MIN} pemain` : tr`Mulai sekarang`}</button>}
          {(v.code || v.rules.access !== 'kode') && v.status !== 'batal' && <button type="button" className="btn plain" onClick={share}><Icon n="share" />{tr`Undang`}{v.code && <b className="code-tag">{v.code}</b>}</button>}
          {inside && !out && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('mundur')}>{tr`Mundur`}</button>}
          {host && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('batal')}>{tr`Batalkan`}</button>}
        </div>
      </header>

      {v.status === 'selesai' && v.champion && <button type="button" className="champion" onClick={() => showPlayer(v.champion!)}><Icon n="cup" /><span><small>{tr`Juara ${v.rules.name}`}</small><b>{name(v.champion)}</b></span></button>}

      {mine && foe && <div className={`tile duel ${ready ? 'on' : ''}`}>
        <div><small>{tr`${roundName(v, v.rounds.length - 1)}, kamu memegang ${mine.w === me.id ? tr`putih` : tr`hitam`}`}</small><h2>{tr`Lawanmu ${name(foe)}`}</h2>
          <p>{tr`${mine.live ? tr`Papannya sudah dibuka.` : mine.ready.includes(foe) ? tr`${name(foe)} sudah siap.` : ready ? tr`Papan terbuka sendiri begitu lawanmu siap. Jangan tutup aplikasinya.` : tr`Tekan siap saat kamu ada waktu bermain.`} Batasnya ${cupTime(v.rounds.at(-1)!.due)}.`}</p></div>
        {!mine.live && <button type="button" className={`btn ${ready ? 'ghost' : 'gilt'}`} disabled={busy || link !== 'on'} onClick={() => { connect(); void act('ready', { on: !ready }) }}>{ready ? tr`Batal siap` : tr`Aku siap`}</button>}
      </div>}
      {v.status === 'jalan' && inside && !out && !mine && <p className="note">{tr`Pertandinganmu di ronde ini sudah selesai. Ronde berikutnya diundi begitu semua papan selesai.`}</p>}

      {v.status === 'buka' ? <div><h2>{tr`Peserta`}</h2><ul className="people">{v.players.map((p) => v.cards[p] && <Person key={p} c={v.cards[p]} status={v.cards[p].status}>{p === v.owner && <span className="title">{tr`Panitia`}</span>}{host && p !== me.id && <button type="button" className="round" aria-label={tr`Keluarkan ${name(p)}`} onClick={() => void act('drop', { who: p })}><Icon n="close" /></button>}</Person>)}</ul></div>
        : v.rounds.length > 0 && <>
          {ko ? <div><h2>{tr`Bagan`}</h2><div className="bracket">{Array.from({ length: roundsOf(v) }, (_, i) => <div key={i} className="bracket-round"><h3>{roundName(v, i)}</h3><div>{(v.rounds[i]?.matches ?? Array.from({ length: 2 ** (roundsOf(v) - i - 1) }, () => null)).map((m, j) => <Match key={j} m={m} name={name} onRule={host && v.status === 'jalan' && i === v.rounds.length - 1 ? setRule : undefined} />)}</div></div>)}</div></div>
            : <div className="two">
              <div><h2>{tr`Klasemen`}</h2><table className="table-rank"><thead><tr><th>#</th><th>{tr`Pemain`}</th><th>{tr`Main`}</th><th>{tr`Poin`}</th></tr></thead><tbody>{v.table.map((t, i) => <tr key={t.id} className={`${t.id === me.id ? 'me' : ''} ${v.gone.includes(t.id) ? 'gone' : ''}`}><td>{i + 1}</td><td><button type="button" onClick={() => showPlayer(t.id)}>{name(t.id)}</button></td><td>{t.played}</td><td><b>{num(t.points)}</b></td></tr>)}</tbody></table></div>
              <div><header className="round-nav"><button type="button" className="round" aria-label={tr`Ronde sebelumnya`} disabled={shownRound < 1} onClick={() => setRound(shownRound - 1)}><Icon n="left" /></button><h2>{tr`Ronde ${shownRound + 1} dari ${roundsOf(v)}`}</h2><button type="button" className="round" aria-label={tr`Ronde berikutnya`} disabled={shownRound >= v.rounds.length - 1} onClick={() => setRound(shownRound + 1)}><Icon n="right" /></button></header>
                <div className="round-list">{v.rounds[shownRound].matches.map((m, i) => <Match key={i} m={m} name={name} onRule={host && v.status === 'jalan' && shownRound === v.rounds.length - 1 ? setRule : undefined} />)}</div></div>
            </div>}
        </>}
      {rule && <Modal title={tr`Tetapkan hasil`} onClose={() => setRule(null)} className="small"><p>{tr`Pakai ini kalau pemain sepakat atau ada yang tidak bisa hadir. Hasilnya tidak bisa diubah lagi.`}</p>{sides(rule).map((p) => <button key={p} type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: p }) }}>{tr`${name(p)} menang`}</button>)}{!ko && <button type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: 'seri' }) }}>{tr`Seri`}</button>}</Modal>}
      {ask && <Confirm title={ask === 'mundur' ? tr`Mundur dari turnamen?` : tr`Batalkan turnamen?`} text={ask === 'batal' ? tr`Turnamen ini ditutup untuk semua peserta dan tidak bisa dilanjutkan.` : v.status === 'buka' ? tr`Tempatmu akan dibuka untuk pemain lain.` : tr`Sisa pertandinganmu dianggap kalah.`} yes={ask === 'mundur' ? tr`Mundur` : tr`Batalkan turnamen`} onNo={() => setAsk(null)} onYes={() => { const a = ask; setAsk(null); void act(a === 'mundur' ? 'drop' : 'cancel') }} />}
    </section>
  )
}

const HOW = { main: '', bye: tr`Lolos otomatis`, absen: tr`Lawan tidak hadir`, panitia: tr`Keputusan panitia` }
function Match({ m, name, onRule }: { m: CupMatch | null; name: (x: string | null) => string; onRule?: (m: CupMatch) => void }) {
  if (!m) return <div className="match empty-match"><span>{tr`Menunggu`}</span><span>{tr`Menunggu`}</span></div>
  const score = (id: string | null) => (!m.win ? '' : m.win === id ? '1' : m.win === 'seri' ? '½' : '0')
  const last = m.games.at(-1)
  return (
    <div className={`match ${m.live ? 'live' : ''}`}>
      {[m.w, m.b].map((id, i) => <span key={i} className={m.win && m.win === id ? 'win' : ''}><i className={i ? 'b' : 'w'} />{name(id)}{m.ready.includes(id ?? '') && !m.win && <em>{tr`siap`}</em>}<b>{m.b && score(id)}</b></span>)}
      {(m.live || last || onRule && !m.win || m.how && HOW[m.how]) && <footer>{m.live ? tr`Sedang main` : m.how && HOW[m.how]}{last && m.how === 'main' && <a href={`#putar=${last}.${m.w}`}>{tr`Putar ulang`}</a>}{onRule && !m.win && !m.live && m.b && <button type="button" onClick={() => onRule(m)}>{tr`Tetapkan hasil`}</button>}</footer>}
    </div>
  )
}
