import { applyCup, type Card } from '../shared/progress'
import type { CupView, Friend, ServerMsg, Status } from '../shared/protocol'
import { advance, begin, CUP_MIN, findMatch, record, sides, standings, type CupRules, type CupState } from '../shared/tourney'
import type { CupRecord, Store } from './db'
import type { Push } from './push'

interface Table {
  status: (id: string) => Status
  live: (game: string) => boolean
  pair: (cup: { id: string; name: string }, white: string, black: string, minutes: number) => Promise<{ id: string } | { off: string[] }>
  tell: (id: string, m: ServerMsg) => void
}
/** Kesalahan yang aman ditampilkan ke pemain. */
export class CupError extends Error {}
export const HOST_LIMIT = 3
/** Turnamen yang tidak pernah dimulai ditutup setelah dua minggu. */
const STALE = 14 * 86400e3

export function createCups(store: Store, table: () => Table, call?: Pick<Push, 'round' | 'ready'>) {
  /** Notifikasi HP untuk yang mendapat lawan di ronde baru. */
  const callRound = async (id: string, s: CupState) => {
    const names = new Map((await store.cards(s.players)).map((c) => [c.id, c.name]))
    for (const m of s.rounds.at(-1)!.matches) if (m.b && !m.win) for (const [me, foe] of [[m.w, m.b], [m.b, m.w]]) await call!.round(me, { id, name: s.rules.name, window: s.rules.window }, s.rounds.length, names.get(foe) ?? 'Pemain')
  }
  const change = async <T>(id: string, fn: (s: CupState, owner: string) => T) => {
    let before = '', rounds = 0
    const r = await store.editCup(id, (s, owner) => { before = s.status; rounds = s.rounds.length; return fn(s, owner) })
    if (!r) throw new CupError('Turnamen ini sudah tidak ada')
    const s = r.state, done = s.status === 'selesai' && before !== 'selesai'
    if (done && s.champion && s.players.length >= 4 && (await store.get(s.champion))) await store.edit(s.champion, (p) => applyCup(p, new Date().toISOString()))
    const [champ] = done && s.champion ? await store.cards([s.champion]) : []
    const text = done ? `${s.rules.name} selesai. Juaranya ${champ?.name ?? 'belum ada'}.` : s.rounds.length > rounds ? `${s.rules.name}: ronde ${s.rounds.length} dimulai` : s.status === 'batal' && before !== 'batal' ? `${s.rules.name} dibatalkan panitia` : undefined
    if (text) await Promise.all(s.players.map((p) => store.chats.notify(p, text, `#turnamen=${id}`, done ? s.champion : null))).catch((e) => console.error('Kabar turnamen gagal disimpan:', e))
    for (const p of s.players) table().tell(p, { t: 'cup', id, ...(text && { text }) })
    if (call && s.status === 'jalan' && s.rounds.length > rounds) void callRound(id, s).catch((e) => console.error('Notifikasi ronde gagal:', e))
    return r
  }
  const seeds = async (s: CupState) => {
    const cards = new Map((await store.cards(s.players)).map((c) => [c.id, c]))
    return s.players.filter((id) => cards.has(id)).sort((a, b) => cards.get(b)!.cp - cards.get(a)!.cp || cards.get(b)!.xp - cards.get(a)!.xp)
  }
  const start = async (id: string, s: CupState, by: string | null) => {
    const order = await seeds(s)
    await change(id, (now, owner) => {
      if (by && owner !== by) throw new CupError('Hanya panitia yang bisa memulai')
      if (now.status !== 'buka') throw new CupError('Turnamen ini sudah dimulai')
      if (now.players.length < CUP_MIN) throw new CupError(`Butuh paling sedikit ${CUP_MIN} pemain`)
      begin(now, [...order.filter((x) => now.players.includes(x)), ...now.players.filter((x) => !order.includes(x))], Date.now())
    })
  }
  const get = async (key: string): Promise<CupRecord> => {
    const c = await store.cup(key)
    if (!c) throw new CupError('Turnamen tidak ditemukan. Periksa lagi kodenya.')
    return c
  }

  const api = {
    async view(key: string, me: string | null): Promise<CupView> {
      const c = await get(key), s = c.state
      const cards = Object.fromEntries((await store.cards([...new Set([...s.players, c.owner])])).map((x: Card): [string, Friend] => [x.id, { ...x, status: table().status(x.id) }]))
      return { ...s, id: c.id, owner: c.owner, club: c.club, at: c.at, cards, table: standings(s), code: me && (me === c.owner || s.players.includes(me)) ? c.code : null }
    },
    async create(me: string, rules: CupRules, club: string | null) {
      if ((await store.hosting(me)) >= HOST_LIMIT) throw new CupError(`Kamu sudah mengadakan ${HOST_LIMIT} turnamen yang belum selesai`)
      return store.createCup(me, club, { rules, status: 'buka', players: [me], gone: [], rounds: [], champion: null })
    },
    async join(key: string, me: string, club: string | null) {
      const c = await get(key)
      if (c.state.rules.access === 'kode' && key.toUpperCase() !== c.code) throw new CupError('Turnamen ini butuh kode undangan')
      if (c.state.rules.access === 'klub' && c.club?.id !== club) throw new CupError(`Turnamen ini khusus anggota klub ${c.club?.name ?? 'panitia'}`)
      await change(c.id, (s) => {
        if (s.players.includes(me)) return
        if (s.status !== 'buka') throw new CupError('Pendaftarannya sudah ditutup')
        if (s.players.length >= s.rules.size) throw new CupError('Turnamen ini sudah penuh')
        s.players.push(me)
      })
      return c.id
    },
    /** Mundur, atau dikeluarkan panitia. Setelah turnamen berjalan, sisa pertandingannya dianggap kalah. */
    async drop(id: string, by: string, who: string) {
      await change(id, (s, owner) => {
        if (by !== who && by !== owner) throw new CupError('Hanya panitia yang bisa mengeluarkan pemain')
        if (!s.players.includes(who)) return
        if (s.status === 'buka') s.players = s.players.filter((x) => x !== who)
        else if (s.status === 'jalan' && !s.gone.includes(who)) { s.gone.push(who); advance(s, Date.now()) }
      })
    },
    /** Akunnya akan dihapus: turnamennya yang belum mulai dibatalkan, dan dia mundur dari yang lain. */
    async quit(me: string) {
      for (const c of await store.cupsOf(me)) await (c.hosted && c.open ? api.cancel(c.id, me) : api.drop(c.id, me, me))
    },
    start: async (id: string, me: string) => start(id, (await get(id)).state, me),
    async cancel(id: string, me: string) {
      await change(id, (s, owner) => {
        if (owner !== me) throw new CupError('Hanya panitia yang bisa membatalkan')
        if (s.status === 'buka' || s.status === 'jalan') s.status = 'batal'
      })
    },
    /** Menyatakan siap. Bila keduanya siap dan online, papan langsung dibuka. */
    async ready(id: string, me: string, on: boolean) {
      const { state: s, out: m } = await change(id, (s) => {
        const m = s.status === 'jalan' ? findMatch(s, me) : null
        if (!m) throw new CupError('Belum ada pertandingan untukmu di ronde ini')
        if (m.live) return m
        m.ready = m.ready.filter((x) => x !== me)
        if (on) { m.ready.push(me); if (!m.shown.includes(me)) m.shown.push(me) }
        return m
      })
      if (m.live || !on || !m.b) return
      const foe = m.w === me ? m.b : m.w
      if (m.ready.length < 2) {
        const [c] = await store.cards([me])
        void call?.ready(foe, { id, name: s.rules.name }, c?.name ?? 'Pemain').catch((e) => console.error('Notifikasi siap gagal:', e))
        return table().tell(foe, { t: 'cup', id, text: `${c?.name} sudah siap di ${s.rules.name}` })
      }
      const out = await table().pair({ id, name: s.rules.name }, m.w, m.b, s.rules.minutes)
      await change(id, (s) => {
        const now = findMatch(s, me)
        if (!now || now.live || sides(now).join() !== sides(m).join()) return
        if ('id' in out) { now.live = out.id; now.ready = [] } else now.ready = now.ready.filter((x) => !out.off.includes(x))
      })
      if ('off' in out && out.off.includes(foe)) throw new CupError('Lawanmu sedang tidak online. Kamu tetap tercatat siap.')
    },
    /** Keputusan panitia untuk pertandingan ronde berjalan. */
    async settle(id: string, me: string, player: string, win: string) {
      await change(id, (s, owner) => {
        if (owner !== me) throw new CupError('Hanya panitia yang bisa menetapkan hasil')
        const m = s.status === 'jalan' ? findMatch(s, player) : null
        if (!m || (win !== 'seri' && !sides(m).includes(win)) || (win === 'seri' && s.rules.format === 'gugur')) throw new CupError('Pertandingan ini sudah diputuskan')
        if (m.live && table().live(m.live)) throw new CupError('Pertandingan ini masih berlangsung')
        m.live = null; m.win = win; m.how = 'panitia'
        advance(s, Date.now())
      })
    },
    /** Dipanggil saat pertandingan turnamen selesai. Aman dipanggil ulang. */
    async done(id: string, game: string, winner: string | null) {
      await change(id, (s) => {
        const m = s.rounds.at(-1)?.matches.find((m) => !m.win && m.live === game)
        if (s.status === 'jalan' && m) record(s, m, game, winner, Date.now())
      })
    },
    /** Ada turnamen yang harus dimulai atau ronde yang batasnya habis dalam `ms` ke depan. */
    async soon(ms: number, now = Date.now()): Promise<boolean> {
      for (const id of await store.activeCups()) {
        const s = (await store.cup(id))?.state, at = s?.status === 'buka' ? (s.players.length >= CUP_MIN ? s.rules.startAt : null) : s?.rounds.at(-1)?.due
        if (at && Date.parse(at) - now < ms) return true
      }
      return false
    },
    /** Pemeriksaan berkala: jadwal mulai, batas waktu ronde, dan pertandingan yang hilang karena server mati terlalu lama. */
    async tick(now = Date.now()) {
      for (const id of await store.activeCups()) {
        const c = await store.cup(id)
        if (!c) continue
        const s = c.state, r = s.rounds.at(-1)
        try {
          if (s.status === 'buka') {
            if (s.rules.startAt && now >= Date.parse(s.rules.startAt) && s.players.length >= CUP_MIN) await start(id, s, null)
            else if (now - Date.parse(c.at) > STALE + (s.rules.startAt ? Math.max(0, Date.parse(s.rules.startAt) - Date.parse(c.at)) : 0)) await change(id, (x) => { if (x.status === 'buka') x.status = 'batal' })
          } else if (r && (now >= Date.parse(r.due) || r.matches.some((m) => m.live && !table().live(m.live)))) {
            const gone = r.matches.filter((m) => m.live && !table().live(m.live))
            // Server bisa mati tepat setelah hasil pemain tersimpan tetapi sebelum turnamennya dikabari.
            for (const m of gone) { const g = await store.game(m.live!, m.w); if (g) await api.done(id, m.live!, g.winner && (g.winner === g.you ? m.w : m.b)) }
            const lost = gone.map((m) => m.live)
            if (lost.length || r.matches.some((m) => !m.win && !m.live)) await change(id, (x) => { for (const m of x.rounds.at(-1)!.matches) if (m.live && lost.includes(m.live) && !table().live(m.live)) m.live = null; advance(x, now) })
          }
        } catch (e) { if (!(e instanceof CupError)) console.error('Turnamen gagal diperiksa:', e) }
      }
    },
  }
  return api
}
