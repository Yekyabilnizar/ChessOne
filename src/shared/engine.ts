/**
 * Mesin catur ChessOne: papan 0x88, alpha-beta dengan tabel transposisi dan quiescence.
 * Tanpa dependensi, jadi kode yang sama berjalan di Web Worker (main offline) dan di server (bot ranked).
 */
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6
const EP = 1, CASTLE = 2, DOUBLE = 4
const PROMO = ['', '', 'n', 'b', 'r', 'q']
const MATE = 30000
const VALUE = [0, 100, 320, 335, 500, 950, 0]
const KNIGHT = [31, 33, 14, 18, -31, -33, -14, -18]
const DIAG = [15, 17, -15, -17]
const ORTHO = [1, -1, 16, -16]
const ALL = [...DIAG, ...ORTHO]

// Nilai posisi dari sudut pandang putih, baris pertama = baris 8.
const PST: Record<number, number[]> = {
  [P]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 12,14,22,32,32,22,14,12, 4,6,12,27,27,12,6,4, 0,0,2,23,23,-4,0,0, 4,-3,-6,4,4,-10,-3,4, 5,10,10,-22,-22,12,10,5, 0,0,0,0,0,0,0,0],
  [N]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,12,16,16,12,0,-30, -30,5,16,21,21,16,5,-30, -30,2,15,20,20,15,2,-30, -30,5,11,13,13,11,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-38,-30,-30,-30,-30,-38,-50],
  [B]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,6,6,11,11,6,6,-10, -10,2,11,11,11,11,2,-10, -10,9,9,8,8,9,9,-10, -10,8,0,2,2,0,8,-10, -20,-10,-12,-10,-10,-12,-10,-20],
  [R]: [2,2,2,4,4,2,2,2, 10,14,14,14,14,14,14,10, -4,0,0,2,2,0,0,-4, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,2,2,0,0,-5, -2,0,4,8,8,5,0,-2],
  [Q]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, -2,0,5,5,5,5,0,-5, -10,4,5,5,5,5,0,-10, -10,0,4,2,2,0,0,-10, -20,-10,-10,-4,-5,-10,-10,-20],
  [K]: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-24,-24,-20,-20,-10, 18,18,-4,-10,-10,-4,18,18, 20,32,12,-4,0,8,34,20],
}
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]
const PASSED = [0, 5, 12, 22, 45, 80, 130, 0]

// Zobrist dengan pembangkit acak tetap supaya hasil bisa diulang.
let seed = 0x9e3779b9
const rnd32 = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return (t ^ (t >>> 14)) | 0
}
const Z_LO = Int32Array.from({ length: 16 * 128 }, rnd32)
const Z_HI = Int32Array.from({ length: 16 * 128 }, rnd32)
const ZC_LO = Int32Array.from({ length: 16 }, rnd32)
const ZC_HI = Int32Array.from({ length: 16 }, rnd32)
const ZE_LO = Int32Array.from({ length: 8 }, rnd32)
const ZE_HI = Int32Array.from({ length: 8 }, rnd32)
const ZT_LO = rnd32(), ZT_HI = rnd32()

const TT_SIZE = 1 << 18
const CASTLE_MASK = new Int8Array(128).fill(15)
CASTLE_MASK[0x04] = 12; CASTLE_MASK[0x07] = 14; CASTLE_MASK[0x00] = 13
CASTLE_MASK[0x74] = 3; CASTLE_MASK[0x77] = 11; CASTLE_MASK[0x70] = 7

const sqName = (s: number) => 'abcdefgh'[s & 7] + ((s >> 4) + 1)
const sqParse = (s: string) => 'abcdefgh'.indexOf(s[0]) + (Number(s[1]) - 1) * 16

interface Undo { move: number; captured: number; castling: number; ep: number; half: number; lo: number; hi: number }
class Timeout extends Error {}

export interface EngineMove { from: string; to: string; promotion?: string; score: number; depth: number }
export interface SearchOptions {
  /** Kedalaman maksimum. */
  depth: number
  /** Batas waktu berpikir dalam milidetik. */
  timeMs: number
  /** Besar kesalahan acak (centipawn); makin besar, makin mudah dikalahkan. */
  noise?: number
  /** Peluang (0-1) memilih langkah yang kurang baik, seperti manusia yang lengah. */
  slip?: number
  /** Kerugian terbesar (centipawn) dari langkah lengah itu. */
  slipMax?: number
  /** FEN posisi sebelumnya, supaya mesin tidak mengulang langkah tanpa sengaja. */
  history?: string[]
  random?: () => number
}

export class Engine {
  private b = new Int8Array(128)
  private side = 0
  private castling = 0
  private ep = -1
  private half = 0
  private kings = [0, 0]
  private lo = 0
  private hi = 0
  private undo: Undo[] = []
  private seen = new Set<number>()
  private path: number[] = []
  private ttLo = new Int32Array(TT_SIZE)
  private ttHi = new Int32Array(TT_SIZE)
  private ttMove = new Int32Array(TT_SIZE)
  private ttScore = new Int16Array(TT_SIZE)
  private ttMeta = new Int16Array(TT_SIZE)
  private killers: number[][] = []
  private hist = new Int32Array(16 * 128)
  private nodes = 0
  private deadline = Infinity

  constructor(fen?: string) { if (fen) this.load(fen) }

  load(fen: string) {
    const [place, side, castle, ep, half] = fen.split(' ')
    this.b.fill(0)
    place.split('/').forEach((row, i) => {
      let f = 0
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') { f += Number(ch); continue }
        const type = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1
        const color = ch === ch.toLowerCase() ? 1 : 0
        const s = (7 - i) * 16 + f++
        this.b[s] = type | (color << 3)
        if (type === K) this.kings[color] = s
      }
    })
    this.side = side === 'b' ? 1 : 0
    this.castling = (castle.includes('K') ? 1 : 0) | (castle.includes('Q') ? 2 : 0) | (castle.includes('k') ? 4 : 0) | (castle.includes('q') ? 8 : 0)
    this.ep = ep && ep !== '-' ? sqParse(ep) : -1
    this.half = Number(half ?? 0)
    this.undo = []
    this.path = []
    let lo = 0, hi = 0
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) { lo ^= Z_LO[this.b[s] * 128 + s]; hi ^= Z_HI[this.b[s] * 128 + s] }
    if (this.side) { lo ^= ZT_LO; hi ^= ZT_HI }
    lo ^= ZC_LO[this.castling]; hi ^= ZC_HI[this.castling]
    if (this.ep >= 0) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7] }
    this.lo = lo; this.hi = hi
  }

  private key() { return (this.hi & 0xfffff) * 4294967296 + (this.lo >>> 0) }

  private attacked(s: number, by: number): boolean {
    const b = this.b
    const pd = by === 0 ? -16 : 16
    const pawn = P | (by << 3)
    let t = s + pd - 1
    if (!(t & 0x88) && b[t] === pawn) return true
    t = s + pd + 1
    if (!(t & 0x88) && b[t] === pawn) return true
    const kn = N | (by << 3), kg = K | (by << 3)
    for (const d of KNIGHT) { t = s + d; if (!(t & 0x88) && b[t] === kn) return true }
    for (let i = 0; i < 8; i++) {
      const d = ALL[i]
      t = s + d
      if (!(t & 0x88) && b[t] === kg) return true
      while (!(t & 0x88)) {
        const p = b[t]
        if (p) {
          if (p >> 3 === by) { const y = p & 7; if (y === Q || y === (i < 4 ? B : R)) return true }
          break
        }
        t += d
      }
    }
    return false
  }

  private inCheck() { return this.attacked(this.kings[this.side], this.side ^ 1) }

  private gen(capturesOnly: boolean): number[] {
    const { b, side } = this
    const out: number[] = []
    const fwd = side === 0 ? 16 : -16
    const start = side === 0 ? 1 : 6, last = side === 0 ? 7 : 0
    const pawn = (from: number, to: number, flag: number) => {
      if (to >> 4 === last) for (let pr = Q; pr >= N; pr--) out.push(from | (to << 7) | (pr << 14))
      else out.push(from | (to << 7) | (flag << 17))
    }
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = b[s]
      if (!p || p >> 3 !== side) continue
      const type = p & 7
      if (type === P) {
        const one = s + fwd
        if (!b[one] && (!capturesOnly || one >> 4 === last)) {
          pawn(s, one, 0)
          if (!capturesOnly && s >> 4 === start && !b[one + fwd]) pawn(s, one + fwd, DOUBLE)
        }
        for (const d of [fwd - 1, fwd + 1]) {
          const t = s + d
          if (t & 0x88) continue
          if (b[t] ? b[t] >> 3 !== side : false) pawn(s, t, 0)
          else if (t === this.ep) pawn(s, t, EP)
        }
        continue
      }
      const dirs = type === N ? KNIGHT : type === B ? DIAG : type === R ? ORTHO : ALL
      const slide = type !== N && type !== K
      for (const d of dirs) {
        let t = s + d
        while (!(t & 0x88)) {
          const q = b[t]
          if (q) { if (q >> 3 !== side) out.push(s | (t << 7)); break }
          if (!capturesOnly) out.push(s | (t << 7))
          if (!slide) break
          t += d
        }
      }
      if (type === K && !capturesOnly) {
        const home = side === 0 ? 0x04 : 0x74, foe = side ^ 1
        const ks = side === 0 ? 1 : 4, qs = side === 0 ? 2 : 8
        if (s === home && this.castling & (ks | qs) && !this.attacked(home, foe)) {
          if (this.castling & ks && !b[home + 1] && !b[home + 2] && !this.attacked(home + 1, foe)) out.push(s | ((home + 2) << 7) | (CASTLE << 17))
          if (this.castling & qs && !b[home - 1] && !b[home - 2] && !b[home - 3] && !this.attacked(home - 1, foe)) out.push(s | ((home - 2) << 7) | (CASTLE << 17))
        }
      }
    }
    return out
  }

  private toggle(p: number, s: number) { this.lo ^= Z_LO[p * 128 + s]; this.hi ^= Z_HI[p * 128 + s] }

  /** Menjalankan langkah; mengembalikan false (dan membatalkan) bila raja sendiri terancam. */
  private make(m: number): boolean {
    const { b, side } = this
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17
    const piece = b[from]
    const capSq = flag & EP ? to + (side === 0 ? -16 : 16) : to
    const captured = b[capSq]
    this.undo.push({ move: m, captured, castling: this.castling, ep: this.ep, half: this.half, lo: this.lo, hi: this.hi })
    if (captured) { this.toggle(captured, capSq); b[capSq] = 0 }
    b[from] = 0; this.toggle(piece, from)
    const placed = promo ? promo | (side << 3) : piece
    b[to] = placed; this.toggle(placed, to)
    if ((piece & 7) === K) this.kings[side] = to
    if (flag & CASTLE) {
      const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1
      const rook = b[rf]
      b[rf] = 0; b[rt] = rook; this.toggle(rook, rf); this.toggle(rook, rt)
    }
    this.lo ^= ZC_LO[this.castling]; this.hi ^= ZC_HI[this.castling]
    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to]
    this.lo ^= ZC_LO[this.castling]; this.hi ^= ZC_HI[this.castling]
    if (this.ep >= 0) { this.lo ^= ZE_LO[this.ep & 7]; this.hi ^= ZE_HI[this.ep & 7] }
    this.ep = flag & DOUBLE ? (from + to) >> 1 : -1
    if (this.ep >= 0) { this.lo ^= ZE_LO[this.ep & 7]; this.hi ^= ZE_HI[this.ep & 7] }
    this.half = captured || (piece & 7) === P ? 0 : this.half + 1
    this.side ^= 1
    this.lo ^= ZT_LO; this.hi ^= ZT_HI
    if (this.attacked(this.kings[side], side ^ 1)) { this.unmake(); return false }
    return true
  }

  private unmake() {
    const u = this.undo.pop()!
    const { b } = this
    const m = u.move, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17
    this.side ^= 1
    const side = this.side
    b[from] = promo ? P | (side << 3) : b[to]
    b[to] = 0
    if (u.captured) b[flag & EP ? to + (side === 0 ? -16 : 16) : to] = u.captured
    if ((b[from] & 7) === K) this.kings[side] = from
    if (flag & CASTLE) {
      const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1
      b[rf] = b[rt]; b[rt] = 0
    }
    this.castling = u.castling; this.ep = u.ep; this.half = u.half; this.lo = u.lo; this.hi = u.hi
  }

  /** Menghitung simpul legal; dipakai pengujian untuk membuktikan pembangkit langkah benar. */
  perft(depth: number): number {
    if (depth === 0) return 1
    let n = 0
    for (const m of this.gen(false)) if (this.make(m)) { n += this.perft(depth - 1); this.unmake() }
    return n
  }

  private evaluate(): number {
    const { b } = this
    let score = 0, phase = 0
    const pawns = [new Int8Array(8), new Int8Array(8)]
    const bishops = [0, 0]
    const rear = [new Int8Array(8).fill(9), new Int8Array(8).fill(-1)]
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = b[s]
      if (!p) continue
      const c = p >> 3, y = p & 7
      if (y === P) {
        pawns[c][s & 7]++
        const r = s >> 4
        if (c === 0) rear[0][s & 7] = Math.min(rear[0][s & 7], r)
        else rear[1][s & 7] = Math.max(rear[1][s & 7], r)
      } else if (y === B) bishops[c]++
      phase += y === Q ? 4 : y === R ? 2 : y === N || y === B ? 1 : 0
    }
    const mid = Math.min(phase, 24) / 24
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = b[s]
      if (!p) continue
      const c = p >> 3, y = p & 7, f = s & 7, r = s >> 4
      const idx = (c === 0 ? 7 - r : r) * 8 + f
      let v = VALUE[y]
      if (y === K) v += PST[K][idx] * mid + KING_END[idx] * (1 - mid)
      else v += PST[y][idx]
      if (y === P) {
        if (pawns[c][f] > 1) v -= 9
        if (!(f > 0 && pawns[c][f - 1]) && !(f < 7 && pawns[c][f + 1])) v -= 11
        let passed = true
        for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) {
          if (c === 0 ? rear[1][g] > r : rear[0][g] < r) passed = false
        }
        if (passed) v += PASSED[c === 0 ? r : 7 - r] * (1.3 - mid * 0.7)
      } else if (y === R) {
        if (!pawns[c][f]) v += pawns[c ^ 1][f] ? 10 : 20
      } else if (y === B || y === Q) {
        let mob = 0
        for (const d of DIAG) for (let t = s + d; !(t & 0x88); t += d) { mob++; if (b[t]) break }
        v += y === B ? mob * 3 : mob
      } else if (y === K && mid > 0.4) {
        const up = c === 0 ? 16 : -16
        for (const d of [up - 1, up, up + 1]) { const t = s + d; if (!(t & 0x88) && b[t] === (P | (c << 3))) v += 9 * mid }
      }
      score += c === 0 ? v : -v
    }
    if (bishops[0] > 1) score += 30
    if (bishops[1] > 1) score -= 30
    return Math.round(this.side === 0 ? score : -score) + 8
  }

  private order(moves: number[], tt: number, ply: number): number[] {
    const { b } = this
    const k = this.killers[ply] ?? (this.killers[ply] = [0, 0])
    const scored = moves.map((m) => {
      const from = m & 127, to = (m >> 7) & 127
      const cap = b[to] & 7
      let s: number
      if (m === tt) s = 1e9
      else if (cap) s = 1e7 + VALUE[cap] * 16 - VALUE[b[from] & 7]
      else if ((m >> 14) & 7) s = 9e6 + ((m >> 14) & 7)
      else if (m === k[0]) s = 8e6
      else if (m === k[1]) s = 7e6
      else s = Math.min(this.hist[b[from] * 128 + to], 6e6)
      return [s, m]
    })
    scored.sort((x, y) => y[0] - x[0])
    return scored.map((x) => x[1])
  }

  private tick() {
    if ((++this.nodes & 1023) === 0 && Date.now() > this.deadline) throw new Timeout()
  }

  private quiesce(alpha: number, beta: number, ply: number): number {
    this.tick()
    const stand = this.evaluate()
    if (stand >= beta || ply > 40) return stand
    let best = stand
    if (stand > alpha) alpha = stand
    for (const m of this.order(this.gen(true), 0, 63)) {
      const gain = VALUE[this.b[(m >> 7) & 127] & 7]
      if (stand + gain + 200 < alpha && !((m >> 14) & 7)) continue
      if (!this.make(m)) continue
      const s = -this.quiesce(-beta, -alpha, ply + 1)
      this.unmake()
      if (s > best) best = s
      if (s > alpha) alpha = s
      if (alpha >= beta) break
    }
    return best
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, nullOk: boolean): number {
    const key = this.key()
    if (this.half >= 100 || this.seen.has(key) || this.path.includes(key)) return 0
    const check = this.inCheck()
    if (check) depth++
    if (depth <= 0) return this.quiesce(alpha, beta, 0)
    this.tick()
    const slot = this.lo & (TT_SIZE - 1)
    let ttMove = 0
    if (this.ttLo[slot] === this.lo && this.ttHi[slot] === this.hi) {
      ttMove = this.ttMove[slot]
      const meta = this.ttMeta[slot], d = meta >> 2, bound = meta & 3
      let s = this.ttScore[slot]
      if (s > MATE - 200) s -= ply
      else if (s < -MATE + 200) s += ply
      if (d >= depth && (bound === 0 || (bound === 1 && s >= beta) || (bound === 2 && s <= alpha))) return s
    }
    // Null move: bila "melewatkan giliran" saja sudah cukup kuat, cabang ini dipangkas.
    if (nullOk && !check && depth >= 3 && Math.abs(beta) < MATE - 200 && this.hasPieces() && this.evaluate() >= beta) {
      const ep = this.ep, lo = this.lo, hi = this.hi
      if (ep >= 0) { this.lo ^= ZE_LO[ep & 7]; this.hi ^= ZE_HI[ep & 7] }
      this.ep = -1; this.side ^= 1; this.lo ^= ZT_LO; this.hi ^= ZT_HI
      let s: number
      try { s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false) }
      finally { this.side ^= 1; this.ep = ep; this.lo = lo; this.hi = hi }
      if (s >= beta) return beta
    }
    const alpha0 = alpha
    let best = -MATE * 2, bestMove = 0, n = 0
    this.path.push(key)
    for (const m of this.order(this.gen(false), ttMove, ply)) {
      const quiet = !this.b[(m >> 7) & 127] && !((m >> 14) & 7)
      const mover = this.b[m & 127]
      if (!this.make(m)) continue
      n++
      let s: number
      if (n === 1) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
      else {
        const r = n > 4 && depth >= 3 && quiet && !check ? (n > 14 ? 2 : 1) : 0
        s = -this.negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true)
        if (s > alpha && (r || s < beta)) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
      }
      this.unmake()
      if (s > best) { best = s; bestMove = m }
      if (s > alpha) alpha = s
      if (alpha >= beta) {
        if (quiet) {
          const k = this.killers[ply] ?? (this.killers[ply] = [0, 0])
          if (k[0] !== m) { k[1] = k[0]; k[0] = m }
          this.hist[mover * 128 + ((m >> 7) & 127)] += depth * depth
        }
        break
      }
    }
    this.path.pop()
    if (n === 0) return check ? -MATE + ply : 0
    this.ttLo[slot] = this.lo; this.ttHi[slot] = this.hi; this.ttMove[slot] = bestMove
    this.ttScore[slot] = best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best
    this.ttMeta[slot] = (Math.min(depth, 60) << 2) | (best >= beta ? 1 : best <= alpha0 ? 2 : 0)
    return best
  }

  private hasPieces() {
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = this.b[s]
      if (p && p >> 3 === this.side && (p & 7) > P && (p & 7) < K) return true
    }
    return false
  }

  search(fen: string, opts: SearchOptions): EngineMove | null {
    this.seen.clear()
    for (const h of opts.history ?? []) { this.load(h); this.seen.add(this.key()) }
    this.load(fen)
    this.seen.delete(this.key())
    this.killers = []
    this.hist.fill(0)
    this.nodes = 0
    this.deadline = Infinity
    const random = opts.random ?? Math.random
    const noise = opts.noise ?? 0
    const legal = this.gen(false).filter((m) => { const ok = this.make(m); if (ok) this.unmake(); return ok })
    if (!legal.length) return null
    const bias = new Map(legal.map((m) => [m, (random() - 0.5) * 2 * noise]))
    let ranked = legal.map((m) => ({ m, s: 0 }))
    let result = ranked[0], reached = 0
    const rootKey = this.key()
    for (let d = 1; d <= opts.depth; d++) {
      const next: { m: number; s: number }[] = []
      let alpha = -MATE * 2
      try {
        for (const { m } of ranked) {
          this.make(m)
          this.path = [rootKey]
          // Dengan noise, tiap langkah butuh skor pasti; tanpa noise cukup jendela alpha.
          const s = -this.negamax(d - 1, -MATE * 2, noise ? MATE * 2 : -alpha, 1, true)
          this.unmake()
          next.push({ m, s: s + bias.get(m)! })
          if (s > alpha) alpha = s
        }
      } catch (e) {
        if (!(e instanceof Timeout)) throw e
        this.load(fen)
        // Hasil parsial aman dipakai karena langkah terbaik iterasi sebelumnya selalu dicari lebih dulu.
        if (next.length) { const top = next.reduce((a, c) => (c.s > a.s ? c : a)); result = top }
        break
      }
      next.sort((a, c) => c.s - a.s)
      ranked = next
      result = next[0]
      reached = d
      if (this.deadline === Infinity) this.deadline = Date.now() + opts.timeMs
      if (Math.abs(result.s) > MATE - 100) break
    }
    this.path = []
    // Skakmat yang sudah terlihat tetap dimainkan; selain itu bot kadang lengah.
    if (opts.slip && result.s < MATE - 100 && random() < opts.slip) {
      const loose = ranked.filter((r) => r.s > result.s - (opts.slipMax ?? 300))
      result = loose[Math.floor(random() * loose.length)] ?? result
    }
    const m = result.m, promo = PROMO[(m >> 14) & 7]
    return { from: sqName(m & 127), to: sqName((m >> 7) & 127), ...(promo && { promotion: promo }), score: Math.round(result.s), depth: reached }
  }
}

export interface BotLevel { id: number; name: string; blurb: string; depth: number; timeMs: number; noise: number; slip: number; slipMax: number }
/** Kekuatan bot. Tingkat bawah sengaja sering lengah supaya pemain baru punya kesempatan menang. */
export const BOT_LEVELS: BotLevel[] = [
  { id: 1, name: 'Pemula', blurb: 'Sering lengah, cocok untuk belajar', depth: 1, timeMs: 200, noise: 120, slip: 0.4, slipMax: 1300 },
  { id: 2, name: 'Menengah', blurb: 'Masih sering memberi kesempatan', depth: 1, timeMs: 200, noise: 90, slip: 0.3, slipMax: 450 },
  { id: 3, name: 'Mahir', blurb: 'Paham dasar taktik, kadang keliru', depth: 2, timeMs: 400, noise: 60, slip: 0.16, slipMax: 320 },
  { id: 4, name: 'Ahli', blurb: 'Jeli melihat taktik pendek', depth: 3, timeMs: 700, noise: 40, slip: 0.1, slipMax: 240 },
  { id: 5, name: 'Empu', blurb: 'Lawan berat untuk pemain klub', depth: 5, timeMs: 1200, noise: 8, slip: 0, slipMax: 0 },
]
