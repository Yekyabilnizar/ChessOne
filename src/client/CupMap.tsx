import { locale, tr } from './lang'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { CupView } from '../shared/protocol'
import { findMatch, pathOf, rivalIn, roundsOf, sides, tree, type CupMatch, type CupState, type Format, type Node, type Slot } from '../shared/tourney'
import { Icon } from './ui'

const when = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const cupTime = (iso: string) => when.format(new Date(iso))
export const roundName = (s: CupState, i: number) => {
  const left = roundsOf(s) - i
  return s.rules.format !== 'gugur' ? tr`Ronde ${i + 1}` : left === 1 ? tr`Final` : left === 2 ? tr`Semifinal` : left === 3 ? tr`Perempat final` : tr`${2 ** left} besar`
}
export type Name = (id: string) => string
const waiting = (s: CupState) => s.rounds.at(-1)!.matches.filter((m) => !m.win).length

/* ---------- Tahap: pendaftaran, pertandingan, juara ---------- */
export function Stages({ v, name }: { v: CupView; name: Name }) {
  const at = v.status === 'buka' ? 0 : v.status === 'jalan' ? 1 : 2, all = v.rounds.at(-1)?.matches.length ?? 0
  const rows: [string, string][] = [
    [tr`Pendaftaran`, at ? tr`${v.players.length} pemain ikut` : tr`${v.players.length} dari ${v.rules.size} pemain`],
    [at === 1 ? roundName(v, v.rounds.length - 1) : tr`Pertandingan`, at === 0 ? (v.rules.startAt ? cupTime(v.rules.startAt) : tr`Menunggu panitia memulai`) : at === 1 ? tr`${all - waiting(v)} dari ${all} papan selesai` : tr`${v.rounds.length} ronde selesai`],
    [tr`Juara`, v.champion ? name(v.champion) : tr`Belum ada`],
  ]
  return <ol className="stages">{rows.map(([t, d], i) => <li key={t} className={i < at || v.status === 'selesai' ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? <Icon n="check" /> : i === 2 ? <Icon n="cup" /> : i + 1}</i><b>{t}</b><small>{d}</small></li>)}</ol>
}

/* ---------- Cara main ---------- */
const WIN: Record<Format, [string, string]> = {
  gugur: [tr`Menang, lanjut ke babak berikutnya`, tr`Kalah berarti tersingkir. Kalau seri, kalian main ulang dengan warna bertukar. Yang menang di final menjadi juara.`],
  liga: [tr`Kumpulkan poin dari semua lawan`, tr`Menang 1 poin, seri ½, kalah 0. Setelah semua pemain saling bertemu, poin terbanyak menjadi juara.`],
  swiss: [tr`Kumpulkan poin di setiap ronde`, tr`Menang 1 poin, seri ½, kalah 0. Kamu selalu bertemu pemain yang poinnya setara, dan poin terbanyak di akhir menjadi juara.`],
}
export function HowTo({ format }: { format?: Format }) {
  const steps: [string, string][] = [
    [tr`Daftar`, tr`Tekan Ikut turnamen, atau masukkan kode dari panitia. Gratis.`],
    [tr`Lihat lawanmu`, tr`Begitu turnamen dimulai, lawanmu diundi otomatis dan muncul di halaman turnamen.`],
    [tr`Tekan Aku siap`, tr`Papan terbuka sendiri saat kalian berdua siap dan online. Janjian dulu sebelum batas waktu ronde, karena yang tidak pernah siap dianggap kalah.`],
    format ? WIN[format] : [tr`Menangkan turnamennya`, tr`Di format Gugur, yang kalah tersingkir. Di Liga dan Swiss, poin terbanyak yang menjadi juara.`],
  ]
  return <><ol className="howto">{steps.map(([t, d], i) => <li key={t}><i>{i + 1}</i><div><b>{t}</b><p>{d}</p></div></li>)}</ol>
    <p className="howto-prize"><Icon n="cup" /><span>{tr`Juara mendapat satu piala di profil dan pencapaian Juara Turnamen, kalau pesertanya paling sedikit 4 orang. Setiap pertandingan memberi XP, dan Chess Point tidak berubah.`}</span></p></>
}

/* ---------- Kabar untukmu ---------- */
/** Keadaanmu di turnamen yang berjalan atau selesai, saat tidak ada papan yang harus kamu mainkan. */
export function news(v: CupView, me: string, name: Name): { small: string; title: string; text: string } | null {
  if (!v.players.includes(me) || !v.rounds.length || findMatch(v, me) && v.status === 'jalan' && !v.gone.includes(me)) return null
  const k = v.rounds.length - 1, ko = v.rules.format === 'gugur', m = v.rounds[k].matches.find((x) => sides(x).includes(me)), left = waiting(v)
  if (v.champion === me) return { small: tr`Turnamen selesai`, title: tr`Kamu juaranya!`, text: tr`Selamat, kamu memenangkan turnamen ini.` }
  if (ko) {
    const path = pathOf(v, me), last = v.rounds[path.length - 1]?.matches[path.at(-1)!], foe = last && sides(last).find((x) => x !== me)
    if (v.gone.includes(me)) return { small: tr`Kamu sudah mundur`, title: tr`Perjalananmu berhenti di ${roundName(v, path.length - 1)}`, text: tr`Kamu masih bisa mengikuti hasilnya di peta.` }
    if (last?.win && last.win !== me) return { small: tr`Kamu tersingkir`, title: tr`Perjalananmu berhenti di ${roundName(v, path.length - 1)}`, text: v.status === 'selesai' ? tr`${foe ? name(foe) : ''} menang atas kamu. Juaranya ${v.champion ? name(v.champion) : '-'}.` : tr`${foe ? name(foe) : ''} menang atas kamu. Kamu masih bisa mengikuti hasilnya di peta.` }
    const slot = tree(v)[k + 1]?.[path[k + 1]]?.slots.find((x) => x.id !== me)
    return { small: m && !m.b ? tr`Kamu langsung lolos karena tidak ada lawan` : tr`Kamu menang`, title: tr`Kamu lolos ke ${roundName(v, k + 1)}`, text: `${slot?.id ? tr`Lawanmu ${name(slot.id)}.` : slot?.from ? tr`Lawanmu pemenang ${name(slot.from[0])} melawan ${name(slot.from[1])}.` : tr`Lawanmu belum diketahui.`} ${tr`Babaknya dibuka setelah ${left} papan lagi selesai.`}` }
  }
  const pos = v.table.findIndex((t) => t.id === me), p = v.table[pos], rank = tr`Kamu di peringkat ${pos + 1} dengan ${num(p?.points ?? 0)} poin.`
  if (v.status === 'selesai') return { small: tr`Turnamen selesai`, title: tr`Kamu peringkat ${pos + 1} dari ${v.players.length}`, text: tr`Juaranya ${v.champion ? name(v.champion) : '-'}.` }
  if (v.gone.includes(me)) return { small: tr`Kamu sudah mundur`, title: rank, text: tr`Sisa pertandinganmu dianggap kalah.` }
  if (v.status !== 'jalan') return null
  const next = k + 1 < roundsOf(v) && v.rules.format === 'liga' ? rivalIn(v, me, k + 1) : undefined
  return { small: m && !m.b ? tr`Kamu libur di ronde ini dan tetap mendapat 1 poin` : tr`Ronde ${k + 1} sudah selesai untukmu`, title: k + 1 >= roundsOf(v) ? tr`Menunggu hasil akhir` : next ? tr`Berikutnya kamu melawan ${name(next)}` : next === null ? tr`Berikutnya kamu libur` : tr`Menunggu undian ronde ${k + 2}`, text: `${rank} ${k + 1 >= roundsOf(v) ? tr`Juaranya diketahui setelah ${left} papan lagi selesai.` : tr`Ronde berikutnya dibuka setelah ${left} papan lagi selesai.`}` }
}
export const num = (n: number) => String(n).replace('.5', '½').replace(/^0½/, '½')

/* ---------- Peta ---------- */
const HOW = { main: '', bye: '', absen: tr`Lawan tidak hadir`, panitia: tr`Keputusan panitia` }
const You = () => <em className="you">{tr`Kamu`}</em>
export function Match({ m, me, name, onRule, slots }: { m: CupMatch | null; me: string; name: Name; onRule?: (m: CupMatch) => void; slots?: [Slot, Slot] }) {
  const rows: Slot[] = slots ?? [{ id: m!.w, from: null }, { id: m!.b, from: null }], last = m?.games.at(-1)
  const score = (id: string) => (!m?.win || !m.b ? '' : m.win === id ? '1' : m.win === 'seri' ? '½' : '0')
  if (m && !m.b) return <div className="match bye"><span className="win"><span className="nm">{name(m.w)}</span>{m.w === me && <You />}</span><footer>{slots ? tr`Langsung lolos` : tr`Libur, dapat 1 poin`}</footer></div>
  const note = m && (m.live ? tr`Sedang main` : m.win === 'kosong' ? tr`Keduanya tidak hadir` : m.how && HOW[m.how])
  return (
    <div className={`match ${m?.live ? 'live' : ''} ${m ? '' : 'empty-match'}`}>
      {rows.map(({ id, from }, i) => <span key={i} className={m?.win ? (m.win === id ? 'win' : m.win === 'seri' ? '' : 'lose') : ''}>
        {m && <i className={id === m.w ? 'w' : 'b'} />}
        <span className={id ? 'nm' : 'nm soon'}>{id ? name(id) : from ? tr`${name(from[0])} atau ${name(from[1])}` : tr`Belum ada`}</span>
        {id === me && <You />}{id && m?.ready.includes(id) && !m.win && <em className="ok" role="img" aria-label={tr`siap`} title={tr`siap`}><Icon n="check" /></em>}{id && m?.win && <b>{score(id)}</b>}</span>)}
      {m && (note || last || onRule && !m.win) && <footer>{note}{last && m.how === 'main' && <a href={`#putar=${last}.${m.w}`}>{tr`Putar ulang`}</a>}{onRule && !m.win && !m.live && <button type="button" onClick={() => onRule(m)}>{tr`Tetapkan hasil`}</button>}</footer>}
    </div>
  )
}

export function CupMap({ v, me, name, onRule }: { v: CupView; me: string; name: Name; onRule?: (m: CupMatch) => void }) {
  const box = useRef<HTMLDivElement>(null), now = v.rounds.length - 1, path = pathOf(v, me), inside = path.length > 0
  // Ronde yang sedang berjalan langsung terlihat; setelah selesai, yang terlihat ujung petanya.
  useLayoutEffect(() => { const b = box.current, col = b?.children[v.status === 'selesai' ? b.children.length - 1 : now] as HTMLElement | undefined; if (b && col) b.scrollLeft = col.offsetLeft - b.offsetLeft }, [now, v.status])
  const state = (i: number): ReactNode => (i < now || v.status === 'selesai' ? tr`Selesai` : v.status === 'batal' ? tr`Dibatalkan` : i > now ? tr`Belum mulai` : tr`Sekarang, sampai ${cupTime(v.rounds[i].due)}`)
  return (
    <div className="map-box">
      <div><h2>{tr`Peta menuju juara`}</h2><p className="map-hint">{tr`Baca dari kiri ke kanan. Pemenang setiap kotak maju mengikuti garis ke kotak berikutnya, sampai satu nama tersisa.`} <span className="swipe">{tr`Geser ke samping untuk melihat babak lain.`}</span></p></div>
      <div className="map" ref={box} tabIndex={0} role="region" aria-label={tr`Peta menuju juara`}>
        {tree(v).map((nodes: Node[], i) => <section key={i} className={`map-round ${i === now && v.status === 'jalan' ? 'now' : ''}`}>
          <header><h3>{roundName(v, i)}</h3><small>{state(i)}</small></header>
          <div>{nodes.map((n, j) => <div key={j} className={`node ${path[i] === j ? 'way' : ''} ${path[i] === j && path.length > i + 1 || path[i] === j && v.champion === me ? 'on' : ''}`}><Match m={n.m} slots={n.slots} me={me} name={name} onRule={i === now ? onRule : undefined} /></div>)}</div>
        </section>)}
        <section className="map-round map-end"><header><h3>{tr`Juara`}</h3><small>{v.champion ? tr`Selesai` : tr`Belum ada`}</small></header><div><div className={`node ${v.champion === me ? 'way' : ''}`}><div className={`crown-box ${v.champion ? 'on' : ''}`}><Icon n="cup" /><b>{v.champion ? name(v.champion) : '?'}</b></div></div></div></section>
      </div>
      <ul className="legend">{inside && <li><i className="line" />{tr`Jalurmu`}</li>}<li><i className="w" />{tr`Main putih`}</li><li><i className="b" />{tr`Main hitam`}</li><li><b>1</b>{tr`Menang`}</li><li><b>0</b>{tr`Kalah`}</li>{v.status === 'jalan' && <li><Icon n="check" />{tr`Sudah siap`}</li>}</ul>
    </div>
  )
}

/** Gambaran babak sebelum undian, untuk turnamen yang masih menerima pemain. */
export function Route({ v }: { v: CupView }) {
  const full: CupState = { ...v, players: Array.from({ length: v.rules.size }, (_, i) => String(i)) }, n = roundsOf(full)
  return (
    <div><h2>{tr`Jalur menuju juara`}</h2><p className="map-hint">{v.rules.format === 'gugur' ? tr`Kalau pesertanya penuh ${v.rules.size} pemain, kamu perlu menang ${n} kali. Lawan pertama diundi saat turnamen dimulai.` : v.rules.format === 'liga' ? tr`Kalau pesertanya penuh ${v.rules.size} pemain, ada ${n} ronde dan kamu bertemu semua lawan satu kali.` : tr`Kalau pesertanya penuh ${v.rules.size} pemain, ada ${n} ronde dan semua pemain bertanding sampai akhir.`}</p>
      {v.rules.format === 'gugur' && <ol className="route">{Array.from({ length: n }, (_, i) => <li key={i}><b>{roundName(full, i)}</b><small>{tr`${2 ** (n - i)} pemain, ${2 ** (n - i - 1)} papan`}</small></li>)}<li className="end"><b><Icon n="cup" />{tr`Juara`}</b><small>{tr`1 pemain`}</small></li></ol>}
    </div>
  )
}

/** Liga dan Swiss: perjalananmu dari ronde ke ronde. */
export function Journey({ v, me, name }: { v: CupView; me: string; name: Name }) {
  if (!v.players.includes(me)) return null
  return (
    <div><h2>{tr`Perjalananmu`}</h2><ol className="journey">{Array.from({ length: v.status === 'selesai' ? v.rounds.length : roundsOf(v) }, (_, k) => {
      const m = v.rounds[k]?.matches.find((x) => sides(x).includes(me)), foe = m ? sides(m).find((x) => x !== me) ?? null : v.rules.format === 'liga' && !v.gone.includes(me) ? rivalIn(v, me, k) : undefined
      const end = !m?.win ? '' : m.win === me ? 'menang' : m.win === 'seri' ? 'seri' : 'kalah'
      return <li key={k} className={`${end} ${k === v.rounds.length - 1 && v.status === 'jalan' ? 'now' : ''}`}><small>{tr`Ronde ${k + 1}`}</small><b>{foe ? name(foe) : foe === null ? tr`Libur` : v.gone.includes(me) ? '-' : tr`Belum diundi`}</b><span>{!m ? tr`Belum mulai` : end === 'menang' ? tr`Menang, 1 poin` : end === 'seri' ? tr`Seri, ½ poin` : end === 'kalah' ? tr`Kalah, 0 poin` : m.live ? tr`Sedang main` : tr`Belum main`}</span></li>
    })}</ol></div>
  )
}
