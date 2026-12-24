import { BOT_LEVELS, Engine } from '../shared/engine'

const engine = new Engine()
self.onmessage = ({ data: { id, fen, history, level } }) => {
  self.postMessage({ id, move: engine.search(fen, { ...BOT_LEVELS[level - 1], history }) })
}
