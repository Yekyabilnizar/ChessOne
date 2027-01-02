/**
 * Menjaga pertandingan yang berjalan tetap tersimpan di database, dan memastikan hanya satu server yang memegangnya.
 *
 * Saat rilis, server lama dan baru hidup bersamaan sekitar satu menit: pemain yang sudah tersambung tetap di server lama,
 * sedangkan sambungan baru masuk ke server baru. Karena itu server yang menerima sambungan baru mengambil alih semuanya,
 * dan server lama yang menyadarinya memutus pemainnya supaya mereka langsung tersambung ke server baru.
 * Setiap tulisan memeriksa pemegangnya, jadi server lama tidak bisa menimpa atau mencatat hasil setelah digantikan.
 */
import { randomUUID } from 'node:crypto'
import type { GameRecord } from '../shared/progress'
import type { Db, Query, Settled } from './db'

export type Kind = 'catur' | 'meja'
export interface Saved { kind: Kind; state: any }

export const LIVE_SCHEMA = [
  `create table if not exists server_lead (one boolean primary key default true check (one), id text not null, beat bigint not null)`,
  `create table if not exists live_matches (id text primary key, kind text not null, state jsonb not null, updated_at timestamptz not null default now())`,
]
/** Server dianggap mati bila tidak memberi kabar selama ini. */
const STALE = 60e3
/** Pertandingan dari server yang mati lebih lama dari ini dibatalkan tanpa hasil: pemainnya sudah pergi. */
const LOST = 10 * 60e3
const HELD = `select 1 from server_lead where id = $1 for share`

export const createMatches = (db: Db, settle: (q: Query, user: string, g: GameRecord) => Promise<Settled | null>) => ({
  /** Mengambil alih. `beat` adalah kabar terakhir server sebelumnya. */
  claim: (me: string, now: number): Promise<{ beat: number; rows: Saved[] }> => db.tx(async (q) => {
    await q('insert into server_lead (id, beat) values ($1, $2) on conflict do nothing', [me, now])
    const beat = Number((await q('select beat from server_lead for update'))[0].beat)
    await q('update server_lead set id = $1, beat = $2', [me, now])
    if (now - beat > LOST) await q('delete from live_matches')
    return { beat, rows: (await q('select kind, state from live_matches order by updated_at')) as Saved[] }
  }),
  beat: async (me: string, now: number) => (await db.query('update server_lead set beat = $2 where id = $1 returning id', [me, now])).length > 0,
  lastBeat: async () => Number((await db.query('select beat from server_lead'))[0]?.beat ?? 0),
  /** Mengembalikan false bila server ini sudah digantikan. */
  save: async (me: string, id: string, { kind, state }: Saved) =>
    (await db.query(`insert into live_matches (id, kind, state) select $2, $3, $4::jsonb from (${HELD}) l on conflict (id) do update set state = excluded.state, updated_at = now() returning id`, [me, id, kind, JSON.stringify(state)])).length > 0,
  remove: (me: string, id: string) => db.tx(async (q) => {
    if (!(await q(HELD, [me])).length) return false
    await q('delete from live_matches where id = $1', [id])
    return true
  }),
  /** Menutup pertandingan dan mencatat hasil semua pemainnya sekaligus, atau tidak sama sekali. null bila server ini sudah digantikan. */
  finish: (me: string, id: string, results: { user: string; record: GameRecord }[]) => db.tx(async (q) => {
    if (!(await q(HELD, [me])).length) return null
    await q('delete from live_matches where id = $1', [id])
    const out = new Map<string, Settled>()
    // Urutan tetap supaya dua transaksi tidak saling mengunci.
    for (const r of [...results].sort((a, b) => (a.user < b.user ? -1 : 1))) { const s = await settle(q, r.user, r.record); if (s) out.set(r.user, s) }
    return out
  }),
})
export type Matches = ReturnType<typeof createMatches>

export interface LeadOptions { restore: (rows: Saved[], beat: number) => void; retire: () => void; busy: () => boolean; beatMs?: number }

export const soon = (p?: Promise<unknown>, ms = 1000) => new Promise<void>((done) => { if (!p) return done(); const t = setTimeout(done, ms); void p.catch(() => {}).then(() => { clearTimeout(t); done() }) })

export function createLead(db: Matches, o: LeadOptions) {
  const me = randomUUID()
  let state: 'fresh' | 'on' | 'off' = 'fresh', term = 0, ticks = 0, stopped = false, beating = false
  let taking: Promise<void> | null = null
  /** Keadaan terbaru yang belum tertulis; null berarti dihapus. Yang lebih lama cukup dilewati. */
  const waiting = new Map<string, Saved | null>(), writing = new Map<string, Promise<void>>()

  /** `at` mencegah jawaban terlambat dari masa pegang sebelumnya dianggap berlaku sekarang. */
  const lose = (at: number) => {
    if (state !== 'on' || at !== term) return
    state = 'off'; waiting.clear()
    console.log('Server lain mengambil alih pertandingan; pemain di sini dipindahkan.')
    o.retire()
  }
  async function take() {
    if (stopped) throw new Error('Server sedang berhenti')
    if (state === 'on') return
    await (taking ??= db.claim(me, Date.now()).then(({ rows, beat }) => {
      if (stopped) return
      state = 'on'; term++
      if (rows.length) console.log(`Melanjutkan ${rows.length} pertandingan dari server sebelumnya.`)
      o.restore(rows, beat)
    }).finally(() => { taking = null }))
  }
  async function write(id: string) {
    while (waiting.has(id)) {
      const next = waiting.get(id)!, at = term
      waiting.delete(id)
      try {
        if (!(await (next ? db.save(me, id, next) : db.remove(me, id))) && at === term) { lose(at); break }
      } catch (e) {
        console.error('Gagal menyimpan pertandingan:', e)
        if (stopped) break
        await new Promise((r) => setTimeout(r, 1000))
        if (state === 'on' && at === term && !waiting.has(id)) waiting.set(id, next)
      }
    }
    writing.delete(id)
  }
  const put = (id: string, next: Saved | null) => {
    if (state !== 'on' || stopped) return
    waiting.set(id, next)
    if (!writing.has(id)) writing.set(id, write(id))
  }
  const timer = setInterval(async () => {
    const n = ticks++
    if (beating || stopped) return
    beating = true
    try {
      if (state === 'on') { const at = term; if ((o.busy() || n % 10 === 0) && !(await db.beat(me, Date.now()))) lose(at) }
      else if (n % 5 === 0 && Date.now() - (await db.lastBeat()) > STALE) await take()
    } catch (e) { if (!stopped) console.error('Server gagal memberi kabar ke database:', e) } finally { beating = false }
  }, o.beatMs ?? 2000)

  return {
    take,
    /** Server yang baru dimulai dan belum pernah memegang pertandingan. */
    fresh: () => state === 'fresh',
    on: () => state === 'on' && !stopped,
    save: (kind: Kind, id: string, state: unknown) => put(id, { kind, state: structuredClone(state) }),
    remove: (id: string) => put(id, null),
    /** Menunggu sampai tersimpan, tetapi tidak lama: database yang macet tidak boleh menghentikan permainan. */
    settled: (id: string) => soon(writing.get(id)),
    /** null bila hasilnya tidak dicatat karena server lain sudah melanjutkan pertandingan ini. */
    async finish(id: string, results: { user: string; record: GameRecord }[]): Promise<Map<string, Settled> | null> {
      const at = term
      waiting.delete(id)
      await writing.get(id)
      for (let n = 0; ; n++) {
        if (state !== 'on' || at !== term) return null
        try { const out = await db.finish(me, id, results); if (!out) lose(at); return out } catch (e) {
          // Aman diulang: hasil yang sudah tercatat tidak dihitung lagi.
          if (n === 3) throw e
          await new Promise((r) => setTimeout(r, 500 * 3 ** n))
        }
      }
    },
    /** Menulis semua yang tertunda, lalu mencatat kapan server ini berhenti. */
    async stop() {
      stopped = true; clearInterval(timer)
      await Promise.all(writing.values())
      if (state === 'on') await db.beat(me, Date.now()).catch((e) => console.error('Server gagal memberi kabar ke database:', e))
    },
  }
}
export type Lead = ReturnType<typeof createLead>
