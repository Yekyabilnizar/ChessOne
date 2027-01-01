import { useEffect, useRef, useState } from 'react'
import { artUrl } from './art'
import type { Motion } from './jaka/motion'
import type { Frame } from './jaka/stage'
import { mascotOf } from '../shared/progress'
import { speak } from './voice'
import { useStore } from './store'

export type Mood = 'santai' | 'pikir' | 'senang' | 'sedih' | 'kaget' | 'halo'

interface Props {
  mood?: Mood
  frame?: Frame
  /** Ucapan yang sedang ditampilkan; mulut Jaka ikut bergerak setiap kali berubah. */
  say?: string
  /** Ucapannya hanya tampil sebagai teks, tanpa suara. */
  quiet?: boolean
  /** Arah lirikan di layar, -1 sampai 1; Jaka melirik setiap kali nilainya berubah. */
  look?: [x: number, y: number]
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Maskot ChessOne, Jaka atau Rara sesuai pilihan pemain: pecatur berjas hitam yang digambar langsung sebagai model 3D dan selalu bergerak.
 * Gambar diam dipakai selama model dimuat, saat perangkat tidak punya WebGL, atau saat pemain meminta gerakan dikurangi.
 */
export function Jaka({ mood = 'santai', frame = 'dada', say, quiet, look }: Props) {
  const who = mascotOf(useStore().profile).id
  const canvas = useRef<HTMLCanvasElement>(null), motion = useRef<Motion | null>(null)
  const first = useRef(mood); first.current = mood
  const [live, setLive] = useState(false)

  useEffect(() => {
    if (calm()) return
    let off = false, release: (() => void) | undefined
    void Promise.all([import('./jaka/stage'), import('./jaka/motion')]).then(async ([stage, { Motion }]) => {
      if (off || !canvas.current) return
      const m = new Motion()
      m.setMood(first.current)
      const stop = await stage.mount({ canvas: canvas.current, frame, motion: m, onDraw: () => setLive(true) })
      if (off) return stop()
      release = stop; motion.current = m
    }).catch((e) => console.warn('Jaka memakai gambar diam:', e))
    return () => { off = true; release?.(); motion.current = null }
  }, [frame])

  useEffect(() => { motion.current?.setMood(mood) }, [mood, live])
  useEffect(() => { if (say && (quiet || !speak(say, (s) => motion.current?.talkFor(s)))) motion.current?.say(say) }, [say])
  useEffect(() => { if (look) motion.current?.glance(...look) }, [look?.[0], look?.[1]])

  return (
    <div className={`jaka ${frame} ${live ? 'live' : ''}`} aria-hidden="true">
      <img src={artUrl(`${who}-${mood === 'halo' ? 'santai' : mood}`)} alt="" draggable={false} />
      <canvas ref={canvas} />
    </div>
  )
}
