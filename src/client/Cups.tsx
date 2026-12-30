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

const when = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const cupTime = (iso: string) => when.format(new Date(iso))
const STATE: Record<CupState['status'], string> = { buka: 'Pendaftaran dibuka', jalan: 'Sedang berjalan', selesai: 'Selesai', batal: 'Dibatalkan' }
const ACCESS_NAME: Record<Access, string> = { umum: 'Umum', kode: 'Pakai kode', klub: 'Klubku' }
const go = (id: string | null) => { location.hash = id ? `turnamen=${id}` : 'turnamen' }

export function CupsTab({ open }: { open: string | null }) {
  const list = useCups(), [make, setMake] = useState(false), [code, setCode] = useState('')
  useEffect(() => { if (!open) void loadCups() }, [open])
  if (open) return <CupPage key={open} id={open} />
  const rows = (mine: boolean) => list!.filter((c) => c.mine === mine)
  return (
    <section className="stack-lg">
      <div className="cup-start">
        <div className="tile cup-new"><img className="cup-view" alt="" src={artUrl('latar-senja')} /><h2>Adakan turnamenmu sendiri</h2><p>Pilih format, waktu, jumlah pemain, dan jadwalnya. Undian, papan, dan klasemen berjalan otomatis.</p><button type="button" className="btn gilt" onClick={() => setMake(true)}><Icon n="plus" />Buat turnamen</button></div>
        <form className="tile" onSubmit={(e) => { e.preventDefault(); go(code.trim().toUpperCase()) }}>
          <h2>Punya undangan?</h2><label htmlFor="ccode">Kode turnamen</label>
          <div className="join"><input id="ccode" className="code" placeholder="ABC234" maxLength={6} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={code.trim().length !== 6}>Buka</button></div>
        </form>
      </div>
      {!list ? <p className="empty">Memuat turnamen…</p> : <>
        {rows(true).length > 0 && <div><h2>Turnamenmu</h2><CupList list={rows(true)} /></div>}
        <div><h2>Turnamen umum dan klub</h2>{rows(false).length ? <CupList list={rows(false)} /> : <p className="empty">Belum ada turnamen lain. Buat satu lalu ajak temanmu.</p>}</div>
      </>}
      {make && <MakeCup onClose={() => setMake(false)} />}
    </section>
  )
}
export const CupList = ({ list }: { list: NonNullable<ReturnType<typeof useCups>> }) => (
  <ul className="cups">{list.map((c) => <li key={c.id}><a href={`#turnamen=${c.id}`}><span className="cup-icon"><Icon n="cup" /></span>
    <span className="person-text"><b>{c.name}</b><small>{FORMATS[c.format].name}, {c.minutes} menit, oleh {c.host}</small></span>
    <span className={`state ${c.status}`}>{c.status === 'selesai' ? `Juara: ${c.champion ?? '-'}` : c.status === 'jalan' ? 'Berjalan' : `${c.joined}/${c.size} pemain`}{c.status === 'buka' && c.startAt && <small>{cupTime(c.startAt)}</small>}</span></a></li>)}</ul>
)

function MakeCup({ onClose }: { onClose: () => void }) {
  const [r, setR] = useState({ name: '', blurb: '', format: 'gugur' as Format, minutes: 10 as number, window: 1440 as number, size: 8 as number, rounds: 4, access: 'umum' as Access, startAt: '' }), [busy, setBusy] = useState(false)
  const put = (x: Partial<typeof r>) => setR({ ...r, ...x })
  return (
    <Modal title="Buat turnamen" onClose={onClose}>
      <form className="cup-form" onSubmit={(e) => { e.preventDefault(); setBusy(true); void attempt(() => api<CupView>('POST', '/api/cups', { ...r, startAt: r.startAt ? new Date(r.startAt).toISOString() : null })).then((c) => { setBusy(false); if (c) { onClose(); go(c.id) } }) }}>
        <div><label htmlFor="tname">Nama turnamen</label><input id="tname" value={r.name} maxLength={32} autoFocus onChange={(e) => put({ name: e.target.value })} /></div>
        <div><span className="label">Format</span><Segments label="Format" value={r.format} options={(Object.keys(FORMATS) as Format[]).map((f) => [f, FORMATS[f].name] as [Format, string])} onChange={(format) => put({ format })} /><small>{FORMATS[r.format].blurb}</small></div>
        {r.format === 'swiss' && <div><label htmlFor="trounds">Jumlah ronde: {r.rounds}</label><input id="trounds" type="range" min={3} max={7} value={r.rounds} onChange={(e) => put({ rounds: Number(e.target.value) })} /></div>}
        <div><span className="label">Pemain paling banyak</span><Segments label="Pemain paling banyak" value={r.size} options={CUP_SIZES.map((n) => [n, String(n)] as [number, string])} onChange={(size) => put({ size })} /></div>
        <div><span className="label">Menit tiap pemain</span><Segments label="Menit tiap pemain" value={r.minutes} options={CUP_MINUTES.map((n) => [n, String(n)] as [number, string])} onChange={(minutes) => put({ minutes })} /></div>
        <div><span className="label">Batas waktu tiap ronde</span><Segments label="Batas waktu tiap ronde" value={r.window} options={CUP_WINDOWS.map(([n, t]) => [n, t] as [number, string])} onChange={(window) => put({ window })} /><small>Kedua pemain harus bertanding sebelum batas ini. Yang tidak hadir dianggap kalah.</small></div>
        <div><span className="label">Siapa yang boleh ikut</span><Segments label="Siapa yang boleh ikut" value={r.access} options={ACCESS.map((a) => [a, ACCESS_NAME[a]] as [Access, string])} onChange={(access) => put({ access })} /></div>
        <div><label htmlFor="tstart">Jadwal mulai, boleh kosong</label><input id="tstart" type="datetime-local" value={r.startAt} onChange={(e) => put({ startAt: e.target.value })} /><small>Kalau kosong, kamu yang menekan tombol mulai.</small></div>
        <div><label htmlFor="tblurb">Keterangan atau hadiah, boleh kosong</label><input id="tblurb" value={r.blurb} maxLength={160} onChange={(e) => put({ blurb: e.target.value })} /></div>
        <button type="submit" className="btn gilt wide" disabled={busy || r.name.trim().length < 3}>Buat turnamen</button>
      </form>
    </Modal>
  )
}

const roundName = (s: CupState, i: number) => {
  const left = roundsOf(s) - i
  return s.rules.format !== 'gugur' ? `Ronde ${i + 1}` : left === 1 ? 'Final' : left === 2 ? 'Semifinal' : left === 3 ? 'Perempat final' : `${2 ** left} besar`
}
const num = (n: number) => String(n).replace('.5', '½').replace(/^0½/, '½')

function CupPage({ id }: { id: string }) {
  const me = useStore().profile!, { cups, link } = useLobby()
  const [v, setV] = useState<CupView | null>(null), [gone, setGone] = useState(''), [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<'mundur' | 'batal' | null>(null), [rule, setRule] = useState<CupMatch | null>(null), [round, setRound] = useState<number | null>(null)
  const load = () => api<CupView>('GET', `/api/cup?id=${encodeURIComponent(id)}`).then(setV, (e) => setGone(e?.status ? e.message : 'Tidak bisa menghubungi server.'))
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 20000); return () => clearInterval(t) }, [id, cups])
  const act = (path: string, body: object = {}) => { setBusy(true); return attempt(() => api<CupView>('POST', `/api/cups/${path}`, { id: v!.id, ...body })).then((d) => { setBusy(false); if (d) setV(d); else void load(); return d }) }
  if (!v) return <div className="empty"><p>{gone || 'Membuka turnamen…'}</p><button type="button" className="btn plain" onClick={() => go(null)}>Semua turnamen</button></div>

  const host = v.owner === me.id, inside = v.players.includes(me.id), out = v.gone.includes(me.id), ko = v.rules.format === 'gugur'
  const name = (x: string | null) => (x ? v.cards[x]?.name ?? 'Pemain' : 'Lolos otomatis')
  const mine = v.status === 'jalan' && !out ? findMatch(v, me.id) : null, foe = mine && (mine.w === me.id ? mine.b : mine.w), ready = !!mine?.ready.includes(me.id)
  const share = () => {
    const url = `${serverUrl}/#turnamen=${v.code ?? v.id}`, text = `Ikut ${v.rules.name} di ChessOne${v.code ? `, kode ${v.code}` : ''}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: v.rules.name, text, url }).catch(() => {})
    else navigator.clipboard.writeText(`${text}: ${url}`).then(() => toast('Undangan disalin'), () => toast('Tidak bisa menyalin di perangkat ini.'))
  }
  const shownRound = Math.min(round ?? v.rounds.length - 1, v.rounds.length - 1)
  return (
    <section className="stack-lg cup">
      <header className="tile cup-head"><Big n="majapahit-wk" />
        <a className="back" href="#turnamen"><Icon n="left" />Semua turnamen</a>
        <div><span className={`state ${v.status}`}>{STATE[v.status]}</span><h2>{v.rules.name}</h2><p>{v.rules.blurb || FORMATS[v.rules.format].blurb}</p></div>
        <ul className="rules"><li>{FORMATS[v.rules.format].name}</li><li>{v.rules.minutes} menit</li><li>{v.players.length}{v.status === 'buka' ? `/${v.rules.size}` : ''} pemain</li><li>Ronde {CUP_WINDOWS.find((w) => w[0] === v.rules.window)?.[1]}</li>{v.club && <li>Klub {v.club.name}</li>}<li>Panitia {name(v.owner)}</li>{v.status === 'buka' && v.rules.startAt && <li>Mulai {cupTime(v.rules.startAt)}</li>}</ul>
        <div className="acts">
          {v.status === 'buka' && !inside && <button type="button" className="btn gilt" disabled={busy || v.players.length >= v.rules.size} onClick={() => void api<CupView>('POST', '/api/cups/join', { id }).then((d) => { setV(d); toast('Kamu terdaftar') }, (e) => toast(e.message))}>Ikut turnamen</button>}
          {v.status === 'buka' && host && <button type="button" className="btn gold" disabled={busy || v.players.length < CUP_MIN} onClick={() => void act('start')}>{v.players.length < CUP_MIN ? `Butuh ${CUP_MIN} pemain` : 'Mulai sekarang'}</button>}
          {(v.code || v.rules.access !== 'kode') && v.status !== 'batal' && <button type="button" className="btn plain" onClick={share}><Icon n="share" />Undang{v.code && <b className="code-tag">{v.code}</b>}</button>}
          {inside && !out && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('mundur')}>Mundur</button>}
          {host && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('batal')}>Batalkan</button>}
        </div>
      </header>

      {v.status === 'selesai' && v.champion && <button type="button" className="champion" onClick={() => showPlayer(v.champion!)}><Icon n="cup" /><span><small>Juara {v.rules.name}</small><b>{name(v.champion)}</b></span></button>}

      {mine && foe && <div className={`tile duel ${ready ? 'on' : ''}`}>
        <div><small>{roundName(v, v.rounds.length - 1)}, kamu memegang {mine.w === me.id ? 'putih' : 'hitam'}</small><h2>Lawanmu {name(foe)}</h2>
          <p>{mine.live ? 'Papannya sudah dibuka.' : mine.ready.includes(foe) ? `${name(foe)} sudah siap.` : ready ? 'Papan terbuka sendiri begitu lawanmu siap. Jangan tutup aplikasinya.' : 'Tekan siap saat kamu ada waktu bermain.'} Batasnya {cupTime(v.rounds.at(-1)!.due)}.</p></div>
        {!mine.live && <button type="button" className={`btn ${ready ? 'ghost' : 'gilt'}`} disabled={busy || link !== 'on'} onClick={() => { connect(); void act('ready', { on: !ready }) }}>{ready ? 'Batal siap' : 'Aku siap'}</button>}
      </div>}
      {v.status === 'jalan' && inside && !out && !mine && <p className="note">Pertandinganmu di ronde ini sudah selesai. Ronde berikutnya diundi begitu semua papan selesai.</p>}

      {v.status === 'buka' ? <div><h2>Peserta</h2><ul className="people">{v.players.map((p) => v.cards[p] && <Person key={p} c={v.cards[p]} status={v.cards[p].status}>{p === v.owner && <span className="title">Panitia</span>}{host && p !== me.id && <button type="button" className="round" aria-label={`Keluarkan ${name(p)}`} onClick={() => void act('drop', { who: p })}><Icon n="close" /></button>}</Person>)}</ul></div>
        : v.rounds.length > 0 && <>
          {ko ? <div><h2>Bagan</h2><div className="bracket">{Array.from({ length: roundsOf(v) }, (_, i) => <div key={i} className="bracket-round"><h3>{roundName(v, i)}</h3><div>{(v.rounds[i]?.matches ?? Array.from({ length: 2 ** (roundsOf(v) - i - 1) }, () => null)).map((m, j) => <Match key={j} m={m} name={name} onRule={host && v.status === 'jalan' && i === v.rounds.length - 1 ? setRule : undefined} />)}</div></div>)}</div></div>
            : <div className="two">
              <div><h2>Klasemen</h2><table className="table-rank"><thead><tr><th>#</th><th>Pemain</th><th>Main</th><th>Poin</th></tr></thead><tbody>{v.table.map((t, i) => <tr key={t.id} className={`${t.id === me.id ? 'me' : ''} ${v.gone.includes(t.id) ? 'gone' : ''}`}><td>{i + 1}</td><td><button type="button" onClick={() => showPlayer(t.id)}>{name(t.id)}</button></td><td>{t.played}</td><td><b>{num(t.points)}</b></td></tr>)}</tbody></table></div>
              <div><header className="round-nav"><button type="button" className="round" aria-label="Ronde sebelumnya" disabled={shownRound < 1} onClick={() => setRound(shownRound - 1)}><Icon n="left" /></button><h2>Ronde {shownRound + 1} dari {roundsOf(v)}</h2><button type="button" className="round" aria-label="Ronde berikutnya" disabled={shownRound >= v.rounds.length - 1} onClick={() => setRound(shownRound + 1)}><Icon n="right" /></button></header>
                <div className="round-list">{v.rounds[shownRound].matches.map((m, i) => <Match key={i} m={m} name={name} onRule={host && v.status === 'jalan' && shownRound === v.rounds.length - 1 ? setRule : undefined} />)}</div></div>
            </div>}
        </>}
      {rule && <Modal title="Tetapkan hasil" onClose={() => setRule(null)} className="small"><p>Pakai ini kalau pemain sepakat atau ada yang tidak bisa hadir. Hasilnya tidak bisa diubah lagi.</p>{sides(rule).map((p) => <button key={p} type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: p }) }}>{name(p)} menang</button>)}{!ko && <button type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: 'seri' }) }}>Seri</button>}</Modal>}
      {ask && <Confirm title={ask === 'mundur' ? 'Mundur dari turnamen?' : 'Batalkan turnamen?'} text={ask === 'batal' ? 'Turnamen ini ditutup untuk semua peserta dan tidak bisa dilanjutkan.' : v.status === 'buka' ? 'Tempatmu akan dibuka untuk pemain lain.' : 'Sisa pertandinganmu dianggap kalah.'} yes={ask === 'mundur' ? 'Mundur' : 'Batalkan turnamen'} onNo={() => setAsk(null)} onYes={() => { const a = ask; setAsk(null); void act(a === 'mundur' ? 'drop' : 'cancel') }} />}
    </section>
  )
}

const HOW = { main: '', bye: 'Lolos otomatis', absen: 'Lawan tidak hadir', panitia: 'Keputusan panitia' }
function Match({ m, name, onRule }: { m: CupMatch | null; name: (x: string | null) => string; onRule?: (m: CupMatch) => void }) {
  if (!m) return <div className="match empty-match"><span>Menunggu</span><span>Menunggu</span></div>
  const score = (id: string | null) => (!m.win ? '' : m.win === id ? '1' : m.win === 'seri' ? '½' : '0')
  const last = m.games.at(-1)
  return (
    <div className={`match ${m.live ? 'live' : ''}`}>
      {[m.w, m.b].map((id, i) => <span key={i} className={m.win && m.win === id ? 'win' : ''}><i className={i ? 'b' : 'w'} />{name(id)}{m.ready.includes(id ?? '') && !m.win && <em>siap</em>}<b>{m.b && score(id)}</b></span>)}
      {(m.live || last || onRule && !m.win || m.how && HOW[m.how]) && <footer>{m.live ? 'Sedang main' : m.how && HOW[m.how]}{last && m.how === 'main' && <a href={`#putar=${last}.${m.w}`}>Putar ulang</a>}{onRule && !m.win && !m.live && m.b && <button type="button" onClick={() => onRule(m)}>Tetapkan hasil</button>}</footer>}
    </div>
  )
}
