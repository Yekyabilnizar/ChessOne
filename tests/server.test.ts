import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import type { ClientMsg, GameView, ServerMsg, TableView } from '../src/shared/protocol'
import { dayNumber, type Profile } from '../src/shared/progress'
import { CHAPTERS, LESSON_XP, stepDone, stepHint, type Lesson } from '../src/shared/lessons'
import { dailyPuzzle } from '../src/shared/puzzles'

let store: Store, app: ReturnType<typeof createApp>, fake: Server, base = '', sub = 'g-1'

/** Google tiruan: menukar kode apa pun dengan id_token untuk `sub`. */
beforeAll(async () => {
  fake = createServer((q, r) => {
    if (q.url?.startsWith('/mail/')) {
      let raw = ''
      q.on('data', (d) => { raw += d }).on('end', () => {
        const b = JSON.parse(raw), ok = q.url === '/mail/email-otp/send-verification-otp' || b.otp === '123456'
        r.writeHead(ok ? 200 : 400, { 'content-type': 'application/json' }).end(JSON.stringify(ok ? { user: { email: b.email } } : { code: 'INVALID_OTP' }))
      })
      return
    }
    const claims = { iss: 'https://accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, sub, given_name: 'Sari' }
    r.setHeader('content-type', 'application/json')
    r.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }))
  })
  await new Promise<void>((r) => fake.listen(0, r))
  store = await openStore(undefined, 'memory://')
  app = createApp({
    store, webDir: '/nonexistent', emailUrl: `http://localhost:${(fake.address() as AddressInfo).port}/mail`, publicUrl: 'http://web.test', hub: { botAfterMs: 400, awayMs: 300, table: { pace: 0, turnMs: 1500, holdMs: 400 } },
    google: { clientId: 'cid', clientSecret: 's', tokenUrl: `http://localhost:${(fake.address() as AddressInfo).port}/` },
  })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close(); fake.close() })

const api = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await fetch(base + path, { method, headers: { ...(token && { authorization: `Bearer ${token}` }) }, ...(body !== undefined && { body: JSON.stringify(body) }) })
  return { status: r.status, body: (await r.json()) as any }
}
const guest = async (name: string) => (await api('POST', '/api/auth/guest', { name })).body as { token: string; profile: Profile }

class Player {
  log: ServerMsg[] = []; ws: WebSocket; wake: (() => void)[] = []
  constructor(public token: string) {
    this.ws = new WebSocket(base.replace('http', 'ws') + '/ws')
    this.ws.on('open', () => this.send({ t: 'auth', token }))
    this.ws.on('message', (d) => { this.log.push(JSON.parse(String(d))); this.wake.splice(0).forEach((f) => f()) })
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)) }
  async until<T extends ServerMsg['t']>(t: T, ok: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true): Promise<Extract<ServerMsg, { t: T }>> {
    for (const end = Date.now() + 8000; Date.now() < end;) {
      const m = this.log.find((x) => x.t === t && ok(x as any))
      if (m) return m as any
      await new Promise<void>((r) => { this.wake.push(r); setTimeout(r, 200) })
    }
    throw new Error(`Tidak menerima ${t}`)
  }
  game = (ok: (g: GameView) => boolean) => this.until('game', (m) => ok(m.game)).then((m) => m.game)
}
const join = async (name: string) => { const p = new Player((await guest(name)).token); await p.until('ready'); return p }

/** Seperti join, tetapi tanpa lewat batas jumlah akun tamu per alamat. */
const seat = async (name: string) => { const p = new Player((await store.guest(name)).token); await p.until('ready'); return p }

/** Memainkan skakmat tercepat (hitam menang) dan mengembalikan [putih, hitam]. */
async function foolsMate(a: Player, b: Player) {
  const start = await a.game((g) => !g.over && g.moves.length === 0)
  const [w, bl] = start.you === 'w' ? [a, b] : [b, a]
  for (const [i, uci] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
    const p = i % 2 ? bl : w
    await p.game((g) => g.id === start.id && g.moves.length === i)
    p.send({ t: 'move', id: start.id, uci })
  }
  return [w, bl]
}

describe('akun', () => {
  it('membuat tamu, mengganti nama, dan menolak papan terkunci', async () => {
    const { token } = await guest('Budi')
    expect((await api('PATCH', '/api/me', { name: 'Budi Jago' }, token)).body.name).toBe('Budi Jago')
    expect((await api('PATCH', '/api/me', { board: 'majapahit' }, token)).status).toBe(403)
    expect((await api('GET', '/api/me', undefined, 'palsu')).status).toBe(401)
    expect((await api('POST', '/api/auth/guest', { name: 'x' })).status).toBe(400)
  })
  it('pertandingan offline dihitung sekali dan klaim palsu diabaikan', async () => {
    const { token } = await guest('Citra')
    const g = { id: 'offline-0001', mode: 'classic', versus: 'bot', botLevel: 2, color: 'b', result: 'win', reason: 'checkmate', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], at: new Date().toISOString() }
    const once = (await api('POST', '/api/games', { games: [g] }, token)).body
    expect(once.xp).toBe(50)
    const again = (await api('POST', '/api/games', { games: [g, { ...g, id: 'offline-0002', color: 'w' }] }, token)).body
    expect(again.xp).toBe(50)
  })
  it('login email menyimpan kemajuan tamu dan membukanya lagi di perangkat lain', async () => {
    const g = await guest('Fajar'), email = 'Fajar@Contoh.id'
    const verify = (code: string, token?: string, to = email) => api('POST', '/api/auth/email/verify', { email: to, code }, token)
    expect((await api('POST', '/api/auth/email', { email: 'bukan email' })).status).toBe(400)
    expect((await api('POST', '/api/auth/email', { email })).status).toBe(200)
    expect((await verify('000000', g.token)).status).toBe(400)
    const up = (await verify('123456', g.token)).body
    expect(up).toMatchObject({ fresh: false, profile: { id: g.profile.id, name: 'Fajar', guest: false, email: 'fajar@contoh.id' } })
    expect((await verify('123456')).body.profile.id).toBe(g.profile.id)
    // Alamat email tidak pernah terlihat pemain lain.
    expect(JSON.stringify((await api('GET', `/api/player?id=${g.profile.id}`)).body)).not.toContain('contoh.id')
    const baru = (await verify('123456', undefined, 'lain@contoh.id')).body
    expect(baru.fresh).toBe(true)
    // Akun yang sudah punya email tidak berpindah ke email lain.
    expect((await verify('123456', up.token, 'ketiga@contoh.id')).body.profile.id).not.toBe(g.profile.id)
  })
  it('pencarian classic: waktu bebas cocok dengan waktu apa pun, dan pemain lain melihatnya', async () => {
    const [a, b, c] = [await seat('Cari A'), await seat('Cari B'), await seat('Cari C')]
    a.send({ t: 'queue', mode: 'classic', minutes: 3 }); await a.until('queued')
    await c.until('seeks', (m) => m.list.some((s) => s.name === 'Cari A' && s.minutes === 3))
    b.send({ t: 'queue', mode: 'classic', minutes: 30 }); await c.until('seeks', (m) => m.list.length === 2)
    expect(b.log.some((m) => m.t === 'game')).toBe(false)
    c.send({ t: 'queue', mode: 'classic', minutes: 0 })
    expect((await c.game(() => true)).minutes).toBe(3)
    b.send({ t: 'cancel' }); await b.until('seeks', (m) => m.list.length === 0)
    for (const p of [a, b, c]) p.ws.close()
  })
  it('login Google menaikkan akun tamu dan hanya bisa ditukar pemilik verifier', async () => {
    const login = async (token?: string, verifier = 'rahasia-perangkat', use = verifier) => {
      const challenge = createHash('sha256').update(verifier).digest('base64url')
      const s = await fetch(`${base}/auth/google/start?challenge=${challenge}`, { redirect: 'manual' })
      const state = new URL(s.headers.get('location')!).searchParams.get('state')
      const c = await fetch(`${base}/auth/google/callback?state=${state}&code=abc`, { redirect: 'manual' })
      const loc = c.headers.get('location')!
      expect(loc).toMatch(/^http:\/\/web\.test\/#login=/)
      return api('POST', '/api/auth/exchange', { code: loc.split('login=')[1], verifier: use }, token)
    }
    const g = await guest('Dewi')
    expect((await login(g.token, 'benar', 'salah')).status).toBe(400)
    const up = (await login(g.token)).body
    expect(up.profile).toMatchObject({ id: g.profile.id, guest: false, name: 'Dewi' })
    const other = await guest('Eko')
    expect((await login(other.token)).body.profile.id).toBe(g.profile.id)
    sub = 'g-2'
    expect((await login()).body.profile).toMatchObject({ guest: false, name: 'Sari' })
  })
})

describe('pertandingan online', () => {
  it('ranked mempertemukan dua pemain dan mengubah Chess Point', async () => {
    const [a, b] = await Promise.all([join('Fajar'), join('Gita')])
    a.send({ t: 'queue', mode: 'ranked' }); await a.until('queued')
    b.send({ t: 'queue', mode: 'ranked' })
    const [loser, winner] = await foolsMate(a, b)
    const w = await winner.until('result'), l = await loser.until('result')
    expect(w.gain).toMatchObject({ cp: 45, xp: 100 })
    expect(l.gain).toMatchObject({ cp: 0, xp: 30 })
    const board = (await api('GET', '/api/leaderboard', undefined, winner.token)).body
    expect(board.top[0]).toMatchObject({ cp: 45, me: true })
    expect(board.rank).toBe(1)
  })
  it('room teman lewat kode, tanpa Chess Point, lalu tanding ulang', async () => {
    const [a, b] = await Promise.all([join('Hana'), join('Indra')])
    a.send({ t: 'room', minutes: 10 })
    const { code } = await a.until('room')
    b.send({ t: 'join', code: 'SALAH' }); await b.until('error')
    b.send({ t: 'join', code: code.toLowerCase() })
    const [w, bl] = await foolsMate(a, b)
    expect((await bl.until('result')).gain).toMatchObject({ cp: 0, xp: 80 })
    const first = (await w.game((g) => !!g.over)).id
    w.send({ t: 'rematch' }); await bl.game((g) => !!g.rematch.offeredBy)
    bl.send({ t: 'rematch' })
    expect((await w.game((g) => g.id !== first)).you).toBe('b')
  })
  it('kode room tetap berlaku saat pembuatnya terputus, dan mulai begitu dia kembali', async () => {
    const [a, b] = await Promise.all([seat('Nila'), seat('Oki')])
    a.send({ t: 'room', minutes: 10 })
    const { code } = await a.until('room')
    a.send({ t: 'join', code }); await a.until('error', (m) => /milikmu/.test(m.text))
    a.ws.close()
    await new Promise((r) => setTimeout(r, 100))
    b.send({ t: 'join', code: ` ${code.toLowerCase()} ` })
    expect(await b.until('waiting')).toMatchObject({ name: 'Nila', minutes: 10 })
    const back = new Player(a.token)
    const g = await back.game(() => true)
    expect((await b.game(() => true)).id).toBe(g.id)
    const c = await seat('Putu')
    c.send({ t: 'join', code }); await c.until('error', (m) => /tidak ditemukan/.test(m.text))
  })
  it('kode room muncul lagi saat pembuatnya kembali, dan mati setelah dibatalkan', async () => {
    const [a, b] = await Promise.all([seat('Rani'), seat('Seno')])
    a.send({ t: 'room', minutes: 3 })
    const { code } = await a.until('room')
    a.ws.close()
    const back = new Player(a.token)
    expect((await back.until('room')).code).toBe(code)
    back.send({ t: 'cancel' }); await back.until('idle')
    await new Promise((r) => setTimeout(r, 100))
    b.send({ t: 'join', code }); await b.until('error', (m) => /tidak ditemukan/.test(m.text))
  })
  it('menolak langkah ilegal dan langkah di luar giliran', async () => {
    const [a, b] = await Promise.all([join('Joko'), join('Kiki')])
    a.send({ t: 'queue', mode: 'classic', minutes: 3 }); b.send({ t: 'queue', mode: 'classic', minutes: 3 })
    const s = await a.game(() => true)
    const [w, bl] = s.you === 'w' ? [a, b] : [b, a]
    bl.send({ t: 'move', id: s.id, uci: 'e7e5' }); w.send({ t: 'move', id: s.id, uci: 'e2e5' })
    w.send({ t: 'move', id: s.id, uci: 'e2e4' })
    expect((await bl.game((g) => g.moves.length > 0)).moves).toEqual(['e2e4'])
  })
  it('bisa menyambung lagi, dan kalah bila pergi terlalu lama', async () => {
    const [a, b] = await Promise.all([join('Lala'), join('Mamat')])
    a.send({ t: 'queue', mode: 'classic', minutes: 30 }); b.send({ t: 'queue', mode: 'classic', minutes: 30 })
    const s = await a.game(() => true)
    a.ws.close()
    await b.game((g) => g.opponentAway)
    const a2 = new Player(a.token)
    expect((await a2.game(() => true)).id).toBe(s.id)
    a2.ws.close()
    expect((await b.game((g) => !!g.over)).over).toMatchObject({ reason: 'abandon' })
  })
})

describe('komunitas', () => {
  const make = async (name: string) => { const g = await guest(name), p = new Player(g.token); await p.until('ready'); return Object.assign(p, { id: g.profile.id }) }

  it('menghubungkan teman lewat kode lalu mempertandingkan tantangan', async () => {
    const [a, b] = [await make('Ani'), await make('Beni')]
    expect((await api('POST', '/api/friends', { code: 'SALAH1' }, a.token)).status).toBe(404)
    a.send({ t: 'challenge', to: b.id, minutes: 10 })
    expect((await a.until('error')).text).toContain('teman')
    const code = (await api('GET', '/api/friends', undefined, b.token)).body.code
    expect((await api('POST', '/api/friends', { code: code.toLowerCase() }, a.token)).body.outgoing).toHaveLength(1)
    expect((await b.until('social', (m) => !!m.text)).text).toContain('Ani')
    const f = (await api('POST', '/api/friends', { id: a.id }, b.token)).body
    expect(f.friends[0]).toMatchObject({ name: 'Ani', status: 'online' })
    expect((await api('GET', `/api/player?id=${b.id}`, undefined, a.token)).body.relation).toBe('friend')
    a.send({ t: 'challenge', to: b.id, minutes: 10 })
    const c = await b.until('challenged')
    b.send({ t: 'answer', from: c.from, ok: true })
    const g = await a.game((x) => x.moves.length === 0)
    expect([g.white.name, g.black.name].sort()).toEqual(['Ani', 'Beni'])
    const [w] = await foolsMate(a, b) as [typeof a, typeof a]
    await w.until('result')
    const shared = await api('GET', `/api/game?id=${g.id}&u=${w.id}`)
    expect(shared.body).toMatchObject({ winner: 'b', reason: 'checkmate' }); expect(shared.body.moves).toHaveLength(4)
    const week = (await api('GET', '/api/leaderboard?kind=week', undefined, w.token)).body
    expect(week.top.some((r: any) => r.points === 3)).toBe(true)
    a.ws.close(); b.ws.close()
  })

  it('mengatur klub: buat, gabung, keluarkan, dan ganti ketua', async () => {
    const [a, b, c] = [await guest('Ketua'), await guest('Anggota'), await guest('Ketiga')]
    const k = (await api('POST', '/api/clubs', { name: 'Klub Uji', blurb: 'Main sore', crest: 'x' }, a.token)).body
    expect(k).toMatchObject({ name: 'Klub Uji', members: 1, owner: a.profile.id })
    expect((await api('POST', '/api/clubs', { name: 'klub uji' }, b.token)).status).toBe(409)
    for (const p of [b, c]) expect((await api('POST', '/api/clubs/join', { id: k.id }, p.token)).status).toBe(200)
    expect((await api('POST', '/api/clubs/kick', { id: a.profile.id }, b.token)).status).toBe(403)
    expect((await api('POST', '/api/clubs/kick', { id: c.profile.id }, a.token)).body.members).toBe(2)
    await api('POST', '/api/clubs/leave', {}, a.token)
    expect((await api('GET', `/api/club?id=${k.id}`, undefined, b.token)).body.owner).toBe(b.profile.id)
    await api('POST', '/api/clubs/leave', {}, b.token)
    expect((await api('GET', `/api/club?id=${k.id}`, undefined, b.token)).status).toBe(404)
  })

  it('menerima teka-teki harian sekali sehari dan menolak barang yang belum terbuka', async () => {
    const { token } = await guest('Teka'), day = dayNumber(new Date()), q = dailyPuzzle(day)
    expect((await api('POST', '/api/puzzle', { day, moves: ['a1a2'] }, token)).status).toBe(400)
    const p = (await api('POST', '/api/puzzle', { day, moves: q.line }, token)).body
    expect(p).toMatchObject({ xp: 40, puzzle: { streak: 1 } })
    expect((await api('POST', '/api/puzzle', { day, moves: q.line }, token)).body.xp).toBe(40)
    expect((await api('PATCH', '/api/me', { title: 'teka1' }, token)).body.title).toBe('teka1')
    expect((await api('PATCH', '/api/me', { suit: 'gading' }, token)).status).toBe(403)
    expect((await api('PATCH', '/api/me', { scene: 'malam' }, token)).status).toBe(403)
    expect((await api('PATCH', '/api/me', { scene: 'senja' }, token)).body.scene).toBe('senja')
  })

  it('menjalankan turnamen dari pendaftaran sampai juara', async () => {
    const all = [await make('Satu'), await make('Dua'), await make('Tiga'), await make('Empat')], [host, ...rest] = all
    const rules = { name: 'Piala Uji', format: 'gugur', minutes: 10, window: 15, size: 4, rounds: 3, access: 'kode' }
    expect((await api('POST', '/api/cups', { ...rules, minutes: 7 }, host.token)).status).toBe(400)
    const cup = (await api('POST', '/api/cups', rules, host.token)).body
    expect((await api('POST', '/api/cups/join', { id: cup.id }, rest[0].token)).status).toBe(400)
    for (const p of rest) expect((await api('POST', '/api/cups/join', { id: cup.code }, p.token)).status).toBe(200)
    expect((await api('POST', '/api/cups/start', { id: cup.id }, rest[0].token)).status).toBe(400)
    let v = (await api('POST', '/api/cups/start', { id: cup.id }, host.token)).body
    expect(v.rounds[0].matches).toHaveLength(2)
    for (let round = 0; round < 2; round++) {
      for (const m of v.rounds[round].matches) {
        const [w, b] = [m.w, m.b].map((id: string) => all.find((p) => p.id === id)!)
        for (const p of [w, b]) p.log = []
        for (const p of [w, b]) expect((await api('POST', '/api/cups/ready', { id: cup.id, on: true }, p.token)).status).toBe(200)
        expect((await w.game((g) => !g.over)).cup).toMatchObject({ id: cup.id })
        await foolsMate(w, b)
        await w.game((g) => !!g.over && !g.rematch.possible)
        await b.until('cup', () => true)
      }
      for (let i = 0; i < 40; i++) { v = (await api('GET', `/api/cup?id=${cup.id}`, undefined, host.token)).body; if (v.rounds.length > round + 1 || v.status === 'selesai') break; await new Promise((r) => setTimeout(r, 50)) }
    }
    expect(v.status).toBe('selesai')
    const champ = all.find((p) => p.id === v.champion)!
    expect((await api('GET', '/api/me', undefined, champ.token)).body).toMatchObject({ cups: 1, achievements: { juara: expect.any(String) } })
    for (const p of all) p.ws.close()
  })

  it('memulai turnamen terjadwal dan memutuskan ronde yang lewat batas', async () => {
    const [a, b, c] = [await guest('Jadwal'), await guest('Hadir'), await guest('Absen')]
    const cup = (await api('POST', '/api/cups', { name: 'Terjadwal', format: 'liga', minutes: 3, window: 15, size: 8, access: 'umum', startAt: new Date(Date.now() + 5000).toISOString() }, a.token)).body
    for (const p of [b, c]) await api('POST', '/api/cups/join', { id: cup.id }, p.token)
    expect((await api('GET', '/api/cups', undefined, c.token)).body.some((r: any) => r.id === cup.id && r.joined === 3 && r.mine)).toBe(true)
    await app.cups.tick(Date.now() + 6000)
    expect((await api('GET', `/api/cup?id=${cup.id}`, undefined, a.token)).body.status).toBe('jalan')
    for (let i = 1; i < 5; i++) await app.cups.tick(Date.now() + i * 3600e3)
    expect((await api('GET', `/api/cup?id=${cup.id}`, undefined, a.token)).body.status).toBe('selesai')
  })
})

describe('Ludo dan Ular Tangga online', () => {
  const last = (p: Player) => (p.log.findLast((m) => m.t === 'table') as Extract<ServerMsg, { t: 'table' }> | undefined)?.table ?? null
  const table = (p: Player, ok: (t: TableView) => boolean) => p.until('table', (m) => !!m.table && ok(m.table)).then((m) => m.table!)
  /** Bermain sampai selesai: kocok saat giliran sendiri, lalu jalankan bidak pertama yang boleh. */
  async function playOut(ps: Player[], round = 1) {
    const { options } = await import('../src/shared/selingan'), sent = new Map<Player, number>()
    for (const end = Date.now() + 20000; Date.now() < end;) {
      for (const p of ps) {
        const t = last(p), m = t?.match
        if (!t || !m || t.round !== round || m.winner !== null || m.turn !== t.you || sent.get(p) === m.n) continue
        sent.set(p, m.n)
        if (m.dice === null) p.send({ t: 'roll', n: m.n }); else p.send({ t: 'step', n: m.n, piece: options(m)[0] })
      }
      if (ps.every((p) => last(p)?.round === round && last(p)?.match?.winner != null)) return
      await new Promise((r) => setTimeout(r, 105)) // di bawah batas pesan per detik
    }
    throw new Error('Permainan tidak selesai')
  }

  it('dua pencari meja yang sama dipertemukan, bermain sampai selesai, lalu main lagi', async () => {
    const [a, b] = [await seat('Ani'), await seat('Budi')]
    a.send({ t: 'table', kind: 'ular', size: 2, pawns: 4, open: true })
    await table(a, (t) => !t.match)
    b.send({ t: 'table', kind: 'ular', size: 2, pawns: 4, open: true })
    const [ta, tb] = [await table(a, (t) => !!t.match), await table(b, (t) => !!t.match)]
    expect(ta.code).toBe(tb.code); expect(ta.you).not.toBe(tb.you); expect(ta.match!.at).toEqual([[1], [1]])
    await playOut([a, b])
    a.send({ t: 'again' }); await table(b, (t) => t.seats.some((s) => s.again))
    b.send({ t: 'again' }); await table(a, (t) => t.round === 2)
    a.ws.close(); b.ws.close()
  }, 30000)

  it('kode teman, kursi kosong diisi komputer, langkah curang ditolak, dan catur menunggu', async () => {
    const [a, b, c] = [await seat('Ani'), await seat('Budi'), await seat('Cici')]
    a.send({ t: 'table', kind: 'ludo', size: 4, pawns: 2, open: false })
    const { code } = await table(a, () => true)
    c.send({ t: 'table', kind: 'ludo', size: 4, pawns: 2, open: true })
    expect((await table(c, () => true)).code).not.toBe(code) // meja pribadi tidak ikut pencarian
    b.send({ t: 'sit', code: code.toLowerCase() })
    await table(a, (t) => t.seats.length === 2)
    b.send({ t: 'fill' }); a.send({ t: 'fill' })
    const t = await table(b, (x) => !!x.match)
    expect(t.seats.map((s) => s.bot).sort()).toEqual([false, false, true, true])
    await table(a, (x) => !!x.match)
    // Mengocok di luar giliran tidak mengubah apa pun; giliran manusia ditahan 1,5 detik oleh server.
    for (const end = Date.now() + 5000; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      const x = last(a)!, m = x.match!
      if (m.dice !== null || x.seats[m.turn].bot) continue
      const other = m.turn === x.you ? b : a
      other.send({ t: 'roll', n: m.n }); await new Promise((r) => setTimeout(r, 200))
      expect(last(a)!.match!.n).toBe(m.n)
      break
    }
    a.send({ t: 'queue', mode: 'classic' }); await new Promise((r) => setTimeout(r, 200))
    expect(a.log.some((m) => m.t === 'queued')).toBe(false)
    c.send({ t: 'sit', code }); await c.until('error', (m) => m.text.includes('sudah penuh'))
    // Satu pemain pergi: komputer meneruskan, yang lain tetap menyelesaikan permainan.
    b.send({ t: 'stand' }); await b.until('table', (m) => m.table === null)
    a.ws.close(); c.ws.close(); b.ws.close()
  }, 30000)

  it('pemain yang terputus kembali ke mejanya, dan giliran yang didiamkan dijalankan sendiri', async () => {
    const a = await seat('Ani')
    a.send({ t: 'table', kind: 'ludo', size: 2, pawns: 2, open: false }); await table(a, () => true)
    a.send({ t: 'fill' })
    const t = await table(a, (x) => !!x.match)
    a.ws.close(); await new Promise((r) => setTimeout(r, 100))
    const back = new Player(a.token), again = await table(back, () => true)
    expect(again.code).toBe(t.code)
    await table(back, (x) => x.match!.turn === x.you && x.match!.dice === null)
    const n = last(back)!.match!.n
    await table(back, (x) => x.match!.n > n + 1)
    // Dua giliran didiamkan: komputer menggantikan sampai pemainnya bilang masih di sini.
    await table(back, (x) => x.seats[x.you].idle)
    const mark = back.log.length
    back.send({ t: 'here' })
    for (const end = Date.now() + 4000; Date.now() < end && !back.log.slice(mark).some((m) => m.t === 'table' && m.table && !m.table.seats[m.table.you].idle);) await new Promise((r) => setTimeout(r, 30))
    expect(back.log.slice(mark).some((m) => m.t === 'table' && m.table && !m.table.seats[m.table.you].idle)).toBe(true)
    back.send({ t: 'stand' }); await back.until('table', (m) => m.table === null)
    back.ws.close()
  }, 30000)
})

it('lawan ikut melihat efek gerak yang dipakai', async () => {
  const [ga, gb] = [await store.guest('Efek A'), await store.guest('Efek B')]
  const a = new Player(ga.token), b = new Player(gb.token); await a.until('ready'); await b.until('ready')
  // Dipasang setelah tersambung: kursi dibaca lagi saat pertandingan dimulai.
  await store.edit(ga.profile.id, (p) => ({ ...p, items: { 'fx.naga': 1 }, fx: 'naga' }))
  a.send({ t: 'room', minutes: 10 }); b.send({ t: 'join', code: (await a.until('room')).code })
  const g = await b.game((x) => !x.over), [me, foe] = g.you === 'w' ? [g.white, g.black] : [g.black, g.white]
  expect([foe.name, foe.fx, me.fx]).toEqual(['Efek A', 'naga', undefined])
  a.send({ t: 'resign' }); await b.game((x) => !!x.over)
})

describe('kelas catur', () => {
  const answers = (l: Lesson) => l.steps.map((s) => { const out: string[] = []; while (!stepDone(s, out)) out.push(stepHint(s, out)!); return out })
  it('XP sekali per pelajaran, hadiah bab sekali per akun, jawaban palsu ditolak', async () => {
    const { token } = await guest('Murid'), c = CHAPTERS[0]
    expect((await api('POST', '/api/lesson', { id: c.lessons[0].id, answers: [['a1h8'], ['a1a5']] }, token)).status).toBe(400)
    expect((await api('POST', '/api/lesson', { id: 'apa-saja', answers: [] }, token)).status).toBe(400)
    for (const l of c.lessons) {
      expect((await api('POST', '/api/lesson/claim', { chapter: c.id }, token)).status).toBe(400)
      for (let i = 0; i < 2; i++) expect((await api('POST', '/api/lesson', { id: l.id, answers: answers(l) }, token)).status).toBe(200)
    }
    const me = (await api('GET', '/api/me', undefined, token)).body as Profile
    expect(me.xp).toBe(c.lessons.length * LESSON_XP)
    const two = await Promise.all([0, 1].map(() => api('POST', '/api/lesson/claim', { chapter: c.id }, token)))
    for (const r of two) { expect(r.status).toBe(200); expect(r.body.wallet).toMatchObject({ coin: 0, token: c.token }) }
    expect(two[0].body.profile.kelas.gifts).toEqual([c.id])
    expect((await api('GET', '/api/ledger', undefined, token)).body).toMatchObject([{ coin: 0, token: c.token, kind: 'kelas', note: c.id }])
  })
})
