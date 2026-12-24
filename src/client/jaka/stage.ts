/** Satu panggung WebGL untuk semua tampilan Jaka: model dan kartu grafis dipakai bersama, tiap tampilan punya geraknya sendiri. */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { loadModel, type Model } from './model'
import { Motion } from './motion'

/** Bingkai kamera: titik tengah dan tinggi bidang (meter). `meja` mengikuti kamera art/scenes.py. */
const FRAMES = { wajah: { y: .735, h: .37 }, dada: { y: .628, h: .66 } } as const
export type Frame = keyof typeof FRAMES | 'meja'
export interface View { canvas: HTMLCanvasElement; frame: Frame; motion: Motion; onDraw?: () => void }

const views = new Set<View & { ctx: CanvasRenderingContext2D; seen: boolean; last: number }>()
let gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, model: Model, desk: THREE.Group
let ready: Promise<void> | null = null, raf = 0

let key: THREE.DirectionalLight

async function build(full = false) {
  gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.06
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(16, 1, .5, 12)
  const pm = new THREE.PMREMGenerator(gl)
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose()
  key = new THREE.DirectionalLight('#fff0df', 2.7); key.position.set(-1.3, 1.9, 2.1); key.target.position.set(0, .55, .05)
  key.castShadow = true; Object.assign(key.shadow.camera, { left: -.5, right: .5, top: .5, bottom: -.5, near: 1, far: 5 }); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .004; key.shadow.radius = 5
  const rim = new THREE.DirectionalLight('#b9d2ff', 3.6); rim.position.set(1.7, 1.5, -1.5); rim.target.position.set(0, .6, 0)
  const warm = new THREE.DirectionalLight('#ffd9a8', 2.2); warm.position.set(-1.8, 1, -1.2); warm.target.position.set(0, .6, 0)
  scene.add(key, key.target, rim, rim.target, warm, warm.target)
  model = await loadModel()
  scene.add(model.root); model.suit(suit)
  // Browser tanpa akselerasi grafis menggambar dengan prosesor: langsung pakai versi ringan tanpa menunggu pengukuran.
  const ctx = gl.getContext(), info = ctx.getExtension('WEBGL_debug_renderer_info')
  if (!full && /swiftshader|llvmpipe|software|basic render/i.test(String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER)))) { lighten(); level = 3 }
  // Meja tak terlihat: menutupi badan di balik meja dan menerima bayangan tangan.
  desk = new THREE.Group()
  const top = new THREE.PlaneGeometry(4, 1.2).rotateX(-Math.PI / 2).translate(0, .163, .74)
  const hide = new THREE.Mesh(top, new THREE.MeshBasicMaterial({ colorWrite: false })), shade = new THREE.Mesh(top, new THREE.ShadowMaterial({ opacity: .55, polygonOffset: true, polygonOffsetFactor: -1 }))
  hide.renderOrder = -1; shade.receiveShadow = true
  desk.add(hide, shade); scene.add(desk)
}

function draw(v: View & { ctx: CanvasRenderingContext2D }) {
  const { canvas: c } = v, w = c.width, h = c.height, size = gl.getDrawingBufferSize(new THREE.Vector2())
  if (size.x < w || size.y < h) gl.setSize(Math.max(size.x, w), Math.max(size.y, h), false)
  v.motion.apply(model)
  desk.visible = v.frame === 'meja'
  if (v.frame === 'meja') {
    camera.fov = 53.13; camera.aspect = 1; camera.position.set(0, .703, 2.316); camera.rotation.set(0, 0, 0)
    camera.setViewOffset(2000, 2000, 560, 705, 880, 880)
  } else {
    const f = FRAMES[v.frame]
    camera.clearViewOffset(); camera.fov = 16; camera.aspect = w / h
    camera.position.set(.1, f.y + .05, f.h / 2 / Math.tan(THREE.MathUtils.degToRad(8)) + .06); camera.lookAt(0, f.y, .06)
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
let level = 0, hold = 0, drew = false, before = 0, since = 0, gaps: number[] = []
const sharp = () => (level < 2 ? 2 : Math.max(1.5, Math.min(devicePixelRatio || 1, 2)))

/** Mulai mengukur dari awal. Dua detik pertama dilewati karena halaman masih dimuat dan pasti tersendat. */
function measure(wait = 2000) { since = performance.now() + wait; gaps = [] }

function lighten() {
  model.light()
  key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null
}

function pace(now: number) {
  const d = now - before; before = now
  // Setelah tiap gambar, beri jeda selama waktu menggambarnya, supaya tombol dan papan tetap cepat ditekan.
  if (level > 2 && drew) hold = now + Math.min(d, 800) * 1.2
  drew = false
  if (now < since || d > 4000 || level > 2) return
  gaps.push(d)
  if (gaps.length < 30 && (gaps.length < 6 || now - since < 3000)) return
  const usual = gaps.sort((a, b) => a - b)[gaps.length >> 1]
  if (usual < 38) return measure(0)
  level++; measure(500)
  if (level === 1) lighten()
}

function loop(now: number) {
  raf = requestAnimationFrame(loop)
  if (document.hidden) return
  pace(now)
  if (now < hold) return
  for (const v of views) {
    if (!v.seen) continue
    // Tampilan kecil cukup 30 gambar per detik; ini menghemat baterai.
    if (now - v.last < (v.canvas.clientWidth > 250 ? 15 : 31)) continue
    const dpr = sharp(), w = Math.round(v.canvas.clientWidth * dpr), h = Math.round(v.canvas.clientHeight * dpr)
    if (!w || !h) continue
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h }
    v.motion.step((now - v.last) / 1000); v.last = now
    draw(v); drew = true
  }
}

/** Jas yang sedang dipakai Jaka di semua tampilan. */
let suit: string | null = null
export function wear(color: string | null) { suit = color; model?.suit(color) }

/** Memasang satu tampilan. Mengembalikan fungsi untuk melepasnya. */
export async function mount(view: View) {
  await (ready ??= build())
  const v = { ...view, ctx: view.canvas.getContext('2d')!, seen: true, last: performance.now() }
  const io = new IntersectionObserver(([e]) => { v.seen = e.isIntersecting; v.last = performance.now() })
  io.observe(view.canvas); views.add(v); measure()
  if (!raf) raf = requestAnimationFrame(loop)
  return () => { io.disconnect(); views.delete(v); if (!views.size) { cancelAnimationFrame(raf); raf = 0 } }
}

/** Menggambar satu pose diam, untuk gambar pengganti (scripts/jaka-poster.mjs) dan pemeriksaan. */
export async function still(canvas: HTMLCanvasElement, frame: Frame, motion: Motion) {
  await (ready ??= build(true))
  draw({ canvas, frame, motion, ctx: canvas.getContext('2d')! })
}
