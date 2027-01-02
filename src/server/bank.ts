import { randomInt, randomUUID } from 'node:crypto'
import {
  COIN_PACKS, collectible, countOf, eventsNow, HALL_FROM, INVITE, KEEPS, LISTING_LIMIT, MISSION_PLIES, missionDay, MISSIONS, moveItem, netOf, NO_PITY, PRICE_MAX, PRICE_MIN, spin, SPIN_COST, shopToken, TOKEN_PACKS,
  type Deal, type InviteRow, type InviteView, type ItemKey, type LedgerKind, type LedgerRow, type Listing, type MarketView, type Pity, type RouletteView, type SpinResult, type Wallet,
} from '../shared/economy'
import { gradeOf, taken } from '../shared/collection'
import { GAME_POINTS, giftKey, MISSION_POINTS, passOf, ripeSlips, slip, type PassState, type PassView, type Prize, type Track } from '../shared/pass'
import { seasonAt, seasonOf } from '../shared/season'
import { prizeOf } from '../shared/musim'
import { chapterDone, CHAPTERS } from '../shared/lessons'
import type { Profile } from '../shared/progress'
import { ADJUST_MAX, REASON_MAX, REASON_MIN } from '../shared/admin'
import { logAdmin } from './admin'
import type { Db, Query } from './db'
import { REWARD_KEYS } from './erase'
import type { PayStatus } from './midtrans'

export const BANK_SCHEMA = [
  `create table if not exists wallets (
     user_id text primary key references users(id) on delete cascade, coin int not null default 0 check (coin >= 0), token int not null default 0 check (token >= 0))`,
  // Buku kas: setiap perubahan saldo dan asalnya. Jumlah baris satu pemain selalu sama dengan saldonya.
  `create table if not exists ledger (
     id bigserial primary key, user_id text not null references users(id) on delete cascade, coin int not null, token int not null,
     kind text not null, note text not null, created_at timestamptz not null default now())`,
  `create index if not exists ledger_user on ledger (user_id, id desc)`,
  // Permintaan yang sudah dijalankan, supaya yang terkirim dua kali tidak dibayar dua kali.
  `create table if not exists deeds (
     user_id text not null references users(id) on delete cascade, ref text not null, result jsonb, created_at timestamptz not null default now(), primary key (user_id, ref))`,
  `create table if not exists claims (
     user_id text not null references users(id) on delete cascade, day int not null, mission text not null, primary key (user_id, day, mission))`,
  `create table if not exists orders (
     id text primary key, user_id text not null references users(id) on delete cascade, pack text not null, coin int not null, price int not null,
     status text not null default 'menunggu', created_at timestamptz not null default now(), paid_at timestamptz)`,
  `alter table orders add column if not exists url text`,
  // Uang asli atau percobaan, supaya pendapatan di halaman admin tidak tercampur pesanan uji.
  `alter table orders add column if not exists live boolean not null default false`,
  `create index if not exists orders_user on orders (user_id, created_at desc)`,
  `create table if not exists spins (
     id bigserial primary key, user_id text not null references users(id) on delete cascade, event text not null, item text not null, created_at timestamptz not null default now())`,
  `create index if not exists spins_user on spins (user_id, event, id desc)`,
  `create table if not exists pity (
     user_id text not null references users(id) on delete cascade, event text not null, epic int not null, legend int not null, total int not null, primary key (user_id, event))`,
  // Dinding Pusaka: nomor urut pemain yang mencapai tingkat koleksi teratas.
  `create table if not exists engravings (
     grade int not null, no int not null, user_id text not null references users(id) on delete cascade, at timestamptz not null default now(), primary key (grade, no), unique (grade, user_id))`,
  // Tiket Musim: siapa yang membuka jalur emas, dan hadiah mana yang sudah diambil. Poinnya selalu dihitung dari claims dan games.
  `create table if not exists passes (
     user_id text not null references users(id) on delete cascade, season int not null, bought_at timestamptz not null default now(), primary key (user_id, season))`,
  `create table if not exists pass_claims (
     user_id text not null references users(id) on delete cascade, season int not null, track text not null, level int not null, at timestamptz not null default now(), primary key (user_id, season, track, level))`,
  `create table if not exists listings (
     id text primary key, seller text not null references users(id) on delete cascade, item text not null, price int not null, status text not null default 'buka',
     buyer text references users(id) on delete set null, created_at timestamptz not null default now(), closed_at timestamptz)`,
  `create index if not exists listings_open on listings (status, item, price)`,
  `create index if not exists listings_seller on listings (seller, status)`,
  // Siapa mengajak siapa. Satu pemain hanya bisa diajak sekali, dan statusnya hanya berubah sekali.
  `create table if not exists invites (
     friend text primary key references users(id) on delete cascade, host text not null references users(id) on delete cascade, state text not null default 'jalan',
     host_paid boolean not null default false, created_at timestamptz not null default now(), paid_at timestamptz)`,
  `create index if not exists invites_host on invites (host, created_at desc)`,
]

/** Kemajuan satu ajakan `i`: pertandingan online yang sah. Lawan manusia harus tercatat di server, dan bukan pengundang atau undangan lainnya. */
const INVITE_PLAY = `select count(*)::int as games, count(distinct (g.created_at at time zone 'Asia/Jakarta')::date)::int as days from games g
  where g.user_id = i.friend and not g.offline and g.created_at >= i.created_at and jsonb_array_length(g.record->'moves') >= ${INVITE.plies}
    and (g.record->>'versus' = 'bot' or exists (select 1 from games o where o.id = g.id and o.user_id <> g.user_id and not o.offline and o.user_id <> i.host
      and not exists (select 1 from invites s where s.host = i.host and s.friend = o.user_id)))`
/** Kotak surat yang sama walau ditulis berbeda: bagian setelah tanda tambah, dan titik di Gmail, tidak membuat alamat baru. */
export const MAILBOX = (e: string) => `(case when ${e} ~ '@(gmail|googlemail)\\.com$' then replace(split_part(split_part(${e}, '@', 1), '+', 1), '.', '') || '@gmail.com' else split_part(split_part(${e}, '@', 1), '+', 1) || '@' || split_part(${e}, '@', 2) end)`

export class BankError extends Error {}

export interface BankOptions {
  /** Penguji: boleh top up selama pembayaran asli belum dibuka. */
  trial?: (p: Profile) => boolean
  /** `sandbox`: halaman bayar percobaan, khusus penguji. `live`: uang asli, untuk semua pemain. Kosong: penguji top up tanpa membayar. */
  pay?: 'sandbox' | 'live'
}
export interface Order { id: string; /** null bila pemainnya sudah menghapus akun. */ user: string | null; coin: number; price: number; status: PayStatus; url: string | null }

/** Semua uang dan barang. Setiap transaksi mengunci baris pemain lebih dulu, lalu mengubah saldo, barang, dan buku kas sekaligus. */
export function createBank(db: Db, opts: BankOptions = {}) {
  const trial = opts.trial ?? (() => false)
  const orderOf = (r: Record<string, any>): Order => ({ id: r.id, user: r.user_id, coin: r.coin, price: r.price, status: r.status, url: r.url })

  const lock = async (q: Query, ...ids: string[]) => {
    const rows = await q('select id, profile from users where id = any($1) order by id for update', [ids])
    const of = new Map(rows.map((r) => [r.id as string, r.profile as Profile]))
    for (const id of ids) if (!of.has(id)) throw new BankError('Pemain tidak ditemukan')
    return of
  }
  /** Mengubah saldo; gagal bila kurang. */
  const pay = async (q: Query, id: string, d: { coin?: number; token?: number }, kind: LedgerKind, note: string) => {
    const coin = d.coin ?? 0, token = d.token ?? 0
    await q('insert into wallets (user_id) values ($1) on conflict do nothing', [id])
    const [ok] = await q('update wallets set coin = coin + $2, token = token + $3 where user_id = $1 and coin + $2 >= 0 and token + $3 >= 0 returning coin', [id, coin, token])
    if (!ok) throw new BankError(coin < 0 ? 'Coin One kamu belum cukup' : 'Token One kamu belum cukup')
    await q('insert into ledger (user_id, coin, token, kind, note) values ($1, $2, $3, $4, $5)', [id, coin, token, kind, note])
  }
  const give = async (q: Query, p: Profile, key: string, by: number) => {
    const out = moveItem(p, key, by)
    await q('update users set profile = $2 where id = $1', [p.id, JSON.stringify(out)])
    return out
  }

  /** Keadaan Tiket Musim seorang pemain pada satu musim. Hari dihitung seperti misi harian. */
  async function passState(q: Query, id: string, season: number): Promise<PassState> {
    const { start, end } = seasonOf(season), DAY = 86400e3
    const claims = await q('select mission, count(*)::int as n from claims where user_id = $1 and day >= $2 and day < $3 group by mission', [id, Math.ceil(start / DAY), Math.ceil(end / DAY)])
    const [g] = await q(`select coalesce(sum(least($4::int, poin)), 0)::int as poin from (
      select sum(case when offline then $5::int else $6::int + case when record->>'result' = 'win' then $7::int else 0 end end) as poin from games
      where user_id = $1 and created_at >= $2 and created_at < $3 and (jsonb_array_length(record->'moves') >= $8 or record->>'reason' = 'checkmate')
      group by floor(extract(epoch from created_at) / 86400)) h`, [id, new Date(start).toISOString(), new Date(end).toISOString(), GAME_POINTS.cap, GAME_POINTS.bot, GAME_POINTS.online, GAME_POINTS.win, MISSION_PLIES])
    const gold = await q('select 1 as ok from passes where user_id = $1 and season = $2', [id, season])
    const got = await q('select track, level from pass_claims where user_id = $1 and season = $2 order by level, track', [id, season])
    return { season, points: g.poin + claims.reduce((n, c) => n + c.n * (MISSION_POINTS[c.mission] ?? 0), 0), gold: gold.length > 0, taken: got.map((r) => slip(r.track as Track, r.level)) }
  }
  async function passView(q: Query, id: string): Promise<PassView> {
    const no = seasonAt().no, last = passOf(no - 1) ? await passState(q, id, no - 1) : null
    return { ...(await passState(q, id, no)), late: last && ripeSlips(last).length ? last : null }
  }

  async function wallet(q: Query, p: Profile): Promise<Wallet> {
    const day = missionDay(), from = new Date(day * 86400e3).toISOString()
    const [[w], [g], claims] = [
      await q('select coin, token from wallets where user_id = $1', [p.id]),
      await q(`select count(*)::int as main, count(*) filter (where record->>'mode' = 'ranked')::int as ranked, count(*) filter (where record->>'result' = 'win')::int as menang
        from games where user_id = $1 and not offline and created_at >= $2 and (jsonb_array_length(record->'moves') >= $3 or record->>'reason' = 'checkmate')`, [p.id, from, MISSION_PLIES]),
      await q('select mission from claims where user_id = $1 and day = $2', [p.id, day]),
    ]
    const done: Record<string, number> = { hadir: 1, teka: (p.puzzle?.last ?? 0) >= day ? 1 : 0, main: g.main, ranked: g.ranked, menang: g.menang }
    done.lengkap = MISSIONS.filter((m) => m.id !== 'lengkap' && done[m.id] >= m.need).length
    return { coin: w?.coin ?? 0, token: w?.token ?? 0, day, pass: await passView(q, p.id), topup: opts.pay === 'live' || trial(p), sandbox: opts.pay === 'sandbox', missions: MISSIONS.map((m) => ({ id: m.id, n: Math.min(m.need, done[m.id]), taken: claims.some((c) => c.mission === m.id) })) }
  }
  const deal = async (q: Query, profile: Profile): Promise<Deal> => ({ wallet: await wallet(q, profile), profile })

  /**
   * Menjalankan satu transaksi pemain. `ref` dibuat aplikasi sekali untuk tiap tekanan tombol: bila jawabannya hilang di jalan dan
   * permintaannya dikirim lagi, hasil yang lama yang dikembalikan.
   */
  const once = <T extends object>(id: string, ref: string, run: (q: Query, p: Profile) => Promise<{ profile: Profile; out: T }>, before?: (q: Query) => Promise<string[]>): Promise<Deal & T> => db.tx(async (q) => {
    const also = before ? await before(q) : []
    const p = (await lock(q, id, ...also)).get(id)!
    const [old] = await q('select result from deeds where user_id = $1 and ref = $2', [id, ref])
    if (old) return { ...(await deal(q, p)), ...(old.result as T) }
    const { profile, out } = await run(q, p)
    await q('insert into deeds (user_id, ref, result) values ($1, $2, $3)', [id, ref, JSON.stringify(out)])
    return { ...(await deal(q, profile)), ...out }
  })

  const LIST = `select l.id, l.item, l.price, l.seller, l.created_at, u.profile->>'name' as name from listings l join users u on u.id = l.seller where l.status = 'buka'`
  const listing = (r: Record<string, any>, me: string): Listing => ({ id: r.id, item: r.item, price: r.price, seller: r.name, sellerId: r.seller, mine: r.seller === me, at: new Date(r.created_at).toISOString() })

  return {
    wallet: (p: Profile) => wallet(db.query, p),
    async ledger(id: string): Promise<LedgerRow[]> {
      return (await db.query('select coin, token, kind, note, created_at from ledger where user_id = $1 order by id desc limit 50', [id])).map((r) => ({ coin: r.coin, token: r.token, kind: r.kind, note: r.note, at: new Date(r.created_at).toISOString() }))
    },

    claim: (id: string, mission: string): Promise<Deal> => db.tx(async (q) => {
      const p = (await lock(q, id)).get(id)!, w = await wallet(q, p), m = MISSIONS.find((x) => x.id === mission), at = w.missions.find((x) => x.id === mission)
      if (!m || !at) throw new BankError('Misi ini sudah berganti')
      if (at.n < m.need) throw new BankError('Misi ini belum selesai')
      if ((await q('insert into claims (user_id, day, mission) values ($1, $2, $3) on conflict do nothing returning day', [id, w.day, m.id])).length) await pay(q, id, { token: m.token }, 'misi', m.id)
      return deal(q, p)
    }),

    /** Mengambil hadiah satu tingkat koleksi. Setelah diambil, hadiahnya tetap milik pemain walau poinnya turun. */
    gift: (id: string, grade: number): Promise<Deal> => db.tx(async (q) => {
      const p = (await lock(q, id)).get(id)!
      if (!KEEPS[grade - 1]) throw new BankError('Tingkat koleksi ini tidak ada')
      if (taken(p, grade)) return deal(q, p)
      if (gradeOf(p) < grade) throw new BankError('Poin koleksimu belum cukup')
      const out: Profile = { ...p, kolektor: [...(p.kolektor ?? []), grade] }
      await q('update users set profile = $2 where id = $1', [id, JSON.stringify(out)])
      if (grade >= HALL_FROM) {
        // Satu antrean untuk semua pemain, supaya tidak ada dua orang dengan nomor yang sama.
        await q('select pg_advisory_xact_lock(7108)')
        await q('insert into engravings (grade, no, user_id) select $1::int, coalesce(max(no), 0) + 1, $2 from engravings where grade = $1::int', [grade, id])
      }
      return deal(q, out)
    }),

    /* ---------- Ajak teman ---------- */
    /** Mencatat bahwa `friend` diajak `host`. Hanya untuk akun baru, dan pengundangnya harus sudah menyimpan akun. Mengembalikan apakah ajakannya berlaku. */
    invite: (friend: string, host: string): Promise<boolean> => db.tx(async (q) => {
      if (friend === host) return false
      const who = await lock(q, friend, host)
      const [old] = await q('select host from invites where friend = $1', [friend])
      if (old) return old.host === host
      if (who.get(host)!.guest) return false
      // Pengundang harus lebih dulu mendaftar, jadi dua akun tidak bisa saling mengajak.
      return (await q(`insert into invites (friend, host) select f.id, h.id from users f, users h
        where f.id = $1 and h.id = $2 and f.created_at > now() - make_interval(days => $3::int) and h.created_at < f.created_at returning friend`, [friend, host, INVITE.fresh])).length > 0
    }),
    /** Membayar ajakan yang diterima pemain ini bila syaratnya sudah lengkap. Aman dipanggil kapan saja; hadiahnya hanya keluar sekali. */
    async settleInvite(friend: string): Promise<{ host: string; name: string; hostPaid: boolean } | null> {
      const [open] = await db.query(`select host from invites where friend = $1 and state = 'jalan'`, [friend])
      if (!open) return null
      return db.tx(async (q) => {
        const host = open.host as string, who = await lock(q, friend, host), me = who.get(friend)!
        const [i] = await q(`select p.games, p.days from invites i, lateral (${INVITE_PLAY}) p where i.friend = $1 and i.state = 'jalan' and i.created_at > now() - make_interval(days => $2::int)`, [friend, INVITE.within])
        if (!i || me.guest) return null
        const [twin] = await q(`select 1 from users a join users b on b.id <> a.id and ${MAILBOX('b.email')} = ${MAILBOX('a.email')} where a.id = $1 limit 1`, [friend])
        const [again] = await q(`select 1 from users u, lateral (values ${REWARD_KEYS('u')}) k(key) join rewarded r on r.key = k.key where u.id = $1 limit 1`, [friend])
        if (twin || again) { await q(`update invites set state = 'batal' where friend = $1`, [friend]); return null }
        if (i.games < INVITE.games || i.days < INVITE.days) return null
        const [{ n }] = await q(`select count(*)::int as n from invites where host = $1 and host_paid and paid_at > now() - interval '30 days'`, [host]), hostPaid = n < INVITE.monthly
        await q(`update invites set state = 'lunas', host_paid = $2, paid_at = now() where friend = $1`, [friend, hostPaid])
        await pay(q, friend, { token: INVITE.token }, 'ajak', who.get(host)!.name)
        if (hostPaid) await pay(q, host, { token: INVITE.token }, 'ajak', me.name)
        return { host, name: me.name, hostPaid }
      })
    },
    async invites(id: string): Promise<InviteView> {
      const rows = (side: 'host' | 'friend') => db.query(`select u.id, u.profile->>'name' as name, i.state, i.host_paid, i.created_at < now() - make_interval(days => $2::int) as late, (f.profile->>'guest')::boolean as guest, p.games, p.days
        from invites i join users f on f.id = i.friend join users u on u.id = i.${side === 'host' ? 'friend' : 'host'}, lateral (${INVITE_PLAY}) p where i.${side} = $1 order by i.created_at desc limit 30`, [id, INVITE.within])
      const row = (r: Record<string, any>): InviteRow => {
        const games = Math.min(r.games, INVITE.games), days = Math.min(r.days, INVITE.days), full = games === INVITE.games && days === INVITE.days
        return { id: r.id, name: r.name, games, days, state: r.state !== 'jalan' ? r.state : r.late ? 'lewat' : full && r.guest ? 'simpan' : 'jalan', paid: r.host_paid }
      }
      const [list, mine, [{ n }]] = await Promise.all([rows('host'), rows('friend'), db.query(`select count(*)::int as n from invites where host = $1 and host_paid and paid_at > now() - interval '30 days'`, [id])])
      return { list: list.map(row), left: Math.max(0, INVITE.monthly - n), mine: mine[0] ? row(mine[0]) : null }
    },

    /* ---------- Tiket Musim ---------- */
    /** Membuka jalur emas musim ini. Hadiah dari tingkat yang sudah dicapai langsung bisa diambil. */
    buyPass: (id: string, season: number, ref: string) => once(id, ref, async (q, profile) => {
      const pass = passOf(season)
      if (!pass || seasonAt().no !== season) throw new BankError('Tiket untuk musim ini tidak tersedia')
      if (!(await q('insert into passes (user_id, season) values ($1, $2) on conflict do nothing returning season', [id, season])).length) throw new BankError('Jalur emas musim ini sudah terbuka')
      await pay(q, id, { coin: -pass.price }, 'tiket', String(season))
      return { profile, out: {} }
    }),
    /** Mengambil semua hadiah yang sudah terbuka, atau satu hadiah bila `only` diisi. Berlaku untuk musim ini dan musim lalu. */
    claimPass: (id: string, season: number, only: { track: string; level: number } | null, ref: string) => once<{ got: Prize[] }>(id, ref, async (q, p) => {
      const now = seasonAt().no
      if (!passOf(season) || (season !== now && season !== now - 1)) throw new BankError('Tiket untuk musim ini tidak tersedia')
      const ripe = ripeSlips(await passState(q, id, season)).filter((r) => !only || (r.track === only.track && r.level === only.level))
      if (!ripe.length) throw new BankError('Hadiah ini belum terbuka atau sudah diambil')
      for (const r of ripe) await q('insert into pass_claims (user_id, season, track, level) values ($1, $2, $3, $4)', [id, season, r.track, r.level])
      const token = ripe.reduce((n, r) => n + (r.prize.token ?? 0), 0), keys = ripe.flatMap((r) => (r.prize.gifts ?? []).map(giftKey))
      if (token) await pay(q, id, { token }, 'tiket', String(season))
      const profile: Profile = keys.length ? { ...p, tiket: [...new Set([...(p.tiket ?? []), ...keys])] } : p
      if (keys.length) await q('update users set profile = $2 where id = $1', [id, JSON.stringify(profile)])
      return { profile, out: { got: ripe.map((r) => r.prize) } }
    }),

    /** Menutup layar akhir satu musim dan mengambil hadiahnya. Aman dipanggil ulang. */
    season: (id: string, no: number): Promise<Deal> => db.tx(async (q) => {
      const p = (await lock(q, id)).get(id)!, s = p.musim?.find((x) => x.no === no)
      if (!s) throw new BankError('Hadiah musim ini tidak ada')
      if (s.taken) return deal(q, p)
      const out: Profile = { ...p, musim: p.musim!.map((x) => (x === s ? { ...x, taken: true } : x)) }, prize = prizeOf(s)
      await q('update users set profile = $2 where id = $1', [id, JSON.stringify(out)])
      if (prize) await pay(q, id, { token: prize.token }, 'musim', String(no))
      return deal(q, out)
    }),

    /** Hadiah Token One satu bab kelas catur, sekali untuk tiap akun. */
    chapter: (id: string, chapter: string): Promise<Deal> => db.tx(async (q) => {
      const p = (await lock(q, id)).get(id)!, c = CHAPTERS.find((x) => x.id === chapter)
      if (!c) throw new BankError('Bab ini tidak ada')
      if (p.kelas?.gifts.includes(c.id)) return deal(q, p)
      if (!chapterDone(p, c)) throw new BankError('Selesaikan semua pelajaran di bab ini dulu')
      const out: Profile = { ...p, kelas: { done: p.kelas!.done, gifts: [...p.kelas!.gifts, c.id] } }
      await q('update users set profile = $2 where id = $1', [id, JSON.stringify(out)])
      await pay(q, id, { token: c.token }, 'kelas', c.id)
      return deal(q, out)
    }),

    /* ---------- Admin ---------- */
    /** Admin menambah atau mengurangi saldo seorang pemain. Alasannya wajib dan tersimpan di admin_log; di buku kas pemain hanya ada nomor catatannya. */
    adjust: (admin: string, id: string, d: { coin: number; token: number }, why: string, ref: string): Promise<void> => db.tx(async (q) => {
      const reason = why.trim().replace(/\s+/g, ' ')
      if (![d.coin, d.token].every(Number.isInteger) || (!d.coin && !d.token)) throw new BankError('Jumlahnya harus bilangan bulat dan tidak nol')
      if (Math.abs(d.coin) > ADJUST_MAX.coin || Math.abs(d.token) > ADJUST_MAX.token) throw new BankError('Jumlahnya melewati batas sekali ubah')
      if (reason.length < REASON_MIN || reason.length > REASON_MAX) throw new BankError('Alasannya harus 5 sampai 200 karakter')
      await lock(q, id, admin)
      const no = await logAdmin(q, { admin, user: id, action: 'saldo', ...d, reason, ref })
      if (!no) return
      const [w] = await q('select coin, token from wallets where user_id = $1', [id])
      if ((w?.coin ?? 0) + d.coin < 0 || (w?.token ?? 0) + d.token < 0) throw new BankError('Saldo pemain tidak cukup untuk dikurangi sebanyak itu')
      await pay(q, id, d, 'admin', no)
    }),

    /* ---------- Shop ---------- */
    /** Mencatat pesanan top up. Coin baru masuk lewat settleOrder, setelah pembayarannya terbukti. */
    async order(id: string, pack: string): Promise<Order> {
      const c = COIN_PACKS.find((x) => x.id === pack)
      if (!c) throw new BankError('Paket ini tidak tersedia')
      const order = randomUUID()
      const [r] = await db.query('insert into orders (id, user_id, pack, coin, price, live) values ($1, $2, $3, $4, $5, $6) returning *', [order, id, c.id, c.coin + c.bonus, c.price, opts.pay === 'live'])
      return orderOf(r)
    },
    orderUrl: async (order: string, url: string) => { await db.query('update orders set url = $2 where id = $1', [order, url]) },
    async findOrder(order: string): Promise<Order | null> { const [r] = await db.query('select * from orders where id = $1', [order]); return r ? orderOf(r) : null },
    /** Pesanan yang halaman bayarnya masih berlaku; lewat dari itu hanya notifikasi Midtrans yang bisa mengubahnya. */
    async openOrders(id: string): Promise<Order[]> { return (await db.query(`select * from orders where user_id = $1 and status = 'menunggu' and url is not null and created_at > now() - interval '3 days' order by created_at desc limit 5`, [id])).map(orderOf) },
    dropOrder: async (order: string) => { await db.query(`update orders set status = 'batal' where id = $1 and status = 'menunggu'`, [order]) },
    /** Dipanggil oleh penyedia pembayaran. Aman dipanggil ulang untuk pesanan yang sama. */
    settleOrder: (order: string): Promise<Deal | null> => db.tx(async (q) => {
      const [o] = await q(`update orders set status = 'lunas', paid_at = now() where id = $1 and status <> 'lunas' returning user_id, coin, pack`, [order])
      if (!o) return null
      // Dibayar setelah akunnya dihapus: tercatat lunas supaya dananya bisa dikembalikan, tetapi tidak ada saldo yang diisi.
      if (!o.user_id) { console.error('Pembayaran masuk untuk akun yang sudah dihapus, pesanan', order); return null }
      const p = (await lock(q, o.user_id)).get(o.user_id)!
      await pay(q, o.user_id, { coin: o.coin }, 'topup', o.pack)
      return deal(q, p)
    }),
    buyToken: (id: string, pack: string, ref: string) => once(id, ref, async (q, profile) => {
      const t = TOKEN_PACKS.find((x) => x.id === pack)
      if (!t) throw new BankError('Paket ini tidak tersedia')
      await pay(q, id, { coin: -t.coin, token: t.token }, 'tukar', t.id)
      return { profile, out: {} }
    }),
    buyItem: (id: string, key: string, by: 'coin' | 'token', ref: string) => once(id, ref, async (q, p) => {
      const c = collectible(key)
      if (!c?.coin) throw new BankError('Item ini tidak dijual di Shop')
      await pay(q, id, by === 'token' ? { token: -shopToken(c) } : { coin: -c.coin }, 'shop', key)
      return { profile: await give(q, p, key, 1), out: {} }
    }),

    /* ---------- Magic Roulette ---------- */
    /** Keadaan satu bundel; tanpa `event` yang masih berlaku, bundel pertama. */
    async roulette(id: string, event?: string | null): Promise<RouletteView> {
      const on = eventsNow(), ev = on.find((e) => e.id === event) ?? on[0]
      if (!ev) return { event: null, pity: NO_PITY, history: [] }
      const [pity] = await db.query('select epic, legend, total from pity where user_id = $1 and event = $2', [id, ev.id])
      const rows = await db.query('select item, created_at from spins where user_id = $1 and event = $2 order by id desc limit 50', [id, ev.id])
      return { event: ev.id, pity: (pity as Pity) ?? NO_PITY, history: rows.map((r) => ({ item: r.item, at: new Date(r.created_at).toISOString() })) }
    },
    spin: (id: string, event: string, n: 1 | 10, ref: string): Promise<SpinResult> => once(id, ref, async (q, p) => {
      const ev = eventsNow().find((e) => e.id === event)
      if (!ev) throw new BankError('Event ini sudah berakhir')
      await pay(q, id, { coin: -SPIN_COST[n] }, 'roulette', n === 1 ? '1' : '10')
      const [old] = await q('select epic, legend, total from pity where user_id = $1 and event = $2', [id, ev.id])
      let pity = (old as Pity) ?? NO_PITY, profile = p
      const won: ItemKey[] = []
      for (let i = 0; i < n; i++) {
        const r = spin(ev, pity, (k) => randomInt(k), (k) => countOf(profile, k) > 0)
        pity = r.pity; won.push(r.key); profile = moveItem(profile, r.key, 1)
        await q('insert into spins (user_id, event, item) values ($1, $2, $3)', [id, ev.id, r.key])
      }
      await q('update users set profile = $2 where id = $1', [id, JSON.stringify(profile)])
      await q('insert into pity (user_id, event, epic, legend, total) values ($1, $2, $3, $4, $5) on conflict (user_id, event) do update set epic = $3, legend = $4, total = $5', [id, ev.id, pity.epic, pity.legend, pity.total])
      return { profile, out: { won, pity } }
    }),

    /* ---------- Market ---------- */
    async market(me: string, slot: string): Promise<MarketView> {
      const [list, mine, low, last] = await Promise.all([
        db.query(`${LIST} and l.seller <> $1 and ($2 = '' or l.item like $2 || '.%') order by l.price, l.created_at limit 120`, [me, slot]),
        db.query(`${LIST} and l.seller = $1 order by l.created_at desc`, [me]),
        db.query(`select item, min(price)::int as n from listings where status = 'buka' group by item`),
        db.query(`select distinct on (item) item, price as n from listings where status = 'laku' order by item, closed_at desc`),
      ])
      const prices: MarketView['prices'] = {}
      for (const r of low) prices[r.item] = { low: r.n, last: null }
      for (const r of last) prices[r.item] = { low: prices[r.item]?.low ?? null, last: r.n }
      return { list: list.map((r) => listing(r, me)), mine: mine.map((r) => listing(r, me)), prices }
    },
    /** Barang yang dijual dititipkan ke Market sampai laku atau ditarik. */
    sell: (id: string, key: string, price: number, ref: string) => once(id, ref, async (q, p) => {
      if (!collectible(key) || !countOf(p, key)) throw new BankError('Kamu tidak punya item ini')
      if (!Number.isInteger(price) || price < PRICE_MIN || price > PRICE_MAX) throw new BankError('Harga harus 10 sampai 1.000.000 Token One')
      const [{ n }] = await q(`select count(*)::int as n from listings where seller = $1 and status = 'buka'`, [id])
      if (n >= LISTING_LIMIT) throw new BankError('Kamu sudah menjual 10 item. Tarik salah satunya dulu.')
      const profile = await give(q, p, key, -1)
      await q('insert into listings (id, seller, item, price) values ($1, $2, $3, $4)', [randomUUID(), id, key, price])
      return { profile, out: {} }
    }),
    cancel: (id: string, lot: string): Promise<Deal> => db.tx(async (q) => {
      const [l] = await q(`update listings set status = 'ditarik', closed_at = now() where id = $1 and seller = $2 and status = 'buka' returning item`, [lot, id])
      if (!l) throw new BankError('Item ini sudah laku atau sudah ditarik')
      return deal(q, await give(q, (await lock(q, id)).get(id)!, l.item, 1))
    }),
    /** `price` adalah harga yang dilihat pembeli. Mengembalikan penjualnya supaya bisa diberi kabar. */
    buy: (id: string, lot: string, price: number, ref: string) => once<{ sold: { to: string; net: number } }>(id, ref, async (q, p) => {
      const [l] = await q('select seller, item, price, status from listings where id = $1', [lot])
      if (!l || l.status !== 'buka') throw new BankError('Item ini sudah laku atau sudah ditarik')
      if (l.seller === id) throw new BankError('Ini itemmu sendiri')
      if (l.price !== price) throw new BankError('Harganya sudah berubah. Muat ulang Market.')
      const net = netOf(l.price)
      await pay(q, id, { token: -l.price }, 'beli', l.item)
      await pay(q, l.seller, { token: net }, 'jual', l.item)
      await q(`update listings set status = 'laku', buyer = $2, closed_at = now() where id = $1`, [lot, id])
      return { profile: await give(q, p, l.item, 1), out: { sold: { to: l.seller, net } } }
    // Baris dagangan dikunci sebelum pemain, sama seperti cancel, jadi dua pembeli tidak bisa saling mengunci.
    }, async (q) => (await q('select seller from listings where id = $1 for update', [lot])).map((r) => r.seller as string).filter((s) => s !== id)),
  }
}
export type Bank = ReturnType<typeof createBank>
