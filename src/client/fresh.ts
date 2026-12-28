/** Memasang versi baru website sendiri: diperiksa berkala, lalu halaman dimuat ulang saat pemain tidak sedang bertanding atau mengisi sesuatu. */
import { registerSW } from 'virtual:pwa-register'

let ready = false, playing = false
const CHECK = 10 * 60e3

function refresh() {
  if (!ready || playing || document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea')) return
  ready = false
  location.reload()
}
/** Selama pertandingan berjalan, versi baru menunggu sampai pemain kembali ke lobi. */
export function setPlaying(on: boolean) { playing = on; refresh() }

export function keepFresh() {
  registerSW({
    immediate: true,
    onNeedReload: () => { ready = true; refresh(); setInterval(refresh, 3000) },
    onRegisteredSW: (_, r) => {
      if (!r) return
      let last = Date.now()
      const check = () => { if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - last > CHECK) { last = Date.now(); r.update().catch(() => {}) } }
      setInterval(check, 60e3)
      document.addEventListener('visibilitychange', check)
    },
  })
}
