import { fork, type ChildProcess } from 'node:child_process'
import { inspect, type Ask } from '../shared/fair'
import type { Store } from './db'

export interface Judge { ask: Ask; close: () => void }
/** Posisi yang dihitung untuk tiap langkah. Ambang di shared/fair.ts diukur dengan angka ini. */
const NODES = 30000

/** Mesin catur di prosesnya sendiri, tanpa rahasia server di lingkungannya. */
export function createJudge(file = new URL('./fair-engine.js', import.meta.url)): Judge {
  const child: ChildProcess = fork(file, { env: {}, execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  let waiting: { resolve: (r: { best: string; score: number }) => void; reject: (e: Error) => void } | null = null, dead = false
  const fail = (e: Error) => { dead = true; waiting?.reject(e); waiting = null }
  child.on('message', (r) => { waiting?.resolve(r as { best: string; score: number }); waiting = null })
  child.on('error', fail); child.on('exit', () => fail(new Error('Mesin pemeriksa berhenti')))
  return {
    ask: (moves, only) => new Promise((resolve, reject) => {
      if (dead) return reject(new Error('Mesin pemeriksa berhenti'))
      const late = setTimeout(() => { child.kill(); fail(new Error('Mesin pemeriksa terlalu lama menjawab')) }, 60000)
      waiting = { resolve: (r) => { clearTimeout(late); resolve(r) }, reject: (e) => { clearTimeout(late); reject(e) } }
      child.send({ moves, only, nodes: NODES })
    }),
    close: () => { child.kill() },
  }
}

export interface InspectorOptions { /** Server ini yang memegang pertandingan. */ leading: () => boolean; /** Ada pertandingan yang sedang berjalan. */ busy: () => boolean; judge: () => Judge }
/**
 * Memeriksa pertandingan yang sudah selesai, satu posisi demi satu. Server gratis hanya punya sebagian kecil CPU, jadi ada
 * istirahat selama waktu kerjanya, dan dua puluh kali lebih lama selama ada yang bertanding.
 */
export function createInspector(store: Store, o: InspectorOptions) {
  let due = true, stopped = false, wake = () => {}, judge: Judge | null = null, run: Promise<void> | null = null
  const rest = (ms: number) => new Promise<void>((done) => { const t = setTimeout(done, ms); wake = () => { clearTimeout(t); done() } })
  const halted = () => stopped || !o.leading()

  async function drain() {
    try {
      due = false
      for (let g; !halted() && (g = await store.fair.next());) {
        judge ??= o.judge()
        const traces = await inspect(g.moves, Object.keys(g.players) as ('w' | 'b')[], g.times, async (moves, only) => {
          if (halted()) throw new Error('berhenti')
          const t = Date.now(), r = await judge!.ask(moves, only), spent = Date.now() - t
          await rest(o.busy() ? Math.max(1000, spent * 20) : spent)
          return r
        })
        await store.fair.save(g, traces)
      }
    } catch (e) {
      due = true
      if (!halted()) console.error('Pemeriksaan pertandingan gagal:', e)
    } finally { judge?.close(); judge = null; run = null }
  }
  return {
    /** Ada pertandingan baru di antrean. */
    add: () => { due = true },
    /** Dipanggil berkala; mulai bekerja bila ada antrean. */
    tick: () => { if (due && !run && !halted()) run = drain() },
    async stop() { stopped = true; wake(); judge?.close(); await run },
  }
}
