import type { AdminAction, AdminLedgerRow, AdminLogRow, AdminOrder, AdminPlayer, AdminPlayerView, AdminSummary, OrderStatus, Page, PlayerSort } from '../shared/admin'
import type { Db, Query } from './db'

export const ADMIN_SCHEMA = [
  // Catatan admin tidak pernah diubah, dan tetap ada walau akun pemainnya dihapus. `ref` mencegah satu perubahan dijalankan dua kali.
  `create table if not exists admin_log (
     id bigserial primary key, admin text references users(id) on delete set null, user_id text references users(id) on delete set null, action text not null,
     coin int not null default 0, token int not null default 0, reason text not null, ref text unique, created_at timestamptz not null default now())`,
  `create index if not exists admin_log_user on admin_log (user_id, id desc)`,
]
export interface LogEntry { admin: string; user: string; action: AdminAction; coin?: number; token?: number; reason: string; ref?: string }
/** Mencatat satu tindakan admin. null bila `ref` itu sudah pernah dicatat. */
export async function logAdmin(q: Query, e: LogEntry): Promise<string | null> {
  const [r] = await q('insert into admin_log (admin, user_id, action, coin, token, reason, ref) values ($1, $2, $3, $4, $5, $6, $7) on conflict (ref) do nothing returning id', [e.admin, e.user, e.action, e.coin ?? 0, e.token ?? 0, e.reason, e.ref ?? null])
  return r ? String(r.id) : null
}

/** Dua huruf pertama cukup untuk mencocokkan pemain tanpa menampilkan alamatnya. */
export const maskEmail = (email: string) => { const at = email.lastIndexOf('@'); return `${email.slice(0, Math.min(2, Math.max(1, at - 1)))}•••${email.slice(at)}` }

const SIZE = 50
const iso = (v: unknown) => new Date(v as string).toISOString()

/** Bacaan untuk halaman admin. Yang mengubah saldo tetap di bank.ts. */
export function createDesk(db: Db) {
  const page = async <T>(sql: string, params: unknown[], n: number, row: (r: Record<string, any>) => T): Promise<Page<T>> => {
    const rows = await db.query(`${sql} limit ${SIZE + 1} offset ${n * SIZE}`, params)
    return { rows: rows.slice(0, SIZE).map(row), more: rows.length > SIZE }
  }
  const PLAYER = `select u.id, u.profile->>'name' as name, (u.profile->>'guest')::boolean as guest, u.email, u.cp, u.xp, u.code, u.created_at, coalesce(w.coin, 0) as coin, coalesce(w.token, 0) as token
    from users u left join wallets w on w.user_id = u.id`
  const player = (r: Record<string, any>): AdminPlayer => ({ id: r.id, name: r.name, guest: !!r.guest, email: r.email ? maskEmail(r.email) : null, cp: r.cp, coin: r.coin, token: r.token, at: iso(r.created_at) })

  return {
    async summary(): Promise<Omit<AdminSummary, 'pay' | 'players'> & { players: Omit<AdminSummary['players'], 'online'> }> {
      const month = `date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'`
      const [[p], [a], [o], [s], [b]] = await Promise.all([
        db.query(`select count(*)::int as total, count(*) filter (where not (profile->>'guest')::boolean)::int as saved, count(*) filter (where created_at > now() - interval '7 days')::int as week from users`),
        db.query(`select count(distinct user_id)::int as n from games where created_at > now() - interval '1 day'`),
        db.query(`select coalesce(sum(price) filter (where live and status = 'lunas'), 0)::float8 as total, coalesce(sum(price) filter (where live and status = 'lunas' and paid_at >= ${month}), 0)::float8 as month,
          count(*) filter (where live and status = 'lunas')::int as orders, count(*) filter (where status = 'menunggu')::int as waiting from orders`),
        db.query(`select coalesce(sum(coin), 0)::float8 as coin, coalesce(sum(token), 0)::float8 as token from wallets`),
        db.query(`select count(*)::int as n from wallets w left join (select user_id, sum(coin) as coin, sum(token) as token from ledger group by user_id) l on l.user_id = w.user_id where w.coin <> coalesce(l.coin, 0) or w.token <> coalesce(l.token, 0)`),
      ])
      return { players: { total: p.total, saved: p.saved, week: p.week, active: a.n }, income: { month: o.month, total: o.total, orders: o.orders }, waiting: o.waiting, supply: { coin: s.coin, token: s.token }, broken: b.n }
    },
    /** Mencari dengan sebagian nama, atau kode teman, id, nomor pesanan, dan alamat email yang ditulis lengkap. */
    players: (search: string, sort: PlayerSort, n: number) => page(`${PLAYER}
      where $1 = '' or strpos(lower(u.profile->>'name'), lower($1)) > 0 or u.code = upper($1) or u.id = lower($1) or u.email = lower($1) or u.id = (select user_id from orders where id = lower($1))
      order by ${{ baru: '', coin: 'coin desc,', token: 'token desc,' }[sort]} u.created_at desc, u.id`, [search], n, player),
    async player(id: string): Promise<AdminPlayerView | null> {
      const [r] = await db.query(`${PLAYER} where u.id = $1`, [id])
      if (!r) return null
      const [[g], [s]] = await Promise.all([
        db.query('select count(*)::int as n, max(created_at) as last from games where user_id = $1', [id]),
        db.query('select coalesce(sum(coin), 0)::float8 as coin, coalesce(sum(token), 0)::float8 as token from ledger where user_id = $1', [id]),
      ])
      return { ...player(r), code: r.code, xp: r.xp, games: g.n, lastGame: g.last && iso(g.last), sum: { coin: s.coin, token: s.token } }
    },
    /** Alamat lengkap satu pemain. Setiap pembukaan dicatat. */
    email: (admin: string, id: string): Promise<string | null> => db.tx(async (q) => {
      const [r] = await q('select email from users where id = $1', [id])
      if (!r?.email) return null
      await logAdmin(q, { admin, user: id, action: 'email', reason: 'Membuka alamat email lengkap' })
      return r.email
    }),
    ledger: (id: string, n: number) => page<AdminLedgerRow>(`select l.coin, l.token, l.kind, l.note, l.created_at, a.reason from ledger l left join admin_log a on l.kind = 'admin' and a.id::text = l.note where l.user_id = $1 order by l.id desc`, [id], n,
      (r) => ({ coin: r.coin, token: r.token, kind: r.kind, note: r.note, at: iso(r.created_at), reason: r.reason })),
    orders: (o: { user: string; status: OrderStatus | '' }, n: number) => page<AdminOrder>(`select o.*, u.profile->>'name' as name from orders o left join users u on u.id = o.user_id where ($1 = '' or o.user_id = $1) and ($2 = '' or o.status = $2) order by o.created_at desc, o.id`, [o.user, o.status], n,
      (r) => ({ id: r.id, user: r.user_id, name: r.name, coin: r.coin, price: r.price, status: r.status, live: r.live, at: iso(r.created_at), paidAt: r.paid_at && iso(r.paid_at) })),
    log: (n: number) => page<AdminLogRow>(`select l.*, a.profile->>'name' as admin_name, u.profile->>'name' as name from admin_log l left join users a on a.id = l.admin left join users u on u.id = l.user_id order by l.id desc`, [], n,
      (r) => ({ id: Number(r.id), action: r.action, admin: r.admin_name, user: r.user_id, name: r.name, coin: r.coin, token: r.token, reason: r.reason, at: iso(r.created_at) })),
    note: (e: LogEntry) => logAdmin(db.query, e),
  }
}
