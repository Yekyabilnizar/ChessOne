import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { TIERS } from '../shared/progress'
import { artUrl } from './art'
import { calm } from './Jaka'
import { tr } from './lang'
import { drawRise, forget, SHOWS } from './naik'
import { naik, play } from './sound'

const load = (n: string) => { const img = new Image(); img.src = artUrl(n); return img.decode().then(() => img, () => null) }

/** Layar penuh saat naik tingkat: lambang lama berganti menjadi yang baru. Bisa dilewati kapan saja. */
export function RankUp({ from, to, onDone }: { from: number; to: number; onDone: () => void }) {
  const box = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null), jump = useRef(() => {})
  const [shown, setShown] = useState(false), [ended, setEnded] = useState(false)
  const show = SHOWS[to]
  useEffect(() => {
    const d = box.current!, c = canvas.current!, g = c.getContext('2d')!, still = calm()
    if (!d.open) d.showModal()
    let off = false, frame = 0, start = 0, skip = 0, hush = () => {}, named = false, done = false
    let redraw = () => {}, fine = 1, slow = 0, last = 0
    const size = () => { const k = Math.min(devicePixelRatio, innerWidth < 900 ? 2 : 1.5) * fine; c.width = Math.round(innerWidth * k); c.height = Math.round(innerHeight * k); redraw() }
    size(); addEventListener('resize', size)
    jump.current = () => { if (!start || done) return; hush(); skip = show.end; start = performance.now(); play('promote') }
    void Promise.all([load(`pangkat-${from}`), load(`pangkat-${to}`), ...(to === 7 ? [0, 1, 2, 3, 4, 5, 6].map((i) => load(`pangkat-${i}-kecil`)) : [])]).then(([a, b, ...past]) => {
      if (off) return
      start = performance.now()
      if (still) { skip = show.end; play('promote') } else hush = naik(to)
      const loop = (now: number) => {
        // HP yang kewalahan mendapat gambar yang lebih ringan supaya geraknya tetap mulus.
        if (last && now - last > 26 && now - last < 400 && ++slow === 14) { fine = .6; size() }
        last = now
        const t = skip + Math.max(0, now - start) / 1000
        drawRise(g, { tier: to, from: a, to: b, past }, t, c.width, c.height, Math.min(c.width * (to === 7 ? .6 : .66), c.height * .46), c.height * .42)
        if (!named && t >= show.land + .25) { named = true; setShown(true) }
        if (!done && t >= show.end) { done = true; setEnded(true) }
        // Dengan gerak dikurangi cukup satu gambar akhir.
        if (!still) frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
      if (still) redraw = () => loop(performance.now())
    })
    return () => { off = true; cancelAnimationFrame(frame); removeEventListener('resize', size); hush(); forget(); d.close() }
  }, [])
  const next = () => (ended ? onDone() : jump.current())
  return (
    <dialog ref={box} className="naik-layar" aria-label={tr`Naik tingkat`} style={{ '--gem': show.gem, '--metal': show.metal } as CSSProperties} onCancel={(e) => { e.preventDefault(); next() }} onClick={next}>
      <canvas ref={canvas} aria-hidden />
      <div className="naik-teks" aria-live="polite">{shown && <><small>{tr`Naik tingkat`}</small><b className={to >= 5 ? 'nama-tinggi' : ''}>{TIERS[to].name}</b></>}</div>
      <button type="button" className={`btn ${ended ? 'gold' : 'plain'}`} onClick={(e) => { e.stopPropagation(); next() }}>{ended ? tr`Lanjut` : tr`Lewati`}</button>
    </dialog>
  )
}
