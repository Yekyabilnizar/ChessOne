/**
 * Catatan error dari browser, aplikasi Android, dan server, supaya pemilik game tahu saat ada yang rusak.
 *
 * Laporan dikelompokkan per masalah, tidak pernah per pemain: tidak ada nama, email, id akun, atau alamat IP.
 * Pesannya tetap dibersihkan lewat clean(), karena pesan error bisa saja memuat data atau kunci.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { SourceMap } from 'node:module'
import { basename, join } from 'node:path'
import type { Db } from './db'

export const ERROR_SCHEMA = [
  `create table if not exists errors (
     key text primary key, source text not null, message text not null, stack text not null, version text not null, device text not null,
     count int not null default 1, told boolean not null default false, first_at timestamptz not null default now(), last_at timestamptz not null default now())`,
  `create index if not exists errors_last on errors (last_at desc)`,
]
export const ERROR_DAYS = 30
const ERROR_LIMIT = 500

export interface Report { source: 'web' | 'android' | 'server'; message: string; stack: string; version: string; device: string }
export interface ErrorRow extends Report { key: string; count: number; first: string; last: string }

/** Nilai rahasia di pengaturan server, supaya tidak pernah ikut tercatat walau muncul di pesan error. */
const secrets = Object.entries(process.env).filter(([k, v]) => /KEY|SECRET|TOKEN|PASS|DATABASE|ACCOUNT/i.test(k) && v && v.length >= 8).map(([, v]) => v!).sort((a, b) => b.length - a.length)
/** Membuang data pribadi dan rahasia dari pesan error. */
export function clean(text: string, max = 300): string {
  let s = text.slice(0, 4000)
  for (const v of secrets) s = s.replaceAll(v, '[rahasia]')
  return s
    .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s/@]*@/gi, '[rahasia]@')
    .replace(/(https?:\/\/[^\s"'?#)]*)[?#][^\s"')]*/gi, '$1')
    .replace(/\b(bearer|basic)\s+\S+/gi, '$1 [rahasia]')
    .replace(/[^\s"'<>(),;:=]+@[^\s"'<>(),;:=]+\.[a-z]{2,}/gi, '[email]')
    // Isi yang dikutip sering berasal dari pemain; nama tabel dan kolom tetap berguna.
    .replace(/(\b(?:relation|column|constraint|table|function|type|index|package|module) )?"([^"]*)"?/gi, (all, kind) => (kind ? all : '"…"'))
    .replace(/\bKey \(([^)]*)\)=\([^)]*\)/g, 'Key ($1)=(…)')
    .replace(/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/gi, '[id]')
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '[ip]')
    .replace(/[\w+/=-]{24,}/g, (w) => (/\d/.test(w) ? '[kode]' : w))
    .replace(/\d{6,}/g, '[angka]')
    .replace(/\s+/g, ' ').trim().slice(0, max)
}

interface Frame { fn: string; file: string; line: number; col: number }
/** Hanya baris yang menunjuk ke kode yang dipakai; pesan di awal stack dibuang. */
export function framesOf(stack: string): Frame[] {
  const out: Frame[] = []
  for (const l of stack.slice(0, 12000).split('\n')) {
    const m = /^\s*at (?:(.*?) \()?([^()\s]+):(\d+):(\d+)\)?\s*$/.exec(l) ?? /^\s*([^@\s]*)@(\S+):(\d+):(\d+)\s*$/.exec(l)
    if (!m) continue
    const file = m[2].replace(/^[a-z-]+:\/\/[^/]*/i, '').replace(/[?#].*$/, '').replace(/^.*\/(?=node_modules\/|dist\/server\/)/, '')
    out.push({ fn: /^(async |new )?[\w$.<>[\] ]{1,60}$/.test(m[1] ?? '') ? m[1] : '', file: clean(file, 120), line: +m[3], col: +m[4] })
    if (out.length === 10) break
  }
  return out
}

/** Gangguan yang wajar: internet pemain putus, suara yang ditolak browser, dan ekstensi browser. */
const NOISE = /failed to fetch(?! dynamically)|networkerror|load failed|network request failed|aborterror|timeouterror|signal timed out|operation was aborted|resizeobserver loop|^script error|play\(\) request|notallowederror/i
const FOREIGN = /(?:chrome|moz|safari-web|safari)-extension:\/\//i

export function parseReport(b: Record<string, unknown>, ua: string): Report | null {
  const message = typeof b.message === 'string' ? clean(b.message.replace(/^Uncaught (\(in promise\) )?/, '')) : '', stack = typeof b.stack === 'string' ? b.stack : ''
  if (!message || NOISE.test(message) || FOREIGN.test(stack)) return null
  return { source: b.source === 'android' ? 'android' : 'web', message, stack, version: typeof b.version === 'string' && /^[\w.-]{1,40}$/.test(b.version) ? b.version : '?', device: deviceOf(ua) }
}
/** Jenis sistem dan browser saja, tanpa tipe HP. */
export function deviceOf(ua: string): string {
  const os = /Android (\d+)/.exec(ua)?.[0] ?? (/(?:iPhone|CPU) OS (\d+)/.exec(ua)?.[1] ? `iOS ${/(?:iPhone|CPU) OS (\d+)/.exec(ua)![1]}` : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux|CrOS/.test(ua) ? 'Linux' : 'Lainnya')
  const b = /(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome)\/(\d+)/.exec(ua.replace(/Chrome\/\d+(?=.*(Edg|OPR|SamsungBrowser)\/)/, '')) ?? /(Version)\/(\d+).*Safari/.exec(ua)
  return b ? `${os}, ${{ Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' }[b[1]] ?? b[1]} ${b[2]}` : os
}

/** Mengembalikan lokasi kode asli dari berkas yang sudah dipadatkan, bila peta kodenya ada di server ini. */
async function locate(f: Frame, webDir: string, maps: Map<string, Promise<SourceMap | null>>): Promise<string> {
  const web = /^\/assets\/([\w.-]+\.js)$/.exec(f.file)?.[1], own = /^dist\/server\/([\w.-]+\.js)$/.exec(f.file)?.[1]
  const path = web ? join(webDir, 'assets', `${web}.map`) : own ? join(webDir, '../server', `${own}.map`) : null
  if (path) {
    if (!maps.has(path)) maps.set(path, readFile(path, 'utf8').then((s) => new SourceMap(JSON.parse(s)), () => null))
    const at = (await maps.get(path))?.findEntry(f.line - 1, f.col - 1)
    if (at && 'originalSource' in at && at.originalSource) return `${f.fn ? `${f.fn} ` : ''}${at.originalSource.replace(/^(\.\.\/)+/, '')}:${at.originalLine + 1}`
  }
  return `${f.fn ? `${f.fn} ` : ''}${f.file.startsWith('/assets/') ? basename(f.file) : f.file}:${f.line}:${f.col}`
}

export function createErrors(db: Db, webDir = 'dist/web') {
  return {
    async record(r: Report): Promise<void> {
      // Peta kode besar, jadi hanya dipegang selama satu laporan.
      const maps = new Map<string, Promise<SourceMap | null>>(), lines: string[] = []
      for (const f of framesOf(r.stack)) lines.push(await locate(f, webDir, maps))
      const message = clean(r.message), spot = lines.find((l) => l.includes('src/')) ?? lines[0] ?? ''
      const key = createHash('sha256').update(`${r.source}|${message}|${spot}`).digest('hex').slice(0, 16)
      await db.query(`insert into errors (key, source, message, stack, version, device) values ($1, $2, $3, $4, $5, $6)
        on conflict (key) do update set count = errors.count + 1, last_at = now(), stack = excluded.stack, version = excluded.version, device = excluded.device`, [key, r.source, message, lines.join('\n'), r.version, r.device])
    },
    list: (limit = 100): Promise<ErrorRow[]> => db.query('select key, source, message, stack, version, device, count, first_at as first, last_at as last from errors order by last_at desc limit $1', [limit]) as Promise<any>,
    /** Ditandai selesai. Bila masih terjadi, muncul lagi sebagai error baru. */
    remove: (key: string) => db.query('delete from errors where key = $1', [key]),
    /** Jumlah masalah baru yang belum dikabarkan, sekaligus menandainya sudah. */
    untold: async (): Promise<number> => (await db.query('update errors set told = true where not told returning key')).length,
    sweep: () => db.query(`delete from errors where last_at < now() - interval '${ERROR_DAYS} days' or key not in (select key from errors order by last_at desc limit ${ERROR_LIMIT})`),
  }
}
export type Errors = ReturnType<typeof createErrors>

export const VERSION = (process.env.RENDER_GIT_COMMIT ?? process.env.GITHUB_SHA ?? 'lokal').slice(0, 7)
/** Semua console.error di server ikut tercatat. Objek mentah tidak dicatat, karena isinya tidak bisa dipastikan aman. */
export function reportOf(args: unknown[]): Report {
  const e = args.find((a): a is Error => a instanceof Error)
  const message = args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' || typeof a === 'number' ? String(a) : '')).filter(Boolean).join(' ')
  return { source: 'server', message: message || 'Error tanpa keterangan', stack: e?.stack ?? '', version: VERSION, device: `Node ${process.versions.node.split('.')[0]}` }
}
export function watchServer(errors: Errors) {
  const print = console.error
  let minute = 0, n = 0
  console.error = (...args: unknown[]) => {
    print(...args)
    const now = Math.floor(Date.now() / 60e3)
    if (now !== minute) { minute = now; n = 0 }
    // Database yang mati membuat banyak error sekaligus; kegagalan mencatat tidak boleh menimbulkan error baru.
    if (++n <= 30) void errors.record(reportOf(args)).catch(() => {})
  }
  // Keadaan server tidak bisa dipercaya lagi, jadi tetap berhenti seperti bawaan Node, lalu dimulai ulang oleh Render.
  const die = (e: unknown) => {
    print(e)
    const r = reportOf(['Server berhenti mendadak:', e instanceof Error ? e : String(e)])
    void Promise.race([errors.record(r).catch(() => {}), new Promise((done) => setTimeout(done, 3000))]).then(() => process.exit(1))
  }
  process.on('uncaughtException', die)
  process.on('unhandledRejection', die)
}
