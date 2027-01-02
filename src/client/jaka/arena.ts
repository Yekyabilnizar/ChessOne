/** Panggung lobi: papan raksasa, bidak seukuran orang, latar gunung berapi, pantulan lantai, dan debu yang melayang. */
import * as THREE from 'three'
import { artUrl, boardUrl } from '../art'
import type { Color } from '../../shared/progress'
import { loadPieces } from './pieces'

/** Bingkai kamera. `at` titik yang dilihat, `h` tinggi bidang di titik itu (meter), `eye` tinggi kamera, `turn` putaran kamera. */
const SHOTS = {
  lobi: { at: [0, -.03, 0], h: 2.12, eye: .1, turn: 0 },
  utuh: { at: [0, -.03, 0], h: 1.98, eye: .22, turn: 0 },
  dekat: { at: [0, .43, 0], h: 1.02, eye: .5, turn: .1 },
  bidak: { at: [.95, -.22, -.8], h: 2.05, eye: .3, turn: -.2 },
  papan: { at: [0, -.6, -.5], h: 3.1, eye: 2.5, turn: -.42 },
} as const
export type Shot = keyof typeof SHOTS
export interface Setup {
  shot: Shot
  board: string; pieces: string; scene: string
  /** Letak Jaka di layar: 0 di tengah, -.5 di tepi kiri; dan pengali jarak kamera untuk layar tegak. */
  x?: number; y?: number; far?: number
  /** Besar api di anglo, 1 biasa. */
  heat?: number
}

const FLOOR = -.842, SQUARE = .8, SCALE = .39, FOV = 24
/** jenis, warna, kolom, baris, putaran. Jaka berdiri di kolom 0 baris 0. */
const CAST: [string, Color, number, number, number][] = [
  ['r', 'w', -1, 0, .3], ['n', 'w', -2, -1, 2.5], ['q', 'w', -1, -3, 0], ['k', 'w', -3, -3, 0], ['b', 'w', -3, -1, .8], ['p', 'w', -2, -4, 0],
  ['n', 'b', 1, -1, .55], ['k', 'b', 2, -2, 0], ['q', 'b', 3, -3, 0], ['b', 'b', 1, -4, -.6], ['r', 'b', 3, -1, 0], ['p', 'b', 2, -4, 0],
]
/** Cahaya tiap latar: matahari di belakang, langit dari samping, dan lampu depan. */
const LIGHT: Record<string, { sun: string; power: number; from: [number, number, number]; sky: string; cool: number; key: string; front: number; env: number; mist: string; dust: string; rays: number; birds: number; dim: string }> = {
  senja: { sun: '#ff9a4d', power: 7, from: [2.4, 1.5, -3.2], sky: '#a9c4e6', cool: 2.2, key: '#ffe2c4', front: 2.3, env: .3, mist: '#b06a42', dust: '#ffc07a', rays: .2, birds: 1, dim: '#c4a69a' },
  fajar: { sun: '#ffe3b5', power: 4.6, from: [-2.6, 1.7, -3], sky: '#b8d0ea', cool: 1.9, key: '#f4f2ee', front: 2.1, env: .34, mist: '#aeb6ba', dust: '#fff1d6', rays: .15, birds: 1, dim: '#dcdcdc' },
  gerhana: { sun: '#ffb45e', power: 7.4, from: [2.2, 1.9, -3.2], sky: '#c9a06a', cool: 1.7, key: '#ffe6c6', front: 1.9, env: .2, mist: '#7a5530', dust: '#ffce85', rays: .2, birds: 0, dim: '#ffffff' },
  kencana: { sun: '#ffac45', power: 7.6, from: [1.6, 1.7, -3.2], sky: '#d9a066', cool: 1.8, key: '#ffe4c0', front: 2.2, env: .26, mist: '#a8692c', dust: '#ffd083', rays: .22, birds: 1, dim: '#e6d6c6' },
  lentera: { sun: '#ffa04a', power: 6.2, from: [1.2, 1.8, -3.2], sky: '#c98f58', cool: 1.7, key: '#ffe2c0', front: 2, env: .2, mist: '#4a3524', dust: '#ffbe70', rays: .14, birds: 0, dim: '#ffffff' },
  malam: { sun: '#8fb6ff', power: 6, from: [2.6, 2.4, -3], sky: '#5f86d6', cool: 2.4, key: '#ffe9cf', front: 1.9, env: .16, mist: '#33507e', dust: '#a9c8ff', rays: .1, birds: 0, dim: '#ffffff' },
}

const pick = <T,>(o: Record<string, T>, k: string, or: string) => o[k] ?? o[or]
const load = async (url: string) => { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; return t }

/** Bercak lembut untuk kabut, debu, dan bayangan di bawah bidak. */
function blob() {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 128
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgb(255 255 255 / ${(1 - i / 8) ** 2})`)
  x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

/** Dua anglo perunggu di belakang bahu Jaka: nyala api, bara yang naik, dan cahaya yang berkedip ke bidak di sekitarnya. */
const FIRES: [number, number][] = [[-.74, -1.32], [.7, -1.62]], BOWL = 1.3
function buildFires(soft: THREE.Texture) {
  const group = new THREE.Group(), time = { value: 0 }, heat = { value: 1 }
  const line = ([[0, 0], [.17, 0], [.18, .02], [.15, .045], [.05, .07], [.03, .12], [.045, .16], [.026, .2], [.022, .62], [.042, .66], [.022, .7], [.024, 1.02], [.05, 1.05], [.036, 1.07], [.09, 1.09], [.15, 1.12], [.192, 1.17], [.208, 1.23], [.2, 1.26], [.226, 1.285], [.226, 1.305], [.2, 1.31], [.185, 1.25], [0, 1.2]] as const).map(([x, y]) => new THREE.Vector2(x, y))
  const stand = new THREE.LatheGeometry(line, 40), bronze = new THREE.MeshStandardMaterial({ color: '#8a5f2c', metalness: .92, roughness: .34, side: THREE.DoubleSide })
  const flame = new THREE.ShaderMaterial({
    uniforms: { time, heat }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying float seed;\nvoid main() { vUv = uv; seed = modelMatrix[3].x * 7.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
    fragmentShader: `uniform float time, heat; varying vec2 vUv; varying float seed;
      float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() {
        float y = vUv.y, x = ( vUv.x - .5 ) * 2., t = time * 1.5 + seed;
        float n = noise( vec2( x * 2.2 + seed, y * 2.6 - t * 1.7 ) ) * .62 + noise( vec2( x * 5., y * 6. - t * 3. ) ) * .38;
        x += ( n - .5 ) * 1.1 * y + sin( t * 1.3 ) * .1 * y;
        float tall = .74 + .14 * heat, width = .52 * pow( max( 0., 1. - y / tall ), .62 ) * smoothstep( -.05, .13, y ) ;
        float body = smoothstep( width, width * .25, abs( x ) + ( n - .45 ) * .34 ) * step( y, tall );
        float core = body * smoothstep( .5, .0, y + abs( x ) * .9 );
        vec3 c = mix( vec3( .9, .13, .01 ), vec3( 1., .46, .06 ), body ); c = mix( c, vec3( 1., .93, .66 ), core );
        gl_FragColor = vec4( c, body * ( 1. - y * .45 ) * ( 1. - smoothstep( .7, .98, y ) ) * ( 1. - smoothstep( .8, 1., abs( vUv.x * 2. - 1. ) ) ) );
        #include <colorspace_fragment>
      }`,
  })
  const halo = new THREE.MeshBasicMaterial({ map: soft, color: '#ff8a3c', transparent: true, opacity: .24, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  const fires = FIRES.map(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, FLOOR, z)
    const body = new THREE.Mesh(stand, bronze); body.castShadow = true
    const coal = new THREE.Mesh(new THREE.CircleGeometry(.17, 24).rotateX(-Math.PI / 2).translate(0, BOWL - .035, 0), new THREE.MeshBasicMaterial({ color: '#ff6a1c', toneMapped: false }))
    const face = new THREE.Group(); face.position.y = BOWL
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(.44, .7).translate(0, .3, 0), flame), glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).translate(0, .16, -.02), halo); face.add(glow, fire)
    const light = new THREE.PointLight('#ff8f42', 2, 5, 1.8); light.position.set(0, BOWL + .25, .12)
    g.add(body, coal, face, light); group.add(g)
    return { face, light }
  })
  // Bara: naik dari anglo, terbawa angin, lalu padam.
  const N = 56, at = new Float32Array(N * 3), tint = new Float32Array(N * 3), life = Array.from({ length: N }, () => ({ age: Math.random() * 4, span: 2 + Math.random() * 2.4, drift: Math.random() - .5 }))
  const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('color', new THREE.BufferAttribute(tint, 3)), new THREE.PointsMaterial({ map: soft, size: .034, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sparks.frustumCulled = false; group.add(sparks)
  return {
    group, heat,
    animate(t: number, dt: number, turn: number, want: number, narrow: boolean) {
      group.scale.x = narrow ? .84 : 1
      time.value = t; heat.value += (want - heat.value) * Math.min(1, dt * 3)
      fires.forEach(({ face, light }, i) => { face.rotation.y = turn; const s = .8 + .2 * heat.value; face.scale.set(s, .55 + .45 * heat.value, s); light.intensity = heat.value * (1.7 + .35 * Math.sin(t * 9.1 + i * 2) + .25 * Math.sin(t * 17.3 + i * 5) + .2 * Math.sin(t * 5.2 + i)) })
      life.forEach((p, i) => {
        p.age += dt * (.7 + .3 * heat.value)
        if (p.age > p.span) { p.age = 0; p.span = 2 + Math.random() * 2.4; p.drift = Math.random() - .5 }
        const k = p.age / p.span, [x, z] = FIRES[i % 2], fade = Math.sin(Math.min(1, k * 1.15) * Math.PI) * (.6 + .4 * Math.sin(t * 11 + i * 3))
        at[i * 3] = x + p.drift * .16 + (p.drift * .7 + .16) * k * k + Math.sin(t * 2 + i) * .03 * k; at[i * 3 + 1] = FLOOR + BOWL + .1 + k * 1.35; at[i * 3 + 2] = z + .15 * k + (i % 5) * .02
        tint[i * 3] = fade; tint[i * 3 + 1] = fade * (.62 - .35 * k); tint[i * 3 + 2] = fade * .16
      })
      sparks.geometry.attributes.position.needsUpdate = sparks.geometry.attributes.color.needsUpdate = true
    },
  }
}

/** Kawanan burung yang melintas jauh di langit. */
function buildBirds() {
  const N = 9, at = new Float32Array(N * 18), mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.MeshBasicMaterial({ color: '#1d1512', side: THREE.DoubleSide, transparent: true, opacity: .8, toneMapped: false })); mesh.frustumCulled = false
  return {
    mesh,
    animate(t: number) {
      for (let i = 0; i < N; i++) {
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, cx = ((t * .55 + 6) % 40) - 20 - row * .5, cy = 4.1 + side * row * .2 + Math.sin(t * .35 + i) * .14 + cx * .03, flap = Math.sin(t * 7.5 + i * 1.7) * .13, w = .24
        at.set([cx + .09, cy, 0, cx - .05, cy, 0, cx - .1, cy + flap, w * .2, cx + .09, cy, 0, cx - .05, cy, 0, cx - .02, cy + flap * .9 + .05, -w], i * 18)
        at[i * 18 + 6] -= w * .55; at[i * 18 + 15] += w * .65
      }
      mesh.geometry.attributes.position.needsUpdate = true
    },
  }
}

export async function buildArena(anisotropy: number) {
  const kit = await loadPieces(), group = new THREE.Group(), soft = blob()
  const mirror = new THREE.WebGLRenderTarget(16, 16, { samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), matrix = new THREE.Matrix4(), below = new THREE.PerspectiveCamera()
  mirror.texture.colorSpace = THREE.NoColorSpace; mirror.texture.type = THREE.HalfFloatType
  const uniforms = { mirror: { value: mirror.texture }, mirrorMatrix: { value: matrix }, gloss: { value: 1 } }

  // Lantai: papan skin yang dipakai, petak 80 cm, dengan pantulan yang menguat di sudut pandang rendah.
  const top = new THREE.MeshPhysicalMaterial({ roughness: .38, envMapIntensity: .7, specularIntensity: .4 })
  top.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = 'uniform mat4 mirrorMatrix;\nvarying vec4 vMirror;\nvarying vec2 vSquare;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirror = mirrorMatrix * modelMatrix * vec4( position, 1. );\nvSquare = uv * 8.;')
    s.fragmentShader = 'uniform sampler2D mirror;\nuniform float gloss;\nvarying vec4 vMirror;\nvarying vec2 vSquare;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 near = abs( fract( vSquare ) - .5 ), wide = fwidth( vSquare );
        vec2 line = smoothstep( .5 - .006 - wide, vec2( .5 - .004 ), near );
        diffuseColor.rgb *= 1. - .7 * max( line.x, line.y );`)
      .replace('#include <opaque_fragment>', `
        vec2 spot = vMirror.xy / vMirror.w;
        float graze = pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 3. );
        vec3 seen = .4 * textureLod( mirror, spot, 1.6 ).rgb + .3 * textureLod( mirror, spot + vec2( .003, .004 ), 2.4 ).rgb + .3 * textureLod( mirror, spot - vec2( .003, .004 ), 2.4 ).rgb;
        outgoingLight = mix( outgoingLight, seen, gloss * ( .07 + .55 * graze ) );
        #include <opaque_fragment>`)
  }
  const size = SQUARE * 8, slab = new THREE.Group(); slab.position.set(SQUARE / 2, FLOOR, -SQUARE / 2)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), top); floor.receiveShadow = true
  const rim = new THREE.Mesh(new THREE.BoxGeometry(size + .36, .16, size + .36).translate(0, -.084, 0), new THREE.MeshStandardMaterial({ color: '#1b1510', roughness: .45 })); rim.receiveShadow = true
  slab.add(floor, rim); group.add(slab)

  const cast = CAST.map(([kind, color, x, z, turn]) => {
    const m = new THREE.Mesh(kit.shape[kind]); m.position.set(x * SQUARE, FLOOR, z * SQUARE); m.rotation.y = turn; m.scale.setScalar(SCALE); m.castShadow = m.receiveShadow = true
    // Bayangan tempat bidak menyentuh lantai.
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: '#000', transparent: true, opacity: .6, depthWrite: false })); s.position.set(m.position.x, FLOOR + .002, m.position.z)
    group.add(m, s)
    return { m, color }
  })
  const feet = new THREE.Mesh(new THREE.PlaneGeometry(.95, .7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: '#000', transparent: true, opacity: .62, depthWrite: false })); feet.position.set(0, FLOOR + .003, .04); group.add(feet)

  // Latar mengikuti kamera, jadi cakrawalanya selalu setinggi mata seperti pemandangan jauh. Di bawah gambar, baris terakhirnya diteruskan.
  const DEEP = 60, sky = new THREE.PlaneGeometry(DEEP, DEEP / 2, 1, 1), under = new THREE.PlaneGeometry(DEEP, DEEP).translate(0, -DEEP * .75, 0)
  under.attributes.uv.array.fill(.002); for (let i = 0; i < 4; i++) under.attributes.uv.setX(i, i % 2)
  const paint = new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false }), back = new THREE.Group(); back.add(new THREE.Mesh(sky, paint), new THREE.Mesh(under, paint)); back.children.forEach((m) => { m.renderOrder = -2; m.frustumCulled = false }); group.add(back)
  const mist = [[-3, -4.6, 9], [2.6, -4.3, 8], [0, -5.4, 11]].map(([x, z, w]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.3), new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: .5, depthWrite: false, toneMapped: false })); m.position.set(x, FLOOR + .12, z); group.add(m); return m })
  const N = 90, dots = new Float32Array(N * 3).map((_, i) => (i % 3 === 0 ? (Math.random() - .5) * 6 : i % 3 === 1 ? FLOOR + Math.random() * 2.4 : Math.random() * 6 - 4.4))
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dots, 3)), new THREE.PointsMaterial({ map: soft, size: .024, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); dust.frustumCulled = false; group.add(dust)

  const fires = buildFires(soft), birds = buildBirds(); group.add(fires.group); back.add(birds.mesh); birds.mesh.position.z = 18; birds.mesh.renderOrder = -1
  // Berkas cahaya matahari yang menyapu panggung.
  const beam = document.createElement('canvas'), bx = beam.getContext('2d')!; beam.width = 64; beam.height = 256
  for (let i = 0; i < 64; i++) { const a = Math.sin((i / 63) * Math.PI) ** 2, g = bx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, `rgb(255 255 255 / 0)`); g.addColorStop(.25, `rgb(255 255 255 / ${a})`); g.addColorStop(1, 'rgb(255 255 255 / 0)'); bx.fillStyle = g; bx.fillRect(i, 0, 1, 256) }
  const shine = new THREE.CanvasTexture(beam), rays = [[1.5, 1.1], [.5, .7], [-.5, 1.3], [-1.7, .8]].map(([x, w], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 5.4), new THREE.MeshBasicMaterial({ map: shine, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.position.set(x, 1, -2.7 - i * .3); m.renderOrder = 2; group.add(m); return m })
  let last = 0

  const boards = new Map<string, Promise<THREE.Texture>>(), scenes = new Map<string, Promise<THREE.Texture>>()
  const get = (m: typeof boards, k: string, url: string) => { let t = m.get(k); if (!t) m.set(k, t = load(url)); return t }
  let shown = { board: '', scene: '', pieces: '' }, asked = { board: '', scene: '' }
  /** Memuat papan dan latar yang diminta; yang lama tetap tampil sampai yang baru siap. */
  async function ready(s: Setup) {
    if (s.pieces !== shown.pieces) { for (const { m, color } of cast) m.material = kit.look(s.pieces, color); shown.pieces = s.pieces }
    await Promise.all([
      asked.board === s.board ? null : (asked.board = s.board, get(boards, s.board, boardUrl(s.board)).then((t) => { if (asked.board !== s.board) return; t.anisotropy = anisotropy; if (!top.map) top.needsUpdate = true; top.map = t; shown.board = s.board })),
      asked.scene === s.scene ? null : (asked.scene = s.scene, get(scenes, s.scene, artUrl(`latar-${s.scene}`)).then((t) => { if (asked.scene !== s.scene) return; if (!paint.map) paint.needsUpdate = true; paint.map = t; shown.scene = s.scene })),
    ])
  }

  return {
    group, ready, feet,
    get light() { return pick(LIGHT, shown.scene || 'senja', 'senja') },
    /** Pantulan dimatikan di perangkat lambat. */
    plain() { uniforms.gloss.value = 0 },
    get mirrored() { return uniforms.gloss.value > 0 },
    animate(t: number, camera: THREE.Camera, target: THREE.Vector3, heat = 1) {
      const l = this.light, dt = Math.min(.1, Math.max(0, t - last)); last = t
      const turn = Math.atan2(camera.position.x - target.x, camera.position.z - target.z)
      back.rotation.y = turn; back.position.set(camera.position.x - Math.sin(turn) * DEEP, camera.position.y, camera.position.z - Math.cos(turn) * DEEP)
      mist.forEach((m, i) => { m.position.x += Math.sin(t * .05 + i * 2) * .0006; (m.material as THREE.MeshBasicMaterial).color.set(l.mist) })
      fires.animate(t, dt, turn, heat, (camera as THREE.PerspectiveCamera).aspect < .8); birds.mesh.visible = l.birds > 0; birds.animate(t); paint.color.set(l.dim) // langit sedikit diredupkan supaya api terlihat menyala
      const lean = Math.sign(l.from[0]) * -.5
      rays.forEach((m, i) => { m.rotation.z = lean + Math.sin(t * .07 + i) * .05; const mat = m.material as THREE.MeshBasicMaterial; mat.color.set(l.sun); mat.opacity = l.rays * (.65 + .35 * Math.sin(t * .23 + i * 1.9)) })
      dust.material.color.set(l.dust)
      for (let i = 0; i < N; i++) { dots[i * 3] += Math.sin(t * .3 + i) * .0005 + .0004; dots[i * 3 + 1] += .0005 + .0003 * Math.sin(t * .7 + i * 3); if (dots[i * 3 + 1] > 1.6) dots[i * 3 + 1] = FLOOR; if (dots[i * 3] > 3) dots[i * 3] = -3 }
      dust.geometry.attributes.position.needsUpdate = true
    },
    /** Menggambar isi panggung dari bawah lantai, untuk pantulan. */
    reflect(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, target: THREE.Vector3, w: number, h: number) {
      const W = Math.round(w / 2), H = Math.round(h / 2)
      if (mirror.width !== W || mirror.height !== H) mirror.setSize(W, H)
      const flip = (v: THREE.Vector3) => new THREE.Vector3(v.x, 2 * FLOOR - v.y, v.z)
      below.position.copy(flip(camera.position)); below.up.set(0, -1, 0); below.lookAt(flip(target)); below.updateMatrixWorld(); below.projectionMatrix.copy(camera.projectionMatrix); below.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse)
      const hide = [slab, feet, dust, ...rays, ...cast.map(({ m }) => group.children[group.children.indexOf(m) + 1])]
      hide.forEach((o) => { o.visible = false }); back.position.y = below.position.y
      const auto = gl.shadowMap.autoUpdate, tone = gl.toneMapping; gl.shadowMap.autoUpdate = false; gl.setScissorTest(false)
      gl.setRenderTarget(mirror); gl.clear(); gl.render(scene, below); gl.setRenderTarget(null)
      gl.shadowMap.autoUpdate = auto; gl.toneMapping = tone; back.position.y = camera.position.y; hide.forEach((o) => { o.visible = true })
    },
  }
}
export type Arena = Awaited<ReturnType<typeof buildArena>>

/** Kamera dan putaran Jaka untuk satu tampilan; berpindah bingkai dengan halus. */
export class Rig {
  private now: number[] | null = null
  /** Arah kursor, -1 sampai 1: kamera bergeser sedikit sehingga bidak dekat dan jauh tampak berlapis. */
  aim = [0, 0]; private lean = [0, 0]; private age = 0; private still = false
  spin = 0; private speed = 0; private held = false; private idle = 0
  target = new THREE.Vector3()
  constructor(public setup: Setup, private intro = false) {}
  grab() { this.held = true; this.speed = 0 }
  drag(dx: number) { this.spin += dx; this.speed = dx; this.idle = 0 }
  drop() { this.held = false; this.idle = 0 }
  step(dt: number) {
    this.still = dt >= 5
    if (dt < 5) dt = Math.min(dt, .1)
    const { at, h, eye, turn } = SHOTS[this.setup.shot], goal = [...at, h, eye, turn, this.setup.x ?? 0, this.setup.y ?? 0, this.setup.far ?? 1]
    this.age += dt
    // Pertama kali tampil, kamera turun dari atas papan menuju Jaka.
    if (!this.now && this.intro && !this.still) this.now = goal.map((v, i) => (i === 3 ? v * 1.3 : i === 4 ? v + 1.5 : i === 5 ? v - .7 : v))
    const k = 1 - Math.exp(-dt * (this.intro ? Math.min(5.5, .9 + this.age * .75) : 5.5)), j = 1 - Math.exp(-dt * 3)
    this.lean = this.lean.map((v, i) => v + (this.aim[i] - v) * j)
    this.now = this.now ? this.now.map((v, i) => v + (goal[i] - v) * k) : goal
    if (this.held) return
    // Setelah dilepas, putaran melambat lalu Jaka kembali menghadap depan.
    this.idle += dt; this.spin += this.speed; this.speed *= Math.exp(-dt * 4)
    if (this.idle > 4) { this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin)); this.spin *= Math.exp(-dt * 3) }
  }
  apply(camera: THREE.PerspectiveCamera, aspect: number) {
    const [x, y, z, h0, eye0, turn0, sx, sy, far] = this.now!, sway = this.still ? 0 : 1
    const turn = turn0 + sway * (this.lean[0] * .085 + Math.sin(this.age * .21) * .03), eye = eye0 + sway * (this.lean[1] * .07 + Math.sin(this.age * .17 + 1) * .025)
    const h = h0 * far, d = h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    // Menggeser bidikan, bukan memutar kamera, supaya Jaka tetap tampak dari depan.
    const cx = x - sx * h * aspect, cy = y + sy * h, up = eye + sy * h * .35 - cy, flat = Math.sqrt(Math.max(.01, d * d - up * up))
    this.target.set(cx, cy, z)
    camera.clearViewOffset(); camera.fov = FOV; camera.aspect = aspect; camera.near = .3; camera.far = 200
    camera.position.set(cx + Math.sin(turn) * flat, cy + up, z + Math.cos(turn) * flat); camera.up.set(0, 1, 0); camera.lookAt(this.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }
}
