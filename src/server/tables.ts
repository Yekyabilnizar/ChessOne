/** Meja online Ludo dan Ular Tangga. Server yang mengocok dadu. Setiap perubahan disimpan lewat `keep`, jadi mejanya tetap ada setelah server dimulai ulang. */
import { randomInt } from 'node:crypto'
import type { ClientMsg, Seat, ServerMsg, TableView } from '../shared/protocol'
import { begin, choose, forced, go, options, pause, roll, type Kind, type Match } from '../shared/selingan'

export type TableMsg = Extract<ClientMsg, { t: 'table' | 'sit' | 'fill' | 'roll' | 'step' | 'here' | 'again' | 'stand' }>
const MSGS = new Set(['table', 'sit', 'fill', 'roll', 'step', 'here', 'again', 'stand'])
export const isTableMsg = (m: { t: string }): m is TableMsg => MSGS.has(m.t)
export interface TableOptions {
  turnMs?: number
  /** Mengalikan semua jeda gerakan; 0 untuk pengujian. */
  pace?: number
  /** Berapa lama kursi ditahan untuk pemain yang terputus saat menunggu di meja pribadi. */
  holdMs?: number
  /** Setelah server dimulai ulang, berapa lama menunggu pemain kembali sebelum komputer menjalankan bidaknya. */
  graceMs?: number
  die?: () => number
}

interface Chair { /** null untuk komputer. */ id: string | null; seat: Seat; away: boolean; again: boolean; hold: NodeJS.Timeout | null; /** Giliran berturut-turut yang habis waktunya. */ missed: number }
interface Table { code: string; kind: Kind; size: number; pawns: number; open: boolean; chairs: Chair[]; match: Match | null; round: number; timer: NodeJS.Timeout | null; until: number | null; empty: NodeJS.Timeout | null; /** Sampai kapan pemain yang belum kembali ditunggu setelah server dimulai ulang. */ grace: number }
type SavedChair = Omit<Chair, 'hold' | 'away'>
export type SavedTable = Omit<Table, 'chairs' | 'timer' | 'until' | 'empty' | 'grace'> & { chairs: SavedChair[] }
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const NAMES = ['Bot Kuda', 'Bot Gajah', 'Bot Benteng']

export function createTables(send: (id: string, m: ServerMsg) => void, o: TableOptions = {}, keep: (code: string, t: SavedTable | null) => void = () => {}) {
  const turnMs = o.turnMs ?? 20000, pace = o.pace ?? 1, holdMs = o.holdMs ?? 30 * 60000, graceMs = o.graceMs ?? 20000, die = o.die ?? (() => randomInt(1, 7))
  const tables = new Map<string, Table>(), at = new Map<string, Table>()

  const view = (t: Table, id: string): TableView => ({
    code: t.code, kind: t.kind, size: t.size, pawns: t.pawns, open: t.open, match: t.match, round: t.round, you: t.chairs.findIndex((c) => c.id === id),
    seats: t.chairs.map((c) => ({ ...c.seat, away: c.away, again: c.again, idle: !!c.id && c.missed >= 2 })), left: t.until && Math.max(0, t.until - Date.now()),
  })
  const tell = (id: string) => { const t = at.get(id); send(id, { t: 'table', table: t ? view(t, id) : null }) }
  const save = ({ code, kind, size, pawns, open, match, round, chairs }: Table) => keep(code, { code, kind, size, pawns, open, match, round, chairs: chairs.map(({ id, seat, again, missed }) => ({ id, seat, again, missed })) })
  const push = (t: Table) => { save(t); for (const c of t.chairs) if (c.id && at.get(c.id) === t) tell(c.id) }
  const people = (t: Table) => t.chairs.filter((c) => c.id)
  const running = (t: Table) => !!t.match && t.match.winner === null

  const quiet = (t: Table) => { for (const x of [t.timer, t.empty, ...t.chairs.map((c) => c.hold)]) if (x) clearTimeout(x) }
  function close(t: Table) {
    quiet(t); keep(t.code, null)
    for (const c of people(t)) if (at.get(c.id!) === t) at.delete(c.id!)
    tables.delete(t.code)
  }
  /** Meja ditutup bila semua pemainnya pergi dan tidak kembali. */
  function watch(t: Table) {
    if (t.empty) { clearTimeout(t.empty); t.empty = null }
    if (!people(t).length) return close(t)
    if (t.match && people(t).every((c) => c.away)) t.empty = setTimeout(() => close(t), running(t) ? 120000 : 30000)
  }

  function start(t: Table) {
    t.chairs = [...people(t), ...t.chairs.filter((c) => !c.id)].slice(0, t.size)
    for (let i = 0; t.chairs.length < t.size; i++) {
      const name = NAMES.find((n) => !t.chairs.some((c) => c.seat.name === n))!
      t.chairs.push({ id: null, seat: { name, level: 1, cp: 0, bot: true }, away: false, again: false, hold: null, missed: 0 })
    }
    // Yang jalan duluan diundi, jadi urutan duduknya diputar.
    const first = randomInt(t.size)
    t.chairs = [...t.chairs.slice(first), ...t.chairs.slice(0, first)]
    for (const c of t.chairs) { c.again = false; c.missed = 0 }
    t.match = begin(t.kind, t.size, t.pawns); t.round++
    advance(t)
  }
  const ready = (t: Table) => { if (!t.match && t.chairs.length === t.size && t.chairs.every((c) => !c.away)) start(t); else push(t) }

  /** Menjadwalkan langkah berikutnya: otomatis untuk komputer dan langkah tanpa pilihan, batas waktu untuk pemain. */
  function advance(t: Table) {
    if (t.timer) clearTimeout(t.timer)
    t.timer = null; t.until = null
    const m = t.match!
    if (m.winner !== null) { push(t); return watch(t) }
    const c = t.chairs[m.turn], auto = !c.id || c.away || c.missed >= 2, must = forced(m), wait = Math.max(pause(m.last) * pace, c.id && c.away ? t.grace - Date.now() : 0)
    const act = () => { t.match = m.dice === null ? roll(m, die()) : go(m, must ?? choose(m)); advance(t) }
    if (auto || must !== null) t.timer = setTimeout(act, wait + (auto ? 300 * pace : 0))
    else { t.until = Date.now() + wait + turnMs; t.timer = setTimeout(() => { c.missed++; act() }, wait + turnMs) }
    push(t)
  }

  function stand(id: string) {
    const t = at.get(id)
    if (!t) return
    at.delete(id)
    const i = t.chairs.findIndex((c) => c.id === id), c = t.chairs[i]
    if (c.hold) clearTimeout(c.hold)
    // Di tengah permainan, komputer meneruskan bidaknya supaya yang lain tetap bisa bermain.
    if (t.match) t.chairs[i] = { ...c, id: null, seat: { ...c.seat, bot: true }, away: false, again: false, hold: null }
    else t.chairs.splice(i, 1)
    watch(t)
    if (!tables.has(t.code)) return
    if (running(t) && t.match!.turn === i) advance(t)
    else if (t.match && !running(t)) rematch(t)
    else push(t)
  }
  function rematch(t: Table) {
    const here = people(t).filter((c) => !c.away)
    if (!here.length || here.some((c) => !c.again)) return push(t)
    for (const c of people(t)) if (c.away) at.delete(c.id!)
    t.chairs = here
    start(t)
  }
  function sit(t: Table, id: string, seat: Seat) {
    t.chairs.push({ id, seat, away: false, again: false, hold: null, missed: 0 }); at.set(id, t)
    ready(t)
  }

  function handle(id: string, seat: Seat, m: TableMsg) {
    const t = at.get(id), busy = !!t && running(t), me = t?.chairs.find((c) => c.id === id)
    switch (m.t) {
      case 'table': {
        if (busy) return tell(id)
        const pawns = m.kind === 'ular' ? 1 : m.pawns
        if ((m.kind !== 'ludo' && m.kind !== 'ular') || ![2, 3, 4].includes(m.size) || (m.kind === 'ludo' && pawns !== 2 && pawns !== 4)) return
        stand(id)
        const found = m.open && [...tables.values()].find((x) => x.open && !x.match && x.kind === m.kind && x.size === m.size && x.pawns === pawns && x.chairs.length < x.size)
        if (found) return sit(found, id, seat)
        let code = ''
        do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (tables.has(code))
        const fresh: Table = { code, kind: m.kind, size: m.size, pawns, open: m.open === true, chairs: [], match: null, round: 0, timer: null, until: null, empty: null, grace: 0 }
        tables.set(code, fresh)
        return sit(fresh, id, seat)
      }
      case 'sit': {
        if (busy) return tell(id)
        const to = tables.get(String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, ''))
        if (to && to === t) return tell(id)
        if (!to) return send(id, { t: 'error', text: 'Meja tidak ditemukan. Mungkin sudah ditutup. Minta kode baru.' })
        if (to.match || to.chairs.length >= to.size) return send(id, { t: 'error', text: 'Meja ini sudah penuh atau permainannya sudah dimulai.' })
        stand(id)
        return sit(to, id, seat)
      }
      case 'fill': if (t && !t.match && t.chairs[0] === me) start(t); return
      case 'stand': stand(id); return tell(id)
      case 'again': if (!t?.match || running(t) || !me) return; me.again = true; return rematch(t)
      case 'here': if (!t || !me || !busy) return tell(id); if (me.missed) { me.missed = 0; if (t.chairs[t.match!.turn] === me) advance(t); else push(t) } return
      case 'roll': case 'step': {
        if (!t || !me) return
        const match = t.match
        if (!match || !busy || t.chairs[match.turn] !== me || match.n !== m.n) return tell(id)
        me.missed = 0
        if (m.t === 'roll' ? match.dice !== null : !options(match).includes(m.piece)) return tell(id)
        t.match = m.t === 'roll' ? roll(match, die()) : go(match, m.piece)
        return advance(t)
      }
    }
  }

  return {
    handle, stand, tell,
    /** Membuka lagi meja dari server sebelumnya. Semua kursinya menunggu pemainnya kembali. */
    restore(list: SavedTable[]) {
      for (const s of list) {
        const t: Table = { ...s, chairs: s.chairs.map((c) => ({ ...c, away: !!c.id, hold: null })), timer: null, until: null, empty: null, grace: Date.now() + graceMs }
        tables.set(t.code, t)
        for (const c of people(t)) {
          at.set(c.id!, t)
          if (!t.match) c.hold = setTimeout(() => stand(c.id!), t.open ? graceMs : holdMs)
        }
        watch(t)
        if (running(t)) advance(t)
      }
    },
    /** Melepas semua meja tanpa menutupnya: server lain yang melanjutkan. */
    halt() { for (const t of tables.values()) quiet(t); tables.clear(); at.clear() },
    playing: (id: string) => { const t = at.get(id); return !!t && running(t) },
    seated: (id: string) => at.has(id),
    /** Sambungan pemain putus: kursinya ditahan, dan komputer menjalankan bidaknya sampai dia kembali. */
    gone(id: string) {
      const t = at.get(id), c = t?.chairs.find((x) => x.id === id)
      if (!t || !c) return
      c.away = true
      if (!t.match) c.hold = setTimeout(() => stand(id), t.open ? Math.min(holdMs, 15000) : holdMs)
      watch(t)
      if (running(t) && t.chairs[t.match!.turn] === c) advance(t)
      else if (t.match && !running(t)) rematch(t)
      else push(t)
    },
    /** Tersambung lagi. Mengembalikan false bila pemain tidak punya meja. */
    back(id: string) {
      const t = at.get(id), c = t?.chairs.find((x) => x.id === id)
      tell(id)
      if (!t || !c) return false
      if (c.hold) clearTimeout(c.hold)
      c.hold = null; c.away = false; c.missed = 0
      watch(t)
      if (running(t) && t.chairs[t.match!.turn] === c) advance(t)
      else ready(t)
      return true
    },
  }
}
