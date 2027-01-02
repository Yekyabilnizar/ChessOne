/** Satu panggung WebGL untuk semua tampilan maskot: model dan kartu grafis dipakai bersama, tiap tampilan punya geraknya sendiri. */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { loadModel, type Model } from './model'
import { buildArena, type Arena, type Rig } from './arena'
import { Motion } from './motion'
import { hushed } from './hush'
import { special, suitColor, type Mascot } from '../../shared/progress'
import type { Motif } from '../../shared/economy'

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
  if (!cast.has(want)) cast.set(want, loadModel(want, phone && !posing).catch((e) => { cast.delete(want); throw e }))
  const m = await cast.get(want)!
  if (want !== who) return bring()
  if (m === model) return
  if (model) scene.remove(model.root)
  model = m; scene.add(m.root); m.suit(suit, motif); if (level > 0) m.light()
  stale = true
  for (const v of views) dirty.add(v.canvas)
  measure()
}
export async function choose(next: Mascot) { if (next === who) return; who = next; if (ready) { await ready; await bring() } }

/** HP dan tablet: model, rambut, dan bayangannya lebih ringan sejak gambar pertama, tanpa menunggu pengukuran. */
const phone = matchMedia('(hover: none) and (pointer: coarse)').matches
let posing = false

async function build(full = false) {
  posing = full
  gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  gl.autoClear = true; gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.06
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(16, 1, .5, 12)
  const pm = new THREE.PMREMGenerator(gl)
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose()
  key = new THREE.DirectionalLight('#fff0df', 2.7); key.position.set(-1.3, 1.9, 2.1); key.target.position.set(0, .55, .05)
  key.castShadow = true; Object.assign(key.shadow.camera, { left: -.5, right: .5, top: .5, bottom: -.5, near: 1, far: 5 }); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .004; key.shadow.radius = 5
  rim = new THREE.DirectionalLight('#b9d2ff', 3.6); rim.position.set(1.7, 1.5, -1.5); rim.target.position.set(0, .6, 0)
  warm = new THREE.DirectionalLight('#ffd9a8', 2.2); warm.position.set(-1.8, 1, -1.2); warm.target.position.set(0, .6, 0)
  scene.add(key, key.target, rim, rim.target, warm, warm.target)
  if (!full) level = Math.max(phone ? 2 : 0, recall())
  if (level > 0) key.shadow.mapSize.set(1024, 1024)
  await bring()
  // Browser tanpa akselerasi grafis menggambar dengan prosesor: langsung pakai versi ringan tanpa menunggu pengukuran.
  const ctx = gl.getContext(), info = ctx.getExtension('WEBGL_debug_renderer_info')
  if (!full && /swiftshader|llvmpipe|software|basic render/i.test(String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER)))) { if (!level) lighten(); level = LAST; soft = true }
}

/** Panggung baru dibuat saat pertama kali diperlukan. */
const openArena = () => (making ??= buildArena(Math.min(phone ? 4 : 8, gl.capabilities.getMaxAnisotropy())).then((a) => { arena = a; a.group.visible = false; scene.add(a.group); if (level > 0) a.plain(); return a }))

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

/** Bayangan terakhir dibuat untuk tampilan jenis apa, sudah berapa gambar yang lalu, dan apakah harus dibuat ulang. */
let shadowOf = '', shade = 0, stale = true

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
  const kind = rig ? 'panggung' : 'badan'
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
  // Di panggung bayangan hanya bergeser pelan, jadi perangkat ringan menggambarnya selang-seling. Jaka kecil selalu dibuatkan sendiri:
  // tiap tampilan punya posenya, dan bayangan dari pose lain menghitamkan matanya.
  if (stale || shadowOf !== kind || ++shade >= (rig && level > 1 && level < LAST ? 2 : 1)) { gl.shadowMap.needsUpdate = true; shade = 0; stale = false; shadowOf = kind }
  const H = gl.getDrawingBufferSize(size).y
  gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true)
  gl.setClearColor(0, 0); gl.render(scene, camera)
  v.ctx.clearRect(0, 0, w, h); v.ctx.drawImage(gl.domElement, 0, H - h, w, h, 0, 0, w, h)
  v.onDraw?.(); v.onDraw = undefined
}

/**
 * Penyesuaian untuk perangkat lambat. Yang dikurangi berturut-turut: 1 rambut, bayangan, dan pantulan lantai,
 * 2 sampai 4 ketajaman panggung, dan di tahap terakhir panggung digambar 30 kali per detik dengan jarak yang tetap. HP mulai dari tahap 2.
 */
const LAST = 4, SHARP = [2, 2, 1.5, 1.25, 1], AREA = [2.6e6, 2.6e6, 1.3e6, 9e5, 6e5]
const dirty = new Set<HTMLCanvasElement>()
export const redraw = (c: HTMLCanvasElement) => { dirty.add(c) }
/** `soft`: browser tanpa akselerasi grafis, semuanya digambar prosesor. */
let level = 0, soft = false, hold = 0, drew = false, drawn = 0, before = 0, since = 0, slow = 0, gaps: number[] = []

/** Tahap yang cocok diingat seminggu di perangkat ini, supaya kunjungan berikutnya lancar sejak awal. */
const KEY = 'chessone.grafis', WEEK = 7 * 864e5
function recall() { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && Date.now() - v.at < WEEK ? Math.max(0, Math.min(LAST, Number(v.level) || 0)) : 0 } catch { return 0 } }
function remember() { try { localStorage.setItem(KEY, JSON.stringify({ level, at: Date.now() })) } catch { /* penyimpanan diblokir */ } }

/** Mulai mengukur dari awal. Dua detik pertama dilewati karena halaman masih dimuat dan pasti tersendat. */
function measure(wait = 2000) { since = performance.now() + wait; gaps = []; slow = 0 }

function lighten() {
  model.light(); arena?.plain()
  key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; stale = true
}

function pace(now: number) {
  const d = now - before; before = now
  // Perangkat yang tetap kewalahan di tahap terakhir diberi jeda setelah tiap gambar, supaya tombol dan papan tetap cepat ditekan.
  if (level === LAST && drew && (soft || d > 45)) hold = now + Math.min(d, 800) * ([...views].some((v) => v.seen && v.rig) ? 1.2 : 3.5)
  if (drew) drawn = now
  drew = false
  // Selama tidak ada yang digambar, kelancaran halaman tidak menunjukkan berat panggungnya.
  if (now < since || d > 4000 || level === LAST || now - drawn > 100) return
  gaps.push(d)
  if (gaps.length < 45 && (gaps.length < 6 || gaps.reduce((a, b) => a + b) < 3000)) return
  // Rata-rata, bukan nilai tengah: Jaka di samping papan hanya digambar pada sebagian layar, jadi nilai tengahnya selalu tampak lancar.
  const kept = gaps.sort((a, b) => a - b).slice(0, Math.ceil(gaps.length * .95)), usual = kept.reduce((a, b) => a + b) / kept.length
  gaps = []
  // Di bawah sekitar 48 gambar per detik gerakan sudah terasa patah. Dua kali berturut-turut, supaya satu sendatan tidak dihitung.
  if (usual < 21) { slow = 0; return }
  if (++slow < 2) return
  level++; measure(500); remember()
  if (level === 1) lighten()
}

/** Ketajaman satu tampilan. Layar penuh juga dibatasi jumlah titiknya; Jaka yang kecil tetap tajam karena bebannya bukan di titik. */
const sharp = (v: View) => (v.rig ? Math.min(soft ? 1.5 : SHARP[level], Math.sqrt(AREA[soft ? 2 : level] / Math.max(1, v.canvas.clientWidth * v.canvas.clientHeight))) : level < LAST ? 2 : 1.5)
/** Jarak antargambar (ms). Panggung penuh 60 kali per detik; Jaka di samping papan cukup 30 supaya papan tetap ringan. */
const every = (v: View) => (v.rig ? (level < LAST ? 15 : 31) : level < LAST ? 31 : 47)

/** Penyangga gambar mengikuti tampilan terbesar yang terpasang, supaya wajah kecil tidak menyalin gambar seukuran lobi. */
function fit() {
  let w = 0, h = 0
  for (const { canvas: c } of views) { w = Math.max(w, c.width); h = Math.max(h, c.height) }
  const size = gl.getDrawingBufferSize(new THREE.Vector2())
  if (size.x !== w || size.y !== h) gl.setSize(w, h, false)
}

function loop(now: number) {
  raf = requestAnimationFrame(loop)
  if (document.hidden) return
  pace(now)
  if (now < hold || hushed(now)) return
  const covered = !!document.querySelector('dialog[open]')
  const due = [...views].filter((v) => {
    if (!v.seen) return false
    // Di HP panggung berhenti selama tertutup jendela yang hampir pekat.
    if ((v.frozen || (phone && v.rig && covered)) && !dirty.has(v.canvas)) return false
    return now - v.last >= every(v)
  })
  // Jaka kecil bergiliran, satu tiap layar, supaya bebannya rata.
  const small = due.filter((v) => !v.rig).sort((a, b) => a.last - b.last)[0]
  for (const v of due) {
    if (!v.rig && v !== small) continue
    const k = sharp(v), w = Math.round(v.canvas.clientWidth * k), h = Math.round(v.canvas.clientHeight * k)
    if (!w || !h) continue
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h }
    fit()
    const dt = v.frozen ? 9 : (now - v.last) / 1000
    dirty.delete(v.canvas); v.motion.step(v.frozen ? .1 : dt); v.rig?.step(dt); v.last = now
    draw(v); drew = true
  }
}

/** Jas yang sedang dipakai Jaka di semua tampilan. */
let suit: string | null = null, motif: Motif | undefined
/** Jas maskot; kosong berarti warna aslinya. */
export function wear(id?: string | null) { suit = id && id !== 'hitam' ? suitColor(id) : null; motif = special('suit', id)?.motif; model?.suit(suit, motif) }

/** Menyusun program kartu grafis di latar belakang selama gambar pengganti masih tampil, supaya gambar pertama tidak menahan halaman. */
const primed = new Set<string>()
async function prime(full: boolean) {
  const name = `${who}${full}`
  if (primed.has(name)) return
  primed.add(name)
  if (arena) arena.group.visible = full
  await Promise.race([gl.compileAsync(full ? scene : model.root, camera, scene), new Promise((r) => setTimeout(r, 3000))])
}

/** Memasang satu tampilan. Mengembalikan fungsi untuk melepasnya. */
export async function mount(view: View) {
  await (ready ??= build())
  if (view.rig) await (await openArena()).ready(view.rig.setup)
  await prime(!!view.rig)
  // Jaka setengah badan muncul di jendela pilihan main dan di pertandingan, jadi disiapkan sesudah lobi tenang.
  if (view.rig) setTimeout(() => void prime(false), 2500)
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
