import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { artUrl } from './art'
import { calm, type Mood } from './Jaka'
import type { Rig, Setup } from './jaka/arena'
import type { Motion } from './jaka/motion'
import { play } from './sound'
import { speak } from './voice'
import { useStore } from './store'
import { mascotOf } from '../shared/progress'

/** Panggung 3D di belakang lobi, garasi, dan profil. Satu panggung untuk semuanya, jadi kamera terbang halus saat pindah halaman. */
export interface Show extends Setup { mood?: Mood; /** Kalimat yang sedang diucapkan Jaka. */ say?: string }
/** Halaman bisa menanggapi ketukan pada Jaka. */
export const tapped: { run: (() => void) | null } = { run: null }
let arrived = false
let show: Show = { shot: 'lobi', board: 'jati', pieces: 'jati', scene: 'senja' }
const subs = new Set<() => void>()
const useShow = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => show)
const same = (a: Show, b: Show) => (['shot', 'board', 'pieces', 'scene', 'x', 'y', 'far', 'mood', 'heat', 'say'] as const).every((k) => a[k] === b[k])
/** Halaman memanggil ini untuk mengatur bingkai kamera dan isi panggung. */
export function useStage(next: Show) {
  useEffect(() => { if (!same(show, next)) { show = next; subs.forEach((f) => f()) } })
}
/** Letak Jaka untuk layar tegak dan lebar. */
export function useWide() {
  const q = matchMedia('(min-width: 900px)')
  return useSyncExternalStore((f) => { q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, () => matchMedia('(min-width: 900px)').matches)
}

const GREET: Mood[] = ['halo', 'senang', 'kaget', 'pikir']
export function Arena() {
  const who = mascotOf(useStore().profile).id
  const s = useShow(), canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef<{ motion: Motion; rig: Rig; stage: typeof import('./jaka/stage') } | null>(null)
  const [on, setOn] = useState(false), taps = useRef(0), back = useRef(0)

  useEffect(() => {
    let off = false, release: (() => void) | undefined
    void Promise.all([import('./jaka/stage'), import('./jaka/motion'), import('./jaka/arena')]).then(async ([stage, { Motion }, { Rig }]) => {
      if (off || !canvas.current) return
      const motion = new Motion('tumpu'), frozen = calm(), rig = new Rig(show, !frozen && !arrived); arrived = true
      motion.setMood(frozen ? 'santai' : show.mood ?? 'halo')
      const stop = await stage.mount({ canvas: canvas.current, frame: 'panggung', motion, rig, frozen, onDraw: () => setOn(true) })
      if (off) return stop()
      release = stop; live.current = { motion, rig, stage }
      void stage.dress(rig, show)
    }).catch((e) => console.warn('Panggung memakai gambar diam:', e))
    return () => { off = true; release?.(); live.current = null; clearTimeout(back.current) }
  }, [])
  useEffect(() => {
    const l = live.current
    if (!l) return
    void l.stage.dress(l.rig, s).then(() => canvas.current && l.stage.redraw(canvas.current))
    l.stage.redraw(canvas.current!)
    l.motion.setMood(s.mood ?? 'santai')
  }, [s])
  useEffect(() => { if (s.say && !speak(s.say, (t) => live.current?.motion.talkFor(t))) live.current?.motion.say(s.say) }, [s.say])
  // Gerak kursor di mana pun ikut menggeser kamera, juga saat kursor ada di atas tombol.
  useEffect(() => {
    const on = (e: PointerEvent) => { const r = live.current?.rig; if (r && e.pointerType === 'mouse') r.aim = [(e.clientX / innerWidth - .5) * 2, (e.clientY / innerHeight - .5) * 2] }
    addEventListener('pointermove', on); return () => removeEventListener('pointermove', on)
  }, [])

  // Geser untuk memutar Jaka, ketuk untuk menyapanya, dan mata Jaka mengikuti kursor.
  const from = useRef<{ x: number; far: number } | null>(null)
  const glance = (e: React.PointerEvent) => live.current?.motion.glance(Math.max(-1, Math.min(1, (e.clientX / innerWidth - .5) * 1.6)), Math.max(-1, Math.min(1, (.35 - e.clientY / innerHeight) * 1.3)), 1.6)
  return (
    <div className={`arena ${on ? 'on' : ''}`} aria-hidden="true"
      onPointerDown={(e) => { from.current = { x: e.clientX, far: 0 }; e.currentTarget.setPointerCapture(e.pointerId); live.current?.rig.grab() }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f) return glance(e)
        const dx = e.clientX - f.x; f.x = e.clientX; f.far += Math.abs(dx)
        live.current?.rig.drag(dx * .009); if (canvas.current) live.current?.stage.redraw(canvas.current)
      }}
      onPointerCancel={() => { from.current = null; live.current?.rig.drop() }}
      onPointerUp={() => {
        const tap = from.current && from.current.far < 6, l = live.current
        from.current = null; l?.rig.drop()
        if (!tap || !l || calm()) return
        play('tap'); tapped.run?.(); l.motion.setMood(GREET[taps.current++ % GREET.length])
        clearTimeout(back.current); back.current = window.setTimeout(() => live.current?.motion.setMood(show.mood ?? 'santai'), 2800)
      }}>
      <img src={artUrl(`lobi-${who === 'jaka' ? '' : `${who}-`}${s.scene}`)} alt="" draggable={false} />
      <canvas ref={canvas} />
    </div>
  )
}
