import { honorOf } from '../shared/collection'
import { randomInt, randomUUID } from 'node:crypto'
import { Chess } from 'chess.js'
import type { WebSocket } from 'ws'
import type { Bot } from './bot'
import type { Store } from './db'
import type { Push } from './push'
import { createTables, isTableMsg, type TableOptions } from './tables'
import { CLASSIC_MINUTES, EMOTES, RANKED_MINUTES, type ClientMsg, type GameView, type Seat, type Seek, type ServerMsg, type Status } from '../shared/protocol'
import { levelOf, mascotOf, naturalEnd, uciToMove, type Color, type EndReason, type Mode, type Profile } from '../shared/progress'

interface Client { ws: WebSocket; id: string; seat: Seat; game: Game | null; queue: Mode | null; /** Waktu yang dicari; 0 berarti berapa pun. */ minutes: number; /** Berganti setiap kali pencarian dimulai atau dibatalkan. */ search: object | null; queuedAt: number; room: string | null; /** Pembuat room yang sedang ditunggu. */ wait: string | null; dare: { to: string; minutes: number } | null }
interface Player { id: string | null; seat: Seat; away: NodeJS.Timeout | null; isAway: boolean }
interface Game {
  id: string; mode: Mode; minutes: number; chess: Chess; moves: string[]; fens: string[]
  players: Record<Color, Player>
  clocks: Record<Color, number>; since: number; flag: NodeJS.Timeout | null
  drawOffer: Color | null; over: GameView['over']; rematchBy: Color | null; botLevel: number
  cup: GameView['cup']
}
export interface HubOptions { botAfterMs?: number; awayMs?: number; botDelayMs?: number; beatMs?: number; table?: TableOptions; onCup?: (cup: string, game: string, winner: string | null) => Promise<void>; /** Notifikasi HP; true bila pemainnya punya perangkat yang menerima. */ call?: Pick<Push, 'challenge' | 'room'>; /** Dipanggil setelah hasil kedua pemain tersimpan. */ onPlayed?: (player: string) => void }

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const seatOf = (p: Profile): Seat => ({ name: p.name, level: levelOf(p.xp), cp: p.cp, bot: false, frame: p.frame || undefined, title: p.title || undefined, honor: honorOf(p), ...(p.fx && { fx: p.fx }) })
const botLevelFor = (cp: number) => (cp < 100 ? 1 : cp < 300 ? 2 : cp < 700 ? 3 : cp < 1200 ? 4 : 5)

/** Lawan yang waktunya masih ada tetapi bidaknya tidak mungkin mematkan tidak bisa menang karena waktu. */
function canMate(chess: Chess, color: Color) {
  const own = chess.board().flat().filter((s) => s && s.color === color).map((s) => s!.type)
  return own.length > 2 || own.some((t) => t === 'p' || t === 'r' || t === 'q')
}

export function createHub(store: Store, bot: Bot, opts: HubOptions = {}) {
  const botAfterMs = opts.botAfterMs ?? 15000, awayMs = opts.awayMs ?? 45000, botDelayMs = opts.botDelayMs ?? 700, beatMs = opts.beatMs ?? 20000
  const clients = new Map<string, Client>()
  const live = new Map<string, Game>()
  const queues = new Map<Mode, Client[]>()
  /** Teman yang menunggu pembuat room tersambung lagi. */
  const waits = new Map<string, Client>()

  const send = (c: Client | undefined, m: ServerMsg) => { if (c && c.ws.readyState === 1) c.ws.send(JSON.stringify(m)) }
  const clientOf = (p: Player) => (p.id ? clients.get(p.id) : undefined)
  const tables = createTables((id, m) => send(clients.get(id), m), opts.table)
  /** Sedang di tengah pertandingan catur atau permainan selingan. */
  const engaged = (c: Client) => (!!c.game && !c.game.over) || tables.playing(c.id)
  const colorOf = (g: Game, id: string): Color => (g.players.w.id === id ? 'w' : 'b')

  const clocksNow = (g: Game) => {
    const c = { ...g.clocks }
    if (!g.over) c[g.chess.turn()] = Math.max(0, c[g.chess.turn()] - (Date.now() - g.since))
    return c
  }
  const view = (g: Game, you: Color): GameView => ({
    id: g.id, mode: g.mode, minutes: g.minutes, you, white: g.players.w.seat, black: g.players.b.seat, moves: g.moves,
    clocks: clocksNow(g), drawOffer: g.drawOffer, opponentAway: g.players[other(you)].isAway, over: g.over,
    rematch: { possible: !!g.over && !g.cup && g.mode === 'classic' && clientOf(g.players[other(you)])?.game === g, offeredBy: g.rematchBy }, cup: g.cup,
  })
  const push = (g: Game) => {
    for (const c of ['w', 'b'] as const) {
      const cl = clientOf(g.players[c])
      if (cl?.game === g) send(cl, { t: 'game', game: view(g, c) })
    }
  }

  /** Memberi tahu pemain yang tidak sedang bertanding siapa yang mencari lawan; perubahan beruntun digabung. */
  let telling: NodeJS.Timeout | null = null
  const seeks = (): ServerMsg => ({
    t: 'seeks', online: clients.size,
    list: [...queues.values()].flat().slice(0, 20).map((c): Seek => ({ id: c.id, mode: c.queue!, minutes: c.queue === 'ranked' ? RANKED_MINUTES : c.minutes, name: c.seat.name, level: c.seat.level })),
  })
  const tellSeeks = () => { telling ??= setTimeout(() => { telling = null; const m = seeks(); for (const c of clients.values()) if (!c.game || c.game.over) send(c, m) }, 250) }

  /** `keep` untuk koneksi yang putus: room miliknya tetap terbuka. */
  function leaveLobby(c: Client, keep = false) {
    if (c.queue) { queues.set(c.queue, (queues.get(c.queue) ?? []).filter((x) => x !== c)); tellSeeks() }
    c.search = null
    if (c.room && !keep) void store.closeRoom(c.room).catch((e) => console.error('Gagal menutup room:', e))
    if (c.wait && waits.get(c.wait) === c) waits.delete(c.wait)
    if (c.dare) send(clients.get(c.dare.to), { t: 'withdrawn', from: c.id })
    c.queue = null; c.room = null; c.wait = null; c.dare = null
  }

  /** Memastikan perangkat benar-benar masih tersambung; HP yang tertidur bisa tampak online padahal sudah tidak menjawab. */
  const awake = (c: Client) => new Promise<boolean>((done) => {
    const t = setTimeout(() => { c.ws.off('pong', ok); done(false) }, 2500), ok = () => { clearTimeout(t); done(true) }
    c.ws.once('pong', ok); c.ws.ping()
  })

  async function join(c: Client, code: string) {
    const room = await store.room('code', code), free = () => clients.get(c.id) === c && !engaged(c)
    if (!room) return send(c, { t: 'error', text: 'Kode tidak ditemukan. Mungkin sudah dipakai, dibatalkan, atau lewat 24 jam. Minta kode baru.' })
    if (room.host === c.id) return send(c, { t: 'error', text: 'Ini kode milikmu sendiri. Temanmu harus membukanya dengan akun lain.' })
    const host = clients.get(room.host)
    if (host && !(await awake(host))) host.ws.terminate()
    if (!free()) return
    const now = clients.get(room.host)
    if (!now || (now === host && now.ws.readyState !== 1)) {
      leaveLobby(c); c.wait = room.host; waits.set(room.host, c)
      void opts.call?.room(room.host, { id: c.id, name: c.seat.name }).catch((e) => console.error('Notifikasi room gagal:', e))
      return send(c, { t: 'waiting', name: room.name, minutes: room.minutes })
    }
    if (engaged(now)) return send(c, { t: 'error', text: `${room.name} sedang bertanding. Coba lagi sebentar.` })
    if (!(await store.closeRoom(code))) return send(c, { t: 'error', text: 'Kode ini baru saja dipakai pemain lain.' })
    if (now.room === code) now.room = null
    void begin('classic', room.minutes, now, c)
  }

  async function begin(mode: Mode, minutes: number, a: Client, b: Client | null, colors?: { a: Color }, cup: GameView['cup'] = null) {
    for (const c of [a, b]) if (c) leaveLobby(c)
    // CP dan level diambil ulang supaya perhitungan memakai angka terbaru.
    const [pa, pb] = await Promise.all([a, b].map((c) => (c ? store.get(c.id) : null)))
    if (pa) a.seat = seatOf(pa)
    if (b && pb) b.seat = seatOf(pb)
    const busy = [a, b].map((c) => !!c && engaged(c))
    if (busy.some(Boolean)) {
      for (const [i, c] of [a, b].entries()) if (c && !busy[i]) send(c, { t: 'idle' })
      return null
    }
    for (const c of [a, b]) if (c) { leaveLobby(c); tables.stand(c.id) }
    const botLevel = b ? 0 : botLevelFor(a.seat.cp)
    const botSeat: Seat = { name: `Bot ${mascotOf(pa).name}`, level: botLevel, cp: a.seat.cp, bot: true }
    const mk = (c: Client | null): Player => ({ id: c?.id ?? null, seat: c?.seat ?? botSeat, away: null, isAway: false })
    const ca: Color = colors?.a ?? (randomInt(2) ? 'w' : 'b')
    const ms = minutes * 60000
    const g: Game = {
      id: randomUUID(), mode, minutes, chess: new Chess(), moves: [], fens: [],
      players: ca === 'w' ? { w: mk(a), b: mk(b) } : { w: mk(b), b: mk(a) },
      clocks: { w: ms, b: ms }, since: Date.now(), flag: null, drawOffer: null, over: null, rematchBy: null, botLevel, cup,
    }
    live.set(g.id, g)
    for (const c of ['w', 'b'] as const) {
      const p = g.players[c]
      if (!p.id) continue
      const cl = clients.get(p.id)
      if (cl) cl.game = g
      else markAway(g, c)
    }
    armFlag(g)
    push(g)
    botTurn(g)
    return g.id
  }

  function armFlag(g: Game) {
    if (g.flag) clearTimeout(g.flag)
    const turn = g.chess.turn()
    g.flag = setTimeout(() => {
      g.clocks[turn] = 0
      finish(g, canMate(g.chess, other(turn)) ? other(turn) : null, 'timeout')
    }, Math.max(0, g.clocks[turn]))
  }

  function markAway(g: Game, c: Color) {
    const p = g.players[c]
    p.isAway = true
    p.away = setTimeout(() => finish(g, other(c), 'abandon'), awayMs)
  }

  function play(g: Game, uci: string): boolean {
    const turn = g.chess.turn(), fen = g.chess.fen()
    const left = g.clocks[turn] - (Date.now() - g.since)
    if (left <= 0) return false // Timer bendera akan menutup permainan ini.
    try { g.chess.move(uciToMove(uci)) } catch { return false }
    g.fens.push(fen)
    g.moves.push(uci)
    g.clocks[turn] = left
    g.since = Date.now()
    if (g.drawOffer === other(turn)) g.drawOffer = null
    const end = naturalEnd(g.chess)
    if (end) finish(g, end.winner, end.reason)
    else { armFlag(g); push(g); botTurn(g) }
    return true
  }

  async function botTurn(g: Game) {
    const turn = g.chess.turn()
    if (g.over || g.players[turn].id) return
    const ply = g.moves.length
    try {
      const [m] = await Promise.all([
        bot.think(g.chess.fen(), g.fens, g.botLevel),
        new Promise((r) => setTimeout(r, botDelayMs * (0.6 + Math.random()))),
      ])
      if (g.over || g.moves.length !== ply || !m) return
      play(g, m.from + m.to + (m.promotion ?? ''))
    } catch (e) {
      console.error('Bot gagal berpikir:', e)
      if (!g.over) finish(g, null, 'agreement')
    }
  }

  async function finish(g: Game, winner: Color | null, reason: EndReason) {
    if (g.over) return
    g.clocks = clocksNow(g)
    g.over = { winner, reason }
    if (g.flag) clearTimeout(g.flag)
    live.delete(g.id)
    for (const c of ['w', 'b'] as const) { const t = g.players[c].away; if (t) clearTimeout(t) }
    push(g)
    const at = new Date().toISOString()
    for (const c of ['w', 'b'] as const) {
      const p = g.players[c], foe = g.players[other(c)]
      if (!p.id) continue
      try {
        const { profile, gain } = await store.settle(p.id, {
          id: g.id, mode: g.mode, versus: foe.id ? 'player' : 'bot', ...(foe.id ? {} : { botLevel: g.botLevel }), color: c,
          result: winner === null ? 'draw' : winner === c ? 'win' : 'loss', reason,
          opponent: { name: foe.seat.name, cp: foe.seat.cp }, moves: g.moves, at,
        }, false)
        if (gain) send(clients.get(p.id), { t: 'result', id: g.id, profile, gain })
      } catch (e) { console.error('Gagal menyimpan hasil:', e) }
    }
    for (const c of ['w', 'b'] as const) if (g.players[c].id) opts.onPlayed?.(g.players[c].id!)
    if (g.cup) await opts.onCup?.(g.cup.id, g.id, winner && g.players[winner].id).catch((e) => console.error('Gagal mencatat hasil turnamen:', e))
  }

  async function enqueue(c: Client, mode: Mode, minutes: number) {
    leaveLobby(c)
    const mine = (c.search = {})
    c.minutes = minutes; c.queuedAt = Date.now()
    send(c, { t: 'queued', mode, botAfterMs })
    const still = (x: Client, search: object | null) => !!search && x.search === search && clients.get(x.id) === x && !engaged(x)
    const line = (x: Client) => { x.queue = mode; queues.set(mode, [...(queues.get(mode) ?? []), x]); tellSeeks() }
    for (;;) {
      const q = queues.get(mode) ?? []
      // Ranked memilih lawan dengan CP terdekat; classic yang waktunya cocok dan paling lama menunggu.
      const foe = mode === 'ranked' ? [...q].sort((a, b) => Math.abs(a.seat.cp - c.seat.cp) - Math.abs(b.seat.cp - c.seat.cp))[0] : q.find((x) => !minutes || !x.minutes || x.minutes === minutes)
      if (!foe) return line(c)
      const theirs = foe.search
      queues.set(mode, q.filter((x) => x !== foe)); foe.queue = null; tellSeeks()
      // Jangan memasangkan dengan perangkat yang sebenarnya sudah tertidur.
      const up = await awake(foe)
      if (!up) foe.ws.terminate()
      const ready = up && still(foe, theirs)
      if (!still(c, mine)) return void (ready && line(foe))
      if (ready) return void begin(mode, mode === 'ranked' ? RANKED_MINUTES : minutes || foe.minutes || 10, foe, c)
    }
  }

  function handle(c: Client, m: Exclude<ClientMsg, { t: 'auth' }>) {
    const g = c.game, busy = !!g && !g.over
    const you = g ? colorOf(g, c.id) : 'w'
    if (isTableMsg(m)) {
      if (busy) return push(g)
      if (m.t === 'table' || m.t === 'sit') leaveLobby(c)
      return tables.handle(c.id, c.seat, m)
    }
    // Di tengah permainan selingan, catur menunggu; mencari lawan catur meninggalkan meja yang belum mulai.
    if (m.t === 'queue' || m.t === 'room' || m.t === 'join' || m.t === 'challenge') { if (tables.playing(c.id)) return tables.tell(c.id); tables.stand(c.id) }
    switch (m.t) {
      case 'queue': {
        if (busy) return push(g)
        const minutes = m.mode === 'ranked' ? RANKED_MINUTES : Number(m.minutes)
        if (m.mode !== 'ranked' && minutes !== 0 && !CLASSIC_MINUTES.includes(minutes as any)) return
        return void enqueue(c, m.mode === 'ranked' ? 'ranked' : 'classic', minutes)
      }
      case 'ping': return send(c, { t: 'pong' })
      case 'cancel': leaveLobby(c); return send(c, { t: 'idle' })
      case 'botfill':
        if (c.queue === 'ranked' && Date.now() - c.queuedAt >= botAfterMs - 500) void begin('ranked', RANKED_MINUTES, c, null)
        return
      case 'room': {
        if (busy) return push(g)
        if (!CLASSIC_MINUTES.includes(m.minutes as any)) return
        leaveLobby(c, true) // openRoom mengganti room lama
        const { minutes } = m
        void store.openRoom(c.id, minutes).then((code) => {
          if (clients.get(c.id) !== c) return
          c.room = code
          send(c, { t: 'room', code, minutes })
        }).catch((e) => { console.error('Gagal membuat room:', e); send(c, { t: 'error', text: 'Kode belum bisa dibuat. Coba lagi.' }) })
        return
      }
      case 'join':
        if (busy) return push(g)
        return void join(c, String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, '')).catch((e) => { console.error('Gagal bergabung:', e); send(c, { t: 'error', text: 'Belum bisa bergabung. Coba lagi.' }) })
      case 'challenge': {
        if (busy) return push(g)
        if (typeof m.to !== 'string' || m.to === c.id || !CLASSIC_MINUTES.includes(m.minutes as any)) return
        const { to, minutes } = m
        void store.mayChallenge(c.id, to).then(async (ok) => {
          const busyFoe = () => { const f = clients.get(to); return !!f && engaged(f) }
          // HP yang layarnya mati bisa masih tampak tersambung, jadi notifikasi dikirim juga ke yang online. Yang sedang membuka game tidak melihatnya dua kali.
          const called = ok && !busyFoe() && !!(await opts.call?.challenge(to, { id: c.id, name: c.seat.name }, minutes).catch((e) => { console.error('Notifikasi tantangan gagal:', e); return false }))
          const foe = clients.get(to)
          const no = !ok ? 'Kamu hanya bisa menantang teman atau anggota klubmu.' : busyFoe() ? 'Pemain ini sedang bertanding.' : !foe && !called ? 'Pemain ini sedang tidak online.' : null
          if (no) return send(c, { t: 'error', text: no })
          if (clients.get(c.id) !== c || engaged(c)) return
          leaveLobby(c)
          c.dare = { to, minutes }
          const name = foe?.seat.name ?? (await store.get(to))?.name ?? 'Pemain'
          if (c.dare?.to !== to) return
          send(c, { t: 'challenging', name, minutes, ...(!foe && { away: true }) })
          send(foe, { t: 'challenged', from: c.id, seat: c.seat, minutes })
        }).catch((e) => console.error('Gagal menantang:', e))
        return
      }
      case 'answer': {
        const foe = clients.get(String(m.from))
        if (foe?.dare?.to !== c.id) return send(c, { t: 'withdrawn', from: String(m.from) })
        const { minutes } = foe.dare
        foe.dare = null
        if (m.ok && !engaged(c)) return void begin('classic', minutes, foe, c)
        send(foe, { t: 'idle' })
        return send(foe, { t: 'error', text: `${c.seat.name} belum bisa bermain sekarang.` })
      }
      case 'move':
        if (!g || g.id !== m.id) return
        if (!busy || g.chess.turn() !== you || typeof m.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(m.uci) || !play(g, m.uci)) send(c, { t: 'game', game: view(g, you) })
        return
      case 'resign': if (busy) void finish(g, other(you), 'resign'); return
      case 'draw':
        if (!busy || !g.players[other(you)].id || g.moves.length < 2) return
        if (g.drawOffer === other(you)) return void finish(g, null, 'agreement')
        g.drawOffer = you
        return push(g)
      case 'nodraw': if (busy && g.drawOffer) { g.drawOffer = null; push(g) } return
      case 'rematch': {
        if (!g?.over || g.cup || g.mode !== 'classic') return
        const foe = clientOf(g.players[other(you)])
        if (foe?.game !== g) return push(g)
        if (g.rematchBy === other(you)) return void begin('classic', g.minutes, c, foe, { a: other(you) })
        g.rematchBy = you
        return push(g)
      }
      case 'leave':
        if (g?.over) { c.game = null; push(g); send(c, seeks()) }
        return
      case 'emote':
        if (g && Number.isInteger(m.n) && m.n >= 0 && m.n < EMOTES.length) {
          const foe = clientOf(g.players[other(you)])
          if (foe?.game === g) send(foe, { t: 'emote', n: m.n })
        }
    }
  }

  function attach(ws: WebSocket) {
    let c: Client | null = null
    let budget = 40
    const refill = setInterval(() => { budget = Math.min(40, budget + 10) }, 1000)
    const authTimer = setTimeout(() => { if (!c) ws.close(4001) }, 10000)
    let authing = false
    ws.on('message', async (raw) => {
      if (--budget < 0) return ws.close(4008)
      let m: ClientMsg
      try { m = JSON.parse(String(raw)) } catch { return }
      if (!m || typeof m !== 'object') return
      if (m.t === 'auth') {
        if (c || authing) return
        authing = true
        const p = await store.byToken(String(m.token)).catch(() => null)
        if (!p) return ws.close(4001, 'auth')
        if (ws.readyState !== 1) return
        const old = clients.get(p.id)
        c = { ws, id: p.id, seat: seatOf(p), game: null, queue: null, minutes: 0, search: null, queuedAt: 0, room: null, wait: null, dare: null }
        if (old) { leaveLobby(old, true); old.ws.close(4000, 'replaced') }
        clients.set(p.id, c)
        send(c, { t: 'ready', online: clients.size }); tellSeeks()
        const g = [...live.values()].find((x) => x.players.w.id === p.id || x.players.b.id === p.id)
        if (g) {
          const pl = g.players[colorOf(g, p.id)]
          if (pl.away) clearTimeout(pl.away)
          pl.away = null; pl.isAway = false
          c.game = g
          push(g)
          return
        }
        if (tables.back(p.id)) return
        // Tantangan yang dikirim selagi dia tidak tersambung, misalnya yang dibuka lewat notifikasi.
        for (const x of clients.values()) if (x.dare?.to === p.id) send(c, { t: 'challenged', from: x.id, seat: x.seat, minutes: x.dare.minutes })
        // Room miliknya masih terbuka: tampilkan lagi, atau langsung mulai bila temannya sudah menunggu.
        const me = c, room = await store.room('host', p.id).catch(() => null)
        if (!room || clients.get(p.id) !== me || me.game || me.queue || me.room || tables.seated(p.id)) return
        me.room = room.code
        const guest = waits.get(p.id)
        if (guest) return void join(guest, room.code).catch((e) => console.error('Gagal memulai room:', e))
        return send(me, { t: 'room', code: room.code, minutes: room.minutes })
      }
      if (c) handle(c, m)
    })
    let heard = true
    ws.on('pong', () => { heard = true })
    const beat = setInterval(() => { if (!heard) return ws.terminate(); heard = false; ws.ping() }, beatMs)
    ws.on('close', () => {
      clearInterval(refill); clearInterval(beat); clearTimeout(authTimer)
      if (!c) return
      leaveLobby(c, true)
      if (clients.get(c.id) !== c) return
      clients.delete(c.id); tellSeeks(); tables.gone(c.id)
      const g = c.game
      if (!g) return
      if (!g.over) markAway(g, colorOf(g, c.id))
      push(g)
    })
    ws.on('error', () => {})
  }

  return {
    attach, online: () => clients.size,
    status: (id: string): Status => { const c = clients.get(id); return !c ? 'offline' : engaged(c) ? 'playing' : 'online' },
    /** Memberi tahu pemain bahwa daftar temannya berubah. */
    /** Memulai pertandingan turnamen bila kedua pemain online dan tidak sedang bertanding; `off` berisi yang belum bisa. */
    async pair(cup: { id: string; name: string }, white: string, black: string, minutes: number): Promise<{ id: string } | { off: string[] }> {
      const [a, b] = [clients.get(white), clients.get(black)], free = (c?: Client): c is Client => !!c && !engaged(c)
      const id = free(a) && free(b) ? await begin('classic', minutes, a, b, { a: 'w' }, cup) : null
      return id ? { id } : { off: [white, black].filter((x) => !free(clients.get(x))) }
    },
    live: (game: string) => live.has(game),
    tell: (id: string, m: ServerMsg) => send(clients.get(id), m),
    nudge: (id: string, text?: string) => send(clients.get(id), { t: 'social', ...(text && { text }) }),
  }
}
