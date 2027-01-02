/**
 * Simulasi Token One: berapa yang masuk dan keluar dalam setahun, dari pemain santai sampai sangat aktif, dan akibatnya pada harga di Market.
 * Hadiah, peluang, dan potongan dibaca langsung dari src/shared, jadi jalankan lagi setiap kali angkanya diubah:
 *   npm run ekonomi              pengaturan awal dan yang sekarang
 *   npm run ekonomi -- --banding  tiap perubahan satu per satu
 * Kebiasaan pemain di KINDS dan PAYERS adalah perkiraan. Ganti dengan data asli setelah pemainnya cukup banyak.
 */
import { COLLECTION, INVITE, MARKET_FEE, MISSIONS, shopToken, TOKEN_PACKS } from '../src/shared/economy'
import { CHAPTERS } from '../src/shared/lessons'
import { SEASON_TOKENS } from '../src/shared/musim'
import { GAME_POINTS, LEVEL_POINTS, MISSION_POINTS, PASSES } from '../src/shared/pass'

/** Bagian pemain, hari main sepekan, peluang tiap misi selesai pada hari main, pertandingan per hari, tingkat rank akhir musim, yang berhenti tiap bulan, ajakan berhasil sebulan, dan yang menamatkan kelas. */
const KINDS = [
  { name: 'Santai', share: .55, week: 2.5, did: { hadir: 1, teka: .4, main: .03, ranked: .05, menang: .02, lengkap: 0 }, games: 1.5, tier: 1, quit: .3, invite: .02, kelas: .3 },
  { name: 'Rutin', share: .28, week: 4.5, did: { hadir: 1, teka: .6, main: .3, ranked: .35, menang: .2, lengkap: .12 }, games: 3, tier: 2, quit: .15, invite: .05, kelas: .5 },
  { name: 'Aktif', share: .13, week: 6, did: { hadir: 1, teka: .8, main: .7, ranked: .7, menang: .6, lengkap: .5 }, games: 6, tier: 4, quit: .08, invite: .15, kelas: .6 },
  { name: 'Sangat aktif', share: .04, week: 7, did: { hadir: 1, teka: 1, main: 1, ranked: 1, menang: 1, lengkap: 1 }, games: 12, tier: 5, quit: .05, invite: .5, kelas: .8 },
]
/** Dari 100 pemain, sekian yang membayar, dengan Coin One yang dibelanjakan tiap bulan. */
const PAYERS = [{ share: .028, coin: 300 }, { share: .01, coin: 2000 }, { share: .002, coin: 20000 }]
/** Bagian belanja coin untuk roulette, bagian barang roulette yang dijual lagi, dan bagian saldo yang dibelanjakan tiap bulan. */
const SPIN_SHARE = .8, RESALE = .5, SPEND = .6
/** Peluang pemain memilih barang Shop seharga Token One ketika saldonya cukup. */
const SHOP_TASTE = .5

export interface Setup { missions: Record<string, number>; fee: number; /** Harga Token One barang Shop; kosong berarti tidak dijual dengan token. */ shop: number[]; /** Barang khusus Token One yang ditambahkan tiap musim. */ season?: number[] }
type Kind = (typeof KINDS)[number]
const DAYS = 365 / 12

/** Token One tiap sumber untuk satu pemain dalam satu bulan. */
export function income(k: Kind, s: Setup, gold = false) {
  const days = k.week / 7 * DAYS, sum = (of: Record<string, number>) => Object.entries(k.did).reduce((n, [id, p]) => n + p * of[id], 0)
  const points = 3 * days * (sum(MISSION_POINTS) + Math.min(GAME_POINTS.cap, k.games * (GAME_POINTS.online + GAME_POINTS.win / 2)))
  const open = PASSES[0].levels.slice(0, Math.floor(points / LEVEL_POINTS))
  return { misi: days * sum(s.missions), musim: SEASON_TOKENS[k.tier] / 3, tiket: open.reduce((n, l) => n + (l.gratis?.token ?? 0) + (gold ? l.emas?.token ?? 0 : 0), 0) / 3, ajak: k.invite * INVITE.token * 2 }
}

/** Pengacak tetap, supaya dua pengaturan dibandingkan dengan pemain yang sama. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
const PACK = Math.min(...TOKEN_PACKS.map((t) => t.token / t.coin))

export function simulate(s: Setup, pay = 1, months = 12, size = 20000) {
  const rnd = dice(7), draw = <T extends { share: number }>(list: T[], scale = 1) => { let r = rnd(); for (const x of list) { if (r < x.share * scale) return x; r -= x.share * scale } return null }
  const join = () => { const kind = draw(KINDS) ?? KINDS[0]; return { kind, coin: draw(PAYERS, pay)?.coin ?? 0, token: 0, fresh: true, left: [...s.shop].sort((a, b) => a - b) } }
  const all = Array.from({ length: size }, join), flow: Record<string, number> = { misi: 0, musim: 0, tiket: 0, ajak: 0, kelas: 0, tukar: 0, potongan: 0, shop: 0, berhenti: 0 }, rate: number[] = []
  for (let m = 0; m < months; m++) {
    for (const p of all) {
      for (const [from, n] of Object.entries(income(p.kind, s, p.coin > 0))) { p.token += n; flow[from] += n }
      if (p.fresh && rnd() < p.kind.kelas) for (const c of CHAPTERS) { p.token += c.token; flow.kelas += c.token }
      p.fresh = false
    }
    if (s.season && m % 3 === 0) for (const p of all) p.left = [...p.left, ...s.season].sort((a, b) => a - b)
    let bids = 0
    const supply = all.reduce((n, p) => n + p.coin * SPIN_SHARE * RESALE, 0)
    const plan = all.map((p) => {
      let budget = p.token * SPEND
      while (p.left.length && p.token >= p.left[0] && rnd() < SHOP_TASTE) { const cost = p.left.shift()!; p.token -= cost; flow.shop += cost; budget = Math.min(budget, p.token) }
      bids += budget; return budget
    })
    // Selama barang di Market masih lebih murah daripada paket token, pembeli menukar coin; lebih dari itu tidak ada gunanya.
    const swap = Math.max(0, supply * PACK - bids)
    flow.tukar += swap; bids += swap
    rate.push(bids / supply)
    all.forEach((p, i) => { p.token += bids * (1 - s.fee) * (p.coin * SPIN_SHARE * RESALE) / supply - plan[i] })
    flow.potongan += bids * s.fee
    all.forEach((p, i) => { if (rnd() < p.kind.quit) { flow.berhenti += p.token; all[i] = join() } })
  }
  for (const k in flow) flow[k] /= size
  return { flow, rate, held: all.reduce((n, p) => n + p.token, 0) / size }
}

const now: Setup = { missions: Object.fromEntries(MISSIONS.map((m) => [m.id, m.token])), fee: MARKET_FEE, shop: COLLECTION.filter((c) => c.coin).map(shopToken) }
/** Pengaturan saat Market dibuka, sebagai pembanding. */
const before: Setup = { missions: { hadir: 5, teka: 10, main: 40, ranked: 30, menang: 40, lengkap: 25 }, fee: .05, shop: [] }
const r = (n: number) => Math.round(n).toLocaleString('id-ID')

if (process.argv[1]?.includes('ekonomi')) {
  const SETS: Record<string, Setup> = { Awal: before, Sekarang: now }
  if (process.argv.includes('--banding')) {
    const half = now.missions, shop = now.shop
    Object.assign(SETS, { 'Potongan 10%': { ...before, fee: .1 }, 'Misi 75': { ...before, missions: half }, 'Shop token': { ...before, shop }, 'Sekarang + potongan 10%': { ...now, fee: .1 }, 'Sekarang + 3 item token tiap musim': { ...now, season: [1000, 2500, 5000] } })
  }
  for (const [name, s] of Object.entries(SETS)) {
    console.log(`\n== ${name}`)
    console.table(Object.fromEntries(KINDS.map((k) => { const i = income(k, s), all = Object.values(i).reduce((a, b) => a + b, 0); return [k.name, { ...Object.fromEntries(Object.entries(i).map(([a, b]) => [a, r(b)])), sebulan: r(all), 'setara coin': r(all / PACK) }] })))
    const out = simulate(s)
    console.log('Setahun, rata-rata per pemain:', Object.fromEntries(Object.entries(out.flow).map(([a, b]) => [a, r(b)])), 'beredar', r(out.held))
    for (const pay of [.5, 1, 2]) { const x = simulate(s, pay); console.log(`Pembayar x${pay}: Token One untuk barang senilai 1 Coin One, bulan 1, 3, 6, 12:`, [0, 2, 5, 11].map((m) => x.rate[m].toFixed(1)).join('  '), '| beredar', r(x.held)) }
  }
  console.log(`\nPatokan: paket di Shop memberi ${PACK} Token One untuk 1 Coin One.`)
}
