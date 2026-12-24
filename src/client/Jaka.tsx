import { artUrl } from './art'

export type Mood = 'santai' | 'pikir' | 'senang' | 'sedih' | 'kaget'

/** Jaka, maskot ChessOne: bidak kuda pahatan kayu dengan cincin emas. */
export const Jaka = ({ mood = 'santai' }: { mood?: Mood }) => <img className="jaka" src={artUrl(`jaka-${mood}`)} alt="" width="640" height="640" draggable={false} />
