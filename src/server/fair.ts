import { CLEAN, FLAG, type FairCase, type ReportReason, type Trace, type Verdict } from '../shared/fair'
import type { Page } from '../shared/admin'
import type { Color } from '../shared/progress'
import { logAdmin } from './admin'
import type { Db } from './db'

/** Laporan dan hasil pemeriksaan dihapus setelah sekian hari. */
const KEEP_DAYS = 180
export const FAIR_SCHEMA = [
  // Antrean pertandingan yang belum diperiksa mesin. Langkahnya dibaca dari tabel games.
  `create table if not exists fair_queue (id text primary key, rank int not null, times jsonb not null, tries int not null default 0, created_at timestamptz not null default now())`,
  `create table if not exists fair_checks (
     game_id text not null, user_id text not null references users(id) on delete cascade, n int not null, same int not null, lost real not null, slips int not null, pace int,
     created_at timestamptz not null, primary key (game_id, user_id))`,
  `create index if not exists fair_checks_user on fair_checks (user_id, created_at desc)`,
  // game_id kosong berarti dilaporkan dari profil.
  `create table if not exists reports (
     reporter text not null references users(id) on delete cascade, target text not null references users(id) on delete cascade, game_id text not null default '',
     reason text not null, note text not null, created_at timestamptz not null default now(), primary key (reporter, target, game_id))`,
  `create index if not exists reports_target on reports (target, created_at desc)`,
  `create table if not exists fair_verdicts (
     user_id text primary key references users(id) on delete cascade, verdict text not null, note text not null, created_at timestamptz not null default now())`,
]

export interface FairGame { id: string; at: string; moves: string[]; times: (number | null)[]; players: Partial<Record<Color, string>> }
const CLEAN_SQL = `k.n >= ${CLEAN.n} and k.slips = 0 and k.lost <= k.n * ${CLEAN.lost}`
const median = (v: number[]) => (v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null)

/** Lapor pemain dan pemeriksaan bantuan mesin. Semuanya hanya menandai; tidak ada yang mengubah akun pemain. */
export function createFair(db: Db) {
  let swept = 0
  const sweep = async () => {
    if (Date.now() - swept < 86400e3) return
    swept = Date.now()
    for (const t of ['reports', 'fair_checks', 'fair_queue']) await db.query(`delete from ${t} where created_at < now() - interval '${KEEP_DAYS} days'`)
  }
  return {
    /** Mengantrekan pertandingan yang baru selesai. Yang mengubah CP atau bagian turnamen didahulukan. */
    add: (id: string, weighty: boolean, times: (number | null)[]) =>
      db.query('insert into fair_queue (id, rank, times) values ($1, $2, $3) on conflict do nothing', [id, weighty ? 1 : 0, JSON.stringify(times)]),
    /** Pertandingan berikutnya; yang dilaporkan lebih dulu. Yang terus gagal dilewati. */
    async next(): Promise<FairGame | null> {
      await sweep()
      for (;;) {
        const [q] = await db.query('update fair_queue set tries = tries + 1 where id = (select id from fair_queue where tries < 5 order by rank desc, created_at desc limit 1) returning id, times')
        if (!q) return null
        const rows = await db.query(`select user_id, record->>'color' as color, record->'moves' as moves, created_at from games where id = $1 and not offline`, [q.id])
        if (rows.length) return { id: q.id, at: new Date(rows[0].created_at).toISOString(), moves: rows[0].moves, times: q.times, players: Object.fromEntries(rows.map((r) => [r.color, r.user_id])) }
        await db.query('delete from fair_queue where id = $1', [q.id]) // Semua pemainnya sudah menghapus akun.
      }
    },
    save: (g: FairGame, traces: Partial<Record<Color, Trace>>) => db.tx(async (q) => {
      for (const c of ['w', 'b'] as const) {
        const t = traces[c], user = g.players[c]
        // Akunnya bisa saja dihapus selagi diperiksa.
        if (t && user) await q(`insert into fair_checks (game_id, user_id, n, same, lost, slips, pace, created_at) select $1, id, $3, $4, $5, $6, $7, $8 from users where id = $2 on conflict do nothing`, [g.id, user, t.n, t.same, t.lost, t.slips, median(t.times), g.at])
      }
      await q('delete from fair_queue where id = $1', [g.id])
    }),

    /** Lawan di satu pertandingan online; null bila pelapornya tidak ikut bermain atau lawannya bot. */
    foe: async (game: string, me: string): Promise<string | null> =>
      (await db.query('select b.user_id from games a join games b on b.id = a.id and b.user_id <> a.user_id where a.id = $1 and a.user_id = $2 and not a.offline and not b.offline', [game, me]))[0]?.user_id ?? null,
    /** Melapor lagi untuk hal yang sama hanya memperbarui laporannya. */
    report: (r: { by: string; target: string; game: string | null; reason: ReportReason; note: string }) => db.tx(async (q) => {
      await q(`insert into reports (reporter, target, game_id, reason, note) values ($1, $2, $3, $4, $5)
        on conflict (reporter, target, game_id) do update set reason = excluded.reason, note = excluded.note, created_at = now()`, [r.by, r.target, r.game ?? '', r.reason, r.note])
      if (r.game && r.reason === 'mesin') await q(`insert into fair_queue (id, rank, times) select $1::text, 2, '[]' where not exists (select 1 from fair_checks where game_id = $1)
        on conflict (id) do update set rank = 2, tries = 0`, [r.game])
    }),

    /** Daftar tinjauan. Tanpa `verdict`: pemain dengan petunjuk baru sejak keputusan terakhir. */
    async cases(verdict: Verdict | null, page: number): Promise<Page<FairCase>> {
      const SIZE = 20
      const rows = await db.query(`with fresh as (
          select k.*, row_number() over (partition by k.user_id order by k.created_at desc) as nth from fair_checks k left join fair_verdicts v on v.user_id = k.user_id where v.user_id is null or k.created_at > v.created_at
        ), sums as (
          select k.user_id, count(*) filter (where ${CLEAN_SQL}) >= ${FLAG.games} or (sum(k.n) >= ${FLAG.moves} and sum(k.lost) <= sum(k.n) * ${CLEAN.lost}) as flagged from fresh k where k.nth <= ${FLAG.last} group by k.user_id
        ), said as (
          select r.target, count(distinct r.reporter)::int as people, max(r.created_at) as last from reports r left join fair_verdicts v on v.user_id = r.target where v.user_id is null or r.created_at > v.created_at group by r.target
        )
        select u.id, u.cp, u.profile->>'name' as name, coalesce(s.flagged, false) as flagged, coalesce(d.people, 0) as people, v.verdict, v.note, v.created_at as decided
        from users u left join sums s on s.user_id = u.id left join said d on d.target = u.id left join fair_verdicts v on v.user_id = u.id
        where case when $1 = '' then coalesce(s.flagged, false) or d.people > 0 else v.verdict = $1 end
        order by flagged desc, people desc, d.last desc nulls last, v.created_at desc nulls last, u.id limit ${SIZE + 1} offset $2`, [verdict ?? '', page * SIZE])
      const shown = rows.slice(0, SIZE), ids = shown.map((r) => r.id)
      const [reports, checks] = ids.length ? await Promise.all([
        db.query(`select * from (select r.*, u.profile->>'name' as by, row_number() over (partition by r.target order by r.created_at desc) as nth from reports r join users u on u.id = r.reporter where r.target = any($1)) x where nth <= 20 order by created_at desc`, [ids]),
        db.query(`select x.*, g.record->>'mode' as mode, g.record->'opponent'->>'name' as foe, g.record->>'result' as result from (
            select k.*, ${CLEAN_SQL} as clean, row_number() over (partition by k.user_id order by k.created_at desc) as nth from fair_checks k where k.user_id = any($1) and k.n > 0) x
          join games g on g.id = x.game_id and g.user_id = x.user_id where nth <= ${FLAG.last} order by x.created_at desc`, [ids]),
      ]) : [[], []]
      const iso = (v: unknown) => new Date(v as string).toISOString()
      return { more: rows.length > SIZE, rows: shown.map((r) => ({
        id: r.id, name: r.name, cp: r.cp, flagged: r.flagged, people: r.people,
        reports: reports.filter((x) => x.target === r.id).map((x) => ({ at: iso(x.created_at), by: x.by, reason: x.reason, note: x.note, game: x.game_id || null })),
        checks: checks.filter((x) => x.user_id === r.id).map((x) => ({ game: x.game_id, at: iso(x.created_at), mode: x.mode, foe: x.foe, result: x.result, n: x.n, same: x.same, lost: x.lost / x.n, slips: x.slips, pace: x.pace, clean: x.clean })),
        verdict: r.verdict && { verdict: r.verdict, note: r.note, at: iso(r.decided) },
      })) }
    },
    /** Mencatat keputusan admin. Pemainnya muncul lagi di daftar hanya bila ada petunjuk yang lebih baru. */
    decide: (admin: string, id: string, verdict: Verdict, note: string): Promise<boolean> => db.tx(async (q) => {
      const ok = await q(`insert into fair_verdicts (user_id, verdict, note) select id, $2, $3 from users where id = $1
        on conflict (user_id) do update set verdict = excluded.verdict, note = excluded.note, created_at = now() returning user_id`, [id, verdict, note])
      if (ok.length) await logAdmin(q, { admin, user: id, action: 'tinjau', reason: note ? `${verdict}: ${note}` : verdict })
      return ok.length > 0
    }),
  }
}
