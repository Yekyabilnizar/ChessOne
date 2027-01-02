/** Memuat model maskot (dibangun oleh art/jaka.py) menjadi satu grup three.js berkerangka. */
import * as THREE from 'three'
import type { Motif } from '../../shared/economy'
import binUrl from './jaka.bin?url'
import browsUrl from './brows.webp'
import eyesUrl from './eyes.webp'
import lashesUrl from './lashes.webp'
import shoesUrl from './shoes.webp'
import skinUrl from './skin.webp'
import suitUrl from './suit.webp'
import suitMapUrl from './suit-map.webp'
import teethUrl from './teeth.webp'
import raraBin from './rara/rara.bin?url'
import raraBrows from './rara/brows.webp'
import raraEyes from './rara/eyes.webp'
import raraLashes from './rara/lashes.webp'
import raraShoes from './rara/shoes.webp'
import raraSkin from './rara/skin.webp'
import raraSuit from './rara/suit.webp'
import raraSuitMap from './rara/suit-map.webp'
import type { Mascot } from '../../shared/progress'
import { growHair, type HairData } from './hair'
import { smooth } from './smooth'

/** Bahan tiap maskot: bentuk, lalu kulit, setelan, peta setelan, mata, alis, bulu mata, gigi, dan sepatu. */
const CAST: Record<Mascot, string[]> = {
  jaka: [binUrl, skinUrl, suitUrl, suitMapUrl, eyesUrl, browsUrl, lashesUrl, teethUrl, shoesUrl],
  rara: [raraBin, raraSkin, raraSuit, raraSuitMap, raraEyes, raraBrows, raraLashes, teethUrl, raraShoes],
}

type Span = [at: number, size: number]
interface Part { name: string; count: number; lo: number[]; size: number; pos: Span; uv: Span; joints: Span; weights: Span; weld: Span; index: Span; ao?: Span; upper?: number; morphs: Record<string, [Span, Span]> }
interface Head { bones: { name: string; parent: number; at: number[]; to: number[] }[]; eyes: Record<'L' | 'R', number[]>; parts: Part[]; pin?: number[]; studs?: number[][]; hair: HairData & { pos: Span } }

/** Penyesuaian terhadap ukuran Jaka: skala dan tinggi badan, letak tangan, dan tinggi mata. */
interface Fit { scale: number; y: number; hand: [x: number, y: number, z: number]; eye: number }
const FIT: Record<Mascot, Fit> = { jaka: { scale: 1, y: 0, hand: [1, 0, 0], eye: 0 }, rara: { scale: .955, y: -.024, hand: [.86, -.027, .014], eye: -.025 } }

export interface Model {
  fit: Fit
  who: Mascot
  root: THREE.Group
  bone: Record<string, THREE.Bone>
  rest: Record<string, { at: THREE.Vector3; to: THREE.Vector3 }>
  eyes: THREE.Object3D[]
  morph: (name: string, value: number) => void
  /** Versi ringan untuk perangkat lambat: separuh helai rambut, tanpa bayangan rambut. */
  light: () => void
  /** Seluruh badan dengan kaki dan sepatu, atau cukup bagian di atas meja. */
  full: (on: boolean) => void
  /** Warna jas; null berarti hitam bawaan. */
  suit: (color: string | null, motif?: Motif) => void
}

export async function bytes(url: string) {
  // Versi satu berkas menyimpan data sebagai data URI, yang tidak selalu boleh diambil dengan fetch.
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Model Jaka: ${r.status}`)
  return r.arrayBuffer()
}
async function texture(url: string, color = true) {
  const t = await new THREE.TextureLoader().loadAsync(url)
  t.flipY = true
  if (color) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Normal rata per titik yang disatukan, supaya jahitan tekstur tidak terlihat. */
function normals(pos: Float32Array, index: ArrayLike<number>, weld: Uint32Array) {
  const sum = new Float32Array((weld.reduce((a, b) => Math.max(a, b), 0) + 1) * 3), out = new Float32Array(pos.length)
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (let k = 0; k < 3; k++) { const w = weld[index[i + k]] * 3; sum[w] += n[0]; sum[w + 1] += n[1]; sum[w + 2] += n[2] }
  }
  for (let i = 0; i < weld.length; i++) {
    const w = weld[i] * 3, l = Math.hypot(sum[w], sum[w + 1], sum[w + 2]) || 1
    out[i * 3] = sum[w] / l; out[i * 3 + 1] = sum[w + 1] / l; out[i * 3 + 2] = sum[w + 2] / l
  }
  return out
}

/** Cahaya menembus kulit sedikit: tepi bayangan melebar dan memerah, seperti kulit asli. */
function flesh(m: THREE.MeshPhysicalMaterial) {
  m.onBeforeCompile = (s) => {
    const soft = THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `
      vec3 wrap = vec3( .34, .13, .07 );
      vec3 through = clamp( ( dot( geometryNormal, directLight.direction ) + wrap ) / ( ( 1. + wrap ) * ( 1. + wrap ) ), 0., 1. );
      vec3 irradiance = dotNL * directLight.color;
      vec3 inside = through * directLight.color;`).replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += inside *')
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', soft)
  }
  return m
}

/** Mewarnai kain jas saja; kerah satin, dasi, dan kemeja tetap. */
/** Benang emas pada kain jas, memakai posisi kain sebelum bergerak supaya motifnya tidak meluncur. 1: larik, 2: kawung, 3: parang. */
const THREAD = `
uniform float motif; varying vec3 vCloth, vClothN;
float thread() {
  if ( motif < .5 ) return 0.;
  vec2 p = abs( vClothN.x ) > .72 ? vCloth.zy : vCloth.xy;
  if ( motif < 1.5 ) { float d = abs( fract( p.x / .021 ) - .5 ) * .021; return ( 1. - smoothstep( .0006, .0013, d ) ) * .9; }
  if ( motif > 2.5 ) {
    vec2 r = vec2( p.x + p.y, p.y - p.x ) * .7071 / .034; float x = fract( r.x ), k = clamp( x / .74, 0., 1. ), f = abs( fract( r.y * 1.9 + .62 * k + .2 * sin( 6.2832 * k ) ) - .5 );
    float blade = ( 1. - smoothstep( .05, .1, abs( f - .3 ) ) ) + ( 1. - smoothstep( .03, .08, f - .11 * sin( 3.1416 * k ) ) );
    float edge = min( min( x, 1. - x ), abs( x - .74 ) ), gem = abs( x - .87 ) * 1.5 + abs( fract( r.y * 1.9 ) - .5 ) * .5;
    return max( clamp( blade, 0., 1. ) * smoothstep( .03, .06, x ) * ( 1. - smoothstep( .68, .71, x ) ), max( 1. - smoothstep( .012, .03, edge ), 1. - smoothstep( .1, .13, gem ) ) ) * .92;
  }
  vec2 q = abs( fract( p / .046 ) - .5 ) * .046; q = vec2( q.x + q.y, q.x - q.y ) * .7071;
  float t = q.x / .0325, w = .0094 * pow( max( sin( 3.1416 * clamp( t, 0., 1. ) ), 0. ), .75 ), d = abs( q.y ) - w;
  float leaf = ( 1. - smoothstep( .0, .0009, abs( d ) - .0007 ) ) * step( t, 1. ), vein = ( 1. - smoothstep( .0004, .0011, abs( q.y ) ) ) * step( .28, t ) * step( t, .72 );
  return max( leaf, vein );
}
`
function dyed(m: THREE.MeshPhysicalMaterial, dye: { value: THREE.Vector4 }, motif: { value: number }) {
  m.onBeforeCompile = (s) => {
    s.uniforms.dye = dye; s.uniforms.motif = motif
    s.vertexShader = 'varying vec3 vCloth, vClothN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = position; vClothN = normal;')
    s.fragmentShader = `uniform vec4 dye;\n${THREAD}` + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, dye.rgb, dye.a * texture2D( roughnessMap, vRoughnessMapUv ).b );\nfloat gilt = thread() * texture2D( roughnessMap, vRoughnessMapUv ).b;\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( .83, .52, .16 ), gilt );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix( metalnessFactor, .7, gilt ); roughnessFactor = mix( roughnessFactor, .34, gilt );')
  }
  return m
}

/** Lencana emas berbentuk bidak kuda di kerah jas. */
function pin(origin: THREE.Vector3, at = [.079, .418, .128]) {
  const s = new THREE.Shape()
  s.moveTo(32, 90).lineTo(32, 76)
  s.bezierCurveTo(31, 65, 40, 59, 45, 50); s.bezierCurveTo(40, 53, 35, 56, 30, 56); s.bezierCurveTo(23, 56, 18, 51, 20, 45); s.bezierCurveTo(22, 40, 30, 33, 33, 27); s.bezierCurveTo(35, 23, 38, 20, 42, 18)
  s.lineTo(44, 7); s.lineTo(53, 15); s.bezierCurveTo(69, 19, 78, 33, 77, 52); s.bezierCurveTo(77, 62, 73, 69, 71, 76); s.lineTo(71, 90); s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 8, bevelSize: 2, bevelThickness: 3, bevelSegments: 2, curveSegments: 8 }).translate(-50, -50, 0)
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e6b54a', metalness: 1, roughness: .24, envMapIntensity: 2.6, emissive: '#9a6c1a', emissiveIntensity: .7 }))
  m.scale.set(.00034, -.00034, .00034); m.material.side = THREE.DoubleSide
  m.position.set(at[0], at[1], at[2]).sub(origin); m.rotation.set(-.15, .3, -.08)
  if (at.length > 3) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(at[3], at[4], at[5]))
  return m
}

/** `lite`: untuk HP. Jala tidak dihaluskan dan rambutnya lebih sedikit, jadi lebih cepat dimuat dan digambar. */
export async function loadModel(who: Mascot, lite = false): Promise<Model> {
  const [bin, ...maps] = CAST[who], rara = who === 'rara'
  const [buf, skin, suit, suitMap, eyes, brows, lashes, teeth, shoes] = await Promise.all([bytes(bin), ...maps.map((u, i) => texture(u, i !== 2))]) as [ArrayBuffer, ...THREE.Texture[]]
  const len = new DataView(buf).getUint32(0, true), at = 4 + len
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head
  const u16 = ([o, n]: Span) => new Uint16Array(buf, at + o, n), i16 = ([o, n]: Span) => new Int16Array(buf, at + o, n), u8 = ([o, n]: Span) => new Uint8Array(buf, at + o, n)

  const dye = { value: new THREE.Vector4(0, 0, 0, 0) }, motif = { value: 0 }
  const materials: Record<string, THREE.Material> = {
    skin: flesh(new THREE.MeshPhysicalMaterial({ map: skin, vertexColors: true, color: rara ? '#f6e6dc' : '#f2e1d8', roughness: rara ? .46 : .5, bumpMap: skin, bumpScale: rara ? .5 : 1.1, specularIntensity: .55 })),
    // Peta setelan: hijau = kekasaran (kerah satin lebih licin), biru = kain jas yang warnanya bisa diganti.
    suit: dyed(new THREE.MeshPhysicalMaterial({ map: suit, vertexColors: true, roughness: 1, roughnessMap: suitMap, side: THREE.DoubleSide, sheen: .5, sheenRoughness: .55, sheenColor: new THREE.Color('#59616c') }), dye, motif),
    shoes: new THREE.MeshPhysicalMaterial({ map: shoes, vertexColors: true, roughness: .34, bumpMap: shoes, bumpScale: 1.5, clearcoat: .5, clearcoatRoughness: .25 }),
    brows: new THREE.MeshStandardMaterial({ map: brows, color: rara ? '#2a1c15' : '#1d1512', roughness: 1, envMapIntensity: .2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    lashes: new THREE.MeshStandardMaterial({ map: lashes, color: '#120c0a', roughness: 1, envMapIntensity: 0, opacity: .85, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    teeth: new THREE.MeshStandardMaterial({ map: teeth, vertexColors: true, color: '#fff', roughness: .3, emissive: '#fff', emissiveMap: teeth, emissiveIntensity: .12 }),
    eyes: new THREE.MeshPhysicalMaterial({ map: eyes, vertexColors: true, alphaTest: .5, roughness: .3, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .35 }),
  }

  const root = new THREE.Group()
  const list = head.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o })
  const rest: Model['rest'] = {}
  head.bones.forEach((b, i) => {
    rest[b.name] = { at: new THREE.Vector3(...b.at), to: new THREE.Vector3(...b.to) }
    const p = b.parent < 0 ? null : head.bones[b.parent]
    list[i].position.set(...(p ? b.at.map((v, k) => v - p.at[k]) : b.at) as [number, number, number])
    ;(p ? list[b.parent] : root).add(list[i])
  })
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(list)
  const bone = Object.fromEntries(list.map((b) => [b.name, b]))
  const meshes: THREE.SkinnedMesh[] = [], pivots: THREE.Object3D[] = []
  let upper = Infinity

  for (const p of head.parts) {
    // Titik asli (tanpa jahitan tekstur) disusun ulang, lalu dihaluskan bersama ekspresi dan bayangannya.
    const raw = u16(p.pos), w16 = u16(p.weld), keys = Object.keys(p.morphs), n0 = w16.reduce((a, b) => Math.max(a, b), 0) + 1
    const field = (size: number, get: (corner: number, k: number) => number) => { const data = new Float32Array(n0 * size); w16.forEach((w, i) => { for (let k = 0; k < size; k++) data[w * size + k] = get(i, k) }); return { data, size } }
    const ao = p.ao && u8(p.ao)
    const fields = [field(3, (i, k) => raw[i * 3 + k] / 65535 * p.size + p.lo[k]), field(1, (i) => (ao ? ao[i] / 255 : 1)), ...keys.map((key) => {
      const [hit, off] = p.morphs[key], ids = u16(hit), val = i16(off), f = { data: new Float32Array(n0 * 3), size: 3 }
      ids.forEach((v, i) => { for (let c = 0; c < 3; c++) f.data[w16[v] * 3 + c] = val[i * 3 + c] / 1e5 })
      return f
    })]
    let mesh = { index: Uint32Array.from(u16(p.index)), weld: Uint32Array.from(w16), uv: Float32Array.from(u16(p.uv), (x) => x / 65535), joints: u8(p.joints), weights: Float32Array.from(u8(p.weights), (x) => x / 255), fields }
    if (!lite && (p.name === 'skin' || p.name === 'suit')) mesh = smooth(mesh)
    if (p.upper) upper = p.upper * mesh.index.length / p.index[1]
    const { index, weld } = mesh, spread = (f: { data: Float32Array }) => { const o = new Float32Array(weld.length * 3); weld.forEach((w, i) => { o[i * 3] = f.data[w * 3]; o[i * 3 + 1] = f.data[w * 3 + 1]; o[i * 3 + 2] = f.data[w * 3 + 2] }); return o }
    const pos = spread(mesh.fields[0]), g = new THREE.BufferGeometry(), nor = normals(pos, index, weld)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('uv', new THREE.BufferAttribute(mesh.uv, 2))
    if (ao) {
      const tint = p.name === 'skin' ? [.75, 1.15, 1.3] : p.name !== 'suit' && p.name !== 'shoes' ? [.5, .6, .6] : [1, 1, 1], c = new Float32Array(weld.length * 3), dark = mesh.fields[1].data
      // Kulit kepala gelap di bawah rambut, supaya belahannya tidak tampak botak.
      const y = mesh.fields[0].data, top = head.hair.center[1] + .047, scalp = (w: number, k: number) => p.name === 'skin' ? 1 - THREE.MathUtils.smoothstep(y[w * 3 + 1], top, top + .012) * [.8, .84, .86][k] : 1
      weld.forEach((w, i) => { for (let k = 0; k < 3; k++) c[i * 3 + k] = scalp(w, k) * Math.min(1, Math.max(p.name === 'teeth' ? .72 : p.name === 'eyes' ? .45 : .06, dark[w]) * 1.12) ** tint[k] })
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    }
    if (p.name === 'eyes') {
      // Tiap bola mata menjadi benda sendiri supaya bisa melirik.
      for (const side of ['R', 'L'] as const) {
        const c = head.eyes[side], h = rest.head.at, one = g.clone().translate(-c[0], -c[1], -c[2])
        const keep: number[] = []
        for (let i = 0; i < index.length; i += 3) if ((pos[index[i] * 3] > 0) === (side === 'L')) keep.push(index[i], index[i + 1], index[i + 2])
        one.setIndex(keep)
        const m = new THREE.Mesh(one, materials.eyes)
        m.position.set(c[0] - h.x, c[1] - h.y, c[2] - h.z)
        bone.head.add(m); pivots.push(m)
      }
      continue
    }
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(mesh.joints, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(mesh.weights, 4))
    const m = new THREE.SkinnedMesh(g, materials[p.name])
    m.name = p.name
    if (keys.length) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = []; g.morphAttributes.normal = []
      for (const f of mesh.fields.slice(2)) {
        const d = spread(f), moved = pos.map((x, i) => x + d[i])
        const n = normals(moved, index, weld)
        for (let i = 0; i < n.length; i++) n[i] -= nor[i]
        g.morphAttributes.position.push(new THREE.BufferAttribute(d, 3)); g.morphAttributes.normal.push(new THREE.BufferAttribute(n, 3))
      }
      m.updateMorphTargets()
      m.morphTargetDictionary = Object.fromEntries(keys.map((k, i) => [k, i]))
    }
    m.bind(skeleton, new THREE.Matrix4())
    m.frustumCulled = false
    m.castShadow = m.receiveShadow = p.name !== 'lashes' && p.name !== 'brows'
    root.add(m); meshes.push(m)
  }
  const hair = growHair(head.hair, u16(head.hair.pos), rest.head.at, lite)
  bone.head.add(hair)
  root.updateMatrixWorld(true)
  bone.spine01.add(pin(rest.spine01.at, head.pin))
  const gold = new THREE.MeshStandardMaterial({ color: '#e6b54a', metalness: 1, roughness: .2, envMapIntensity: 2.6, emissive: '#9a6c1a', emissiveIntensity: .5 })
  const bead = (r: number, at: THREE.Vector3, m: THREE.Material = gold) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m); b.position.copy(at).sub(rest.head.at); bone.head.add(b) }
  // Anting mutiara.
  const pearl = new THREE.MeshPhysicalMaterial({ color: '#f6efe2', roughness: .22, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.2 })
  for (const [x, y, z] of head.studs ?? []) { bead(.0026, new THREE.Vector3(x, y, z)); bead(.0046, new THREE.Vector3(x, y - .0068, z), pearl) }
  const part = (name: string) => meshes.find((m) => m.name === name)!
  root.scale.setScalar(FIT[who].scale); root.position.y = FIT[who].y
  return {
    who, fit: FIT[who],
    full: (on) => { part('suit').geometry.setDrawRange(0, on ? Infinity : upper); part('shoes').visible = on },
    suit: (color, kind) => { motif.value = kind ? { larik: 1, kawung: 2, parang: 3 }[kind] : 0; const c = new THREE.Color(color ?? '#000'); dye.value.set(c.r, c.g, c.b, color ? 1 : 0) },
    light: () => { if (!lite) hair.geometry.setDrawRange(0, hair.geometry.index!.count / 2); hair.castShadow = false },
    root, bone, rest, eyes: pivots,
    morph: (name, value) => { for (const m of meshes) { const i = m.morphTargetDictionary?.[name]; if (i !== undefined) m.morphTargetInfluences![i] = value } },
  }
}
