/** Bidak raksasa di panggung: bentuk dari art/panggung.py, bahan mengikuti art/skins.py supaya sama dengan bidak di papan. */
import * as THREE from 'three'
import type { Color } from '../../shared/progress'
import binUrl from './bidak.bin?url'
import { bytes } from './model'

type Kind = 'wood' | 'plain' | 'marble' | 'metal'
interface Look { kind: Kind; a: string; b?: string; rough?: number; coat?: number; /** Cincin emas di kaki bidak. */ ring?: boolean }
const LOOKS: Record<string, Record<Color, Look>> = {
  jati: { w: { kind: 'wood', a: '#efcf9c', b: '#cf9c5c' }, b: { kind: 'wood', a: '#43271b', b: '#1b0e09' } },
  pandan: { w: { kind: 'plain', a: '#f3ead2', rough: .34, coat: .3 }, b: { kind: 'plain', a: '#1b1c1d', rough: .3, coat: .4 } },
  banda: { w: { kind: 'plain', a: '#f6f4ee', rough: .3, coat: .5 }, b: { kind: 'plain', a: '#1d2b3a', rough: .28, coat: .6 } },
  parang: { w: { kind: 'wood', a: '#f0d6aa', b: '#d6a869' }, b: { kind: 'wood', a: '#7c2a1b', b: '#42110b' } },
  candi: { w: { kind: 'marble', a: '#f4f2ee', b: '#c3bdb4', rough: .16 }, b: { kind: 'marble', a: '#1a1c1f', b: '#6d7278', rough: .14 } },
  bromo: { w: { kind: 'metal', a: '#e3e5e8', rough: .24 }, b: { kind: 'metal', a: '#8f5327', rough: .27 } },
  bima: { w: { kind: 'plain', a: '#eef1f6', rough: .12, coat: 1 }, b: { kind: 'metal', a: '#23479a', rough: .25 } },
  majapahit: { w: { kind: 'metal', a: '#f3b75e', rough: .2 }, b: { kind: 'plain', a: '#111214', rough: .12, coat: 1 } },
  gading: { w: { kind: 'marble', a: '#f6eedd', b: '#dccdb0', rough: .14 }, b: { kind: 'metal', a: '#4d5157', rough: .3 } },
  obsidian: { w: { kind: 'metal', a: '#f0c987', rough: .17 }, b: { kind: 'marble', a: '#0d0e10', b: '#c8953f', rough: .1, coat: 1 } },
  merapi: { w: { kind: 'marble', a: '#e6dccb', b: '#a89682', rough: .2 }, b: { kind: 'marble', a: '#1c1615', b: '#c4532a', rough: .16 } },
  mutiara: { w: { kind: 'plain', a: '#f5efe8', rough: .1, coat: 1 }, b: { kind: 'metal', a: '#8a6a6c', rough: .22 } },
  mataram: { w: { kind: 'marble', a: '#f8f4ec', b: '#d9ae5c', rough: .12, coat: 1, ring: true }, b: { kind: 'marble', a: '#141518', b: '#8a6a35', rough: .1, coat: 1, ring: true } },
}

const NOISE = `
float hash( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float vnoise( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f );
  return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float fbm( vec3 p ) { return .5 * vnoise( p ) + .25 * vnoise( p * 2.03 ) + .125 * vnoise( p * 4.1 ) + .0625 * vnoise( p * 8.2 ); }
`
const PATTERN: Partial<Record<Kind, string>> = {
  wood: 'float grain = fbm( vec3( vHere.x * 11., vHere.y * .7, vHere.z * 11. ) + fbm( vHere * vec3( 1.2, .5, 1.2 ) ) * 2.2 ); grain = smoothstep( .26, .66, grain + .22 * ( vnoise( vec3( vHere.x * 52., vHere.y * 1.1, vHere.z * 52. ) ) - .5 ) ); diffuseColor.rgb = mix( second, diffuseColor.rgb, grain );',
  marble: 'float vein = abs( fbm( vHere * 1.5 + 1.8 * fbm( vHere * 2.1 ) ) - .47 ); diffuseColor.rgb = mix( second, diffuseColor.rgb, smoothstep( .0, .035, vein ) );',
}
/** Ketinggiannya sama dengan CINCIN di art/skins.py. */
const RING = ' float ring = max( step( .27, vHere.y ) * step( vHere.y, .53 ), step( .605, vHere.y ) * step( vHere.y, .72 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .77, .42, .09 ), ring );'
function material(l: Look) {
  const m = new THREE.MeshPhysicalMaterial({ color: l.a, roughness: l.rough ?? .28, metalness: l.kind === 'metal' ? 1 : 0, clearcoat: l.kind === 'metal' ? 0 : l.coat ?? .6, clearcoatRoughness: .1, envMapIntensity: l.kind === 'metal' ? 1.7 : 1 })
  const pattern = PATTERN[l.kind]
  if (pattern) {
    m.onBeforeCompile = (s) => {
      s.uniforms.second = { value: new THREE.Color(l.b) }
      s.vertexShader = 'varying vec3 vHere;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere = position;')
      s.fragmentShader = `varying vec3 vHere;\nuniform vec3 second;\n${NOISE}` + s.fragmentShader.replace('#include <map_fragment>', pattern + (l.ring ? RING : ''))
      if (l.ring) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ring; roughnessFactor = mix( roughnessFactor, .2, ring );')
    }
    m.customProgramCacheKey = () => l.kind + (l.ring ? '-cincin' : '')
  }
  return m
}

type Span = [number, number]
export async function loadPieces() {
  const buf = await bytes(binUrl), len = new DataView(buf).getUint32(0, true), at = 4 + len
  const parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { name: string; lo: number[]; size: number; pos: Span; nor: Span; index: Span }[]
  const shape = Object.fromEntries(parts.map((p) => {
    const raw = new Uint16Array(buf, at + p.pos[0], p.pos[1]), g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw, (v, i) => v / 65535 * p.size + p.lo[i % 3]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, at + p.nor[0], p.nor[1]), 3, true))
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + p.index[0], p.index[1]), 1))
    return [p.name, g]
  }))
  const made = new Map<string, THREE.Material>()
  return {
    shape,
    /** Bahan bidak untuk satu skin dan warna. */
    look(skin: string, color: Color) {
      const key = skin + color
      if (!made.has(key)) made.set(key, material((LOOKS[skin] ?? LOOKS.jati)[color]))
      return made.get(key)!
    },
  }
}
