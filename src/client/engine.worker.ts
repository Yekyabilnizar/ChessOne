import { BOT_LEVELS, Engine } from '../shared/engine'

const engine = new Engine()
self.onmessage = ({ data: { id, fen, history, level, study } }) => {
  if (study) return self.postMessage({ id, move: engine.search(fen, { depth: 5, timeMs: 160 }) })
  self.postMessage({ id, move: engine.search(fen, { ...BOT_LEVELS[level - 1], history }) })
}
