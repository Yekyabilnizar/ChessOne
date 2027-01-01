/** Gerak Jaka: napas, kedip, lirikan, ekspresi, dan gerak tangan. Semua nilai bergerak lewat pegas supaya halus. */
import { Quaternion, Vector3, Matrix4 } from 'three'
import type { Mood } from '../Jaka'
import type { Model } from './model'

type V3 = [number, number, number]
/** Tangan: letak pergelangan (meter), arah jari, arah telapak, lekuk jari, dan lekuk telunjuk. */
interface Hand { at: V3; dir: V3; palm: V3; curl: number; index?: number; elbow?: V3 }
interface Pose { face: Record<string, number>; head: V3; torso: V3; shrug: number; right: Hand; left: Hand }

const FACE = ['blink', 'wide', 'squint', 'browDown', 'browUp', 'browSad', 'browL', 'smile', 'grin', 'open', 'frown', 'press', 'pucker'] as const
// Sisi kanan Jaka ada di x negatif.
const SIT_R: Hand = { at: [-.115, .203, .315], dir: [.86, -.12, .3], palm: [.1, -1, -.1], curl: .42 }
const SIT_L: Hand = { at: [.125, .182, .3], dir: [-.88, -.06, .28], palm: [.05, -1, 0], curl: .32 }

// Berdiri di panggung: tangan kanan bertumpu pada benteng raksasa di sampingnya, atau kedua tangan lepas.
const LEAN_R: Hand = { at: [-.565, .245, .06], dir: [-.72, -.42, .3], palm: [-.28, -.95, 0], curl: .3, elbow: [-.35, -.8, -.9] }
const DOWN_R: Hand = { at: [-.268, .045, .07], dir: [.02, -1, .16], palm: [1, 0, -.12], curl: .5, elbow: [-.45, 0, -1] }
const DOWN_L: Hand = { at: [.268, .045, .07], dir: [-.02, -1, .16], palm: [-1, 0, -.12], curl: .5, elbow: [.45, 0, -1] }
export type Stand = 'duduk' | 'tumpu' | 'lepas'

/** Pose dasar tiap suasana; `t` adalah detik sejak suasana itu dimulai. */
function pose(mood: Mood, t: number, stand: Stand): Pose {
  const s = Math.sin, FOLD_R = stand === 'duduk' ? SIT_R : stand === 'tumpu' ? LEAN_R : DOWN_R, FOLD_L = stand === 'duduk' ? SIT_L : DOWN_L
  switch (mood) {
    case 'pikir': return stand !== 'duduk' ? {
      face: { browDown: .4, squint: .25, press: .25, browL: .3 }, head: [.1, -.12 + .05 * s(t * .37), -.05], torso: [.04, -.05, 0], shrug: 0,
      right: { at: [-.07, .475, .225], dir: [.42, .85, -.12], palm: [.35, .1, -.93], curl: 1.25, index: .75, elbow: [-.5, -1, .3] }, left: { at: [.05, .25, .17], dir: [-.95, .1, .1], palm: [0, .2, -1], curl: .4 },
    } : {
      face: { browDown: .5, squint: .3, press: .25, browL: .35 + .25 * s(t * .5) }, head: [.13, -.1 + .05 * s(t * .37), -.07], torso: [.1, -.05, -.02], shrug: 0,
      right: { at: [-.075, .455, .235], dir: [.42, .85, -.12], palm: [.35, .1, -.93], curl: 1.25 + .1 * s(t * 1.7), index: .75 + .12 * s(t * 1.7 + 1), elbow: [-.5, -1, .3] },
      left: { at: [.06, .2, .3], dir: [-.95, 0, .1], palm: [0, -1, 0], curl: .3 },
    }
    case 'senang': {
      const pump = t < 1.9 ? 1 : 0, beat = pump * Math.max(0, s(t * 9.5))
      return {
        face: { smile: .9, grin: .6, squint: .14, browUp: .3, browSad: .4, open: .06 }, head: [-.06 + .05 * s(t * 3.1) * Math.exp(-t * .25), 0, .05 * s(t * 1.1)], torso: [-.03 + .03 * beat, .03, 0], shrug: .25 * pump,
        right: pump ? { at: [-.25, .5 - .07 * beat, .24], dir: [.12, .95, -.05], palm: [.95, 0, -.3], curl: 1.45, elbow: [-1, -1, -.2] } : FOLD_R, left: FOLD_L,
      }
    }
    case 'sedih': return {
      face: { browSad: .85, frown: .45, press: .3, blink: .15 }, head: [.15 + .03 * s(t * .8), .1 * s(t * 1.5) * Math.exp(-t * .35), .07], torso: [.09, .02, .02], shrug: -.35, right: FOLD_R, left: FOLD_L,
    }
    case 'kaget': return {
      face: { browUp: .7, browSad: .75, wide: .9, open: .45 }, head: [-.09, .03, -.03], torso: [-.09, 0, 0], shrug: .5,
      right: { at: [-.2, .33, .3], dir: [-.25, .5, .8], palm: [.5, .5, -.4], curl: .22, elbow: [-1, -.6, -.2] }, left: { at: [.2, .3, .3], dir: [.25, .4, .85], palm: [-.5, .55, -.4], curl: .22, elbow: [1, -.6, -.2] },
    }
    case 'halo': return t > 2.7 ? pose('santai', t, stand) : {
      face: { smile: .85, grin: .55, browUp: .3, browSad: .45, squint: .1 }, head: [-.03, .03, .09], torso: [-.02, .02, .02], shrug: 0,
      right: { at: [-.265, .575, .2], dir: [-.05 + .34 * s(t * 8.5), 1, .06], palm: [0, .05, 1], curl: .08, elbow: [-1, -1, 0] }, left: FOLD_L,
    }
    default: return { face: { smile: .5, press: .3, squint: .1, browUp: .12, browSad: .32 }, head: [.02 * s(t * .6), .04 * s(t * .33), .025 * s(t * .47)], torso: [.02, .02 * s(t * .21), 0], shrug: 0, right: FOLD_R, left: FOLD_L }
  }
}

/** Kebiasaan kecil Jaka saat menunggu, supaya dia tidak berdiri diam: merapikan dasi, menarik manset, dan melihat bidak di sekitarnya. */
const ACTS = {
  dasi: { long: 2.6, pose: (t: number): Partial<Pose> => ({ face: { smile: .4, press: .2, browUp: .2 }, head: [-.05, .05 * Math.sin(t * 3), .05],
    right: { at: [-.105, .455, .2], dir: [.55, .8, -.2], palm: [.35, .1, -.93], curl: .95, index: .6, elbow: [-1, -.7, .1] }, left: { at: [.105, .45, .2], dir: [-.55, .8, -.2], palm: [-.35, .1, -.93], curl: .95, index: .6, elbow: [1, -.7, .1] } }) },
  manset: { long: 2.8, pose: (t: number): Partial<Pose> => ({ face: { smile: .35, press: .3 }, head: [.16, .1, .03],
    left: { at: [.05, .235, .23], dir: [-.92, .12, .2], palm: [0, -.5, -.85], curl: .45, elbow: [1, -.6, -.3] }, right: { at: [-.055 + .012 * Math.sin(t * 5), .245, .285], dir: [.95, -.05, -.12], palm: [0, -.35, -.93], curl: 1, index: .8, elbow: [-1, -.6, -.2] } }) },
  toleh: { long: 3.4, pose: (t: number): Partial<Pose> => ({ face: { smile: .45, squint: .15, browUp: .25 }, head: [.03, t < 1.7 ? .42 : -.42, .03], torso: [0, t < 1.7 ? .1 : -.1, 0] }) },
} as const
type Act = keyof typeof ACTS

const v = (a: V3) => new Vector3(...a)
const basis = (dir: Vector3, side: Vector3) => { const y = dir.clone().normalize(), z = side.clone().addScaledVector(y, -side.dot(y)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z)) }

/** Lengan dua ruas: tentukan arah lengan atas dan bawah supaya pergelangan sampai ke `to`. */
function reach(m: Model, side: 'L' | 'R', hand: Hand) {
  const r = m.rest, b = m.bone, S = r[`upperarm01.${side}`].at, E = r[`lowerarm01.${side}`].at, H = r[`wrist.${side}`].at
  const l1 = S.distanceTo(E) * m.fit.scale, l2 = E.distanceTo(H) * m.fit.scale, sign = side === 'L' ? 1 : -1
  const up = b[`upperarm01.${side}`], low = b[`lowerarm01.${side}`], twist = b[`lowerarm02.${side}`], wrist = b[`wrist.${side}`]
  up.updateWorldMatrix(true, false)
  const from = up.getWorldPosition(new Vector3()), [fx, fy, fz] = m.fit.hand, far = Math.max(0, Math.min(1, (Math.abs(hand.at[0]) - .35) / .15))
  // Letak tangan mengikuti lebar bahu tiap maskot, kecuali saat bertumpu pada benteng.
  const aim = v(hand.at); aim.x *= 1 + (fx - 1) * (1 - far); aim.y += fy * (1 - far); aim.z += fz * (1 - far)
  const line = aim.sub(from), d = Math.min(line.length(), (l1 + l2) * .995); line.normalize()
  const pole = v(hand.elbow ?? [sign * .5, -.9, -.35]); pole.addScaledVector(line, -pole.dot(line)).normalize()
  const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
  const u = line.clone().multiplyScalar(a).addScaledVector(pole, h).normalize(), f = line.clone().multiplyScalar(d).addScaledVector(u, -l1).normalize()
  const u0 = E.clone().sub(S).normalize(), f0 = H.clone().sub(E).normalize()
  const qu = basis(u, u.clone().cross(f)).multiply(basis(u0, u0.clone().cross(f0)).invert()), qf = basis(f, u.clone().cross(f)).multiply(basis(f0, u0.clone().cross(f0)).invert())
  const mid = r[`finger3-1.${side}`].at, d0 = mid.clone().sub(H).normalize(), across = r[`finger2-1.${side}`].at.clone().sub(r[`finger5-1.${side}`].at)
  const n0 = across.cross(d0).multiplyScalar(-sign).normalize() // arah telapak saat diam
  const qh = basis(v(hand.dir), v(hand.palm)).multiply(basis(d0, n0).invert())
  // Putaran telapak dibagi ke lengan bawah supaya pergelangan tidak terpelintir.
  const rel = qf.clone().invert().multiply(qh), tw = new Quaternion(f0.x, f0.y, f0.z, 0), dot = rel.x * f0.x + rel.y * f0.y + rel.z * f0.z
  tw.set(f0.x * dot, f0.y * dot, f0.z * dot, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w)
  const half = new Quaternion().slerp(tw, .62), qt = qf.clone().multiply(half)
  const world = up.parent!.getWorldQuaternion(new Quaternion())
  up.quaternion.copy(world.invert().multiply(qu)); low.quaternion.copy(qu.clone().invert().multiply(qf)); twist.quaternion.copy(half); wrist.quaternion.copy(qt.clone().invert().multiply(qh))
  const axis = d0.clone().cross(n0).normalize()
  for (let i = 2; i <= 5; i++) {
    const c = i === 2 && hand.index !== undefined ? hand.index : hand.curl * (1 + (i - 3) * .06)
    for (let j = 1; j <= 3; j++) b[`finger${i}-${j}.${side}`].quaternion.setFromAxisAngle(axis, c * [.75, 1, .7][j - 1])
  }
  // Ibu jari melipat ke arah telapak dan jari tengah.
  const t0 = r[`finger1-3.${side}`].at.clone().sub(r[`finger1-1.${side}`].at).normalize()
  const fold = r[`finger4-1.${side}`].at.clone().sub(r[`finger1-1.${side}`].at).normalize().addScaledVector(n0, .8)
  const thumb = t0.cross(fold).normalize()
  for (let j = 1; j <= 3; j++) b[`finger1-${j}.${side}`].quaternion.setFromAxisAngle(thumb, Math.min(hand.curl, 1.2) * [.35, .6, .8][j - 1])
}

/** Keadaan gerak satu tampilan. Satu model dipakai bergantian oleh semua tampilan. */
export class Motion {
  private x: number[] = []; private vel: number[] = []
  private t = Math.random() * 20; private since = 0; private mood: Mood = 'santai'
  private blinkAt = 1 + Math.random() * 2; private eye: V3 = [0, 0, 0]; private eyeNow: V3 = [0, 0, 0]; private nextEye = 0
  private act: Act | null = null; private actAt = 5; private did = 0
  private talk = 0; private glanceFor = 0

  constructor(public stand: Stand = 'duduk') {}

  setMood(m: Mood) { if (m !== this.mood) { this.mood = m; this.since = 0; this.act = null; this.actAt = 4 + Math.random() * 3 } }
  say(text: string) { this.talk = Math.min(4, .4 + text.length * .045) }
  /** Mulut bergerak selama rekaman suaranya terdengar. */
  talkFor(secs: number) { this.talk = secs }
  /** Melirik ke suatu arah layar, -1 sampai 1. */
  glance(x: number, y: number, seconds = 1.3) { this.eye = [x, y, 0]; this.glanceFor = seconds; this.nextEye = seconds }

  step(dt: number) {
    dt = Math.min(dt, .1); this.t += dt; this.since += dt; this.nextEye -= dt; this.glanceFor -= dt; this.talk -= dt
    if (this.nextEye <= 0) {
      const down = this.mood === 'pikir' ? .8 : this.mood === 'sedih' ? .7 : this.mood === 'santai' ? .22 : 0, r = Math.random
      this.eye = r() < down ? [(r() - .5) * .9, -.75 - r() * .2, 0] : [(r() - .5) * .16, (r() - .5) * .1, 0]
      this.nextEye = this.mood === 'pikir' ? .5 + r() * 1.4 : 1.2 + r() * 2.8
      if (r() < .3) this.blinkAt = Math.min(this.blinkAt, .05)
    }
    this.blinkAt -= dt
    if (this.blinkAt < -.17) this.blinkAt = Math.random() < .14 ? .1 : 1.8 + Math.random() * 3.4
    for (let k = 0; k < 2; k++) this.eyeNow[k] += (this.eye[k] - this.eyeNow[k]) * Math.min(1, dt * 26) // mata bergerak cepat

    this.actAt -= dt
    const free = this.stand !== 'duduk' && (this.mood === 'santai' || (this.mood === 'halo' && this.since > 3))
    if (!free) this.act = null
    else if (!this.act && this.actAt <= 0) { this.act = (['dasi', 'toleh', 'manset'] as const)[this.did++ % 3]; this.actAt = ACTS[this.act].long; if (this.act === 'toleh') this.glance(.8, 0, 1.7) }
    else if (this.act && this.actAt <= 0) { this.act = null; this.actAt = 5 + Math.random() * 5 }
    const p = { ...pose(this.mood, this.since, this.stand), ...(this.act && ACTS[this.act].pose(ACTS[this.act].long - this.actAt)) }, goal: number[] = FACE.map((k) => p.face[k] ?? 0)
    goal.push(...p.head, ...p.torso, p.shrug, this.eye[0], this.eye[1])
    for (const h of [p.right, p.left]) goal.push(...h.at, ...v(h.dir).normalize().toArray(), ...v(h.palm).normalize().toArray(), h.curl, h.index ?? h.curl, ...(h.elbow ?? [h === p.right ? -.5 : .5, -.9, -.35]))
    if (!this.x.length) { this.x = goal.slice(); this.vel = goal.map(() => 0) }
    // Pegas hampir teredam kritis: tubuh sedikit melewati tujuan lalu diam.
    const steps = Math.ceil(dt / .012), h = dt / steps
    for (let s = 0; s < steps; s++) for (let i = 0; i < goal.length; i++) {
      const w = i < FACE.length ? 14 : 8.5
      this.vel[i] += ((goal[i] - this.x[i]) * w * w - 2 * .86 * w * this.vel[i]) * h; this.x[i] += this.vel[i] * h
    }
  }

  apply(m: Model) {
    const x = this.x, t = this.t, f = FACE.length, [hx, hy, hz, tx, ty, tz, shrug, gx, gy] = x.slice(f, f + 9)
    const breath = Math.sin(t * 1.55), talking = this.talk > 0 ? Math.min(1, this.talk * 4) : 0
    const say = talking * Math.max(0, .5 + .5 * Math.sin(t * 13.1) * Math.sin(t * 5.3 + 1)), round = talking * Math.max(0, Math.sin(t * 7.7)) * .4
    const face = Object.fromEntries(FACE.map((k, i) => [k, Math.max(0, Math.min(1.1, x[i]))]))
    const lid = this.blinkAt < 0 ? Math.sin(Math.min(1, -this.blinkAt / .17) * Math.PI) : 0
    const shut = Math.min(1, Math.max(lid, face.blink, Math.max(0, -this.eyeNow[1]) * .42) + 0)
    m.morph('blinkL', shut); m.morph('blinkR', shut)
    for (const k of FACE) if (k !== 'blink') m.morph(k, k === 'open' ? Math.min(.8, face.open + say * .34) : k === 'pucker' ? face.pucker + round : k === 'wide' ? face.wide * (1 - shut) : face[k])

    const b = m.bone, set = (n: string, a: number, c: number, d: number) => b[n].rotation.set(a, c, d)
    set('spine05', tx * .3, ty * .3, tz * .3); set('spine04', tx * .25, ty * .25, tz * .25); set('spine03', tx * .25, ty * .25, tz * .25)
    set('spine02', tx * .1 - breath * .006, ty * .1, tz * .1); set('spine01', tx * .1 - breath * .008, ty * .1, tz * .1)
    // Kepala ikut menoleh ke arah lirikan, lebih lambat daripada mata.
    const nod = talking * Math.sin(t * 4.2) * .035, a = hx - gy * .2 + nod + breath * .008, c = hy + gx * .3 + Math.sin(t * .71) * .012, d = hz + Math.sin(t * .53) * .01
    for (const [n, w] of [['neck01', .2], ['neck02', .15], ['neck03', .15], ['head', .5]] as const) set(n, a * w, c * w, d * w)
    // Berdiri: kaki dirapatkan, berat badan sedikit di kaki kiri, ujung sepatu membuka ke luar.
    const up = this.stand !== 'duduk'
    b.head.scale.setScalar(up ? 1.07 : 1.1)
    for (const [s, k] of [['L', 1], ['R', -1]] as const) { set(`upperleg01.${s}`, k < 0 ? -.05 : 0, k * .12, up ? k * -.062 : 0); set(`lowerleg01.${s}`, k < 0 ? .07 : 0, 0, 0); set(`foot.${s}`, k < 0 ? -.02 : 0, k * .1, up ? k * .05 : 0) }
    for (const e of m.eyes) e.rotation.set(-this.eyeNow[1] * .5 + gy * .2 - hx * .55, this.eyeNow[0] * .55 - gx * .3 - hy * .6, 0)
    for (const [s, k] of [['L', 1], ['R', -1]] as const) set(`clavicle.${s}`, 0, 0, k * (shrug * .11 + breath * .008))
    m.root.updateMatrixWorld(true)
    let o = f + 9
    for (const side of ['R', 'L'] as const) {
      const g = x.slice(o, o + 14); o += 14
      reach(m, side, { at: [g[0], g[1] + breath * .002, g[2]], dir: [g[3], g[4], g[5]], palm: [g[6], g[7], g[8]], curl: g[9], index: g[10], elbow: [g[11], g[12], g[13]] })
    }
  }
}
