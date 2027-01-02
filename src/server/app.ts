import { createReadStream, existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { WebSocketServer } from 'ws'
import { BOT_LEVELS } from '../shared/engine'
import { applyPuzzle, cleanName, cleanText, dayNumber, GEAR, owns, validOfflineGame, type Card, type GameRecord, type Profile } from '../shared/progress'
import { gradeOf, honorOf } from '../shared/collection'
import { CHAT_MAX, CRESTS, SYSTEM, type ChatView, type Club, type Clubs, type Friends, type Inbox, type PlayerView, type Relation } from '../shared/protocol'
import { applyLesson, lessonOf, lessonSolved } from '../shared/lessons'
import { dailyPuzzle, puzzleSolved } from '../shared/puzzles'
import { readLink } from '../shared/tautan'
import { ACCESS, CUP_MINUTES, CUP_SIZES, CUP_WINDOWS, FORMATS, type Access, type CupRules, type Format } from '../shared/tourney'
import { eventsNow, INVITE, type OrderView } from '../shared/economy'
import { PLAYER_SORTS, type AdminHealth, type AdminSummary, type OrderStatus } from '../shared/admin'
import { REPORT_NOTE, REPORT_REASONS, VERDICTS } from '../shared/fair'
import { BankError, type Order } from './bank'
import { createBot } from './bot'
import { cleanChat } from './chat'
import { createCups, CupError } from './cups'
import type { Vault } from './backup'
import { hash, type Store } from './db'
import { parseReport, VERSION } from './errors'
import { cleanEmail, createEmail, EmailError } from './email'
import { createGoogle, type GoogleConfig } from './google'
import { createHub, type HubOptions } from './hub'
import { createInspector, type Judge } from './inspector'
import { legalPage } from './legal'
import { createMidtrans, PayError, type MidtransConfig, type PayStatus } from './midtrans'
import { NEWS } from './news'
import { dress, preview } from './pratinjau'
import { parseDevice, type Push } from './push'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon',
}
const APP_SCHEME = 'chessone://auth'

export interface AppOptions { store: Store; webDir: string; publicUrl: string; google: GoogleConfig | null; midtrans?: MidtransConfig | null; /** Alamat layanan pengirim kode email. */ emailUrl?: string; /** Email akun yang boleh membuka halaman admin. */ admins?: string[]; trustProxy?: boolean; hub?: HubOptions; push?: Push | null; /** Tempat cadangan harian. */ vault?: Vault | null; /** Mesin yang memeriksa bantuan mesin; tanpa ini pertandingan hanya diantrekan. */ judge?: () => Judge; /** Hosting yang tertidur saat sepi: server membuka alamatnya sendiri selama ada jadwal turnamen yang dekat. */ naps?: boolean }

class HttpError extends Error { constructor(readonly status: number, message: string) { super(message) } }

export function createApp(o: AppOptions) {
  const { store } = o
  const publicUrl = o.publicUrl.replace(/\/$/, '')
  const google = o.google ? createGoogle(o.google, `${publicUrl}/auth/google/callback`) : null
  const mail = o.emailUrl ? createEmail(o.emailUrl, publicUrl) : null
  const till = o.midtrans ? createMidtrans(o.midtrans, `${publicUrl}/api/midtrans`) : null
  const bot = createBot()
  const cups = createCups(store, () => hub, o.push ?? undefined)
  const hub = createHub(store, bot, { ...o.hub, onCup: cups.done, call: o.push ?? undefined, onPlayed: (id) => { inspector?.add(); void reward(id) } })
  const inspector = o.judge ? createInspector(store, { judge: o.judge, leading: hub.leading, busy: hub.busy }) : null
  /** Kabar sistem: disimpan di Pesan, lalu ditampilkan langsung bila pemainnya sedang membuka game. */
  const notify = async (id: string, kind: 'wallet' | 'social', text: string, url: string, about: string | null = null) => {
    try { await store.chats.notify(id, text, url, about) } catch (e) { console.error('Kabar gagal disimpan:', e) }
    hub.tell(id, { t: kind, text })
  }
  void store.chats.publish(NEWS).catch((e) => console.error('Kabar pembaruan gagal diterbitkan:', e))
  /** Membayar hadiah ajak teman bila syaratnya baru saja lengkap, lalu mengabari keduanya. */
  const reward = async (id: string) => {
    try {
      const r = await store.bank.settleInvite(id)
      if (!r) return
      await notify(id, 'wallet', `Syarat ajakan selesai. ${INVITE.token} Token One masuk ke saldomu.`, '#teman')
      if (r.hostPaid) await notify(r.host, 'wallet', `${r.name} menyelesaikan syarat ajakanmu. ${INVITE.token} Token One masuk ke saldomu.`, '#teman', id)
    } catch (e) { console.error('Hadiah ajak teman gagal diperiksa:', e) }
  }
  const watch = setInterval(() => {
    if (hub.leading()) void cups.tick().catch((e) => console.error('Turnamen gagal diperiksa:', e))
    void store.turn().catch((e) => console.error('Musim gagal diganti:', e))
    inspector?.tick()
  }, 20000)
  let swept = 0
  const broom = setInterval(() => {
    if (Date.now() - swept < 6 * 3600e3) return
    swept = Date.now()
    void store.chats.sweep().catch((e) => console.error('Pesan lama gagal dibersihkan:', e))
    void store.sweep().catch((e) => console.error('Catatan lama gagal dibersihkan:', e))
  }, 60e3)
  const bell = setInterval(() => void o.push?.tick().catch((e) => console.error('Notifikasi harian gagal:', e)), 60e3)
  const admins = (o.admins ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean)
  /** Mengabari admin lewat notifikasi HP bila ada masalah yang belum pernah tercatat, paling sering sekali sejam. */
  let told = 0
  const tell = async () => {
    if (!o.push || !admins.length || Date.now() - told < 3600e3) return
    const ids = await store.adminIds(admins), n = ids.length ? await store.errors.untold() : 0
    if (n) { told = Date.now(); await o.push.alert(ids, n) }
  }
  const guard = setInterval(() => {
    void tell().catch((e) => console.error('Kabar untuk admin gagal dikirim:', e))
    void store.errors.sweep().catch((e) => console.error('Catatan error gagal dirapikan:', e))
    if (o.vault) void store.backups.tick(o.vault, VERSION).catch((e) => console.error('Cadangan database gagal dibuat:', e))
  }, 5 * 60e3)
  // Dibangunkan tiap jam oleh .github/workflows/bangunkan.yml, lalu tetap bangun bila ada jadwal sebelum kunjungan berikutnya.
  const stay = o.naps ? setInterval(() => void cups.soon(100 * 60e3).then((yes) => (yes ? fetch(`${publicUrl}/healthz`, { signal: AbortSignal.timeout(20000) }) : null)).catch((e) => console.error('Gagal menjaga server tetap bangun:', e)), 10 * 60e3) : undefined

  const hits = new Map<string, { n: number; reset: number }>()
  const limit = (key: string, max: number, windowMs: number) => {
    const now = Date.now()
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k)
    const h = hits.get(key)
    if (!h || h.reset < now) return void hits.set(key, { n: 1, reset: now + windowMs })
    if (++h.n > max) throw new HttpError(429, 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.')
  }
  const ipOf = (req: IncomingMessage) => {
    const fwd = o.trustProxy && req.headers['x-forwarded-for']
    // Proxy menambahkan alamat asli di ujung kanan; nilai lain bisa dipalsukan pengirim.
    return (fwd && String(fwd).split(',').pop()!.trim()) || req.socket.remoteAddress || '?'
  }

  const body = async (req: IncomingMessage) => {
    let size = 0
    const chunks: Buffer[] = []
    for await (const c of req) { size += c.length; if (size > 512 * 1024) throw new HttpError(413, 'Data terlalu besar'); chunks.push(c) }
    try { const v = JSON.parse(Buffer.concat(chunks).toString() || '{}'); if (v && typeof v === 'object') return v as Record<string, unknown> } catch { /* di bawah */ }
    throw new HttpError(400, 'Data tidak terbaca')
  }
  const tokenOf = (req: IncomingMessage) => /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null
  const auth = async (req: IncomingMessage): Promise<Profile> => {
    const t = tokenOf(req), p = t && (await store.byToken(t))
    if (!p) throw new HttpError(401, 'Sesi berakhir. Silakan masuk lagi.')
    return p
  }

  const parseGame = (raw: any): GameRecord | null => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^[\w-]{8,64}$/.test(raw.id)) return null
    if (!Array.isArray(raw.moves) || raw.moves.length > 1000 || !raw.moves.every((m: unknown) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(m))) return null
    if (raw.color !== 'w' && raw.color !== 'b') return null
    const at = new Date(raw.at)
    const g: GameRecord = {
      id: raw.id, mode: raw.mode, versus: raw.versus, botLevel: Number(raw.botLevel), color: raw.color, result: raw.result, reason: raw.reason,
      opponent: { name: `${raw.opponent?.name?.startsWith?.('Rara ') ? 'Rara' : 'Jaka'} ${BOT_LEVELS[Number(raw.botLevel) - 1]?.name}`, cp: 0 }, moves: raw.moves,
      at: (Number.isNaN(+at) || +at > Date.now() ? new Date() : at).toISOString(),
    }
    return validOfflineGame(g) ? g : null
  }

  /** Siapa saja yang tetap bisa ditantang saat tidak online. */
  const reachable = async (ids: string[]) => (o.push ? store.devices.reachable(ids, 'challenge') : new Set<string>())
  const withStatus = (reach: Set<string>) => <T extends Card>(c: T) => ({ ...c, status: hub.status(c.id), reach: reach.has(c.id) })
  const friendsOf = async (me: Profile): Promise<Friends> => {
    const [code, f] = await Promise.all([store.code(me.id), store.friends(me.id)])
    return { code, ...f, friends: f.friends.map(withStatus(await reachable(f.friends.map((c) => c.id)))) }
  }
  /** Mengabari yang diajak berteman; menekan tombolnya berkali-kali tidak mengirim kabar lagi. */
  const befriended = async (id: string, now: Relation, before: Relation, by: Profile) => {
    if (now !== before) await notify(id, 'social', now === 'friend' ? `${by.name} sekarang temanmu` : `${by.name} ingin berteman`, '#teman', by.id)
  }
  const viewClub = async (id: string, me: string): Promise<Club> => {
    const c = await store.club(id)
    if (!c) throw new HttpError(404, 'Klub ini sudah tidak ada')
    // Hanya sesama anggota yang bisa saling menantang.
    const reach = await reachable(c.roster.some((r) => r.id === me) ? c.roster.map((r) => r.id) : [])
    return { ...c, roster: c.roster.map(withStatus(reach)) }
  }
  const cupRules = (b: Record<string, unknown>): CupRules => {
    const name = cleanText(b.name, 3, 32), blurb = cleanText(b.blurb ?? '', 0, 160), pick = <T>(list: readonly T[], v: unknown): T => { if (!list.includes(v as T)) throw new HttpError(400, 'Pengaturan turnamen tidak dikenal'); return v as T }
    if (!name) throw new HttpError(400, 'Nama turnamen harus 3 sampai 32 karakter')
    if (blurb === null) throw new HttpError(400, 'Keterangan paling banyak 160 karakter')
    const at = b.startAt ? new Date(String(b.startAt)) : null
    if (at && !(+at > Date.now() - 60e3 && +at < Date.now() + 60 * 86400e3)) throw new HttpError(400, 'Jadwal mulai harus dalam 60 hari ke depan')
    return {
      name, blurb, format: pick(Object.keys(FORMATS) as Format[], b.format), minutes: pick<number>(CUP_MINUTES, b.minutes), window: pick<number>(CUP_WINDOWS.map((w) => w[0]), b.window),
      size: pick<number>(CUP_SIZES, b.size), rounds: Math.max(3, Math.min(7, Math.trunc(Number(b.rounds)) || 5)), access: pick<Access>(ACCESS, b.access), startAt: at && at.toISOString(),
    }
  }
  const idOf = (v: unknown) => { if (typeof v !== 'string' || !/^[\w-]{8,64}$/.test(v)) throw new HttpError(400, 'Data tidak terbaca'); return v }

  const routes: Record<string, (req: IncomingMessage, q: URLSearchParams) => Promise<unknown>> = {
    'GET /api/config': async () => ({ google: !!google, email: !!mail, online: hub.online() }),
    /** Laporan error dari game di perangkat pemain. Tidak memakai akun, dan alamat IP hanya dipakai untuk membatasi jumlahnya. */
    'POST /api/error': async (req) => {
      limit(`error:${ipOf(req)}`, 20, 600e3); limit('error', 600, 3600e3)
      const r = parseReport(await body(req), String(req.headers['user-agent'] ?? ''))
      if (r) await store.errors.record(r)
      return {}
    },
    'POST /api/auth/guest': async (req) => {
      limit(`guest:${ipOf(req)}`, 30, 3600e3)
      const name = cleanName((await body(req)).name)
      if (!name) throw new HttpError(400, 'Nama harus 3 sampai 16 karakter')
      return store.guest(name)
    },
    'POST /api/auth/email': async (req) => {
      if (!mail) throw new HttpError(404, 'Login email belum dinyalakan di server ini')
      const email = cleanEmail((await body(req)).email)
      if (!email) throw new HttpError(400, 'Alamat emailnya belum benar')
      limit(`mail:${ipOf(req)}`, 12, 3600e3); limit(`mail:${email}`, 5, 1800e3); limit('mail', 200, 3600e3)
      await mail.send(email)
      return {}
    },
    'POST /api/auth/email/verify': async (req) => {
      if (!mail) throw new HttpError(404, 'Login email belum dinyalakan di server ini')
      const b = await body(req), email = cleanEmail(b.email), code = String(b.code ?? '').replace(/\D/g, '')
      if (!email || code.length !== 6) throw new HttpError(400, 'Kodenya terdiri dari 6 angka')
      limit(`otp:${ipOf(req)}`, 40, 1800e3); limit(`otp:${email}`, 15, 1800e3)
      const t = tokenOf(req)
      const out = await store.email(await mail.check(email, code), t ? await store.byToken(t) : null)
      await reward(out.profile.id)
      return out
    },
    'POST /api/auth/exchange': async (req) => {
      limit(`exchange:${ipOf(req)}`, 30, 600e3)
      const b = await body(req)
      const who = google?.exchange(String(b.code), String(b.verifier))
      if (!who) throw new HttpError(400, 'Login Google sudah kedaluwarsa. Silakan coba lagi.')
      const t = tokenOf(req)
      const current = t ? await store.byToken(t) : null
      const out = await store.google(who.sub, cleanName([...who.name].slice(0, 16).join('')) ?? 'Pecatur', current)
      await reward(out.profile.id)
      return out
    },
    'POST /api/auth/logout': async (req) => { const t = tokenOf(req); if (t) await store.logout(t); return {} },
    'GET /api/me': async (req) => auth(req),
    'PATCH /api/me': async (req) => {
      const me = await auth(req)
      const b = await body(req)
      const name = b.name === undefined ? null : cleanName(b.name)
      if (b.name !== undefined && !name) throw new HttpError(400, 'Nama harus 3 sampai 16 karakter')
      const gear = Object.fromEntries(GEAR.filter((k) => b[k] !== undefined).map((k) => [k, String(b[k])]))
      for (const k of GEAR) if (gear[k] !== undefined && !owns(me, k, gear[k])) throw new HttpError(403, 'Barang ini belum terbuka')
      // Diperiksa lagi di dalam transaksi: barangnya bisa saja baru dijual.
      return store.edit(me.id, (p) => ({ ...p, ...(name && { name }), ...Object.fromEntries(Object.entries(gear).filter(([k, v]) => owns(p, k as (typeof GEAR)[number], v))) }))
    },
    'POST /api/games': async (req) => {
      const me = await auth(req)
      limit(`games:${me.id}`, 60, 60e3)
      const list = (await body(req)).games
      if (!Array.isArray(list)) throw new HttpError(400, 'Data tidak terbaca')
      let profile = me
      for (const raw of list.slice(0, 20)) {
        const g = parseGame(raw)
        if (g) profile = (await store.settle(me.id, g, true)).profile
      }
      return profile
    },
    'GET /api/leaderboard': async (req, q) => {
      const t = tokenOf(req), me = t ? await store.byToken(t) : null
      return q.get('kind') === 'week' ? store.weekly(me?.id ?? null) : store.leaderboard(me?.id ?? null)
    },
    'POST /api/puzzle': async (req) => {
      const me = await auth(req)
      limit(`puzzle:${me.id}`, 60, 60e3)
      const b = await body(req), day = Number(b.day), moves = b.moves
      // Aplikasi versi lama mengikuti kalender pemain, jadi boleh selisih satu; jawaban offline paling lama sepekan.
      const today = dayNumber(new Date())
      if (!Number.isInteger(day) || day > today + 1 || day < today - 7) throw new HttpError(400, 'Teka-teki ini sudah lewat')
      if (!Array.isArray(moves) || !moves.every((m) => typeof m === 'string') || !puzzleSolved(dailyPuzzle(day), moves)) throw new HttpError(400, 'Jawabannya belum tepat')
      return store.edit(me.id, (p) => applyPuzzle(p, day))
    },
    'POST /api/lesson': async (req) => {
      const me = await auth(req)
      limit(`lesson:${me.id}`, 60, 60e3)
      const b = await body(req), lesson = lessonOf(String(b.id))
      if (!lesson) throw new HttpError(400, 'Pelajaran ini tidak ditemukan')
      if (!lessonSolved(lesson, b.answers)) throw new HttpError(400, 'Jawabannya belum tepat')
      return store.edit(me.id, (p) => applyLesson(p, lesson.id))
    },
    'GET /api/friends': async (req) => friendsOf(await auth(req)),
    'POST /api/friends': async (req) => {
      const me = await auth(req)
      limit(`friend:${me.id}`, 30, 600e3)
      const b = await body(req)
      const id = b.code !== undefined ? await store.byCode(String(b.code).trim().toUpperCase()) : idOf(b.id)
      if (!id || !(await store.get(id))) throw new HttpError(404, 'Pemain tidak ditemukan. Periksa lagi kodenya.')
      if (id === me.id) throw new HttpError(400, 'Itu kodemu sendiri. Bagikan ke temanmu.')
      const before = await store.relation(me.id, id), out = await store.addFriend(me.id, id)
      if (out === 'full') throw new HttpError(400, 'Daftar temanmu sudah penuh')
      if (out === 'blocked') throw new HttpError(403, 'Pemain ini tidak bisa ditambahkan')
      // Pemain baru yang memasukkan kode temannya sendiri, misalnya di aplikasi Android, juga dihitung diajak.
      if (b.code !== undefined) await store.bank.invite(me.id, id)
      await befriended(id, out, before, me)
      return friendsOf(me)
    },
    'GET /api/invites': async (req) => { const me = await auth(req); await reward(me.id); return store.bank.invites(me.id) },
    /** Pemain membuka tautan ajakan: dicatat bila akunnya baru, dan permintaan berteman ikut dikirim. */
    'POST /api/invites': async (req) => {
      const me = await auth(req)
      limit(`friend:${me.id}`, 30, 600e3)
      const id = await store.byCode(String((await body(req)).code).trim().toUpperCase()), host = id && (await store.get(id))
      if (!host) throw new HttpError(404, 'Pemain tidak ditemukan. Periksa lagi kodenya.')
      if (host.id === me.id) throw new HttpError(400, 'Itu kodemu sendiri. Bagikan ke temanmu.')
      const counted = await store.bank.invite(me.id, host.id), before = await store.relation(me.id, host.id)
      if (before === 'none' || before === 'incoming') { const out = await store.addFriend(me.id, host.id); if (out === 'sent' || out === 'friend') await befriended(host.id, out, before, me) }
      return { counted, name: host.name }
    },
    'POST /api/friends/remove': async (req) => {
      const me = await auth(req), id = idOf((await body(req)).id)
      await store.dropFriend(me.id, id)
      hub.nudge(id)
      return friendsOf(me)
    },
    'GET /api/season': () => store.champions(),
    'GET /api/collection/hall': () => store.hall(),
    'GET /api/player': async (req, q) => {
      const t = tokenOf(req), me = t ? await store.byToken(t) : null, id = idOf(q.get('id'))
      const p = await store.get(id)
      if (!p) throw new HttpError(404, 'Pemain tidak ditemukan')
      const [relation, club, hall, chat] = await Promise.all([me ? store.relation(me.id, id) : Promise.resolve<Relation>('none'), store.clubOf(id), store.engraving(id), !!me && me.id !== id && store.mayChallenge(me.id, id)])
      const view: PlayerView = {
        card: { id, name: p.name, xp: p.xp, cp: p.cp, frame: p.frame, title: p.title, grade: gradeOf(p), honor: honorOf(p) }, stats: p.stats, achievements: Object.keys(p.achievements), bestStreak: p.bestStreak,
        cpPeak: p.cpPeak, createdAt: p.createdAt, history: p.history.slice(0, 10), status: hub.status(id), reach: relation === 'friend' && (await reachable([id])).has(id), relation, club, hall, chat,
      }
      return view
    },
    'GET /api/game': async (_req, q) => {
      const g = await store.game(idOf(q.get('id')), idOf(q.get('u')))
      if (!g) throw new HttpError(404, 'Pertandingan ini tidak ditemukan')
      return g
    },
    'GET /api/clubs': async (req, q) => {
      const me = await auth(req)
      const [mine, top] = await Promise.all([store.clubOf(me.id), store.clubs((q.get('q') ?? '').trim().slice(0, 24))])
      return { mine: mine?.id ?? null, top } satisfies Clubs
    },
    'GET /api/club': async (req, q) => { const me = await auth(req); return viewClub(idOf(q.get('id')), me.id) },
    'POST /api/clubs': async (req) => {
      const me = await auth(req)
      limit(`club:${me.id}`, 5, 3600e3)
      const b = await body(req), name = cleanText(b.name, 3, 24), blurb = cleanText(b.blurb ?? '', 0, 120)
      if (!name) throw new HttpError(400, 'Nama klub harus 3 sampai 24 karakter')
      if (blurb === null) throw new HttpError(400, 'Keterangan klub paling banyak 120 karakter')
      if (await store.clubOf(me.id)) throw new HttpError(400, 'Kamu sudah punya klub. Keluar dulu untuk membuat yang baru.')
      const id = await store.createClub(me.id, { name, blurb, crest: CRESTS.includes(b.crest as any) ? String(b.crest) : CRESTS[0] })
      if (!id) throw new HttpError(409, 'Nama klub itu sudah dipakai')
      return viewClub(id, me.id)
    },
    'POST /api/clubs/join': async (req) => {
      const me = await auth(req), id = idOf((await body(req)).id)
      limit(`join:${me.id}`, 20, 600e3)
      const out = await store.joinClub(me.id, id)
      if (out !== 'ok') throw new HttpError(400, { full: 'Klub ini sudah penuh', gone: 'Klub ini sudah tidak ada', member: 'Kamu sudah punya klub. Keluar dulu untuk pindah.' }[out])
      return viewClub(id, me.id)
    },
    'POST /api/clubs/leave': async (req) => { await store.leaveClub((await auth(req)).id); return {} },
    'POST /api/clubs/kick': async (req) => {
      const me = await auth(req)
      if (!(await store.kick(me.id, idOf((await body(req)).id)))) throw new HttpError(403, 'Hanya ketua yang bisa mengeluarkan anggota')
      return viewClub((await store.clubOf(me.id))!.id, me.id)
    },
  }

  /* Pesan antarpemain dan kabar sistem. */
  const { chats } = store
  routes['GET /api/inbox'] = async (req) => {
    const me = await auth(req)
    const [list, news, blocked] = await Promise.all([chats.list(me.id), chats.notices(me.id), chats.blocked(me.id)])
    return { chats: list.map((c) => ({ ...c, card: { ...c.card, status: hub.status(c.card.id) } })), notices: news.list, unread: news.unread, blocked } satisfies Inbox
  }
  routes['GET /api/chat'] = async (req, q) => {
    const me = await auth(req), id = idOf(q.get('id')), before = Number(q.get('before') ?? 0), [card] = await store.cards([id])
    if (!card || id === me.id) throw new HttpError(404, 'Pemain tidak ditemukan')
    const [page, open, block] = await Promise.all([chats.lines(me.id, id, Number.isSafeInteger(before) && before > 0 ? before : undefined), store.mayChallenge(me.id, id), chats.blocks(me.id, id)])
    return { card: { ...card, status: hub.status(id) }, ...page, open, blocked: block.mine } satisfies ChatView
  }
  routes['POST /api/chat'] = async (req) => {
    const me = await auth(req)
    limit(`chat:${me.id}`, 30, 60e3)
    const b = await body(req), to = idOf(b.to), text = cleanChat(b.text, CHAT_MAX)
    if (!text) throw new HttpError(400, `Pesan harus 1 sampai ${CHAT_MAX} karakter`)
    if (to === me.id || !(await store.mayChallenge(me.id, to))) throw new HttpError(403, 'Kamu hanya bisa berkirim pesan dengan teman atau anggota klubmu')
    const line = await chats.send(me.id, to, text)
    hub.tell(to, { t: 'chat', from: me.id, name: me.name, text: [...text].slice(0, 80).join('') })
    void o.push?.chat(to, me, text).catch((e) => console.error('Notifikasi pesan gagal:', e))
    return line
  }
  routes['POST /api/chat/seen'] = async (req) => {
    const me = await auth(req), b = await body(req)
    if (b.id === SYSTEM) await chats.seenNotices(me.id)
    else { const upTo = Number(b.upTo); if (!Number.isSafeInteger(upTo)) throw new HttpError(400, 'Data tidak terbaca'); await chats.seen(me.id, idOf(b.id), upTo) }
    return {}
  }
  routes['POST /api/chat/block'] = async (req) => {
    const me = await auth(req), b = await body(req), id = idOf(b.id)
    limit(`block:${me.id}`, 30, 600e3)
    if (id === me.id || !(await store.get(id))) throw new HttpError(404, 'Pemain tidak ditemukan')
    await chats.block(me.id, id, b.on === true)
    hub.nudge(me.id); hub.nudge(id)
    return {}
  }

  /** Melaporkan lawan di satu pertandingan, atau pemain dari profilnya. Yang dilaporkan tidak diberi tahu. */
  routes['POST /api/report'] = async (req) => {
    const me = await auth(req)
    limit(`report:${me.id}`, 10, 3600e3)
    const b = await body(req), reason = REPORT_REASONS.find((r) => r === b.reason), note = cleanText(b.note ?? '', 0, REPORT_NOTE), game = b.game === undefined ? null : idOf(b.game)
    if (!reason) throw new HttpError(400, 'Pilih alasan laporannya')
    if (note === null) throw new HttpError(400, 'Catatan paling banyak 200 karakter')
    const target = game ? await store.fair.foe(game, me.id) : idOf(b.id)
    if (!target || !(await store.get(target))) throw new HttpError(404, 'Pemain tidak ditemukan')
    if (target === me.id) throw new HttpError(400, 'Kamu tidak bisa melaporkan dirimu sendiri')
    await store.fair.report({ by: me.id, target, game, reason, note })
    inspector?.add()
    return {}
  }

  /* Notifikasi HP. Tiap perangkat mendaftar sendiri beserta pilihannya. */
  const ringer = () => { if (!o.push) throw new HttpError(503, 'Notifikasi belum tersedia di server ini'); return o.push }
  routes['GET /api/push'] = async () => { const { key, fcm } = ringer(); return { key, fcm } }
  routes['POST /api/push'] = async (req) => {
    const me = await auth(req)
    ringer(); limit(`push:${me.id}`, 60, 600e3)
    const d = parseDevice(await body(req))
    if (!d) throw new HttpError(400, 'Perangkat ini tidak bisa menerima notifikasi')
    await store.devices.save(hash(tokenOf(req)!), me.id, d)
    return {}
  }
  routes['POST /api/push/off'] = async (req) => { const me = await auth(req); await store.devices.forget(me.id, String((await body(req)).address)); return {} }
  routes['POST /api/push/test'] = async (req) => {
    const me = await auth(req)
    limit(`pushtest:${me.id}`, 5, 600e3)
    if (!(await ringer().test(me.id, String((await body(req)).address)))) throw new HttpError(404, 'Perangkat ini belum terdaftar. Matikan lalu nyalakan lagi notifikasinya.')
    return {}
  }

  /** Semua perubahan turnamen: jalankan, lalu kirim keadaan terbarunya. */
  const cupRoute = (path: string, run: (me: Profile, b: Record<string, unknown>) => Promise<unknown>) => {
    routes[`POST /api/cups${path}`] = async (req) => {
      const me = await auth(req)
      limit(`cup:${me.id}`, 60, 60e3)
      const b = await body(req)
      return cups.view(String((await run(me, b)) ?? idOf(b.id)), me.id)
    }
  }
  const clubId = async (me: Profile) => (await store.clubOf(me.id))?.id ?? null
  routes['GET /api/cups'] = async (req) => store.cups((await auth(req)).id)
  routes['GET /api/cup'] = async (req, q) => cups.view(String(q.get('id') ?? '').slice(0, 64), (await auth(req)).id)
  cupRoute('', async (me, b) => {
    const rules = cupRules(b), club = await clubId(me)
    if (rules.access === 'klub' && !club) throw new HttpError(400, 'Kamu belum punya klub')
    return cups.create(me.id, rules, rules.access === 'klub' ? club : null)
  })
  cupRoute('/join', async (me, b) => cups.join(String(b.id).slice(0, 64), me.id, await clubId(me)))
  cupRoute('/drop', (me, b) => cups.drop(idOf(b.id), me.id, idOf(b.who ?? me.id)))
  cupRoute('/start', (me, b) => cups.start(idOf(b.id), me.id))
  cupRoute('/cancel', (me, b) => cups.cancel(idOf(b.id), me.id))
  cupRoute('/ready', (me, b) => cups.ready(idOf(b.id), me.id, b.on === true))
  cupRoute('/settle', (me, b) => cups.settle(idOf(b.id), me.id, idOf(b.player), String(b.win)))

  /* Saldo, Shop, Magic Roulette, dan Market. */
  const { bank } = store
  routes['GET /api/wallet'] = async (req) => bank.wallet(await auth(req))
  routes['GET /api/ledger'] = async (req) => bank.ledger((await auth(req)).id)
  routes['GET /api/roulette'] = async (req, q) => bank.roulette((await auth(req)).id, q.get('event'))
  routes['GET /api/market'] = async (req, q) => { const slot = q.get('slot') ?? ''; return bank.market((await auth(req)).id, /^[a-z]{0,10}$/.test(slot) ? slot : '') }
  const bankRoute = (path: string, run: (me: Profile, b: Record<string, unknown>, ref: () => string) => Promise<unknown>) => {
    routes[`POST /api/${path}`] = async (req) => {
      const me = await auth(req)
      limit(`bank:${me.id}`, 90, 60e3)
      const b = await body(req)
      return run(me, b, () => idOf(b.ref))
    }
  }
  /** Coin yang dibeli dan barang dagangan harus bisa dibuka lagi, dan akun tamu sekali pakai tidak boleh menjadi pemasok token. */
  const saved = (me: Profile) => { if (me.guest) throw new HttpError(403, 'Simpan akunmu ke email atau Google dulu di Profil') }
  bankRoute('missions/claim', (me, b) => bank.claim(me.id, String(b.id)))
  bankRoute('collection/claim', (me, b) => bank.gift(me.id, Number(b.grade)))
  bankRoute('pass/buy', (me, b, ref) => bank.buyPass(me.id, Number(b.season), ref()))
  bankRoute('pass/claim', (me, b, ref) => bank.claimPass(me.id, Number(b.season), b.level === undefined ? null : { track: String(b.track), level: Number(b.level) }, ref()))
  bankRoute('season/claim', (me, b) => bank.season(me.id, Number(b.no)))
  bankRoute('lesson/claim', (me, b) => bank.chapter(me.id, String(b.chapter)))
  bankRoute('shop/topup', async (me, b) => {
    saved(me)
    if (!(await bank.wallet(me)).topup) throw new HttpError(503, 'Top up belum dibuka')
    if (till) limit(`topup:${me.id}`, 15, 600e3)
    const order = await bank.order(me.id, String(b.pack))
    if (!till) return bank.settleOrder(order.id)
    const url = await till.open({ id: order.id, price: order.price, name: `${order.coin} Coin One` }, `${publicUrl}/auth/bayar${b.app === true ? '/app' : ''}`)
    await bank.orderUrl(order.id, url)
    return { order: order.id, url }
  })
  /** Menanyakan status pesanan ke Midtrans, lalu memasukkan coin bila sudah dibayar. */
  const checkOrder = async (x: Order): Promise<{ status: PayStatus; fresh: boolean }> => {
    if (!till || x.status === 'lunas') return { status: x.status, fresh: false }
    const status = await till.status(x)
    if (status === 'batal') await bank.dropOrder(x.id)
    return { status, fresh: status === 'lunas' && !!(await bank.settleOrder(x.id)) }
  }
  // Dipanggil saat pemain kembali ke Shop, jadi coin tetap masuk walau notifikasinya terlambat.
  bankRoute('shop/check', async (me, b) => {
    limit(`check:${me.id}`, 30, 60e3)
    const id = idOf(b.order), x = await bank.findOrder(id)
    if (!x || x.user !== me.id) throw new HttpError(404, 'Pesanan tidak ditemukan')
    for (const y of await bank.openOrders(me.id)) if (y.id !== id) await checkOrder(y)
    const { status } = await checkOrder(x)
    return { status, coin: x.coin, price: x.price, url: x.url, wallet: await bank.wallet(me) } satisfies OrderView
  })
  /** Hapus akun selamanya. `confirm` dan `id` memastikan ini bukan salah tekan, dan bukan akun lain yang baru dipakai di tab sebelah. */
  routes['POST /api/me/delete'] = async (req) => {
    const me = await auth(req)
    limit(`hapus:${me.id}`, 10, 600e3)
    const b = await body(req)
    if (b.confirm !== 'HAPUS' || b.id !== me.id) throw new HttpError(400, 'Penghapusan akun belum dikonfirmasi')
    for (const x of await bank.openOrders(me.id)) {
      // Midtrans yang sedang terganggu tidak menahan penghapusan; pembayarannya tetap tercatat.
      const fresh = await checkOrder(x).then((r) => r.fresh, () => false)
      if (fresh) { hub.tell(me.id, { t: 'wallet' }); throw new HttpError(409, 'Pembayaranmu baru saja masuk. Periksa saldomu dulu sebelum menghapus akun.') }
    }
    if (!(await hub.release(me.id))) throw new HttpError(409, 'Selesaikan dulu pertandinganmu, lalu hapus akunnya lagi.')
    await cups.quit(me.id)
    await store.leaveClub(me.id)
    await store.erase(me.id)
    return {}
  }
  // Notifikasi Midtrans hanya dipakai sebagai tanda untuk memeriksa; statusnya selalu ditanyakan langsung.
  routes['POST /api/midtrans'] = async (req) => {
    const { order_id: id } = await body(req)
    const x = till && typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? await bank.findOrder(id) : null
    if (x && (await checkOrder(x)).fresh && x.user) await notify(x.user, 'wallet', `Pembayaran diterima. ${x.coin} Coin One masuk ke saldomu.`, '#shop')
    return { ok: true }
  }
  bankRoute('shop/token', (me, b, ref) => bank.buyToken(me.id, String(b.pack), ref()))
  bankRoute('shop/item', (me, b, ref) => bank.buyItem(me.id, String(b.item), b.by === 'token' ? 'token' : 'coin', ref()))
  bankRoute('roulette/spin', (me, b, ref) => bank.spin(me.id, String(b.event ?? eventsNow()[0]?.id), b.n === 10 ? 10 : 1, ref()))
  bankRoute('market/sell', (me, b, ref) => { saved(me); return bank.sell(me.id, String(b.item), Number(b.price), ref()) })
  bankRoute('market/cancel', (me, b) => bank.cancel(me.id, idOf(b.id)))
  bankRoute('market/buy', async (me, b, ref) => {
    saved(me)
    const { sold, ...deal } = await bank.buy(me.id, idOf(b.id), Number(b.price), ref())
    await notify(sold.to, 'wallet', `Itemmu di Market laku. Kamu menerima ${sold.net} Token One.`, '#market')
    return deal
  })

  /* Halaman admin. Setiap permintaan diperiksa di sini; akun lain mendapat jawaban yang sama dengan alamat yang tidak ada. */
  const isAdmin = (p: Profile) => !p.guest && !!p.email && admins.includes(p.email.toLowerCase())
  const admin = async (req: IncomingMessage): Promise<Profile> => {
    const t = tokenOf(req), me = t ? await store.byToken(t) : null
    if (!me || !isAdmin(me)) throw new HttpError(404, 'Tidak ditemukan')
    limit(`admin:${me.id}`, 240, 60e3)
    return me
  }
  const adminRoute = (route: `${'GET' | 'POST'} ${string}`, run: (me: Profile, q: URLSearchParams, b: Record<string, unknown>) => Promise<unknown>) => {
    const [method, path] = route.split(' ')
    routes[`${method} /api/admin/${path}`] = async (req, q) => {
      const me = await admin(req)
      return run(me, q, method === 'POST' ? await body(req) : {})
    }
  }
  adminRoute('GET errors', async () => ({ errors: await store.errors.list(), backups: await store.backups.list(), fresh: await store.backups.fresh(), on: !!o.vault }) satisfies AdminHealth)
  adminRoute('POST errors/done', async (_me, _q, b) => { await store.errors.remove(String(b.key)); return {} })
  const pageOf = (q: URLSearchParams) => Math.min(10000, Math.max(0, Math.trunc(Number(q.get('page'))) || 0))
  /** Dipakai aplikasi untuk menampilkan tautan admin di Profil. */
  routes['GET /api/admin/me'] = async (req) => ({ admin: isAdmin(await auth(req)) })
  adminRoute('GET summary', async () => {
    const s = await store.desk.summary()
    return { ...s, players: { ...s.players, online: hub.online() }, pay: !o.midtrans ? 'tutup' : o.midtrans.live ? 'live' : 'sandbox' } satisfies AdminSummary
  })
  adminRoute('GET players', (_me, q) => store.desk.players((q.get('q') ?? '').trim().slice(0, 120), PLAYER_SORTS.find((s) => s === q.get('sort')) ?? 'baru', pageOf(q)))
  adminRoute('GET player', async (_me, q) => {
    const p = await store.desk.player(idOf(q.get('id')))
    if (!p) throw new HttpError(404, 'Pemain tidak ditemukan')
    return p
  })
  adminRoute('GET ledger', (_me, q) => store.desk.ledger(idOf(q.get('id')), pageOf(q)))
  adminRoute('GET orders', (_me, q) => store.desk.orders({ user: q.get('id') ? idOf(q.get('id')) : '', status: (['menunggu', 'lunas', 'batal'] as OrderStatus[]).find((s) => s === q.get('status')) ?? '' }, pageOf(q)))
  adminRoute('GET log', (_me, q) => store.desk.log(pageOf(q)))
  adminRoute('GET fair', (_me, q) => store.fair.cases(VERDICTS.find((v) => v === q.get('verdict')) ?? null, pageOf(q)))
  adminRoute('POST fair', async (me, _q, b) => {
    const verdict = VERDICTS.find((v) => v === b.verdict), note = cleanText(b.note ?? '', 0, REPORT_NOTE)
    if (!verdict) throw new HttpError(400, 'Data tidak terbaca')
    if (note === null) throw new HttpError(400, 'Catatan paling banyak 200 karakter')
    if (!(await store.fair.decide(me.id, idOf(b.id), verdict, note))) throw new HttpError(404, 'Pemain tidak ditemukan')
    return {}
  })
  adminRoute('POST email', async (me, _q, b) => ({ email: await store.desk.email(me.id, idOf(b.id)) }))
  adminRoute('POST adjust', async (me, _q, b) => {
    const id = idOf(b.id)
    await bank.adjust(me.id, id, { coin: Number(b.coin ?? 0), token: Number(b.token ?? 0) }, String(b.reason ?? ''), idOf(b.ref))
    hub.tell(id, { t: 'wallet', text: 'Saldomu disesuaikan oleh admin ChessOne. Lihat Riwayat saldo di Shop.' })
    return store.desk.player(id)
  })
  // Coin hanya masuk bila Midtrans sendiri menyatakan lunas, sama seperti saat pemain membuka Shop.
  adminRoute('POST order', async (me, _q, b) => {
    const x = await bank.findOrder(idOf(b.id))
    if (!x) throw new HttpError(404, 'Pesanan tidak ditemukan')
    if (!till) throw new HttpError(503, 'Midtrans belum tersambung di server ini')
    const { status, fresh } = await checkOrder(x)
    // Pesanan dari akun yang sudah dihapus tetap tercatat lunas, tanpa coin yang masuk.
    if (fresh && x.user) {
      await store.desk.note({ admin: me.id, user: x.user, action: 'pesanan', coin: x.coin, reason: `Pesanan ${x.id} sudah lunas di Midtrans` })
      hub.tell(x.user, { t: 'wallet', text: `Pembayaran diterima. ${x.coin} Coin One masuk ke saldomu.` })
    }
    return { status, fresh }
  })

  const redirect = (res: ServerResponse, to: string) => { res.writeHead(302, { location: to, 'cache-control': 'no-store' }); res.end() }

  async function handleGoogle(url: URL, res: ServerResponse) {
    if (!google) return redirect(res, `${publicUrl}/`)
    if (url.pathname === '/auth/google/start') {
      const challenge = url.searchParams.get('challenge') ?? ''
      if (!/^[\w-]{43}$/.test(challenge)) return redirect(res, `${publicUrl}/`)
      return redirect(res, google.start(challenge, url.searchParams.get('app') === '1'))
    }
    const out = await google.callback(url.searchParams.get('state') ?? '', url.searchParams.get('code'))
    const code = out?.code ?? 'gagal'
    redirect(res, out?.app ? `${APP_SCHEME}?code=${code}` : `${publicUrl}/#login=${code}`)
  }

  const csp = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  async function serveFile(path: string, req: IncomingMessage, res: ServerResponse) {
    const root = normalize(o.webDir)
    let file = normalize(join(root, path))
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      if (extname(path) && !readLink(path)) { res.writeHead(404); return res.end() }
      file = join(root, 'index.html')
      if (!existsSync(file)) { res.writeHead(404); return res.end('Jalankan `npm run build` dulu.') }
    }
    const page = file === join(root, 'index.html') ? dress(await readFile(file, 'utf8'), await preview(store, path, () => limit(`tautan:${ipOf(req)}`, 60, 60e3)), publicUrl, path) : null
    const hashed = file.includes(`${sep}assets${sep}`)
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      // Tautan pribadi tidak perlu muncul di mesin pencari.
      ...(readLink(path) && { 'x-robots-tag': 'noindex' }),
    })
    if (req.method === 'HEAD') return res.end()
    if (page !== null) return res.end(page)
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok') }
      // Dibaca .github/workflows/cadangan.yml, yang mengirim email lewat GitHub bila cadangannya berhenti.
      if (url.pathname === '/healthz/cadangan') { const ok = !!o.vault && (await store.backups.fresh()); res.writeHead(ok ? 200 : 503); return res.end(ok ? 'ok' : 'Cadangan belum ada atau sudah lama') }
      // Halaman bayar Midtrans kembali ke sini. Isi alamatnya tidak dipakai, karena bisa diubah siapa pun.
      if (url.pathname === '/auth/bayar') return redirect(res, `${publicUrl}/#shop`)
      if (url.pathname === '/auth/bayar/app') return redirect(res, `${APP_SCHEME}?bayar=1`)
      if (url.pathname.startsWith('/auth/google/')) return await handleGoogle(url, res)
      if (url.pathname.startsWith('/api/')) {
        // Autentikasi memakai header, bukan cookie, jadi aplikasi Android boleh memanggil dari origin lain.
        res.setHeader('access-control-allow-origin', '*')
        res.setHeader('access-control-allow-headers', 'authorization, content-type')
        res.setHeader('access-control-allow-methods', 'GET, POST, PATCH')
        res.setHeader('cache-control', 'no-store')
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
        const route = routes[`${req.method} ${url.pathname}`]
        if (!route) throw new HttpError(404, 'Tidak ditemukan')
        await hub.wake()
        const out = JSON.stringify(await route(req, url.searchParams))
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(out)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
      const page = legalPage(url.pathname, publicUrl)
      if (page) {
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache', 'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' })
        return res.end(req.method === 'HEAD' ? undefined : page)
      }
      let path: string
      try { path = decodeURIComponent(url.pathname) } catch { res.writeHead(400); return res.end() }
      await serveFile(path === '/' ? '/index.html' : path, req, res)
    } catch (e) {
      const known = e instanceof HttpError || e instanceof EmailError || e instanceof CupError || e instanceof BankError || e instanceof PayError, status = e instanceof HttpError || e instanceof EmailError ? e.status : e instanceof PayError ? 503 : known ? 400 : 500
      if (!known) console.error(e)
      if (res.headersSent) return res.destroy()
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: known ? e.message : 'Server sedang bermasalah. Coba lagi sebentar.' }))
    }
  })

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 })
  wss.on('connection', (ws) => {
    let alive = true
    ws.on('pong', () => { alive = true })
    const ping = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping() }, 20000)
    ws.on('close', () => clearInterval(ping))
    hub.attach(ws)
  })

  return {
    server,
    cups,
    async close() {
      clearInterval(watch); clearInterval(bell); clearInterval(guard); clearInterval(broom); clearInterval(stay)
      await Promise.all([hub.stop(), inspector?.stop()])
      for (const c of wss.clients) c.terminate()
      await new Promise((r) => { server.close(r); server.closeAllConnections() })
      await bot.close()
    },
  }
}
