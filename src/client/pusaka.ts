/** Efek gerak Legendaris dari Magic Roulette. Gambarnya SVG, dan yang digerakkan hanya posisi, putaran, ukuran, dan kebeningan. */

const uri = (box: string, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff3cf"/><stop offset=".45" stop-color="#f0c469"/><stop offset="1" stop-color="#a86f1f"/></linearGradient><radialGradient id="h"><stop offset=".36" stop-color="#ffe9b8"/><stop offset=".5" stop-color="#f2b64c" stop-opacity=".75"/><stop offset="1" stop-color="#d98a1e" stop-opacity="0"/></radialGradient><linearGradient id="s" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#c3ccd6"/><stop offset="1" stop-color="#6d7884"/></linearGradient><linearGradient id="n"><stop stop-color="#1c7a5c" stop-opacity="0"/><stop offset=".35" stop-color="#3fb389"/><stop offset="1" stop-color="#f4cf7c"/></linearGradient></defs>${body}</svg>`)}`
const turn = (n: number, f: (deg: number, i: number) => string) => Array.from({ length: n }, (_, i) => f(i * 360 / n, i)).join('')

/* ---------- Gambar ---------- */
const RAYS = turn(24, (d, i) => `<path d="M-2.400 -30 0 ${-44 - [14, 3, 8, 1][i % 4]} 2.400 -30Z" fill="url(#h)" transform="rotate(${d})"/>`)
const corona = uri('-60 -60 120 120', `<circle r="58" fill="url(#h)" opacity=".8"/>${RAYS}<circle r="27" fill="#0a0807"/><circle r="27.500" fill="none" stroke="#fff0c8" stroke-width="2.200"/><circle cx="19" cy="-19.500" r="4.600" fill="#fff"/>`)
const disc = uri('-30 -30 60 60', '<circle r="26" fill="#0a0807"/><circle r="26.500" fill="none" stroke="#ffdc94" stroke-width="2"/>')
const SEED = 'M0 0C9-9 11-25 0-40C-11-25-9-9 0 0Z'
const petal = uri('-14 -42 28 44', `<path d="${SEED}" fill="url(#g)" stroke="#6d4512" stroke-width="1.500"/><path d="M0-10C3-16 3-24 0-31C-3-24-3-16 0-10Z" fill="#2a1a08"/>`)
const KAWUNG = turn(4, (d) => `<g transform="rotate(${d + 45})"><path d="${SEED}" fill="url(#g)" stroke="#6d4512" stroke-width="1.500"/><path d="M0-10C3-16 3-24 0-31C-3-24-3-16 0-10Z" fill="#2a1a08"/></g>`)
const kawung = uri('-44 -44 88 88', `${KAWUNG}<circle r="4" fill="#fff0c8"/>`)
// Satu sayap menghadap kanan: tiga lapis bulu yang memanjang ke ujung.
const plume = (x: number, y: number, len: number, w: number, deg: number) => `<path d="M0 0C${w} ${len * .2} ${w} ${len * .72} 0 ${len}C${-w} ${len * .72} ${-w} ${len * .2} 0 0Z" transform="translate(${x} ${y}) rotate(${deg})" fill="url(#g)" stroke="#7a4d14" stroke-width="1.100"/>`
const WING = [
  ...Array.from({ length: 9 }, (_, i) => plume(12 + i * 7, 30 - i * 2.4, 34 + i * 4.2, 6, -8 - i * 9)),
  ...Array.from({ length: 7 }, (_, i) => plume(10 + i * 7.5, 26 - i * 2.2, 22 + i * 2, 5.4, -10 - i * 9)),
  ...Array.from({ length: 6 }, (_, i) => plume(9 + i * 8, 22 - i * 1.8, 12, 5, -14 - i * 9)),
].join('') + '<path d="M2 30C12 14 40 4 70 8C52 12 26 20 8 36Z" fill="url(#g)" stroke="#7a4d14" stroke-width="1.200"/>'
const wing = uri('0 0 132 84', WING)
const feather = uri('-9 -2 18 48', `${plume(0, 0, 42, 8, 0)}<path d="M0 3V44" stroke="#7a4d14" stroke-width="1.300"/>`)
// Naga meliuk ke kanan; kepalanya di ujung.
const wave = (k: number) => Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${i * 4} ${(Math.sin(i / 40 * Math.PI * 4) * 11 * Math.min(1, i / 8) + k).toFixed(1)}`).join('')
const HEAD = '<g transform="translate(162 0)"><path d="M-10-7C-4-13 6-11 12-5L22-3 24 1 14 3 20 6 8 8C0 11-8 9-12 6Z" fill="url(#g)" stroke="#6d4512" stroke-width="1.200"/><path d="M-4-10-16-19-9-8M-10-8-24-13-14-5" fill="#f4cf7c" stroke="#6d4512"/><circle cx="6" cy="-4" r="1.900" fill="#0c3d2e"/></g>'
const naga = uri('-4 -24 194 48', `<path d="${wave(0)}" fill="none" stroke="url(#n)" stroke-width="12" stroke-linecap="round"/><path d="${wave(0)}" fill="none" stroke="#0c3d2e" stroke-width="6.500" stroke-dasharray="1.500 4.500" opacity=".75"/>${HEAD}`)
// Cincin ombak: gulungan yang mengelilingi petak.
const surf = uri('-60 -60 120 120', `<circle r="36" fill="none" stroke="#3fb389" stroke-width="3" opacity=".8"/>${turn(12, (d) => `<path d="M-10-37C-9-52 7-55 10-45C11-40 5-38 3-42C1-37 6-34 10-36L9-31-9-31Z" fill="url(#g)" stroke="#17594a" stroke-width="1.200" transform="rotate(${d})"/>`)}`)
const drop = uri('-6 -10 12 18', '<path d="M0-9C4-3 5 0 5 2.500A5 5 0 0 1-5 2.500C-5 0-4-3 0-9Z" fill="#bfeeda" stroke="#3fb389"/>')
// Keris berluk menghadap kanan.
const keris = uri('0 -16 150 32', `<path d="M30-5C44-12 50 0 64-5S84 0 98-4S118 1 148 0C118 9 112 3 98 6S78 10 64 6S46 12 30 6Z" fill="url(#s)" stroke="#2a2f36" stroke-width="1.100"/><path d="M34 0C48-5 52 5 66 0S86 4 100 1S120 4 138 1" fill="none" stroke="#4a535e" stroke-width="1.300"/><path d="M30-13C35-6 35 6 27 12L24 3V-4Z" fill="url(#g)" stroke="#6d4512"/><path d="M25-4C15-8 10-1 2-5-1 2 4 8 11 6S19 3 25 4Z" fill="url(#g)" stroke="#6d4512"/>`)
const cut = uri('-2 -11 204 22', '<path d="M0 0C60-13 140-13 200 0C140 9 60 9 0 0Z" fill="#2b323a"/><path d="M6 0C64-10 136-10 194 0C136 7 64 7 6 0Z" fill="#f0c469"/><path d="M12 0C70-7 130-7 188 0C130 4 70 4 12 0Z" fill="#fff"/>')

const light = uri('-60 -60 120 120', '<circle r="56" fill="url(#h)" opacity=".55"/><circle r="37" fill="none" stroke="#ffe3a3" stroke-width="5"/><circle r="52" fill="none" stroke="#f0c469" stroke-width="2" opacity=".6"/>')
const EMBLEM: Record<string, string> = {
  gerhana: corona,
  kawung: uri('-60 -60 120 120', `<circle r="56" fill="url(#h)" opacity=".4"/><g transform="scale(1.180)">${KAWUNG}</g>${turn(4, (d) => `<g transform="rotate(${d}) translate(0 -38) scale(.42)"><path d="${SEED}" fill="url(#g)"/></g>`)}<circle r="5" fill="#fff0c8"/>`),
  garuda: uri('-90 -74 180 148', `<circle r="62" fill="url(#h)" opacity=".4"/><g transform="translate(2 -32) scale(.66)">${WING}</g><g transform="translate(-2 -32) scale(-.66 .66)">${WING}</g><path d="M0-22 11 2 0 30-11 2Z" fill="#a5121d" stroke="#f4cf7c" stroke-width="3"/>`),
  naga: uri('-60 -60 120 120', `<circle r="56" fill="url(#h)" opacity=".35"/><g transform="scale(.96)">${turn(12, (d) => `<path d="M-10-37C-9-52 7-55 10-45C11-40 5-38 3-42C1-37 6-34 10-36L9-31-9-31Z" fill="url(#g)" stroke="#17594a" stroke-width="1.200" transform="rotate(${d})"/>`)}</g><g transform="translate(-27 3) scale(.33 .62)"><path d="${wave(0)}" fill="none" stroke="#3fb389" stroke-width="15" stroke-linecap="round"/></g><g transform="translate(-85 1) scale(.66)">${HEAD}</g>`),
  pamor: uri('-60 -60 120 120', `<circle r="56" fill="url(#h)" opacity=".3"/><g transform="rotate(45) translate(-58 0) scale(.58 .8)"><path d="M0 0C60-5 140-5 200 0C140 5 60 5 0 0Z" fill="#dfe8f2"/></g><g transform="rotate(-45) translate(-58 0) scale(.78 1)"><path d="M30-5C44-12 50 0 64-5S84 0 98-4S118 1 148 0C118 9 112 3 98 6S78 10 64 6S46 12 30 6Z" fill="url(#s)" stroke="#2a2f36"/><path d="M30-13C35-6 35 6 27 12L24 3V-4Z" fill="url(#g)"/><path d="M25-4C15-8 10-1 2-5-1 2 4 8 11 6S19 3 25 4Z" fill="url(#g)" stroke="#6d4512"/></g>`),
}
/** Lambang efek untuk kartu, roda, dan Lemari. */
export const emblem = (id: string) => EMBLEM[id] ?? light

/* ---------- Gerakan ---------- */
export interface Stage {
  from: number[]; to: number[]
  /** Petak yang dilewati, dalam satuan petak. */
  dist: number
  /** Milidetik sampai bidak menyentuh papan. */
  hit: number
  /** Ada bidak yang dimakan, jadi efeknya lebih besar. */
  big: boolean
  /** Bidak diseret atau melompat, jadi tidak ada jejak di papan. */
  still: boolean
  /** Menaruh gambar selebar `w` petak dengan titik tengah di petak x, y. `over` berarti di atas bidak. */
  draw: (src: string, x: number, y: number, w: number, ratio: number, frames: Keyframe[], ms: number, opt?: { delay?: number; over?: boolean; easing?: string; origin?: string }) => void
}
const SPRING = 'cubic-bezier(.16, .9, .3, 1)', rand = (a: number, b: number) => a + Math.random() * (b - a)
/** Serpihan yang terlempar ke segala arah; jarak dalam petak. */
function burst(s: Stage, src: string, n: number, w: number, ratio: number, far: number, ms: number, spin = 0, fall = .35) {
  for (let i = 0; i < n; i++) {
    const a = i / n * 360 + rand(-12, 12), r = far * rand(.7, 1.15), dx = Math.sin(a * Math.PI / 180) * r / w * 100, dy = -Math.cos(a * Math.PI / 180) * r / w / ratio * 100, down = fall / w / ratio * 100
    s.draw(src, s.to[0], s.to[1], w, ratio, [{ translate: '0 0', rotate: `${a}deg`, scale: .2, opacity: 0 }, { opacity: 1, scale: 1, offset: .2 }, { translate: `${dx}% ${dy}%`, rotate: `${a + spin * .7}deg`, opacity: 1, offset: .6, easing: 'ease-in' }, { translate: `${dx * 1.15}% ${dy * 1.1 + down}%`, rotate: `${a + spin}deg`, scale: .6, opacity: 0 }], ms, { delay: s.hit, over: true, easing: SPRING })
  }
}
/** Gambar yang mekar di petak tujuan. */
const bloom = (s: Stage, src: string, w: number, ms: number, twist: number, delay = 0, over = false) =>
  s.draw(src, s.to[0], s.to[1], w, 1, [{ scale: .25, rotate: `${-twist}deg`, opacity: 0 }, { scale: .92, opacity: 1, offset: .28 }, { scale: 1, rotate: '0deg', opacity: 1, offset: .62 }, { scale: 1.12, rotate: `${twist * .3}deg`, opacity: 0 }], ms, { delay: s.hit + delay, over, easing: SPRING })
/** Cap yang muncul berurutan di sepanjang jalur. */
function stamps(s: Stage, src: string, w: number, ratio: number, ms: number, tilt: (i: number) => number = () => 0) {
  if (s.still) return
  const n = Math.max(1, Math.round(s.dist))
  for (let i = 0; i < n; i++) { const k = i / n; s.draw(src, s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * k, w, ratio, [{ scale: .3, opacity: 0, rotate: `${tilt(i) - 30}deg` }, { scale: 1, opacity: .95, rotate: `${tilt(i)}deg`, offset: .3 }, { scale: .8, opacity: 0, rotate: `${tilt(i) + 20}deg` }], ms, { delay: k * s.hit }) }
}
const angle = (s: Stage) => Math.atan2(s.to[1] - s.from[1], s.to[0] - s.from[0]) * 180 / Math.PI

export const PUSAKA: Record<string, (s: Stage) => void> = {
  gerhana(s) {
    stamps(s, disc, .62, 1, 560)
    bloom(s, corona, s.big ? 3.7 : 2.9, 1050, 50)
    // Korona menyapu keluar dua kali, lalu kilau cincin berlian.
    for (const d of [0, 150]) s.draw(light, s.to[0], s.to[1], s.big ? 4.4 : 3.3, 1, [{ scale: .2, opacity: .9 }, { scale: 1, opacity: 0 }], 760, { delay: s.hit + d, easing: SPRING })
  },
  kawung(s) {
    stamps(s, kawung, .8, 1, 760, (i) => i * 45)
    bloom(s, kawung, s.big ? 2.9 : 2.3, 1000, 90)
    burst(s, petal, s.big ? 12 : 8, .3, 44 / 28, s.big ? 1.75 : 1.35, 1000, 200)
  },
  garuda(s) {
    stamps(s, feather, .24, 48 / 18, 760, (i) => 60 + i * 55)
    const w = s.big ? 2.1 : 1.65
    for (const side of [1, -1]) {
      // Membentang, mengepak sekali, lalu memudar; berputar dan dicerminkan di pangkal sayap, tepat di petak tujuan.
      s.draw(wing, s.to[0] + w * .48, s.to[1] - .2, w, 84 / 132, [0, 1, 2, 3, 4].map((i) => ({ transform: `scaleX(${side}) rotate(${[62, -10, 20, -16, -24][i]}deg) scale(${[.25, 1, .96, 1.04, 1.1][i]})`, opacity: [0, 1, 1, 1, 0][i], offset: [0, .28, .5, .72, 1][i] })), 1100, { delay: s.hit * .6, origin: '2% 38%', easing: 'ease-out' })
    }
    s.draw(light, s.to[0], s.to[1], 2.2, 1, [{ scale: .2, opacity: .9 }, { scale: 1, opacity: 0 }], 620, { delay: s.hit, easing: SPRING })
    burst(s, feather, s.big ? 9 : 6, .2, 48 / 18, s.big ? 1.6 : 1.25, 1150, 160, .7)
  },
  naga(s) {
    if (!s.still) {
      const w = s.dist + 1.1, a = angle(s), up = Math.abs(a) > 90 ? -1 : 1
      s.draw(naga, (s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, w, Math.min(48 / 194, .62 / w), [
        { transform: `rotate(${a}deg) scaleY(${up}) translateX(-22%) scaleX(.3)`, opacity: 0 }, { transform: `rotate(${a}deg) scaleY(${up}) translateX(0) scaleX(1)`, opacity: 1, offset: .32 },
        { transform: `rotate(${a}deg) scaleY(${up * .8}) translateX(2%) scaleX(1)`, opacity: 1, offset: .6 }, { transform: `rotate(${a}deg) scaleY(${up * .5}) translateX(5%) scaleX(.96)`, opacity: 0 }], 880)
    }
    bloom(s, surf, s.big ? 3.3 : 2.6, 950, 80)
    bloom(s, surf, s.big ? 2.1 : 1.7, 800, -80, 110)
    burst(s, drop, s.big ? 12 : 8, .15, 1.5, s.big ? 1.5 : 1.15, 820, 0, .9)
  },
  pamor(s) {
    const a = s.dist ? angle(s) : -45
    if (!s.still) s.draw(keris, (s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, 1.9, 32 / 150, [
      { transform: `rotate(${a}deg) translateX(${-s.dist / 1.9 * 50}%)`, opacity: 0 }, { opacity: 1, offset: .15 }, { transform: `rotate(${a}deg) translateX(${s.dist / 1.9 * 50 + 10}%)`, opacity: 1, offset: .6 }, { transform: `rotate(${a}deg) translateX(${s.dist / 1.9 * 50 + 40}%)`, opacity: 0 }], 470, { easing: 'cubic-bezier(.5, 0, .3, 1)' })
    const w = s.big ? 3.7 : 2.9
    for (const [i, d] of [-42, 38].entries()) s.draw(cut, s.to[0], s.to[1], w, .11, [{ transform: `rotate(${d}deg) translateX(-45%) scale(.05, 1)`, opacity: 1 }, { transform: `rotate(${d}deg) translateX(0) scale(1, 1)`, opacity: 1, offset: .3 }, { transform: `rotate(${d}deg) translateX(2%) scale(1, .9)`, opacity: 1, offset: .6 }, { transform: `rotate(${d}deg) translateX(6%) scale(1, .15)`, opacity: 0 }], 760, { delay: s.hit + i * 110, over: true, easing: SPRING })
    s.draw(light, s.to[0], s.to[1], s.big ? 3 : 2.3, 1, [{ scale: .2, opacity: 1 }, { scale: 1, opacity: 0 }], 640, { delay: s.hit + 60, easing: SPRING })
    burst(s, cut, s.big ? 14 : 9, .3, .12, s.big ? 1.6 : 1.2, 620, 0, .2)
  },
}

/* ---------- Skakmat ---------- */
/** Lambang besar di tengah, cahaya yang menyapu sampai tepi papan, lalu hujan serpihan. */
function finale(s: Stage, id: string, bit: string, w: number, ratio: number, spin: number) {
  for (const d of [0, 220, 440]) s.draw(light, s.to[0], s.to[1], 13, 1, [{ scale: .05, opacity: 1 }, { scale: 1, opacity: 0 }], 1500, { delay: s.hit + d, easing: SPRING })
  s.draw(EMBLEM[id], 3.5, 3.5, 6.4, id === 'garuda' ? 148 / 180 : 1, [{ scale: .2, opacity: 0 }, { scale: 1.04, opacity: .96, offset: .22 }, { scale: 1, opacity: .96, offset: .62 }, { scale: 1.25, opacity: 0 }], 2100, { delay: s.hit + 120, over: true, easing: SPRING })
  for (const [n, far, delay] of [[14, 3.2, 0], [20, 5.4, 160]]) burst({ ...s, hit: s.hit + delay }, bit, n, w, ratio, far, 1900, spin, 1.4)
}
export const FINALE: Record<string, (s: Stage) => void> = {
  gerhana: (s) => finale(s, 'gerhana', disc, .34, 1, 0),
  kawung: (s) => finale(s, 'kawung', petal, .42, 44 / 28, 260),
  garuda: (s) => finale(s, 'garuda', feather, .3, 48 / 18, 200),
  naga(s) { finale(s, 'naga', drop, .24, 1.5, 0); for (const [i, w] of [4, 7, 10.5].entries()) bloom(s, surf, w, 1500, i % 2 ? -70 : 70, i * 170) },
  pamor(s) {
    finale(s, 'pamor', cut, .5, .12, 0)
    for (const [i, d] of [-45, 45, -12, 78].entries()) s.draw(cut, 3.5, 3.5, 11, .05, [{ transform: `rotate(${d}deg) translateX(-45%) scale(.05, 1)`, opacity: 1 }, { transform: `rotate(${d}deg) scale(1, 1)`, opacity: 1, offset: .3 }, { transform: `rotate(${d}deg) scale(1, .1)`, opacity: 0 }], 900, { delay: s.hit + i * 130, over: true, easing: SPRING })
  },
}
