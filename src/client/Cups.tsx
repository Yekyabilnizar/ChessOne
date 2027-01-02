import { tr } from './lang'
import { useEffect, useState } from 'react'
import { linkTo } from '../shared/tautan'
import type { CupView } from '../shared/protocol'
import { ACCESS, CUP_MIN, CUP_MINUTES, CUP_SIZES, CUP_WINDOWS, findMatch, FORMATS, roundsOf, sides, type Access, type CupMatch, type CupState, type Format } from '../shared/tourney'
import { artUrl } from './art'
import { Person, showPlayer } from './Community'
import { CupMap, cupTime, HowTo, Journey, Match, news, num, roundName, Route, Stages } from './CupMap'
import { native, serverUrl } from './env'
import { connect, useLobby } from './net'
import { NotifAsk } from './Notif'
import { attempt, loadCups, useCups } from './social'
import { api, toast, useStore } from './store'
import { Big, Confirm, Icon, Modal, Segments } from './ui'

const STATE: Record<CupState['status'], string> = { buka: tr`Pendaftaran dibuka`, jalan: tr`Sedang berjalan`, selesai: tr`Selesai`, batal: tr`Dibatalkan` }
const ACCESS_NAME: Record<Access, string> = { umum: tr`Umum`, kode: tr`Pakai kode`, klub: tr`Klubku` }
const go = (id: string | null) => { location.hash = id ? `turnamen=${id}` : 'turnamen' }

export function CupsTab({ open }: { open: string | null }) {
  const list = useCups(), [make, setMake] = useState(false), [code, setCode] = useState('')
  useEffect(() => { if (!open) void loadCups() }, [open])
  if (open) return <CupPage key={open} id={open} />
  const mine = list?.filter((c) => c.mine).sort((a, b) => Number(b.turn) - Number(a.turn)) ?? [], rest = list?.filter((c) => !c.mine) ?? [], free = rest.filter((c) => c.status === 'buka' && c.joined < c.size), other = rest.filter((c) => !free.includes(c))
  return (
    <section className="stack-lg">
      <div className="cup-start">
        <div className="tile cup-new"><img className="cup-view" alt="" src={artUrl('latar-senja')} /><h2>{tr`Adakan turnamenmu sendiri`}</h2><p>{tr`Pilih format, waktu, jumlah pemain, dan jadwalnya. Undian, papan, dan klasemen berjalan otomatis.`}</p><button type="button" className="btn gilt" onClick={() => setMake(true)}><Icon n="plus" />{tr`Buat turnamen`}</button></div>
        <form className="tile" onSubmit={(e) => { e.preventDefault(); go(code.trim().toUpperCase()) }}>
          <h2>{tr`Punya undangan?`}</h2><label htmlFor="ccode">{tr`Kode turnamen`}</label>
          <div className="join"><input id="ccode" className="code" placeholder="ABC234" maxLength={6} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button type="submit" className="btn plain" disabled={code.trim().length !== 6}>{tr`Buka`}</button></div>
        </form>
      </div>
      <details className="tile guide" open={!!list && !mine.length}><summary><h2>{tr`Cara main turnamen`}</h2></summary><HowTo /><ul className="formats">{Object.values(FORMATS).map((f) => <li key={f.name}><b>{f.name}</b><p>{f.blurb}</p></li>)}</ul></details>
      {!list ? <p className="empty">{tr`Memuat turnamen…`}</p> : <>
        {mine.length > 0 && <div><h2>{tr`Turnamenmu`}</h2><CupList list={mine} /></div>}
        <div><h2>{tr`Bisa kamu ikuti`}</h2>{free.length ? <CupList list={free} /> : <p className="empty">{tr`Belum ada turnamen yang membuka pendaftaran. Buat satu lalu ajak temanmu.`}</p>}</div>
        {other.length > 0 && <div><h2>{tr`Bisa kamu tonton`}</h2><CupList list={other} /></div>}
      </>}
      {make && <MakeCup onClose={() => setMake(false)} />}
    </section>
  )
}
export const CupList = ({ list }: { list: NonNullable<ReturnType<typeof useCups>> }) => (
  <ul className="cups">{list.map((c) => <li key={c.id}><a href={`#turnamen=${c.id}`}><span className="cup-icon"><Icon n="cup" /></span>
    <span className="person-text"><b>{c.name}</b><small>{tr`${FORMATS[c.format].name}, ${c.minutes} menit, oleh ${c.host}`}</small></span>
    <span className={`state ${c.turn ? 'turn' : c.status}`}>{c.turn ? tr`Giliranmu main` : c.status === 'selesai' ? tr`Juara: ${c.champion ?? '-'}` : c.status === 'jalan' ? tr`Berjalan` : tr`${c.joined}/${c.size} pemain`}{c.status === 'buka' && c.startAt && <small>{cupTime(c.startAt)}</small>}</span></a></li>)}</ul>
)

function MakeCup({ onClose }: { onClose: () => void }) {
  const [r, setR] = useState({ name: '', blurb: '', format: 'gugur' as Format, minutes: 10 as number, window: 1440 as number, size: 8 as number, rounds: 4, access: 'umum' as Access, startAt: '' }), [busy, setBusy] = useState(false)
  const total = r.format === 'gugur' ? Math.log2(r.size) : r.format === 'liga' ? r.size - 1 : Math.min(r.rounds, r.size - 1), days = (total * r.window) / 1440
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
        <p className="note">{tr`Dengan ${r.size} pemain: ${total} ronde, selesai paling lama dalam ${days >= 1 ? tr`${Math.ceil(days)} hari` : tr`${Math.ceil(days * 24)} jam`}. Ronde baru dibuka begitu semua papan selesai, jadi bisa lebih cepat.`}</p>
        <button type="submit" className="btn gilt wide" disabled={busy || r.name.trim().length < 3}>{tr`Buat turnamen`}</button>
      </form>
    </Modal>
  )
}

function CupPage({ id }: { id: string }) {
  const me = useStore().profile!, { cups, link } = useLobby()
  const [v, setV] = useState<CupView | null>(null), [gone, setGone] = useState(''), [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<'mundur' | 'batal' | null>(null), [rule, setRule] = useState<CupMatch | null>(null), [round, setRound] = useState<number | null>(null)
  const load = () => api<CupView>('GET', `/api/cup?id=${encodeURIComponent(id)}`).then(setV, (e) => setGone(e?.status ? e.message : tr`Tidak bisa menghubungi server.`))
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 20000); return () => clearInterval(t) }, [id, cups])
  const act = (path: string, body: object = {}) => { setBusy(true); return attempt(() => api<CupView>('POST', `/api/cups/${path}`, { id: v!.id, ...body })).then((d) => { setBusy(false); if (d) setV(d); else void load(); return d }) }
  if (!v) return <div className="empty"><p>{gone || tr`Membuka turnamen…`}</p><button type="button" className="btn plain" onClick={() => go(null)}>{tr`Semua turnamen`}</button></div>

  const host = v.owner === me.id, inside = v.players.includes(me.id), out = v.gone.includes(me.id), ko = v.rules.format === 'gugur'
  const name = (x: string) => v.cards[x]?.name ?? tr`Pemain`
  const mine = v.status === 'jalan' && !out ? findMatch(v, me.id) : null, foe = mine && (mine.w === me.id ? mine.b : mine.w), ready = !!mine?.ready.includes(me.id)
  const share = () => {
    const url = linkTo(serverUrl, 'turnamen', v.code ?? v.id), text = tr`Ikut ${v.rules.name} di ChessOne${v.code ? tr`, kode ${v.code}` : ''}`
    if (navigator.share && (native || matchMedia('(pointer: coarse)').matches)) navigator.share({ title: v.rules.name, text, url }).catch(() => {})
    else navigator.clipboard.writeText(`${text}: ${url}`).then(() => toast(tr`Undangan disalin`), () => toast(tr`Tidak bisa menyalin di perangkat ini.`))
  }
  const full = v.players.length >= v.rules.size, info = news(v, me.id, name)
  const facts: [string, string][] = [[tr`Format`, FORMATS[v.rules.format].name], [tr`Waktu berpikir`, tr`${v.rules.minutes} menit tiap pemain`], [tr`Batas tiap ronde`, CUP_WINDOWS.find((w) => w[0] === v.rules.window)?.[1] ?? '-'], [tr`Panitia`, name(v.owner)], ...(v.club ? [[tr`Klub`, v.club.name] as [string, string]] : [])]
  const shownRound = Math.min(round ?? v.rounds.length - 1, v.rounds.length - 1)
  // Selama pendaftaran tombol ini di atas; setelah berjalan pindah ke bawah supaya pertandinganmu langsung terlihat.
  const acts = <div className="acts">
    {(v.code || v.rules.access !== 'kode') && v.status !== 'selesai' && <button type="button" className="btn plain" onClick={share}><Icon n="share" />{v.status === 'buka' ? tr`Undang` : tr`Bagikan`}{v.code && <b className="code-tag">{v.code}</b>}</button>}
    {inside && !out && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('mundur')}>{tr`Mundur`}</button>}
    {host && (v.status === 'buka' || v.status === 'jalan') && <button type="button" className="btn ghost" onClick={() => setAsk('batal')}>{tr`Batalkan`}</button>}
  </div>
  return (
    <section className="stack-lg cup">
      <header className="tile cup-head"><Big n="majapahit-wk" />
        <a className="back" href="#turnamen" aria-label={tr`Semua turnamen`} title={tr`Semua turnamen`}><Icon n="left" /></a>
        <div><span className={`state ${v.status}`}>{STATE[v.status]}</span><h2>{v.rules.name}</h2>{v.rules.blurb && <p>{v.rules.blurb}</p>}</div>
        <dl className="cup-facts">{facts.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
        {v.status === 'buka' && acts}
      </header>

      {v.status === 'selesai' && v.champion && <button type="button" className="champion" onClick={() => showPlayer(v.champion!)}><Icon n="cup" /><span><small>{tr`Juara ${v.rules.name}`}</small><b>{name(v.champion)}</b></span></button>}

      {v.status === 'buka' && <div className="tile duel">
        {!inside ? <><div><small>{tr`Langkahmu sekarang`}</small><h2>{full ? tr`Turnamen ini sudah penuh` : tr`Kamu belum terdaftar`}</h2><p>{full ? tr`Kamu bisa ikut kalau ada pemain yang mundur sebelum dimulai.` : tr`Tekan Ikut turnamen untuk mengambil satu tempat. Sisa ${v.rules.size - v.players.length} tempat.`}</p></div>
          {!full && <button type="button" className="btn gilt" disabled={busy} onClick={() => void api<CupView>('POST', '/api/cups/join', { id }).then((d) => { setV(d); toast(tr`Kamu terdaftar`) }, (e) => toast(e.message))}>{tr`Ikut turnamen`}</button>}</>
        : host ? <><div><small>{tr`Langkahmu sebagai panitia`}</small><h2>{v.players.length < CUP_MIN ? tr`Ajak ${CUP_MIN - v.players.length} pemain lagi` : tr`Turnamen siap dimulai`}</h2><p>{v.players.length < CUP_MIN ? tr`Turnamen butuh paling sedikit ${CUP_MIN} pemain. Bagikan kodenya lewat tombol Undang.` : tr`Setelah dimulai, pendaftaran ditutup dan lawan langsung diundi.`}{v.rules.startAt && ` ${tr`Mulai otomatis ${cupTime(v.rules.startAt)}, kalau sudah ada ${CUP_MIN} pemain.`}`}</p></div>
          {v.players.length < CUP_MIN ? <button type="button" className="btn gilt" onClick={share}>{tr`Undang`}</button> : <button type="button" className="btn gilt" disabled={busy} onClick={() => void act('start')}>{tr`Mulai sekarang`}</button>}</>
        : <div><small>{tr`Kamu sudah terdaftar`}</small><h2>{v.rules.startAt ? tr`Mulai ${cupTime(v.rules.startAt)}` : tr`Tunggu panitia memulai`}</h2><p>{tr`Lawan pertamamu muncul di halaman ini begitu turnamen dimulai. Buka lagi halaman ini supaya tidak melewatkan batas waktunya.`}</p></div>}
      </div>}

      {mine && foe && <div className={`tile duel ${ready ? 'on' : ''}`}>
        <div><small>{tr`Giliranmu main di ${roundName(v, v.rounds.length - 1)}`}</small><h2>{tr`Kamu melawan ${name(foe)}`}</h2>
          <p>{mine.live ? tr`Papannya sudah dibuka.` : mine.ready.includes(foe) ? tr`${name(foe)} sudah siap. Tekan Aku siap dan papannya langsung terbuka.` : ready ? tr`Papan terbuka sendiri begitu lawanmu siap. Jangan tutup aplikasinya.` : tr`Tekan Aku siap saat kamu punya waktu bermain. Papan terbuka begitu lawanmu juga siap.`}</p>
          <ul className="stakes"><li><i className={mine.w === me.id ? 'w' : 'b'} />{mine.w === me.id ? tr`Kamu memegang putih` : tr`Kamu memegang hitam`}</li><li><Icon n="clock" />{tr`Main sebelum ${cupTime(v.rounds.at(-1)!.due)}`}</li><li><Icon n="cup" />{!ko ? tr`Menang 1 poin, seri ½ poin` : v.rounds.length === roundsOf(v) ? tr`Pemenangnya menjadi juara` : tr`Pemenangnya lanjut ke ${roundName(v, v.rounds.length)}`}</li></ul></div>
        {!mine.live && (link === 'on' ? <button type="button" className={`btn ${ready ? 'ghost' : 'gilt'}`} disabled={busy} onClick={() => void act('ready', { on: !ready })}>{ready ? tr`Batal siap` : tr`Aku siap`}</button> : <button type="button" className="btn plain" disabled={link === 'connecting'} onClick={connect}>{link === 'connecting' ? tr`Menyambungkan…` : tr`Sambungkan lagi`}</button>)}
      </div>}
      {info && <div className="tile now"><small>{info.small}</small><h2>{info.title}</h2><p>{info.text}</p></div>}
      {inside && !out && (v.status === 'buka' || v.status === 'jalan') && <NotifAsk kind="cup" text={tr`Mau dikabari saat giliranmu tiba?`} />}
      {v.status !== 'batal' && <Stages v={v} name={name} />}
      {v.status === 'jalan' && !inside && <p className="note">{tr`Kamu menonton turnamen ini. Pendaftarannya sudah ditutup.`}</p>}

      {v.status === 'buka' ? <><Route v={v} /><div><h2>{tr`Peserta, ${v.players.length} dari ${v.rules.size}`}</h2><ul className="people">{v.players.map((p) => v.cards[p] && <Person key={p} c={v.cards[p]} status={v.cards[p].status}>{p === v.owner && <span className="title">{tr`Panitia`}</span>}{host && p !== me.id && <button type="button" className="round" aria-label={tr`Keluarkan ${name(p)}`} onClick={() => void act('drop', { who: p })}><Icon n="close" /></button>}</Person>)}</ul></div></>
        : v.rounds.length > 0 && <>
          {ko ? <CupMap v={v} me={me.id} name={name} onRule={host && v.status === 'jalan' ? setRule : undefined} />
            : <><Journey v={v} me={me.id} name={name} /><div className="two">
              <div><h2>{tr`Klasemen`}</h2><table className="table-rank"><thead><tr><th>#</th><th>{tr`Pemain`}</th><th>{tr`Main`}</th><th>{tr`Poin`}</th></tr></thead><tbody>{v.table.map((t, i) => <tr key={t.id} className={`${t.id === me.id ? 'me' : ''} ${v.gone.includes(t.id) ? 'gone' : ''}`}><td>{i + 1}</td><td><button type="button" onClick={() => showPlayer(t.id)}>{name(t.id)}</button>{t.id === me.id && <em className="you">{tr`Kamu`}</em>}</td><td>{t.played}</td><td><b>{num(t.points)}</b></td></tr>)}</tbody></table><p className="map-hint under">{tr`Poin terbanyak di akhir menjadi juara. Kalau poinnya sama, yang lawan-lawannya lebih kuat berada di atas.`}</p></div>
              <div><header className="round-nav"><button type="button" className="round" aria-label={tr`Ronde sebelumnya`} disabled={shownRound < 1} onClick={() => setRound(shownRound - 1)}><Icon n="left" /></button><h2>{tr`Ronde ${shownRound + 1} dari ${roundsOf(v)}`}</h2><button type="button" className="round" aria-label={tr`Ronde berikutnya`} disabled={shownRound >= v.rounds.length - 1} onClick={() => setRound(shownRound + 1)}><Icon n="right" /></button></header>
                <div className="round-list">{v.rounds[shownRound].matches.map((m, i) => <Match key={i} m={m} me={me.id} name={name} onRule={host && v.status === 'jalan' && shownRound === v.rounds.length - 1 ? setRule : undefined} />)}</div></div>
            </div></>}
          {host && v.status === 'jalan' && <p className="note">{tr`Kamu panitianya. Kalau ada pemain yang tidak bisa hadir, tekan Tetapkan hasil di kotak pertandingannya.`}</p>}
        </>}
      {v.status !== 'batal' && <details className="tile guide" open={v.status === 'buka'}><summary><h2>{tr`Cara main dan aturan`}</h2></summary><HowTo format={v.rules.format} /></details>}
      {v.status === 'jalan' && acts}
      {rule && <Modal title={tr`Tetapkan hasil`} onClose={() => setRule(null)} className="small"><p>{tr`Pakai ini kalau pemain sepakat atau ada yang tidak bisa hadir. Hasilnya tidak bisa diubah lagi.`}</p>{sides(rule).map((p) => <button key={p} type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: p }) }}>{tr`${name(p)} menang`}</button>)}{!ko && <button type="button" className="btn plain wide" onClick={() => { setRule(null); void act('settle', { player: rule.w, win: 'seri' }) }}>{tr`Seri`}</button>}</Modal>}
      {ask && <Confirm title={ask === 'mundur' ? tr`Mundur dari turnamen?` : tr`Batalkan turnamen?`} text={ask === 'batal' ? tr`Turnamen ini ditutup untuk semua peserta dan tidak bisa dilanjutkan.` : v.status === 'buka' ? tr`Tempatmu akan dibuka untuk pemain lain.` : tr`Sisa pertandinganmu dianggap kalah.`} yes={ask === 'mundur' ? tr`Mundur` : tr`Batalkan turnamen`} onNo={() => setAsk(null)} onYes={() => { const a = ask; setAsk(null); void act(a === 'mundur' ? 'drop' : 'cancel') }} />}
    </section>
  )
}
