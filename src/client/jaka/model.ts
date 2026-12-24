/** Memuat model Jaka (dibangun oleh art/jaka.py) menjadi satu grup three.js berkerangka. */
import * as THREE from 'three'
import binUrl from './jaka.bin?url'
import browsUrl from './brows.webp'
import eyesUrl from './eyes.webp'
import hairUrl from './hair.webp'
import lashesUrl from './lashes.webp'
import skinUrl from './skin.webp'
import suitUrl from './suit.webp'
import teethUrl from './teeth.webp'

type Span = [at: number, size: number]
interface Part { name: string; count: number; lo: number[]; size: number; pos: Span; uv: Span; joints: Span; weights: Span; weld: Span; index: Span; morphs: Record<string, [Span, Span]> }
interface Head { bones: { name: string; parent: number; at: number[]; to: number[] }[]; eyes: Record<'L' | 'R', number[]>; parts: Part[] }

export interface Model {
  root: THREE.Group
  bone: Record<string, THREE.Bone>
  rest: Record<string, { at: THREE.Vector3; to: THREE.Vector3 }>
  eyes: THREE.Object3D[]
  morph: (name: string, value: number) => void
}

async function bytes(url: string) {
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
  t.anisotropy = 4
  return t
}

/** Normal rata per titik yang disatukan, supaya jahitan tekstur tidak terlihat. */
function normals(pos: Float32Array, index: Uint16Array, weld: Uint16Array) {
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

/** Lencana emas berbentuk bidak kuda di kerah jas. */
function pin(origin: THREE.Vector3) {
  const s = new THREE.Shape()
  s.moveTo(32, 90).lineTo(32, 76)
  s.bezierCurveTo(31, 65, 40, 59, 45, 50); s.bezierCurveTo(40, 53, 35, 56, 30, 56); s.bezierCurveTo(23, 56, 18, 51, 20, 45); s.bezierCurveTo(22, 40, 30, 33, 33, 27); s.bezierCurveTo(35, 23, 38, 20, 42, 18)
  s.lineTo(44, 7); s.lineTo(53, 15); s.bezierCurveTo(69, 19, 78, 33, 77, 52); s.bezierCurveTo(77, 62, 73, 69, 71, 76); s.lineTo(71, 90); s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 8, bevelSize: 2, bevelThickness: 3, bevelSegments: 2, curveSegments: 8 }).translate(-50, -50, 0)
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e6b54a', metalness: 1, roughness: .24, envMapIntensity: 2.6, emissive: '#7a5512', emissiveIntensity: .5 }))
  m.scale.set(.00034, -.00034, .00034); m.material.side = THREE.DoubleSide
  m.position.set(.079, .418, .128).sub(origin); m.rotation.set(-.15, .3, -.08)
  return m
}

export async function loadModel(): Promise<Model> {
  const [buf, skin, suit, hair, eyes, brows, lashes, teeth] = await Promise.all([bytes(binUrl), ...[skinUrl, suitUrl, hairUrl, eyesUrl, browsUrl, lashesUrl, teethUrl].map((u) => texture(u))]) as [ArrayBuffer, ...THREE.Texture[]]
  const len = new DataView(buf).getUint32(0, true), at = 4 + len
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head
  const u16 = ([o, n]: Span) => new Uint16Array(buf, at + o, n), i16 = ([o, n]: Span) => new Int16Array(buf, at + o, n), u8 = ([o, n]: Span) => new Uint8Array(buf, at + o, n)

  const materials: Record<string, THREE.Material> = {
    skin: new THREE.MeshPhysicalMaterial({ map: skin, color: '#f0d9c7', roughness: .56, bumpMap: skin, bumpScale: .6, specularIntensity: .7, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color('#ff8a66') }),
    suit: new THREE.MeshStandardMaterial({ map: suit, roughness: .82, side: THREE.DoubleSide }),
    hair: new THREE.MeshStandardMaterial({ map: hair, roughness: .62, envMapIntensity: .7, alphaTest: .5, side: THREE.DoubleSide }),
    brows: new THREE.MeshStandardMaterial({ map: brows, color: '#3a2c26', roughness: 1, envMapIntensity: .2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    lashes: new THREE.MeshStandardMaterial({ map: lashes, color: '#120c0a', roughness: 1, envMapIntensity: 0, opacity: .85, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    teeth: new THREE.MeshStandardMaterial({ map: teeth, color: '#fff', roughness: .3, emissive: '#fff', emissiveMap: teeth, emissiveIntensity: .12 }),
    eyes: new THREE.MeshPhysicalMaterial({ map: eyes, alphaTest: .5, roughness: .3, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .35 }),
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

  for (const p of head.parts) {
    const raw = u16(p.pos), pos = new Float32Array(raw.length), index = u16(p.index), weld = u16(p.weld)
    for (let i = 0; i < raw.length; i++) pos[i] = raw[i] / 65535 * p.size + p.lo[i % 3]
    const g = new THREE.BufferGeometry(), nor = normals(pos, index, weld)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('uv', new THREE.BufferAttribute(u16(p.uv), 2, true))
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
    g.setAttribute('skinIndex', new THREE.BufferAttribute(u8(p.joints), 4)).setAttribute('skinWeight', new THREE.BufferAttribute(u8(p.weights), 4, true))
    const m = new THREE.SkinnedMesh(g, materials[p.name])
    m.name = p.name
    const keys = Object.keys(p.morphs)
    if (keys.length) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = []; g.morphAttributes.normal = []
      for (const k of keys) {
        const [hit, off] = p.morphs[k], ids = u16(hit), val = i16(off), d = new Float32Array(pos.length), moved = pos.slice()
        ids.forEach((v, i) => { for (let c = 0; c < 3; c++) { d[v * 3 + c] = val[i * 3 + c] / 1e5; moved[v * 3 + c] += d[v * 3 + c] } })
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
    if (p.name === 'hair') {
      // Lapisan kedua yang tembus pandang melembutkan ujung helai rambut.
      const soft = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ map: hair, roughness: .7, transparent: true, depthWrite: false, alphaTest: .03, side: THREE.DoubleSide }))
      soft.bind(skeleton, new THREE.Matrix4()); soft.frustumCulled = false; soft.renderOrder = 1
      soft.morphTargetDictionary = m.morphTargetDictionary; soft.morphTargetInfluences = m.morphTargetInfluences
      root.add(soft)
    }
  }
  root.updateMatrixWorld(true)
  bone.spine01.add(pin(rest.spine01.at))
  return {
    root, bone, rest, eyes: pivots,
    morph: (name, value) => { for (const m of meshes) { const i = m.morphTargetDictionary?.[name]; if (i !== undefined) m.morphTargetInfluences![i] = value } },
  }
}
