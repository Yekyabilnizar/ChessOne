import { toggleMusic, useStore } from './store'
import { Icon } from './ui'

export function MusicButton() {
  const { music } = useStore()
  return <button type="button" className="round music" aria-pressed={music} aria-label={music ? 'Matikan musik' : 'Nyalakan musik'} onClick={toggleMusic}><Icon n="music" /></button>
}
