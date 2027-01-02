/** Bidak raksasa di panggung: bentuk dari art/panggung.py, bahan mengikuti art/skins.py supaya sama dengan bidak di papan. */
import * as THREE from 'three'
import type { Color } from '../../shared/progress'
import binUrl from './bidak.bin?url'
import { bytes } from './model'

type Kind = 'wood' | 'plain' | 'marble' | 'metal'
interface Look { /** `ring`: cincin emas di kaki bidak. */ kind: Kind; a: string; b?: string; rough?: number; coat?: number; /** Sepuhan di cincin, kerah, dan puncak, serta motif di badan. */ ring?: boolean; trim?: string; motif?: 1 | 2 | 3 | 4 | 5; line?: string }
const GOLD = '#f0bd5c'
/** Tinggi kerah dan puncak yang disepuh pada tiap bentuk, sama dengan art/pusaka.py. */
const BANDS: Record<string, [number, number, number]> = { p: [1.43, 1.66, 9], n: [.68, .8, 9], b: [1.81, 2.06, 3.11], r: [1.77, 1.93, 2.5], q: [2.12, 2.38, 3.02], k: [2.32, 2.58, 3.31] }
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
  obsidian: { w: { kind: 'metal', a: '#f0c987', rough: .17, trim: '#15130f' }, b: { kind: 'marble', a: '#0d0e10', b: '#c8953f', rough: .1, coat: 1, trim: GOLD } },
  kawung: { w: { kind: 'plain', a: '#f5ecd9', rough: .16, coat: 1, trim: GOLD, motif: 1, line: '#c8923a' }, b: { kind: 'plain', a: '#0b0b0c', rough: .1, coat: 1, trim: GOLD, motif: 1, line: GOLD } },
  garuda: { w: { kind: 'marble', a: '#f3e9dc', b: '#dcc7ac', rough: .14, coat: 1, trim: GOLD, motif: 2, line: '#c8923a' }, b: { kind: 'plain', a: '#330a0d', rough: .12, coat: 1, trim: GOLD, motif: 2, line: GOLD } },
  naga: { w: { kind: 'marble', a: '#e6ece0', b: '#c3d1bd', rough: .12, coat: 1, trim: GOLD, motif: 3, line: '#c8923a' }, b: { kind: 'plain', a: '#04231d', rough: .1, coat: 1, trim: GOLD, motif: 3, line: GOLD } },
  pamor: { w: { kind: 'metal', a: '#e4e7ea', rough: .2, trim: GOLD, motif: 4, line: '#8b939c' }, b: { kind: 'metal', a: '#23262b', rough: .3, trim: GOLD, motif: 4, line: '#b9c2cb' } },
  kencana: { w: { kind: 'marble', a: '#f6ead2', b: '#e3cda3', rough: .14, coat: 1, trim: GOLD, motif: 5, line: '#c8923a' }, b: { kind: 'plain', a: '#1f0f07', rough: .1, coat: 1, trim: GOLD, motif: 5, line: GOLD } },
  sogan: { w: { kind: 'marble', a: '#f3e6ca', b: '#d9c193', rough: .18 }, b: { kind: 'wood', a: '#4b2a18', b: '#1f0e07' } },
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
/** Motif badan: 1 kawung, 2 bulu, 3 sisik, 4 pamor, 5 parang. `p` berulang tiap satu satuan; hasilnya 1 di garis emas. */
const MOTIF = `
uniform vec3 trim; uniform vec3 line; uniform float motif; uniform float dark; varying vec3 vBand;
float inked( float d, float w ) { float a = fwidth( d ); return 1. - smoothstep( w - a, w + a, abs( d ) ); }
float seed( vec2 p ) { p = vec2( p.x + p.y, p.y - p.x ) * .7071; p = abs( p ); vec2 q = p.x > p.y ? p : p.yx; return length( ( q - vec2( .35, 0. ) ) / vec2( .3, .15 ) ) - 1.; }
float motifAt( vec2 p ) {
  if ( motif < 1.5 ) { vec2 c = fract( p ) - .5, e = fract( p + .5 ) - .5; return max( inked( seed( c ), .17 ), inked( seed( e ), .17 ) ); }
  if ( motif < 3.5 ) {
    float tall = motif < 2.5 ? 1.9 : 1.; vec2 q = vec2( p.x * 2., p.y * 2. / tall ); float best = 0.;
    for ( int i = 1; i >= -1; i -- ) { float row = floor( q.y ) + float( i ); vec2 c = vec2( fract( q.x + .5 * mod( row, 2. ) ) - .5, q.y - row ); float d = length( vec2( c.x, c.y * .62 ) ) - .56; if ( c.y > 0. && d < 0. || i == -1 ) { best = inked( d + .03, .035 ); if ( motif < 2.5 ) best = max( best, inked( c.x, .03 ) ); break; } }
    return best;
  }
  if ( motif > 4.5 ) {
    float x = fract( p.x + p.y ), y = ( p.x - p.y ) * 2., k = clamp( x / .74, 0., 1. ), f = abs( fract( y + .62 * k + .2 * sin( 6.2832 * k ) ) - .5 );
    float blade = max( 1. - smoothstep( .05, .1, abs( f - .3 ) ), 1. - smoothstep( .03, .08, f - .11 * sin( 3.1416 * k ) ) ) * step( .04, x ) * step( x, .7 );
    return max( blade, max( inked( min( min( x, 1. - x ), abs( x - .74 ) ), .018 ), 1. - smoothstep( .1, .13, abs( x - .87 ) * 1.5 + abs( fract( y ) - .5 ) * .5 ) ) );
  }
  float f = fbm( vec3( p * 1.3, 3. ) ) * 9.; return smoothstep( .3, .2, abs( fract( f ) - .5 ) );
}
`
const TRIM = `
float gilt = max( step( .585, vHere.y ) * step( vHere.y, .72 ), max( step( vBand.x, vHere.y ) * step( vHere.y, vBand.y ), step( vBand.z, vHere.y ) ) );
float body = smoothstep( .78, .84, vHere.y ) * ( 1. - smoothstep( vBand.x - .1, vBand.x - .03, vHere.y ) );
float etched = motif > .5 ? body * motifAt( vec2( atan( vHere.z, vHere.x ) / 6.28318 * 8., vHere.y / .5 ) ) : 0.;
diffuseColor.rgb = mix( mix( diffuseColor.rgb, line, etched ), trim, gilt );
`
function material(l: Look) {
  const m = new THREE.MeshPhysicalMaterial({ color: l.a, roughness: l.rough ?? .28, metalness: l.kind === 'metal' ? 1 : 0, clearcoat: l.kind === 'metal' ? 0 : l.coat ?? .6, clearcoatRoughness: .1, envMapIntensity: l.kind === 'metal' ? 1.7 : 1 })
  const pattern = PATTERN[l.kind]
  if (pattern || l.trim) {
    m.onBeforeCompile = (s) => {
      s.uniforms.second = { value: new THREE.Color(l.b ?? l.a) }
      if (l.trim) Object.assign(s.uniforms, { trim: { value: new THREE.Color(l.trim) }, line: { value: new THREE.Color(l.line ?? l.trim) }, motif: { value: l.motif ?? 0 }, dark: { value: l.trim === GOLD ? 0 : 1 } })
      s.vertexShader = `varying vec3 vHere;\n${l.trim ? 'attribute vec3 band; varying vec3 vBand;\n' : ''}` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvHere = position;${l.trim ? ' vBand = band;' : ''}`)
      s.fragmentShader = `varying vec3 vHere;\nuniform vec3 second;\n${NOISE}${l.trim ? MOTIF : ''}` + s.fragmentShader.replace('#include <map_fragment>', (pattern ?? '') + (l.trim ? TRIM : l.ring ? RING : ''))
      if (l.trim) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix( max( metalnessFactor, etched ), 1. - dark, gilt );').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, .17, max( gilt, etched ) );')
      if (l.ring) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ring; roughnessFactor = mix( roughnessFactor, .2, ring );')
    }
    m.customProgramCacheKey = () => l.kind + (l.trim ? '-hias' : l.ring ? '-cincin' : '')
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
    const n = g.attributes.position.count; g.setAttribute('band', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => BANDS[p.name][i % 3]), 3))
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
