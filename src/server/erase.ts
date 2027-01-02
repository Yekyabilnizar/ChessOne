/**
 * Hapus akun. Hampir semua data pemain ikut terhapus bersama baris `users` (on delete cascade); berkas ini mengurus sisanya:
 * namanya di catatan pemain lain, catatan pembayaran yang tetap disimpan tanpa pemilik, dan alamat email di layanan login.
 * Isinya harus cocok dengan Kebijakan Privasi di legal.ts.
 */
import { GONE } from '../shared/progress'
import { MAILBOX } from './bank'
import type { Db } from './db'

/** Berapa lama tanda "sudah pernah mendapat hadiah ajakan" disimpan, dan pesanan tak bertuan yang tidak pernah dibayar. */
const KEEP_REWARDED = '12 months', KEEP_UNPAID = '7 days'

export const ERASE_SCHEMA = [
  // Catatan pembayaran tetap ada setelah akunnya dihapus, tetapi tidak lagi tersambung ke siapa pun.
  'alter table orders alter column user_id drop not null',
  `do $$ begin if exists (select 1 from pg_constraint where conname = 'orders_user_id_fkey' and conrelid = 'orders'::regclass and confdeltype <> 'n') then
     alter table orders drop constraint orders_user_id_fkey, add constraint orders_user_id_fkey foreign key (user_id) references users(id) on delete set null; end if; end $$`,
  // Ajakan yang sudah dibayar tetap dihitung ke batas bulanan pengundangnya, dengan id acak sebagai ganti pemain yang terhapus.
  'alter table invites drop constraint if exists invites_friend_fkey',
  // Kode satu arah dari email atau akun Google yang pernah mendapat hadiah ajakan, supaya menghapus lalu mendaftar lagi tidak memberi hadiah baru.
  'create table if not exists rewarded (key text primary key, at timestamptz not null default now())',
]
const code = (v: string) => `encode(sha256(convert_to(${v}, 'utf8')), 'hex')`
/** Kode satu arah milik akun di baris `u`. */
export const REWARD_KEYS = (u: string) => `(${code(MAILBOX(`${u}.email`))}), (${code(`'google:' || ${u}.google_sub`)})`

const once = (db: Db, id: string): Promise<boolean> => db.tx(async (q) => {
  const foes = (await q('select distinct o.user_id from games g join games o on o.id = g.id and o.user_id <> g.user_id where g.user_id = $1 and not g.offline and not o.offline', [id])).map((r) => r.user_id as string)
  // Semua baris pemain dikunci sekaligus dengan urutan tetap, sama seperti transaksi lainnya.
  const rows = await q('select id, email from users where id = $1 or id = any($2) order by id for update', [id, foes])
  const me = rows.find((r) => r.id === id)
  if (!me) return false

  await q(`update users u set profile = jsonb_set(u.profile, '{history}', (select coalesce(jsonb_agg(case when h->>'versus' = 'player' and exists (select 1 from games g where g.user_id = $1 and g.id = h->>'id' and not g.offline)
      then jsonb_set(h, '{opponent}', to_jsonb($3::text)) else h end order by n), '[]') from jsonb_array_elements(u.profile->'history') with ordinality as x(h, n))) where u.id = any($2)`, [id, foes, GONE])
  await q(`update games o set record = jsonb_set(o.record, '{opponent,name}', to_jsonb($2::text)) from games g where g.user_id = $1 and o.id = g.id and o.user_id <> $1 and not g.offline and not o.offline`, [id, GONE])
  // Hadiah ajakan dicatat dalam transaksi yang sama dengan pembayarannya, jadi waktunya persis sama.
  await q(`update ledger l set note = $2 from invites i where l.kind = 'ajak' and l.created_at = i.paid_at and ((i.friend = $1 and l.user_id = i.host) or (i.host = $1 and l.user_id = i.friend))`, [id, GONE])

  await q(`insert into rewarded (key) select k.key from users u, lateral (values ${REWARD_KEYS('u')}) k(key)
    where u.id = $1 and k.key is not null and exists (select 1 from invites where friend = $1 and state = 'lunas') on conflict do nothing`, [id])
  await q(`delete from invites where friend = $1 and not (state = 'lunas' and host_paid)`, [id])
  await q(`update invites set friend = 'hapus-' || gen_random_uuid() where friend = $1`, [id])

  await q(`delete from orders where user_id = $1 and status = 'batal'`, [id])
  await q('update orders set url = null where user_id = $1', [id])

  // Turnamen yang sudah berjalan tetap milik pesertanya: panitianya diganti. Yang tidak punya peserta lain ikut terhapus.
  await q(`update cups c set owner = n.id from cups d, lateral (select u.id from jsonb_array_elements_text(d.state->'players') with ordinality p(id, n) join users u on u.id = p.id
      where u.id <> $1 order by jsonb_exists(d.state->'gone', u.id), p.n limit 1) n where d.id = c.id and c.owner = $1 and c.status in ('jalan', 'selesai')`, [id])

  // Neon Auth menyimpan alamat emailnya sendiri di database yang sama.
  const [auth] = await q(`select to_regclass('neon_auth."user"') is not null and to_regclass('neon_auth.verification') is not null as ok`)
  if (auth.ok && me.email) {
    await q('delete from neon_auth.verification where right(identifier, length($1) + 1) = $2', [me.email, `-${me.email}`])
    await q('delete from neon_auth."user" where lower(email) = $1', [me.email])
  }
  await q('delete from users where id = $1', [id])
  return true
})

/** Menghapus akun selamanya. false bila akunnya sudah tidak ada. */
export async function eraseUser(db: Db, id: string): Promise<boolean> {
  for (let n = 0; ; n++) {
    // 40P01: bertabrakan dengan transaksi lain, misalnya pembelian di Market. Tidak ada yang berubah, jadi aman diulang.
    try { return await once(db, id) } catch (e) { if (n === 3 || (e as { code?: string }).code !== '40P01') throw e }
  }
}
/** Membersihkan catatan tak bertuan yang masa simpannya habis. */
export async function sweepErased(db: Db) {
  await db.query(`delete from rewarded where at < now() - interval '${KEEP_REWARDED}'`)
  await db.query(`delete from orders where user_id is null and status <> 'lunas' and created_at < now() - interval '${KEEP_UNPAID}'`)
}
