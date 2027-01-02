/** Satu panggung WebGL untuk semua tampilan maskot: model dan kartu grafis dipakai bersama, tiap tampilan punya geraknya sendiri. */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { loadModel, type Model } from './model'
import { buildArena, type Arena, type Rig } from './arena'
import { Motion } from './motion'
import { hushed } from './hush'
import { suitColor, type Mascot } from '../../shared/progress'
import { giftOf, type Motif } from '../../shared/economy'

/** Bingkai kamera: titik tengah dan tinggi bidang (meter). `panggung` diatur oleh arena.ts. */
const FRAMES = { wajah: { y: .735, h: .37 }, dada: { y: .628, h: .66 } } as const
export type Frame = keyof typeof FRAMES | 'panggung'
export interface View { canvas: HTMLCanvasElement; frame: Frame; motion: Motion; rig?: Rig; /** Hanya digambar ulang saat ada yang berubah, untuk pemain yang mengurangi gerakan. */ frozen?: boolean; onDraw?: () => void }

const views = new Set<View & { ctx: CanvasRenderingContext2D; seen: boolean; last: number }>()
let gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, model: Model
let ready: Promise<void> | null = null, raf = 0
let arena: Arena | null = null, making: Promise<Arena> | null = null, rim: THREE.DirectionalLight, warm: THREE.DirectionalLight

let key: THREE.DirectionalLight

/** Maskot yang sedang tampil. Tiap model dimuat sekali, saat pertama kali dipilih. */
let who: Mascot = 'jaka'
const cast = new Map<Mascot, Promise<Model>>()
async function bring(): Promise<void> {
  const want = who
  if (!cast.has(want)) cast.set(want, loadModel(want).catch((e) => { cast.delete(want); throw e }))
  const m = await cast.get(want)!
  if (want !== who) return bring()
  if (m === model) return
  if (model) scene.remove(model.root)
  model = m; scene.add(m.root); m.suit(suit, motif); if (level > 0) m.light()
  for (const v of views) dirty.add(v.canvas)
  measure()
}
export async function choose(next: Mascot) { if (next === who) return; who = next; if (ready) { await ready; await bring() } }

async function build(full = false) {
  gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  gl.autoClear = true; gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.06
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(16, 1, .5, 12)
  const pm = new THREE.PMREMGenerator(gl)
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose()
  key = new THREE.DirectionalLight('#fff0df', 2.7); key.position.set(-1.3, 1.9, 2.1); key.target.position.set(0, .55, .05)
  key.castShadow = true; Object.assign(key.shadow.camera, { left: -.5, right: .5, top: .5, bottom: -.5, near: 1, far: 5 }); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .004; key.shadow.radius = 5
  rim = new THREE.DirectionalLight('#b9d2ff', 3.6); rim.position.set(1.7, 1.5, -1.5); rim.target.position.set(0, .6, 0)
  warm = new THREE.DirectionalLight('#ffd9a8', 2.2); warm.position.set(-1.8, 1, -1.2); warm.target.position.set(0, .6, 0)
  scene.add(key, key.target, rim, rim.target, warm, warm.target)
  await bring()
  // Browser tanpa akselerasi grafis menggambar dengan prosesor: langsung pakai versi ringan tanpa menunggu pengukuran.
  const ctx = gl.getContext(), info = ctx.getExtension('WEBGL_debug_renderer_info')
  if (!full && /swiftshader|llvmpipe|software|basic render/i.test(String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER)))) { lighten(); level = 3 }
}

/** Panggung baru dibuat saat pertama kali diperlukan. */
const openArena = () => (making ??= buildArena(Math.min(8, gl.capabilities.getMaxAnisotropy())).then((a) => { arena = a; a.group.visible = false; scene.add(a.group); if (level > 0) a.plain(); return a }))

/** Cahaya studio untuk Jaka setengah badan, atau cahaya latar panggung. */
let lit = ''
function relight(name: string) {
  if (name === lit) return
  lit = name
  const c = key.shadow.camera, l = name ? arena!.light : null, wide = l ? 2.6 : .5
  Object.assign(c, { left: -wide, right: wide, top: wide, bottom: -wide, near: l ? .5 : 1, far: l ? 12 : 5 }); c.updateProjectionMatrix(); key.shadow.normalBias = l ? .014 : .004
  if (l) {
    key.color.set(l.key); key.intensity = l.front; key.position.set(-2.4, 3.4, 4.4); key.target.position.set(0, -.3, -.8)
    rim.color.set(l.sun); rim.intensity = l.power; rim.position.set(...l.from); rim.target.position.set(0, 0, 0)
    warm.color.set(l.sky); warm.intensity = l.cool; warm.position.set(-l.from[0], 1.4, -2); warm.target.position.set(0, 0, 0); scene.environmentIntensity = l.env
  } else {
    key.color.set('#fff0df'); key.intensity = 2.7; key.position.set(-1.3, 1.9, 2.1); key.target.position.set(0, .55, .05)
    rim.color.set('#b9d2ff'); rim.intensity = 3.6; rim.position.set(1.7, 1.5, -1.5); rim.target.position.set(0, .6, 0)
    warm.color.set('#ffd9a8'); warm.intensity = 2.2; warm.position.set(-1.8, 1, -1.2); warm.target.position.set(0, .6, 0); scene.environmentIntensity = .42
  }
}

function draw(v: View & { ctx: CanvasRenderingContext2D }) {
  const { canvas: c } = v, w = c.width, h = c.height, size = gl.getDrawingBufferSize(new THREE.Vector2())
  if (size.x < w || size.y < h) gl.setSize(Math.max(size.x, w), Math.max(size.y, h), false)
  const rig = arena && v.rig
  if (rig) v.motion.stand = rig.setup.shot === 'lobi' && Math.abs(rig.spin) < .12 ? 'tumpu' : 'lepas'
  model.root.rotation.y = 0; v.motion.apply(model)
  if (rig) model.root.rotation.y = rig.spin
  model.full(!!rig)
  if (arena) arena.group.visible = !!rig
  relight(rig ? rig.setup.scene : '')
  if (rig) {
    rig.apply(camera, w / h); arena!.animate(performance.now() / 1000, camera, rig.target, rig.setup.heat)
    if (arena!.mirrored) arena!.reflect(gl, scene, camera, rig.target, w, h)
  } else {
    const f = FRAMES[v.frame as keyof typeof FRAMES]
    camera.near = .5; camera.far = 12; camera.clearViewOffset(); camera.fov = 16; camera.aspect = w / h
    const y = f.y + model.fit.eye
    camera.position.set(.1, y + .05, f.h / 2 / Math.tan(THREE.MathUtils.degToRad(8)) + .06); camera.lookAt(0, y, .06)
  }
  camera.updateProjectionMatrix()
  const H = gl.getDrawingBufferSize(size).y
  gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true)
  gl.setClearColor(0, 0); gl.render(scene, camera)
  v.ctx.clearRect(0, 0, w, h); v.ctx.drawImage(gl.domElement, 0, H - h, w, h, 0, 0, w, h)
  v.onDraw?.(); v.onDraw = undefined
}

/**
 * Penyesuaian untuk perangkat lambat. Gambar tidak pernah lebih kasar dari layarnya; yang dikurangi berturut-turut:
 * 1 rambut dan bayangan lebih ringan, 2 ketajaman 2x menjadi 1,5x, 3 jumlah gambar per detik.
 */
const dirty = new Set<HTMLCanvasElement>()
export const redraw = (c: HTMLCanvasElement) => { dirty.add(c) }
let level = 0, hold = 0, drew = false, before = 0, since = 0, gaps: number[] = []
const sharp = () => (level < 2 ? 2 : Math.max(1.5, Math.min(devicePixelRatio || 1, 2)))

/** Mulai mengukur dari awal. Dua detik pertama dilewati karena halaman masih dimuat dan pasti tersendat. */
function measure(wait = 2000) { since = performance.now() + wait; gaps = [] }

function lighten() {
  model.light(); arena?.plain()
  key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null
}

function pace(now: number) {
  const d = now - before; before = now
  // Setelah tiap gambar, beri jeda selama waktu menggambarnya, supaya tombol dan papan tetap cepat ditekan.
  if (level > 2 && drew) hold = now + Math.min(d, 800) * ([...views].some((v) => v.seen && v.rig) ? 1.2 : 3.5)
  drew = false
  if (now < since || d > 4000 || level > 2) return
  gaps.push(d)
  if (gaps.length < 30 && (gaps.length < 6 || now - since < 3000)) return
  const usual = gaps.sort((a, b) => a - b)[gaps.length >> 1]
  // Di bawah sekitar 45 gambar per detik gerakan sudah terasa patah; tahap terakhir hanya untuk perangkat yang benar-benar berat.
  if (usual < (level < 2 ? 22 : 38)) return measure(0)
  level++; measure(500)
  if (level === 1) lighten()
}

function loop(now: number) {
  raf = requestAnimationFrame(loop)
  if (document.hidden) return
  pace(now)
  if (now < hold || hushed(now)) return
  for (const v of views) {
    if (!v.seen) continue
    // Hanya panggung penuh yang digambar 60 kali per detik; Jaka di samping papan cukup 30 supaya papan tetap ringan.
    if (v.frozen && !dirty.has(v.canvas)) continue
    if (now - v.last < (v.frame === 'panggung' ? 15 : 31)) continue
    // Layar penuh dibatasi 2,6 juta titik supaya tetap lancar di monitor besar.
    const area = v.canvas.clientWidth * v.canvas.clientHeight, dpr = Math.min(sharp(), Math.sqrt((level > 1 ? 1.3e6 : 2.6e6) / Math.max(1, area))), w = Math.round(v.canvas.clientWidth * dpr), h = Math.round(v.canvas.clientHeight * dpr)
    if (!w || !h) continue
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h }
    const dt = v.frozen ? 9 : (now - v.last) / 1000
    dirty.delete(v.canvas); v.motion.step(v.frozen ? .1 : dt); v.rig?.step(dt); v.last = now
    draw(v); drew = true
  }
}

/** Jas yang sedang dipakai Jaka di semua tampilan. */
let suit: string | null = null, motif: Motif | undefined
/** Jas maskot; kosong berarti warna aslinya. */
export function wear(id?: string | null) { suit = id && id !== 'hitam' ? suitColor(id) : null; motif = giftOf('suit', id ?? '')?.motif; model?.suit(suit, motif) }

/** Memasang satu tampilan. Mengembalikan fungsi untuk melepasnya. */
export async function mount(view: View) {
  await (ready ??= build())
  if (view.rig) await (await openArena()).ready(view.rig.setup)
  const v = { ...view, ctx: view.canvas.getContext('2d')!, seen: true, last: performance.now() }
  const io = new IntersectionObserver(([e]) => { v.seen = e.isIntersecting; v.last = performance.now() })
  io.observe(view.canvas); views.add(v); dirty.add(view.canvas); measure()
  if (!raf) raf = requestAnimationFrame(loop)
  return () => { io.disconnect(); views.delete(v); if (!views.size) { cancelAnimationFrame(raf); raf = 0 } }
}

/** Mengganti papan, bidak, atau latar panggung yang sedang tampil. */
export async function dress(rig: Rig, setup: Rig['setup']) { rig.setup = setup; if (making) { await (await making).ready(setup); lit = '?' } }

/** Menggambar satu pose diam, untuk gambar pengganti (scripts/jaka-poster.mjs) dan pemeriksaan. */
export async function still(canvas: HTMLCanvasElement, frame: Frame, motion: Motion, rig?: Rig) {
  await (ready ??= build(true))
  if (rig) { await (await openArena()).ready(rig.setup); lit = '?'; rig.step(9) }
  draw({ canvas, frame, motion, rig, ctx: canvas.getContext('2d')! })
}
