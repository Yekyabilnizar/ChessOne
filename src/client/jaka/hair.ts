/** Rambut Jaka: tiap helai pemandu dari model diperbanyak menjadi beberapa helai pita tipis. */
import * as THREE from 'three'

export interface HairData { count: number; steps: number; lo: number[]; size: number; center: number[]; /** Rambut panjang yang jatuh melewati kepala. */ long?: boolean }

export function growHair(h: HairData, raw: Uint16Array, origin: THREE.Vector3, lite = false) {
  // Versi ringan: sepertiga jumlah helai, masing-masing lebih lebar.
  const COPIES = lite ? 2 : 6, thick = lite ? 1.7 : 1
  let seed = 5
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const n = h.count * COPIES, S = h.steps, pos = new Float32Array(n * S * 6), nor = new Float32Array(n * S * 6), col = new Float32Array(n * S * 6), index = new Uint32Array(n * (S - 1) * 6)
  const at = (g: number, s: number) => new THREE.Vector3(...[0, 1, 2].map((k) => raw[(g * S + s) * 3 + k] / 65535 * h.size + h.lo[k]) as [number, number, number])
  const mid = new THREE.Vector3(...h.center as [number, number, number]), out = new THREE.Vector3(), side = new THREE.Vector3(), tan = new THREE.Vector3(), p = new THREE.Vector3(), off = new THREE.Vector3(), tip = new THREE.Vector3(), shade = new THREE.Vector3()
  const middle = mid.y, loose = h.long ? .6 : 1
  let v = 0, f = 0
  const lines = Array.from({ length: h.count }, (_, g) => Array.from({ length: S }, (_, s) => at(g, s))), ups = lines.map((l) => l[0].clone().sub(mid).normalize())
  // Diisi salinan demi salinan, jadi menggambar separuh pertama saja tetap merata di seluruh kepala.
  for (let c = 0; c < COPIES; c++) {
    for (let g = 0; g < h.count; g++) {
      const line = lines[g], up = ups[g]
      off.set(rnd() - .5, rnd() - .5, rnd() - .5).addScaledVector(up, -off.dot(up)).multiplyScalar(.0085 * loose)
      tip.set(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(.0025)
      const depth = rnd() ** 1.6, tone = .7 + rnd() * .6, tilt = (rnd() - .5) * .9, end = .7 + rnd() * .3, wide = (.00026 + rnd() * .0002) * (h.long ? 1.5 : 1) * thick
      for (let s = 0; s < S; s++) {
        const u = s / (S - 1), k = u * end * (S - 1), i = Math.min(S - 2, Math.floor(k))
        p.lerpVectors(line[i], line[i + 1], k - i); tan.subVectors(line[i + 1], line[i]).normalize()
        // Di bawah kepala, arah keluar rambut panjang mendatar.
        if (h.long) mid.y = Math.min(middle, p.y)
        out.subVectors(p, mid).normalize()
        // Helai bagian dalam lebih rendah supaya rambut tampak berisi.
        p.addScaledVector(off, 1 - u * (h.long ? .15 : .45)).addScaledVector(tip, u).addScaledVector(out, -depth * .0065 * Math.min(1, u * 2.5))
        side.crossVectors(tan, out).normalize()
        shade.copy(out).addScaledVector(tan, tilt * .35 - .1).addScaledVector(side, tilt * .5).normalize()
        const w = wide * (.45 + .55 * Math.min(1, u * 4)) * (1 - u ** (h.long ? 8 : 2) * .8), light = tone * (.35 + .65 * Math.min(1, u * (h.long ? 6 : 1.8))) * (1 - depth * .55)
        for (const e of [-1, 1]) {
          for (let a = 0; a < 3; a++) { const x = v * 3 + a; pos[x] = p.getComponent(a) + side.getComponent(a) * w * e - origin.getComponent(a); nor[x] = shade.getComponent(a) }
          col[v * 3] = .017 * light; col[v * 3 + 1] = .0145 * light; col[v * 3 + 2] = .0135 * light
          v++
        }
        if (s) { index.set([v - 4, v - 3, v - 2, v - 3, v - 1, v - 2], f); f += 6 }
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3)).setIndex(new THREE.BufferAttribute(index, 1))
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .58, specularIntensity: .32, side: THREE.DoubleSide, envMapIntensity: .6 })
  // Pita dilihat dari dua sisi memakai normal yang sama.
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;') }
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
  return mesh
}
