import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { applyGame, newProfile, type GameRecord, type Gain, type Profile } from '../shared/progress'

type Row = Record<string, any>
type Query = (sql: string, params?: unknown[]) => Promise<Row[]>
interface Db { query: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>; close: () => Promise<void> }

const SCHEMA = [
  `create table if not exists users (
     id text primary key, google_sub text unique, cp int not null default 0, xp int not null default 0,
     profile jsonb not null, created_at timestamptz not null default now())`,
  `create index if not exists users_rank on users (cp desc, xp desc)`,
  `create table if not exists sessions (
     token_hash text primary key, user_id text not null references users(id) on delete cascade,
     created_at timestamptz not null default now())`,
  `create table if not exists games (
     id text not null, user_id text not null references users(id) on delete cascade,
     record jsonb not null, offline boolean not null, created_at timestamptz not null default now(), primary key (id, user_id))`,
  `create index if not exists games_user on games (user_id, created_at desc)`,
]

/** Postgres bila DATABASE_URL diisi; kalau tidak, PGlite (Postgres dalam proses) yang tersimpan di folder data. */
async function connect(url: string | undefined, dir: string): Promise<Db> {
  if (url) {
    const { default: pg } = await import('pg')
    const pool = new pg.Pool({ connectionString: url, max: 8 })
    pool.on('error', (e) => console.error('Koneksi database terputus:', e.message))
    return {
      query: async (s, p) => (await pool.query(s, p)).rows,
      tx: async (fn) => {
        const c = await pool.connect()
        try {
          await c.query('begin')
          const out = await fn(async (s, p) => (await c.query(s, p)).rows)
          await c.query('commit')
          return out
        } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
      },
      close: () => pool.end(),
    }
  }
  const { PGlite } = await import('@electric-sql/pglite')
  if (!dir.startsWith('memory://')) mkdirSync(dir, { recursive: true })
  const lite = new PGlite(dir)
  return {
    query: async (s, p) => (await lite.query<Row>(s, p as any[])).rows,
    tx: (fn) => lite.transaction((t) => fn(async (s, p) => (await t.query<Row>(s, p as any[])).rows)) as Promise<any>,
    close: () => lite.close(),
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
export const OFFLINE_DAILY_LIMIT = 200

export async function openStore(url: string | undefined, dir: string) {
  const db = await connect(url, dir)
  for (const s of SCHEMA) await db.query(s)

  const create = async (name: string, sub: string | null) => {
    const p = newProfile(randomUUID(), name, !sub)
    await db.query('insert into users (id, google_sub, profile) values ($1, $2, $3)', [p.id, sub, JSON.stringify(p)])
    return p
  }
  const session = async (userId: string) => {
    const token = randomBytes(32).toString('base64url')
    await db.query('insert into sessions (token_hash, user_id) values ($1, $2)', [hash(token), userId])
    return token
  }
  const edit = (id: string, fn: (p: Profile) => Profile) => db.tx(async (q) => {
    const [row] = await q('select profile from users where id = $1 for update', [id])
    if (!row) throw new Error('Pemain tidak ditemukan')
    const p = fn(row.profile)
    await q('update users set profile = $2, cp = $3, xp = $4 where id = $1', [id, JSON.stringify(p), p.cp, p.xp])
    return p
  })

  return {
    async byToken(token: string): Promise<Profile | null> {
      const [r] = await db.query('select u.profile from sessions s join users u on u.id = s.user_id where s.token_hash = $1', [hash(token)])
      return r?.profile ?? null
    },
    async guest(name: string) { const profile = await create(name, null); return { profile, token: await session(profile.id) } },
    /** Masuk dengan Google. Akun tamu yang sedang dipakai dinaikkan menjadi akun Google bila belum ada akun lain. */
    async google(sub: string, name: string, current: Profile | null) {
      const [known] = await db.query('select profile from users where google_sub = $1', [sub])
      let profile: Profile
      if (known) profile = known.profile
      else if (current?.guest) {
        const claimed = await db.query('update users set google_sub = $2 where id = $1 and google_sub is null returning id', [current.id, sub])
        profile = claimed.length ? await edit(current.id, (p) => ({ ...p, guest: false })) : await create(name, sub)
      } else profile = await create(name, sub)
      return { profile, token: await session(profile.id) }
    },
    logout: (token: string) => db.query('delete from sessions where token_hash = $1', [hash(token)]),
    edit,
    get: async (id: string): Promise<Profile | null> => (await db.query('select profile from users where id = $1', [id]))[0]?.profile ?? null,
    /** Mencatat satu pertandingan. Aman dipanggil ulang: id yang sama tidak dihitung dua kali. */
    settle: (userId: string, g: GameRecord, offline: boolean): Promise<{ profile: Profile; gain: Gain | null }> => db.tx(async (q) => {
      const [row] = await q('select profile from users where id = $1 for update', [userId])
      if (!row) throw new Error('Pemain tidak ditemukan')
      if (offline) {
        const [{ n }] = await q(`select count(*)::int as n from games where user_id = $1 and offline and created_at > now() - interval '1 day'`, [userId])
        if (n >= OFFLINE_DAILY_LIMIT) return { profile: row.profile, gain: null }
      }
      const fresh = await q('insert into games (id, user_id, record, offline) values ($1, $2, $3, $4) on conflict do nothing returning id', [g.id, userId, JSON.stringify(g), offline])
      if (!fresh.length) return { profile: row.profile, gain: null }
      const { profile, gain } = applyGame(row.profile, g)
      await q('update users set profile = $2, cp = $3, xp = $4 where id = $1', [userId, JSON.stringify(profile), profile.cp, profile.xp])
      return { profile, gain }
    }),
    async leaderboard(me: string | null) {
      const top = await db.query(`select id, cp, xp, profile->>'name' as name from users where cp > 0 order by cp desc, xp desc, id limit 50`)
      let rank: number | null = null
      if (me) {
        const [r] = await db.query(`select (select count(*)::int from users o where (o.cp, o.xp) > (u.cp, u.xp)) + 1 as rank, u.cp from users u where id = $1`, [me])
        if (r && r.cp > 0) rank = r.rank
      }
      return { top: top.map((r) => ({ name: r.name, cp: r.cp, xp: r.xp, me: r.id === me })), rank }
    },
    close: db.close,
  }
}
export type Store = Awaited<ReturnType<typeof openStore>>
