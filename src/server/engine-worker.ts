import { parentPort } from 'node:worker_threads'
import { BOT_LEVELS, Engine } from '../shared/engine'

const engine = new Engine()
parentPort!.on('message', ({ id, fen, history, level }) => {
  const opts = BOT_LEVELS[level - 1]
  const move = engine.search(fen, { ...opts, timeMs: Math.min(opts.timeMs, 1200), history })
  parentPort!.postMessage({ id, move })
})
