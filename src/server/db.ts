import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { applyGame, newProfile, type Card, type GameRecord, type Gain, type Profile } from '../shared/progress'
import { gradeOf, honorOf } from '../shared/collection'
import { rollSeason, SEASON_GAMES, standing, type PastSeason, type Standing } from '../shared/musim'
import { seasonAt } from '../shared/season'
import { CLUB_LIMIT, type Champions, type ClubRow, type CupRow, type Engraving, type Ranks, type Relation, type SharedGame } from '../shared/protocol'

import { findMatch, type CupState } from '../shared/tourney'
import { ADMIN_SCHEMA, createDesk } from './admin'
import { BANK_SCHEMA, createBank, type BankOptions } from './bank'
import { CHAT_SCHEMA, createChats } from './chat'
import { createFair, FAIR_SCHEMA } from './fair'
import { ERASE_SCHEMA, eraseUser, sweepErased } from './erase'
import { createMatches, LIVE_SCHEMA } from './lead'
import { BACKUP_SCHEMA, createBackups } from './backup'
import { createErrors, ERROR_SCHEMA } from './errors'
import { createDevices, PUSH_SCHEMA } from './push'

export interface CupRecord { id: string; code: string; owner: string; club: { id: string; name: string } | null; state: CupState; at: string }
export interface Settled { profile: Profile; gain: Gain | null }
type Row = Record<string, any>
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>
export interface Db { query: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>; close: () => Promise<void> }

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
  `create index if not exists games_time on games (created_at) where not offline`,
  `alter table users add column if not exists code text`,
  `alter table users add column if not exists email text`,
  `create unique index if not exists users_email on users (email)`,
  `create unique index if not exists users_code on users (code)`,
  `create table if not exists friends (
     a text not null references users(id) on delete cascade, b text not null references users(id) on delete cascade,
     accepted boolean not null default false, created_at timestamptz not null default now(), primary key (a, b))`,
  `create index if not exists friends_b on friends (b)`,
  `create table if not exists clubs (
     id text primary key, name text not null, name_key text not null unique, blurb text not null, crest text not null,
     owner text not null references users(id) on delete cascade, created_at timestamptz not null default now())`,
  `create table if not exists club_members (
     user_id text primary key references users(id) on delete cascade, club_id text not null references clubs(id) on delete cascade,
     joined_at timestamptz not null default now())`,
  `create table if not exists cups (
     id text primary key, code text not null unique, owner text not null references users(id) on delete cascade,
     club_id text references clubs(id) on delete set null, access text not null, status text not null, state jsonb not null, created_at timestamptz not null default now())`,
  `create index if not exists cups_status on cups (status, created_at desc)`,
  `create index if not exists club_members_club on club_members (club_id)`,
  `create table if not exists rooms (
     code text primary key, host text not null unique references users(id) on delete cascade, minutes int not null, created_at timestamptz not null default now())`,
  // Peringkat akhir tiap musim Ranked, seratus teratas.
  `create table if not exists season_ranks (
     season int not null, place int not null, user_id text not null references users(id) on delete cascade, cp int not null, primary key (season, place))`,
  ...BANK_SCHEMA,
  ...PUSH_SCHEMA,
  ...LIVE_SCHEMA,
  ...CHAT_SCHEMA,
  ...ADMIN_SCHEMA,
  ...ERROR_SCHEMA,
  ...BACKUP_SCHEMA,
  ...FAIR_SCHEMA,
  ...ERASE_SCHEMA,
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

const CARD = `u.id, u.cp, u.xp, u.profile->>'name' as name, u.profile->>'frame' as frame, u.profile->>'title' as title,
  u.profile->'items' as items, u.profile->'kolektor' as kolektor, u.profile->'achievements' as achievements, (u.profile->>'cpPeak')::int as peak`
const card = (r: Row): Card => ({ id: r.id, name: r.name, cp: r.cp, xp: r.xp, frame: r.frame, title: r.title, honor: honorOf({ kolektor: r.kolektor ?? undefined }), grade: gradeOf({ items: r.items ?? undefined, kolektor: r.kolektor ?? undefined, achievements: r.achievements ?? {}, xp: r.xp, cpPeak: r.peak ?? 0 }) })
/** Poin pekan ini: menang 3, seri 1, hanya dari pertandingan online melawan pemain. Pekan mulai Senin, waktu Jakarta. */
const WEEK = `select user_id, sum(case record->>'result' when 'win' then 3 when 'draw' then 1 else 0 end)::int as points from games
  where not offline and record->>'versus' = 'player' and created_at >= date_trunc('week', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta' group by user_id`
const CLUB = `select c.id, c.name, c.blurb, c.crest, c.owner, count(m.user_id)::int as members, coalesce(sum(u.cp), 0)::int as cp, coalesce(sum(w.points), 0)::int as week
  from clubs c left join club_members m on m.club_id = c.id left join users u on u.id = m.user_id left join (${WEEK}) w on w.user_id = m.user_id`
export const FRIEND_LIMIT = 200

export const hash = (token: string) => createHash('sha256').update(token).digest('hex')
export const OFFLINE_DAILY_LIMIT = 200
const SEASON_RANKS = 100

export async function openStore(url: string | undefined, dir: string, bank: BankOptions = {}, clock: () => number = Date.now, o: { webDir?: string; /** Mengisi database yang baru dibuat, sebelum hal lain membacanya. */ fill?: (db: Db) => Promise<void> } = {}) {
  const db = await connect(url, dir)
  for (const s of SCHEMA) await db.query(s)
  await o.fill?.(db)

  const create = async (name: string, sub: string | null) => {
    const p = newProfile(randomUUID(), name, !sub, clock())
    await db.query('insert into users (id, google_sub, profile) values ($1, $2, $3)', [p.id, sub, JSON.stringify(p)])
    return p
  }
  const session = async (userId: string) => {
    const token = randomBytes(32).toString('base64url')
    await db.query('insert into sessions (token_hash, user_id) values ($1, $2)', [hash(token), userId])
    return token
  }
  /**
   * Mengganti musim Ranked: mencatat peringkat akhir, lalu mengatur ulang CP semua pemain sekaligus dalam satu transaksi.
   * Dipanggil sebelum membaca atau mengubah CP. Sepanjang musimnya masih sama, tidak menyentuh database.
   */
  let current = 0, turning: Promise<void> | null = null
  const turn = async () => {
    const now = clock(), { no } = seasonAt(now)
    if (current >= no) return
    await (turning ??= db.tx(async (q) => {
      // Dua server yang berjalan bersamaan saat rilis tidak boleh mengganti musim dua kali.
      await q('select pg_advisory_xact_lock(7109)')
      const rows = (await q(`select id, cp, xp, profile->'season' as season, profile->'musim' as musim from users where coalesce((profile->'season'->>'no')::int, 1) < $1 order by id for update`, [no]))
        .map((r) => ({ id: r.id as string, cp: r.cp as number, xp: r.xp as number, season: (r.season ?? undefined) as Standing | undefined, musim: (r.musim ?? undefined) as PastSeason[] | undefined }))
      const ranked = rows.filter((r) => r.cp > 0 && standing(r).games >= SEASON_GAMES).sort((a, b) => b.cp - a.cp || b.xp - a.xp || (a.id < b.id ? -1 : 1))
      const places = new Map<string, number>(), count = new Map<number, number>()
      for (const r of ranked) {
        const s = standing(r).no, place = (count.get(s) ?? 0) + 1
        count.set(s, place); places.set(r.id, place)
        if (place <= SEASON_RANKS) await q('insert into season_ranks (season, place, user_id, cp) values ($1, $2, $3, $4) on conflict do nothing', [s, place, r.id, r.cp])
      }
      for (let i = 0; i < rows.length; i += 500) {
        const part = rows.slice(i, i + 500).map((r) => ({ id: r.id, patch: rollSeason(r, now, places.get(r.id)) }))
        await q(`update users u set profile = u.profile || (x->'patch'), cp = (x->'patch'->>'cp')::int from jsonb_array_elements($1::jsonb) x where u.id = x->>'id'`, [JSON.stringify(part)])
      }
      if (rows.length) console.log(`Musim ${no} dimulai: CP ${rows.length} pemain diatur ulang.`)
    }).then(() => { current = no }).finally(() => { turning = null }))
  }
  await turn()

  const edit = (id: string, fn: (p: Profile) => Profile) => db.tx(async (q) => {
    const [row] = await q('select profile from users where id = $1 for update', [id])
    if (!row) throw new Error('Pemain tidak ditemukan')
    const p = fn(row.profile)
    await q('update users set profile = $2, cp = $3, xp = $4 where id = $1', [id, JSON.stringify(p), p.cp, p.xp])
    return p
  })

  /** Mencatat satu pertandingan di dalam transaksi yang sedang berjalan. null bila pemainnya tidak ada. */
  const settle = async (q: Query, userId: string, g: GameRecord, offline = false): Promise<Settled | null> => {
    const [row] = await q('select profile from users where id = $1 for update', [userId])
    if (!row) return null
    if (offline) {
      const [{ n }] = await q(`select count(*)::int as n from games where user_id = $1 and offline and created_at > now() - interval '1 day'`, [userId])
      if (n >= OFFLINE_DAILY_LIMIT) return { profile: row.profile, gain: null }
    }
    const fresh = await q('insert into games (id, user_id, record, offline) values ($1, $2, $3, $4) on conflict do nothing returning id', [g.id, userId, JSON.stringify(g), offline])
    if (!fresh.length) return { profile: row.profile, gain: null }
    const { profile, gain } = applyGame(row.profile, g)
    await q('update users set profile = $2, cp = $3, xp = $4 where id = $1', [userId, JSON.stringify(profile), profile.cp, profile.xp])
    return { profile, gain }
  }
  const matches = createMatches(db, settle)
  const cards = async (ids: string[]): Promise<Card[]> => (ids.length ? (await db.query(`select ${CARD} from users u where u.id = any($1)`, [ids])).map(card) : [])

  return {
    turn,
    /** Pertandingan yang sedang berjalan. Hasilnya dicatat setelah musim dipastikan terbaru. */
    matches: { ...matches, finish: (...a: Parameters<typeof matches.finish>) => turn().then(() => matches.finish(...a)) },
    async byToken(token: string): Promise<Profile | null> {
      await turn()
      const [r] = await db.query('select u.profile from sessions s join users u on u.id = s.user_id where s.token_hash = $1', [hash(token)])
      return r?.profile ?? null
    },
    async guest(name: string) { const profile = await create(name, null); return { profile, token: await session(profile.id) } },
    /** Masuk dengan Google. Akun tamu yang sedang dipakai dinaikkan menjadi akun Google bila belum ada akun lain. */
    async google(sub: string, name: string, current: Profile | null) {
      await turn()
      const [known] = await db.query('select profile from users where google_sub = $1', [sub])
      let profile: Profile
      if (known) profile = known.profile
      else if (current?.guest) {
        const claimed = await db.query('update users set google_sub = $2 where id = $1 and google_sub is null returning id', [current.id, sub])
        profile = claimed.length ? await edit(current.id, (p) => ({ ...p, guest: false })) : await create(name, sub)
      } else profile = await create(name, sub)
      return { profile, token: await session(profile.id) }
    },
    /** Masuk dengan email yang sudah terbukti. Akun yang sedang dipakai diikat ke email itu bila emailnya belum punya akun. */
    async email(email: string, current: Profile | null) {
      await turn()
      const own = async () => (await db.query('select profile from users where email = $1', [email]))[0]?.profile as Profile | undefined
      const known = await own()
      if (known) return { profile: known, token: await session(known.id), fresh: false }
      try {
        if (current && !current.email) {
          const claimed = await db.query('update users set email = $2 where id = $1 and email is null returning id', [current.id, email])
          if (claimed.length) { const profile = await edit(current.id, (p) => ({ ...p, guest: false, email })); return { profile, token: await session(profile.id), fresh: false } }
        }
        const p = { ...newProfile(randomUUID(), 'Pecatur', false, clock()), email }
        await db.query('insert into users (id, email, profile) values ($1, $2, $3)', [p.id, email, JSON.stringify(p)])
        return { profile: p, token: await session(p.id), fresh: true }
      } catch (e) {
        // Dua perangkat mendaftar dengan email yang sama pada saat bersamaan: pakai akun yang lebih dulu jadi.
        const first = await own()
        if (!first) throw e
        return { profile: first, token: await session(first.id), fresh: false }
      }
    },
    bank: createBank(db, bank),
    desk: createDesk(db),
    fair: createFair(db),
    /** Perintah langsung ke database; hanya dipakai pengujian. */
    sql: db.query,
    devices: createDevices(db),
    chats: createChats(db, cards),
    adminIds: async (emails: string[]): Promise<string[]> => (await db.query('select id from users where lower(email) = any($1)', [emails])).map((r) => r.id),
    errors: createErrors(db, o.webDir),
    backups: createBackups(db),
    logout: (token: string) => db.query('delete from sessions where token_hash = $1', [hash(token)]),
    edit,
    /** Hapus akun selamanya, dan pembersihan catatan yang masa simpannya habis. */
    erase: (id: string) => eraseUser(db, id),
    sweep: () => sweepErased(db),
    get: async (id: string): Promise<Profile | null> => { await turn(); return (await db.query('select profile from users where id = $1', [id]))[0]?.profile ?? null },
    /** Mencatat satu pertandingan. Aman dipanggil ulang: id yang sama tidak dihitung dua kali. */
    settle: (userId: string, g: GameRecord, offline: boolean): Promise<Settled> => turn().then(() => db.tx(async (q) => {
      const out = await settle(q, userId, g, offline)
      if (!out) throw new Error('Pemain tidak ditemukan')
      return out
    })),
    async leaderboard(me: string | null): Promise<Ranks> {
      await turn()
      const top = await db.query(`select ${CARD} from users u where cp > 0 order by cp desc, xp desc, id limit 50`)
      let rank: number | null = null
      if (me) {
        const [r] = await db.query(`select (select count(*)::int from users o where (o.cp, o.xp) > (u.cp, u.xp)) + 1 as rank, u.cp from users u where id = $1`, [me])
        if (r && r.cp > 0) rank = r.rank
      }
      return { top: top.map((r) => ({ ...card(r), points: r.cp, me: r.id === me })), rank }
    },
    /** Sepuluh besar musim terakhir yang sudah selesai. */
    async champions(): Promise<Champions> {
      await turn()
      const rows = await db.query(`select ${CARD}, r.season, r.place, r.cp as final from season_ranks r join users u on u.id = r.user_id where r.season = (select max(season) from season_ranks) and r.place <= 10 order by r.place`)
      return { no: rows[0]?.season ?? 0, top: rows.map((r) => ({ ...card(r), place: r.place, final: r.final })) }
    },
    async weekly(me: string | null): Promise<Ranks> {
      const rows = await db.query(`select ${CARD}, w.points, rank() over (order by w.points desc)::int as place from (${WEEK}) w join users u on u.id = w.user_id where w.points > 0 order by w.points desc, u.cp desc, u.id`)
      return { top: rows.slice(0, 50).map((r) => ({ ...card(r), points: r.points, me: r.id === me })), rank: rows.find((r) => r.id === me)?.place ?? null }
    },

    /* ---------- Teman ---------- */
    /** Kode teman dibuat saat pertama kali diminta. */
    async code(id: string): Promise<string> {
      for (;;) {
        const [r] = await db.query('select code from users where id = $1', [id])
        if (r?.code) return r.code
        const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
        await db.query('update users set code = $2 where id = $1 and code is null', [id, code]).catch(() => {})
      }
    },
    byCode: async (code: string): Promise<string | null> => (await db.query('select id from users where code = $1', [code]))[0]?.id ?? null,
    async friends(id: string) {
      const rows = await db.query(`select ${CARD}, f.accepted, f.a = $1 as mine from friends f join users u on u.id = case when f.a = $1 then f.b else f.a end where f.a = $1 or f.b = $1 order by u.cp desc, name`, [id])
      const of = (ok: (r: Row) => boolean) => rows.filter(ok).map(card)
      return { friends: of((r) => r.accepted), incoming: of((r) => !r.accepted && !r.mine), outgoing: of((r) => !r.accepted && r.mine) }
    },
    async relation(me: string, id: string): Promise<Relation> {
      if (me === id) return 'self'
      const [r] = await db.query('select a, accepted from friends where (a = $1 and b = $2) or (a = $2 and b = $1)', [me, id])
      return !r ? 'none' : r.accepted ? 'friend' : r.a === me ? 'sent' : 'incoming'
    },
    /** Mengirim permintaan; bila orangnya sudah lebih dulu meminta, langsung menjadi teman. */
    addFriend: (me: string, id: string): Promise<'sent' | 'friend' | 'full' | 'blocked'> => db.tx(async (q) => {
      // Mengunci kedua baris dengan urutan tetap supaya dua permintaan bersamaan tidak saling mendahului.
      await q('select id from users where id in ($1, $2) order by id for update', [me, id])
      const [r] = await q('select a, accepted from friends where (a = $1 and b = $2) or (a = $2 and b = $1)', [me, id])
      if (r?.accepted) return 'friend'
      if ((await q('select 1 from blocks where (user_id = $1 and target = $2) or (user_id = $2 and target = $1)', [me, id])).length) return 'blocked'
      if (r?.a === me) return 'sent'
      if (r) { await q('update friends set accepted = true where a = $1 and b = $2', [id, me]); return 'friend' }
      const [{ n }] = await q('select count(*)::int as n from friends where a = $1 or (b = $1 and accepted)', [me])
      if (n >= FRIEND_LIMIT) return 'full'
      await q('insert into friends (a, b) values ($1, $2)', [me, id])
      return 'sent'
    }),
    dropFriend: (me: string, id: string) => db.query('delete from friends where (a = $1 and b = $2) or (a = $2 and b = $1)', [me, id]),
    /** Boleh saling menantang dan berkirim pesan: berteman atau satu klub, dan tidak ada yang memblokir. */
    async mayChallenge(me: string, id: string): Promise<boolean> {
      const [r] = await db.query(`select not exists (select 1 from blocks where (user_id = $1 and target = $2) or (user_id = $2 and target = $1)) and (exists (select 1 from friends where accepted and ((a = $1 and b = $2) or (a = $2 and b = $1)))
        or exists (select 1 from club_members x join club_members y on x.club_id = y.club_id where x.user_id = $1 and y.user_id = $2)) as ok`, [me, id])
      return !!r?.ok
    },

    /* ---------- Klub ---------- */
    /* Room undangan disimpan di database, jadi kodenya tetap berlaku saat pembuatnya terputus atau server memulai ulang. Umurnya 24 jam. */
    openRoom: (host: string, minutes: number): Promise<string> => db.tx(async (q) => {
      await q(`delete from rooms where host = $1 or created_at < now() - interval '24 hours'`, [host])
      for (;;) {
        const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
        if ((await q('insert into rooms (code, host, minutes) values ($1, $2, $3) on conflict (code) do nothing returning code', [code, host, minutes])).length) return code
      }
    }),
    room: async (by: 'code' | 'host', key: string): Promise<{ code: string; host: string; name: string; minutes: number } | null> =>
      (await db.query(`select r.code, r.host, r.minutes, u.profile->>'name' as name from rooms r join users u on u.id = r.host where r.${by === 'code' ? 'code' : 'host'} = $1 and r.created_at > now() - interval '24 hours'`, [key]))[0] as any ?? null,
    /** Mengembalikan true hanya untuk yang pertama menutup, jadi satu kode tidak bisa dipakai dua orang. */
    closeRoom: async (code: string): Promise<boolean> => (await db.query('delete from rooms where code = $1 returning code', [code])).length > 0,

    async clubs(search: string): Promise<ClubRow[]> {
      const rows = await db.query(`${CLUB} where $1 = '' or strpos(c.name_key, lower($1)) > 0 group by c.id order by cp desc, members desc, c.created_at limit 30`, [search])
      return rows as ClubRow[]
    },
    clubOf: async (id: string): Promise<{ id: string; name: string; crest: string } | null> => (await db.query('select c.id, c.name, c.crest from club_members m join clubs c on c.id = m.club_id where m.user_id = $1', [id]))[0] as any ?? null,
    async club(id: string) {
      const [c] = await db.query(`${CLUB} where c.id = $1 group by c.id`, [id])
      if (!c) return null
      const roster = await db.query(`select ${CARD}, coalesce(w.points, 0)::int as week from club_members m join users u on u.id = m.user_id left join (${WEEK}) w on w.user_id = u.id where m.club_id = $1 order by u.cp desc, u.xp desc`, [id])
      return { ...(c as ClubRow & { owner: string }), roster: roster.map((r) => ({ ...card(r), week: r.week as number })) }
    },
    createClub: (me: string, c: { name: string; blurb: string; crest: string }): Promise<string | null> => db.tx(async (q) => {
      const id = randomUUID()
      const [ok] = await q('insert into clubs (id, name, name_key, blurb, crest, owner) select $1, $2, lower($2), $3, $4, $5 where not exists (select 1 from club_members where user_id = $5) on conflict do nothing returning id', [id, c.name, c.blurb, c.crest, me])
      if (!ok) return null
      await q('insert into club_members (user_id, club_id) values ($1, $2)', [me, id])
      return id
    }),
    joinClub: (me: string, id: string): Promise<'ok' | 'full' | 'gone' | 'member'> => db.tx(async (q) => {
      const [c] = await q('select id from clubs where id = $1 for update', [id])
      if (!c) return 'gone'
      const [{ n }] = await q('select count(*)::int as n from club_members where club_id = $1', [id])
      if (n >= CLUB_LIMIT) return 'full'
      const [r] = await q('insert into club_members (user_id, club_id) values ($1, $2) on conflict do nothing returning user_id', [me, id])
      return r ? 'ok' : 'member'
    }),
    /** Keluar dari klub. Ketua yang keluar digantikan anggota terlama; klub kosong dihapus. */
    leaveClub: (me: string) => db.tx(async (q) => {
      const [m] = await q('delete from club_members where user_id = $1 returning club_id', [me])
      if (!m) return
      await q('select id from clubs where id = $1 for update', [m.club_id])
      const [next] = await q('select user_id from club_members where club_id = $1 order by joined_at, user_id limit 1', [m.club_id])
      if (!next) await q('delete from clubs where id = $1', [m.club_id])
      else await q('update clubs set owner = $2 where id = $1 and owner = $3', [m.club_id, next.user_id, me])
    }),
    /** Ketua mengeluarkan anggota. */
    kick: async (owner: string, id: string) => (await db.query('delete from club_members m using clubs c where c.id = m.club_id and c.owner = $1 and m.user_id = $2 and $1 <> $2 returning m.user_id', [owner, id])).length > 0,

    /* ---------- Turnamen ---------- */
    async createCup(owner: string, club: string | null, state: CupState): Promise<string> {
      const id = randomUUID()
      for (;;) {
        const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
        const ok = await db.query('insert into cups (id, code, owner, club_id, access, status, state) values ($1, $2, $3, $4, $5, $6, $7) on conflict (code) do nothing returning id', [id, code, owner, club, state.rules.access, state.status, JSON.stringify(state)])
        if (ok.length) return id
      }
    },
    /** Dicari dengan id atau kode undangan. */
    async cup(key: string): Promise<CupRecord | null> {
      const [r] = await db.query('select c.id, c.code, c.owner, c.club_id, c.state, c.created_at, k.name as club from cups c left join clubs k on k.id = c.club_id where c.id = $1 or c.code = upper($1)', [key])
      return r ? { id: r.id, code: r.code, owner: r.owner, club: r.club_id ? { id: r.club_id, name: r.club } : null, state: r.state, at: new Date(r.created_at).toISOString() } : null
    },
    /** Mengubah satu turnamen dengan kunci baris, jadi dua perubahan bersamaan tidak saling menimpa. */
    editCup: <T>(id: string, fn: (s: CupState, owner: string) => T): Promise<{ state: CupState; out: T } | null> => db.tx(async (q) => {
      const [r] = await q('select state, owner from cups where id = $1 for update', [id])
      if (!r) return null
      const state = r.state as CupState, out = fn(state, r.owner)
      await q('update cups set state = $2, status = $3 where id = $1', [id, JSON.stringify(state), state.status])
      return { state, out }
    }),
    async cups(me: string): Promise<CupRow[]> {
      const rows = await db.query(`select c.id, c.access, c.status, c.state->'rules' as rules, jsonb_array_length(c.state->'players') as joined, c.owner = $1 or jsonb_exists(c.state->'players', $1) as mine,
          case when c.status = 'jalan' and jsonb_exists(c.state->'players', $1) then c.state end as state,
          o.profile->>'name' as host, w.profile->>'name' as champion
        from cups c join users o on o.id = c.owner left join users w on w.id = c.state->>'champion'
        where c.status <> 'batal' and (c.status <> 'selesai' or c.created_at > now() - interval '30 days')
          and (c.owner = $1 or jsonb_exists(c.state->'players', $1) or c.access = 'umum' or (c.access = 'klub' and c.club_id = (select club_id from club_members where user_id = $1)))
        order by mine desc, case c.status when 'buka' then 0 when 'jalan' then 1 else 2 end, c.created_at desc limit 60`, [me])
      return rows.map((r) => ({ id: r.id, name: r.rules.name, format: r.rules.format, minutes: r.rules.minutes, size: r.rules.size, access: r.access, status: r.status, joined: r.joined, startAt: r.rules.startAt, host: r.host, mine: r.mine, turn: !!r.state && !!findMatch(r.state as CupState, me), champion: r.champion }))
    },
    /** Turnamen yang belum selesai, yang diikuti atau diadakan pemain ini. */
    cupsOf: async (me: string): Promise<{ id: string; hosted: boolean; open: boolean }[]> => (await db.query(`select id, owner = $1 as hosted, status = 'buka' as open from cups where status in ('buka', 'jalan') and (owner = $1 or jsonb_exists(state->'players', $1))`, [me])) as any,
    activeCups: async (): Promise<string[]> => (await db.query(`select id from cups where status in ('buka', 'jalan')`)).map((r) => r.id),
    hosting: async (me: string): Promise<number> => (await db.query(`select count(*)::int as n from cups where owner = $1 and status in ('buka', 'jalan')`, [me]))[0].n,
    cards,

    /** Dinding Pusaka: pemilik tiap tingkat teratas menurut nomor urutnya. */
    async hall(): Promise<Engraving[]> {
      const rows = await db.query(`select ${CARD}, h.grade as engraved, h.no, h.at from engravings h join users u on u.id = h.user_id where h.no <= 50 order by h.grade desc, h.no`)
      return rows.map((r) => ({ ...card(r), engraved: r.engraved, no: r.no, at: new Date(r.at).toISOString() }))
    },
    async engraving(id: string): Promise<{ grade: number; no: number } | null> { const [r] = await db.query('select grade, no from engravings where user_id = $1 order by grade desc limit 1', [id]); return r ? { grade: r.grade, no: r.no } : null },

    /** Satu pertandingan untuk diputar ulang. */
    async game(id: string, user: string): Promise<SharedGame | null> {
      const [r] = await db.query(`select g.record, u.profile->>'name' as name from games g join users u on u.id = g.user_id where g.id = $1 and g.user_id = $2`, [id, user])
      if (!r) return null
      const g = r.record as GameRecord, w = g.color === 'w'
      return { id: g.id, mode: g.mode, white: w ? r.name : g.opponent.name, black: w ? g.opponent.name : r.name, winner: g.result === 'draw' ? null : (g.result === 'win') === w ? 'w' : 'b', reason: g.reason, moves: g.moves, at: g.at, you: g.color }
    },
    close: db.close,
  }
}
export type Store = Awaited<ReturnType<typeof openStore>>
