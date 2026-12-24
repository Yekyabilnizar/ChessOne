import { Worker } from 'node:worker_threads'
import type { EngineMove } from '../shared/engine'

/** Bot berpikir di thread terpisah supaya pertandingan lain tidak ikut tersendat. */
export function createBot() {
  let worker: Worker | null = null
  let seq = 0
  const waiting = new Map<number, { resolve: (m: EngineMove | null) => void; reject: (e: Error) => void }>()
  const fail = (e: Error) => { for (const w of waiting.values()) w.reject(e); waiting.clear(); worker = null }
  const start = () => {
    const w = new Worker(new URL('./engine-worker.js', import.meta.url))
    w.on('message', ({ id, move }) => { waiting.get(id)?.resolve(move); waiting.delete(id) })
    w.on('error', fail)
    w.unref()
    return w
  }
  return {
    think: (fen: string, history: string[], level: number) => new Promise<EngineMove | null>((resolve, reject) => {
      worker ??= start()
      waiting.set(++seq, { resolve, reject })
      worker.postMessage({ id: seq, fen, history, level })
    }),
    close: () => worker?.terminate(),
  }
}
export type Bot = ReturnType<typeof createBot>
