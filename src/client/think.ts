import type { EngineMove } from '../shared/engine'
import EngineWorker from './engine.worker?worker&inline'

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (m: EngineMove | null) => void>()

/** Mesin catur berjalan di Web Worker supaya animasi papan tetap mulus. */
export function think(fen: string, history: string[], level: number): Promise<EngineMove | null> {
  if (!worker) {
    worker = new EngineWorker()
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.move); waiting.delete(data.id) }
  }
  return new Promise((resolve) => { waiting.set(++seq, resolve); worker!.postMessage({ id: seq, fen, history, level }) })
}
