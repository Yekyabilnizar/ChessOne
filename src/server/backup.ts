/**
 * Cadangan harian seluruh data pemain, disimpan di penyimpanan privat di luar project database-nya.
 *
 * Isinya satu berkas gzip: baris pertama keterangan, lalu satu baris per data, dan baris terakhir jumlah tiap tabel.
 * Barisnya dibuat dan dibaca oleh Postgres sendiri, jadi angka besar dan waktunya tidak berubah. Tabel baru ikut otomatis.
 */
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { createGzip, gunzip } from 'node:zlib'
import { AwsClient } from 'aws4fetch'
import { dayNumber } from '../shared/progress'
import type { Db, Query } from './db'

export const BACKUP_SCHEMA = [
  `create table if not exists backups (
     day int primary key, name text not null, started_at timestamptz not null default now(), done_at timestamptz,
     rows int not null default 0, bytes int not null default 0, raw bigint not null default 0, failed boolean not null default false)`,
]
export const BACKUP_DAYS = 30
/** Paling sedikit sekian cadangan terakhir tetap disimpan, walau sudah lama. */
const KEEP = 3
/** Jatah keluar data database gratis 5 GB sebulan, dan game ikut berhenti bila habis. Cadangan paling banyak memakai 1,5 GB. */
const TRAFFIC = 1.5 * 1024 ** 3
/** Catatan server yang tidak berguna setelah dipulihkan. */
const SKIP = ['backups', 'errors', 'server_lead', 'live_matches']
const NAME = /^chessone-(\d{4}-\d\d-\d\d)T\d{4}\.ndjson\.gz$/, END = '#akhir'
const unzip = promisify(gunzip), id = (s: string) => `"${s.replaceAll('"', '""')}"`

/* ---------- Isi cadangan ---------- */
/** Tabel yang dirujuk tabel lain selalu lebih dulu, supaya bisa dimasukkan lagi berurutan. */
async function tablesOf(q: Query): Promise<Map<string, string[]>> {
  const cols = await q(`select c.relname as t, a.attname as col from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' order by c.relname, a.attnum`)
  const refs = await q(`select f.conrelid::regclass::text as t, r.relname as needs, c.relname as own from pg_constraint f join pg_class r on r.oid = f.confrelid join pg_class c on c.oid = f.conrelid join pg_namespace n on n.oid = c.relnamespace
    where f.contype = 'f' and n.nspname = 'public' and f.confrelid <> f.conrelid`)
  const all = new Map<string, string[]>()
  for (const r of cols) if (!SKIP.includes(r.t)) all.set(r.t, [...(all.get(r.t) ?? []), r.col])
  const out = new Map<string, string[]>()
  while (out.size < all.size) {
    const next = [...all.keys()].filter((t) => !out.has(t) && refs.every((r) => r.own !== t || out.has(r.needs) || !all.has(r.needs)))
    if (!next.length) throw new Error('Tabel saling merujuk, jadi urutan cadangannya tidak bisa ditentukan')
    for (const t of next) out.set(t, all.get(t)!)
  }
  return out
}

export async function dump(db: Db, version: string): Promise<{ data: Buffer; rows: number; raw: number }> {
  const zip = createGzip({ level: 6 }), parts: Buffer[] = []
  const done = new Promise<void>((ok, no) => zip.on('data', (d: Buffer) => parts.push(d)).on('end', ok).on('error', no))
  let rows = 0, raw = 0
  const write = (s: string) => { raw += Buffer.byteLength(s); return zip.write(s) ? undefined : new Promise<void>((r) => zip.once('drain', r)) }
  await db.tx(async (q) => {
    // Semua tabel dibaca dari satu saat yang sama, tanpa menghalangi permainan.
    await q('set transaction isolation level repeatable read, read only')
    const tables = await tablesOf(q), count: Record<string, number> = {}
    await write(`${JSON.stringify({ format: 1, version, at: new Date().toISOString(), tables: Object.fromEntries(tables) })}\n`)
    for (const t of tables.keys()) {
      count[t] = 0
      await q(`declare isi no scroll cursor for select row_to_json(x)::text as r from ${id(t)} x`)
      for (;;) {
        const part = await q('fetch 500 from isi')
        if (!part.length) break
        count[t] += part.length
        await write(part.map((r) => `${t}\t${r.r}\n`).join(''))
      }
      await q('close isi')
      rows += count[t]
    }
    await write(`${END}\t${JSON.stringify(count)}\n`)
  })
  zip.end()
  await done
  return { data: Buffer.concat(parts), rows, raw }
}

/** Mengisi database yang masih kosong dari cadangan. Semuanya masuk, atau tidak sama sekali. */
export async function load(db: Db, data: Buffer): Promise<number> {
  const text = (await unzip(data)) as Buffer
  let at = 0
  const line = () => { const end = text.indexOf(10, at); if (end < 0) return null; const s = text.toString('utf8', at, end); at = end + 1; return s }
  const head = JSON.parse(line() ?? '{}') as { format?: number; tables: Record<string, string[]> }
  if (head.format !== 1) throw new Error('Cadangan ini tidak dikenali')
  return db.tx(async (q) => {
    if ((await q('select 1 from users limit 1')).length) throw new Error('Database ini sudah berisi pemain, jadi cadangan tidak dimasukkan')
    const have = await tablesOf(q), count: Record<string, number> = {}
    for (const t of Object.keys(head.tables)) { if (!have.has(t)) throw new Error(`Tabel ${t} tidak ada di versi game ini`); count[t] = 0 }
    let table = '', part: string[] = [], total = 0, want: Record<string, number> | null = null
    const flush = async () => {
      if (!part.length) return
      const cols = head.tables[table].filter((c) => have.get(table)!.includes(c)).map(id).join(', ')
      await q(`insert into ${id(table)} (${cols}) overriding system value select ${cols} from jsonb_populate_recordset(null::${id(table)}, $1::jsonb)`, [`[${part.join(',')}]`])
      count[table] += part.length; total += part.length; part = []
    }
    for (let s = line(); s !== null; s = line()) {
      const cut = s.indexOf('\t'), t = s.slice(0, cut), row = s.slice(cut + 1)
      if (t !== table || part.length === 200) { await flush(); table = t }
      if (t === END) { want = JSON.parse(row); break }
      part.push(row)
    }
    if (!want || Object.keys(count).some((t) => count[t] !== want[t])) throw new Error('Cadangan ini tidak lengkap')
    // Nomor urut otomatis dilanjutkan dari yang terakhir.
    for (const r of await q(`select table_name as t, column_name as c, pg_get_serial_sequence(quote_ident(table_name), column_name) as s from information_schema.columns where table_schema = 'public'`)) {
      if (r.s && r.t in count) await q(`select setval($1::regclass, coalesce(max(${id(r.c)}), 1), max(${id(r.c)}) is not null) from ${id(r.t)}`, [r.s])
    }
    return total
  })
}

/* ---------- Tempat penyimpanan ---------- */
export interface Vault { put: (name: string, data: Buffer) => Promise<void>; get: (name: string) => Promise<Buffer>; list: () => Promise<string[]>; remove: (name: string) => Promise<void> }
export interface VaultConfig { endpoint: string; bucket: string; region: string; keyId: string; secret: string }
const sha = (d: Buffer) => createHash('sha256').update(d).digest('hex')

/** Penyimpanan berkas yang mengikuti S3, misalnya Neon Object Storage. */
export function createVault(o: VaultConfig): Vault {
  const s3 = new AwsClient({ accessKeyId: o.keyId, secretAccessKey: o.secret, region: o.region, service: 's3', retries: 3 }), root = `${o.endpoint.replace(/\/$/, '')}/${o.bucket}`
  const call = async (method: string, path: string, body?: Buffer) => {
    const r = await s3.fetch(root + path, { method, signal: AbortSignal.timeout(120e3), ...(body && { body: new Uint8Array(body), headers: { 'content-type': 'application/gzip', 'x-amz-content-sha256': sha(body) } }) })
    if (!r.ok) throw new Error(`Penyimpanan cadangan menolak ${method} (${r.status} ${/<Code>(\w+)</.exec(await r.text())?.[1] ?? ''})`)
    return r
  }
  return {
    put: async (name, data) => { await call('PUT', `/${name}`, data) },
    get: async (name) => Buffer.from(await (await call('GET', `/${name}`)).arrayBuffer()),
    remove: async (name) => { await call('DELETE', `/${name}`) },
    list: async () => [...(await (await call('GET', '?list-type=2&prefix=chessone-')).text()).matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]).filter((n) => NAME.test(n)).sort(),
  }
}
export const readVault = (env: NodeJS.ProcessEnv): Vault | null => (env.BACKUP_ENDPOINT && env.BACKUP_KEY_ID && env.BACKUP_SECRET
  ? createVault({ endpoint: env.BACKUP_ENDPOINT.trim(), bucket: env.BACKUP_BUCKET?.trim() || 'cadangan', region: env.BACKUP_REGION?.trim() || 'ap-southeast-1', keyId: env.BACKUP_KEY_ID.trim(), secret: env.BACKUP_SECRET.trim() }) : null)

/** Mengambil cadangan untuk RESTORE_FROM: "terbaru", tanggal seperti 2027-01-31, atau nama berkasnya. */
export async function fetchBackup(vault: Vault, want: string): Promise<{ name: string; data: Buffer }> {
  const all = await vault.list(), name = want === 'terbaru' ? all.at(-1) : all.filter((n) => n === want || NAME.exec(n)![1] === want).at(-1)
  if (!name) throw new Error(`Cadangan "${want}" tidak ditemukan. Yang ada: ${all.join(', ') || 'belum ada'}`)
  return { name, data: await vault.get(name) }
}

/* ---------- Jadwal ---------- */
export interface BackupRow { name: string; at: string; rows: number; bytes: number }
export function createBackups(db: Db) {
  const last = async () => (await db.query('select day, raw, done_at from backups where done_at is not null order by day desc limit 1'))[0]
  /** Jarak antar cadangan dalam hari: 1, dan baru melebar bila datanya sudah besar. */
  const gap = (raw: number) => Math.min(7, Math.max(1, Math.ceil((raw * 30) / TRAFFIC)))
  return {
    list: (): Promise<BackupRow[]> => db.query(`select name, done_at as at, rows, bytes from backups where done_at is not null and done_at > now() - interval '${BACKUP_DAYS} days' order by day desc`) as Promise<any>,
    /** True bila cadangan terakhir masih baru. */
    async fresh(now = new Date()): Promise<boolean> { const l = await last(); return !!l && dayNumber(now) - l.day <= gap(Number(l.raw)) + 1 },
    /** Dipanggil berkala. Membuat cadangan bila sudah waktunya; yang gagal dicoba lagi satu jam kemudian. */
    async tick(vault: Vault, version: string, now = new Date()): Promise<string | null> {
      const day = dayNumber(now), l = await last()
      if (l && day - l.day < gap(Number(l.raw))) return null
      const name = `chessone-${now.toISOString().slice(0, 16).replace(':', '')}.ndjson.gz`
      // Dua server yang hidup bersamaan saat rilis tidak membuat cadangan yang sama.
      const [mine] = await db.query(`insert into backups (day, name) values ($1, $2) on conflict (day) do update set name = excluded.name, started_at = now(), failed = false
        where backups.done_at is null and backups.started_at < now() - interval '1 hour' returning day`, [day, name])
      if (!mine) return null
      try {
        const { data, rows, raw } = await dump(db, version)
        await vault.put(name, data)
        // Baru dianggap jadi setelah dibaca ulang dan isinya sama.
        if (sha(await vault.get(name)) !== sha(data)) throw new Error('Cadangan yang tersimpan berbeda dari aslinya')
        await db.query('update backups set done_at = now(), rows = $2, bytes = $3, raw = $4 where day = $1', [day, rows, data.length, raw])
        console.log(`Cadangan ${name} tersimpan: ${rows} baris, ${Math.ceil(data.length / 1024)} KB.`)
        const all = await vault.list(), edge = new Date(+now - BACKUP_DAYS * 86400e3).toISOString().slice(0, 10)
        for (const n of all.slice(0, -KEEP)) if (NAME.exec(n)![1] < edge) await vault.remove(n)
        return name
      } catch (e) {
        await db.query('update backups set failed = true where day = $1', [day]).catch(() => {})
        throw e
      }
    },
  }
}
export type Backups = ReturnType<typeof createBackups>
