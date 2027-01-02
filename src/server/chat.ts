import type { ChatLine, ChatRow, NewsText, Notice } from '../shared/protocol'
import type { Card } from '../shared/progress'
import type { Db } from './db'

/** Pesan pemain dihapus setelah setengah tahun, kabar sistem setelah tiga bulan. */
const KEEP_CHAT = '180 days', KEEP_NOTICE = '90 days'
export const CHAT_PAGE = 50
const ROWS = 100, NOTICES = 60

/** Semua tabel pemain memakai on delete cascade, jadi ikut hilang bersama akunnya. */
export const CHAT_SCHEMA = [
  `create table if not exists chats (
     id bigint generated always as identity primary key, sender text not null references users(id) on delete cascade,
     receiver text not null references users(id) on delete cascade, body text not null, seen boolean not null default false, created_at timestamptz not null default now())`,
  'create index if not exists chats_pair on chats (least(sender, receiver), greatest(sender, receiver), id desc)',
  'create index if not exists chats_sender on chats (sender)',
  'create index if not exists chats_receiver on chats (receiver)',
  `create table if not exists blocks (
     user_id text not null references users(id) on delete cascade, target text not null references users(id) on delete cascade,
     created_at timestamptz not null default now(), primary key (user_id, target))`,
  'create index if not exists blocks_target on blocks (target)',
  // Kabar sistem untuk satu pemain, misalnya item yang laku. `about` adalah pemain yang namanya disebut: kabarnya hilang bila akunnya dihapus. `url` adalah halaman yang dibuka saat ditekan.
  `create table if not exists notices (
     id bigint generated always as identity primary key, user_id text not null references users(id) on delete cascade,
     about text references users(id) on delete cascade, body text not null, url text, created_at timestamptz not null default now())`,
  'create index if not exists notices_about on notices (about)',
  'create index if not exists notices_user on notices (user_id, id desc)',
  // Kabar pembaruan untuk semua pemain. Waktunya adalah saat server pertama kali menjalankannya, bukan saat ditulis.
  'create table if not exists news (id text primary key, title jsonb not null, body jsonb not null, url text, created_at timestamptz not null default now())',
  'create table if not exists notice_seen (user_id text primary key references users(id) on delete cascade, at timestamptz not null)',
]

const PAIR = 'least(sender, receiver) = least($1::text, $2::text) and greatest(sender, receiver) = greatest($1::text, $2::text)'
const iso = (v: unknown) => new Date(v as string).toISOString()

/** Isi pesan: baris baru boleh, tetapi tanpa karakter kendali atau pembalik arah tulisan. null bila kosong atau terlalu panjang. */
export function cleanChat(raw: unknown, max: number): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[^\P{C}\n\u200d]/gu, '').replace(/\n{3,}/g, '\n\n').trim()
  return s.replace(/\u200d/g, '') && [...s].length <= max ? s : null
}

export function createChats(db: Db, cards: (ids: string[]) => Promise<Card[]>) {
  const line = (r: Record<string, any>, me: string): ChatLine => ({ id: Number(r.id), mine: r.sender === me, text: r.body, at: iso(r.created_at) })
  return {
    async send(me: string, to: string, body: string): Promise<ChatLine> {
      const [r] = await db.query('insert into chats (sender, receiver, body) values ($1, $2, $3) returning *', [me, to, body])
      return line(r, me)
    },
    /** Satu halaman percakapan, dari yang lama ke yang baru. */
    async lines(me: string, other: string, before?: number): Promise<{ lines: ChatLine[]; more: boolean }> {
      const rows = await db.query(`select * from chats where ${PAIR} and ($3::bigint is null or id < $3::bigint) order by id desc limit ${CHAT_PAGE + 1}`, [me, other, before ?? null])
      return { lines: rows.slice(0, CHAT_PAGE).reverse().map((r) => line(r, me)), more: rows.length > CHAT_PAGE }
    },
    /** Hanya sampai pesan yang benar-benar sudah tampil, jadi yang datang sesaat kemudian tetap dihitung baru. */
    seen: (me: string, other: string, upTo: number) => db.query('update chats set seen = true where receiver = $1 and sender = $2 and id <= $3 and not seen', [me, other, upTo]),
    /** Percakapan terbaru beserta jumlah pesan yang belum dibaca. Pemain yang diblokir tidak ikut. */
    async list(me: string): Promise<ChatRow[]> {
      const rows = await db.query(`with mine as (select *, case when sender = $1 then receiver else sender end as other from chats where sender = $1 or receiver = $1),
          last as (select distinct on (other) * from mine order by other, id desc)
        select l.*, (select count(*)::int from mine m where m.other = l.other and m.receiver = $1 and not m.seen) as unread
        from last l where not exists (select 1 from blocks where user_id = $1 and target = l.other) order by l.id desc limit ${ROWS}`, [me])
      const who = new Map((await cards(rows.map((r) => r.other))).map((c) => [c.id, c]))
      return rows.flatMap((r) => { const card = who.get(r.other); return card ? [{ card, last: line(r, me), unread: r.unread as number }] : [] })
    },

    /** Memblokir juga mengakhiri pertemanan. */
    block: (me: string, id: string, on: boolean) => db.tx(async (q) => {
      if (!on) return void (await q('delete from blocks where user_id = $1 and target = $2', [me, id]))
      await q('select id from users where id in ($1, $2) order by id for update', [me, id])
      await q('insert into blocks (user_id, target) values ($1, $2) on conflict do nothing', [me, id])
      await q('delete from friends where (a = $1 and b = $2) or (a = $2 and b = $1)', [me, id])
    }),
    async blocks(me: string, id: string): Promise<{ mine: boolean; any: boolean }> {
      const rows = await db.query('select user_id from blocks where (user_id = $1 and target = $2) or (user_id = $2 and target = $1)', [me, id])
      return { mine: rows.some((r) => r.user_id === me), any: rows.length > 0 }
    },
    async blocked(me: string): Promise<Card[]> {
      return cards((await db.query('select target from blocks where user_id = $1 order by created_at desc', [me])).map((r) => r.target))
    },

    notify: (user: string, body: string, url: string | null = null, about: string | null = null) => db.query('insert into notices (user_id, body, url, about) select id, $2, $3, (select id from users where id = $4) from users where id = $1', [user, body, url, about]),
    /** Kabar untuk pemain ini dan pembaruan sejak akunnya dibuat, yang terbaru lebih dulu. */
    async notices(me: string): Promise<{ list: Notice[]; unread: number }> {
      const rows = await db.query(`with me as (select u.created_at, coalesce(s.at, u.created_at) as seen from users u left join notice_seen s on s.user_id = u.id where u.id = $1)
        select x.*, x.created_at > me.seen as fresh from me, lateral (
          select 'k' || id as id, null::jsonb as title, to_jsonb(body) as body, url, created_at from notices where user_id = $1
          union all select 'b-' || id, title, body, url, created_at from news) x
        order by x.created_at desc, x.id desc limit ${NOTICES}`, [me])
      return { list: rows.map((r): Notice => ({ id: r.id, title: r.title as NewsText | null, body: r.body as string | NewsText, url: r.url, at: iso(r.created_at) })), unread: rows.filter((r) => r.fresh).length }
    },
    seenNotices: (me: string) => db.query('insert into notice_seen (user_id, at) values ($1, now()) on conflict (user_id) do update set at = now()', [me]),
    /** Dipanggil saat server mulai. Kabar yang sudah pernah terbit tidak terbit lagi, tetapi salah ketiknya ikut dibetulkan. */
    async publish(list: readonly { id: string; title: NewsText; body: NewsText; url?: string }[]) {
      for (const n of list) await db.query('insert into news (id, title, body, url) values ($1, $2, $3, $4) on conflict (id) do update set title = excluded.title, body = excluded.body, url = excluded.url', [n.id, JSON.stringify(n.title), JSON.stringify(n.body), n.url ?? null])
    },
    async sweep() {
      await db.query(`delete from chats where created_at < now() - interval '${KEEP_CHAT}'`)
      await db.query(`delete from notices where created_at < now() - interval '${KEEP_NOTICE}'`)
    },
  }
}
