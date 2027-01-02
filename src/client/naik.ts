/**
 * Transisi pergantian lambang saat naik tingkat. Setiap tingkat punya adegan sendiri, makin tinggi makin panjang dan megah.
 * Seluruh adegan adalah fungsi dari waktu `t` (detik), jadi bisa dilewati kapan saja dan bunyinya (`naik` di sound.ts) selalu pas.
 * Koordinatnya dalam satuan lambang: lambang berukuran 1 × 1 dan berpusat di (0, 0).
 */
export interface Show {
  /** Lambang lama hilang. */ gone: number
  /** Lambang baru tiba; kilat, gelombang, dan gongnya jatuh di sini. */ land: number
  /** Semua selesai dan tombol lanjut muncul. */ end: number
  /** Warna permata dan warna logam tingkat itu. */ gem: string; metal: string
  /** Ketukan di dalam adegan, dipakai gambar dan bunyi. */ beats: number[]
}
export const SHOWS: Show[] = [
  { gone: .2, land: .4, end: 1, gem: '#c98d4a', metal: '#e8dcc4', beats: [] },
  // Prajurit: perisai berputar lalu berganti sisi.
  { gone: .9, land: 1.5, end: 2.5, gem: '#46c76a', metal: '#f0a25e', beats: [.35, .65, .9, 1.1] },
  // Kuda: ditebas, lalu melompat dengan langkah L.
  { gone: .7, land: 1.75, end: 2.9, gem: '#56b4f5', metal: '#dfeaf6', beats: [.7, .95, 1.2, 1.48] },
  // Gajah: dua sinar diagonal menyilang, lalu lahir dari api.
  { gone: 1.6, land: 2.2, end: 3.4, gem: '#ff5a3c', metal: '#ffb066', beats: [.45, .75] },
  // Benteng: runtuh menjadi bata, lalu disusun kembali baris demi baris.
  { gone: 1.3, land: 2.95, end: 4.1, gem: '#3fe0b4', metal: '#e4eef0', beats: [1.35, 1.58, 1.81, 2.04, 2.27, 2.5] },
  // Menteri: delapan sinar ke segala arah, tersedot ke satu titik, lalu mekar.
  { gone: 2.3, land: 3, end: 4.5, gem: '#b57bff', metal: '#ecdcff', beats: [.4, .55, .7, .85, 1, 1.15, 1.3, 1.45] },
  // Raja: tiga petir, lalu turun di tiang cahaya emas.
  { gone: 2.3, land: 4, end: 5.6, gem: '#5b92ff', metal: '#ffcf66', beats: [.6, 1.25, 1.95] },
  // Maharaja: semua lambang sebelumnya mengitari, menyatu, hening sejenak, lalu lahir bersama ledakan cahaya.
  { gone: 3.7, land: 4.7, end: 7, gem: '#ff4d6a', metal: '#ffd878', beats: [.3, .55, .8, 1.05, 1.3, 1.55, 1.8] },
]

const TAU = Math.PI * 2
const clamp = (v: number) => Math.max(0, Math.min(1, v))
/** Kemajuan 0 sampai 1 di antara dua waktu. */
const at = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const out = (p: number) => 1 - (1 - p) ** 3
const into = (p: number) => p ** 3
const back = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
/** Acak yang selalu sama untuk nomor yang sama. */
const rnd = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s) }

const cached = new Map<string, HTMLCanvasElement>()
const paint = (key: string, size: number, draw: (g: CanvasRenderingContext2D) => void) => {
  let c = cached.get(key)
  if (!c) { c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!); cached.set(key, c) }
  return c
}
/** Bola cahaya lembut; jauh lebih ringan di HP daripada shadowBlur. */
const orb = (color: string) => paint(`orb${color}`, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, '#fff'); r.addColorStop(.12, color); r.addColorStop(.4, `${color}55`); r.addColorStop(1, `${color}00`)
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
})
const haze = (color: string) => paint(`haze${color}`, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  r.addColorStop(0, `${color}cc`); r.addColorStop(.45, `${color}44`); r.addColorStop(1, `${color}00`)
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
})
type Pic = HTMLImageElement | null
/** Siluet lambang dalam satu warna, untuk lambang yang membara. */
const ghost = (img: HTMLImageElement, color: string) => paint(`ghost${img.src}${color}`, 350, (g) => {
  g.drawImage(img, 0, 0, 350, 350); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, 350, 350)
})

export interface Scene {
  tier: number; from: Pic; to: Pic
  /** Lambang semua tingkat di bawahnya; hanya diisi untuk Maharaja. */ past: Pic[]
}
/** Menggambar satu saat dari adegan. `w` dan `h` ukuran kanvas, `unit` ukuran lambang, `cy` titik tengahnya. */
export function drawRise(g: CanvasRenderingContext2D, { tier, from, to, past }: Scene, t: number, w: number, h: number, unit: number, cy: number) {
  const { gone, land, gem, metal, beats } = SHOWS[tier], after = t - land
  const vx = w / 2 / unit, top = -cy / unit, bottom = (h - cy) / unit
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, w, h)
  // Guncangan saat mendarat dan pada ketukan berat.
  let quake = after > 0 ? .012 * tier ** .6 * Math.exp(-after * 6) : 0
  if (tier === 4) for (const b of beats) if (t > b) quake += .008 * Math.exp(-(t - b) * 14)
  if (tier === 6) for (const b of beats) if (t > b) quake += .02 * Math.exp(-(t - b) * 9)
  if (tier === 7) quake += .012 * at(t, 2.4, gone) * (t < gone ? 1 : 0)
  g.setTransform(unit, 0, 0, unit, w / 2 + Math.sin(t * 91) * quake * unit, cy + Math.cos(t * 77) * quake * unit)

  /* ---------- Alat gambar ---------- */
  const lit = (a: number, f: () => void) => { if (a <= .003) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, a); f(); g.restore() }
  const dot = (x: number, y: number, r: number, a: number, color: string) => { if (a <= .01 || r <= 0) return; g.globalAlpha = Math.min(1, a); g.drawImage(orb(color), x - r, y - r, r * 2, r * 2) }
  const fog = (x: number, y: number, rx: number, ry: number, a: number, color: string) => lit(a, () => g.drawImage(haze(color), x - rx, y - ry, rx * 2, ry * 2))
  interface Pose { x?: number; y?: number; s?: number; sx?: number; rot?: number; a?: number; hot?: number; color?: string }
  const shield = (img: Pic, { x = 0, y = 0, s = 1, sx = 1, rot = 0, a = 1, hot = 0, color = '#ffffff' }: Pose = {}) => {
    if (!img || a <= 0 || s <= 0) return
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * sx, s); g.globalAlpha = a * (1 - hot * .6)
    g.drawImage(img, -.5, -.5, 1, 1)
    if (hot > 0) { g.globalAlpha = a * hot; g.globalCompositeOperation = 'lighter'; g.drawImage(ghost(img, color), -.5, -.5, 1, 1) }
    g.restore()
  }
  /** Sinar lurus yang melesat dari satu titik ke titik lain. */
  const ray = (x1: number, y1: number, x2: number, y2: number, p: number, width: number, a: number, color: string) => {
    if (p <= 0 || a <= .01) return
    const x = mix(x1, x2, p), y = mix(y1, y2, p)
    lit(1, () => { g.lineCap = 'round'; for (const [k, v, c] of [[3.4, .16, color], [1.5, .5, color], [.5, 1, '#ffffff']] as const) { g.globalAlpha = a * v; g.strokeStyle = c; g.lineWidth = width * k; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x, y); g.stroke() } })
  }
  const ring = (start: number, size: number, ms: number, color: string, thick = .03, flat = 1) => {
    const p = at(t, start, start + ms)
    if (p > 0 && p < 1) lit((1 - p) ** 1.4, () => { g.strokeStyle = color; g.lineWidth = thick * (1 - p) + .003; g.beginPath(); g.ellipse(0, 0, size * out(p), size * out(p) * flat, 0, 0, TAU); g.stroke() })
  }
  /** Percikan yang menyebar lalu jatuh. */
  const burst = (start: number, n: number, far: number, len: number, colors: string[], seed = 0, x0 = 0, y0 = 0, fall = .35) => {
    const age = t - start
    if (age <= 0 || age > len * 1.5) return
    lit(1, () => {
      for (let i = 0; i < n; i++) {
        const life = len * (.5 + rnd(i, seed)), p = age / life
        if (p >= 1) continue
        const a = rnd(i, seed + 1) * TAU, r = far * (.3 + .8 * rnd(i, seed + 2)) * out(p)
        dot(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r + fall * p * p, (.012 + .022 * rnd(i, seed + 3)) * (1 - p * .6), (1 - p) * 1.2, colors[i % colors.length])
      }
    })
  }
  /** Pecahan lambang: potongan juring yang tidak beraturan, masing-masing terbang sendiri. */
  const shatter = (img: Pic, start: number, far: number, len: number, parts = 11) => {
    const p = at(t, start, start + len)
    if (!img || p <= 0 || p >= 1) return
    for (let band = 0; band < 2; band++) for (let i = 0; i < parts; i++) {
      const id = band * 50 + i, edge = (k: number) => ((k % parts) + (rnd(k % parts, 7) - .5) * .6) / parts * TAU + (k >= parts ? TAU : 0), a1 = edge(i), a2 = edge(i + 1), mid = (a1 + a2) / 2
      const r1 = band ? .24 : 0, r2 = band ? .75 : .24, c = band ? .36 : .14, move = far * (.5 + rnd(id, 3)) * out(p) * (band ? 1 : .6)
      const cx = Math.cos(mid) * c, cyy = Math.sin(mid) * c
      g.save(); g.globalAlpha = 1 - into(p)
      g.translate(cx + Math.cos(mid) * move, cyy + Math.sin(mid) * move + .5 * p * p); g.rotate((rnd(id, 5) - .5) * 5 * p); g.scale((1 - .4 * p) * Math.cos(p * 3 * rnd(id, 6)), 1 - .4 * p); g.translate(-cx, -cyy)
      g.beginPath(); g.moveTo(Math.cos(a1) * r1, Math.sin(a1) * r1); g.lineTo(Math.cos(a1) * r2, Math.sin(a1) * r2); g.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); g.lineTo(Math.cos(a2) * r1, Math.sin(a2) * r1); g.closePath(); g.clip()
      g.drawImage(img, -.5, -.5, 1, 1); g.restore()
    }
  }

  /* ---------- Latar: makin tinggi tingkatnya makin kaya ---------- */
  const glow = at(t, land - .15, land + .5), far = Math.hypot(vx, Math.max(-top, bottom))
  fog(0, 0, 1 + tier * .12, 1 + tier * .12, glow * (.34 + tier * .05) + .12 * at(t, 0, gone), gem)
  if (tier >= 3) lit(glow * (.07 + tier * .011), () => {
    const n = 6 + tier * 2, fill = g.createRadialGradient(0, 0, .2, 0, 0, far * Math.min(1, .45 + tier * .08) * out(glow))
    fill.addColorStop(0, metal); fill.addColorStop(1, `${metal}00`); g.fillStyle = fill
    for (const dir of tier >= 6 ? [1, -1] : [1]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * .12 * dir, wide = TAU / n * .24; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - wide) * far, Math.sin(a - wide) * far); g.lineTo(Math.cos(a + wide) * far, Math.sin(a + wide) * far); g.fill() }
  })
  // Lingkaran kawung yang mekar satu per satu, mulai Benteng.
  for (let k = 0; k < tier - 3; k++) {
    // Kelopak runcing bersilang empat seperti batik kawung, berderet melingkar.
    const n = 14 + k * 4, r = .72 + k * .24, s = .07 + k * .008
    lit(.62 - k * .1, () => {
      const swing = t * .07 * (k % 2 ? -1 : 1); g.rotate(swing); g.strokeStyle = metal; g.lineWidth = .006
      for (let i = 0; i < n; i++) {
        const p = back(at(t, land + .1 + k * .16 + i / n * .45, land + .5 + k * .16 + i / n * .45)), a = (i / n) * TAU
        // Meredup di tempat nama tingkat supaya tulisannya tetap jelas.
        const clear = Math.max(1 - at(Math.sin(a + swing) * r, .45, .58), at(Math.abs(Math.cos(a + swing) * r), .55, .72))
        if (p <= 0 || clear <= 0) continue
        g.save(); g.rotate(a); g.translate(r, 0); g.scale(p, p); g.beginPath(); for (let q = 0; q < 4; q++) { const c = Math.cos(q * TAU / 4 + TAU / 8) * s, d = Math.sin(q * TAU / 4 + TAU / 8) * s; g.moveTo(c * .16, d * .16); g.quadraticCurveTo(c * .6 - d * .62, d * .6 + c * .62, c * 1.25, d * 1.25); g.quadraticCurveTo(c * .6 + d * .62, d * .6 - c * .62, c * .16, d * .16) } g.globalAlpha = .16 * clear; g.fillStyle = metal; g.fill(); g.globalAlpha = (.62 - k * .1) * clear; g.stroke(); g.restore()
      }
    })
  }

  /* ---------- Adegan tiap tingkat ---------- */
  const breathe = after > .8 ? Math.sin((after - .8) * 1.5) * .012 * at(after, .8, 1.6) : 0
  const arrive = (hot = 1 - at(after, 0, .55)): void => shield(to, { s: 1 + .1 * Math.exp(-Math.max(0, after) * 7) * Math.cos(after * 22), y: breathe, hot, color: '#fff6dd' })
  const shiver = (a: number, b: number, k = 1) => { const p = into(at(t, a, b)) * k; return { x: Math.sin(t * 83) * .014 * p, y: Math.cos(t * 97) * .011 * p } }

  if (tier === 1) {
    // Lima setengah putaran yang makin cepat; sisi baliknya sudah lambang baru.
    const turn = into(at(t, .1, .9)) * 2.5 + out(at(t, .9, land)) * 2.5, side = Math.cos(turn * Math.PI), fresh = t > gone
    if (after < 0) { shield(fresh ? to : from, { sx: Math.max(.03, Math.abs(side)), y: -.1 * Math.sin(at(t, .1, land) * Math.PI), s: 1 + .08 * Math.sin(at(t, .1, land) * Math.PI), hot: .55 * Math.exp(-(((t - gone) / .16) ** 2)), color: metal }) } else arrive(.7 * (1 - at(after, 0, .4)))
  } else if (tier === 2) {
    const cut = at(t, .35, .55), part = at(t, .6, 1.25)
    if (part <= 0) shield(from, shiver(.1, .6))
    else if (from && part < 1) for (const d of [1, -1]) {
      g.save(); g.globalAlpha = 1 - part; g.translate(d * .3 * out(part), d * .12 * part + .55 * part * part); g.rotate(d * .5 * part)
      g.beginPath(); g.moveTo(-.7, .5); g.lineTo(.7, -.5); g.lineTo(.7 * d, .9 * d); g.lineTo(-.7 * d, .9 * d); g.closePath(); g.clip(); g.drawImage(from, -.5, -.5, 1, 1); g.restore()
    }
    ray(-.85, .607, .85, -.607, out(cut), .016, 1 - at(t, .55, .9), gem)
    // Langkah kuda: dua petak ke atas, satu ke samping, dengan bayangan di belakangnya.
    const hop = (q: number): Pose => { const up = out(at(q, 0, .58)), over = at(q, .48, 1); return { x: -.95 * (1 - over * over * (3 - 2 * over)), y: mix(.75, -.42, up) + .42 * into(at(q, .55, 1)), rot: -.22 * (1 - at(q, .5, 1)), s: mix(.45, 1, q) } }
    const q = at(t, .8, land)
    if (q > 0 && after < 0) { for (let i = 5; i > 0; i--) { const b = q - i * .055; if (b > 0) shield(to, { ...hop(b), a: .34 - i * .05, hot: 1, color: gem }) } shield(to, { ...hop(q), a: at(q, 0, .15), hot: .45 * (1 - q), color: gem }) }
    if (after >= 0) arrive(.8 * (1 - at(after, 0, .45)))
  } else if (tier === 3) {
    const burn = at(t, .85, gone), line = mix(.55, -.55, burn)
    if (burn < 1 && from) { const s = shiver(.4, 1.1); g.save(); g.beginPath(); g.rect(-.8, -.8, 1.6, .8 + line); g.clip(); shield(from, { ...s, hot: .5 * burn, color: gem }); g.restore() }
    if (burn > 0 && burn < 1) { const wide = .5 * Math.sqrt(Math.max(.1, .6 - line)); lit(1, () => { g.globalAlpha = .9; g.drawImage(orb(gem), -wide, line - .07, wide * 2, .14) }) }
    for (const [i, d] of [1, -1].entries()) ray(-d * vx, -vx * .9, d * vx, vx * .9, out(at(t, beats[i] - .15, beats[i] + .1)), .02, 1 - at(t, beats[i] + .1, beats[i] + .65), i ? metal : gem)
    // Lidah api: garis bakar yang naik, lalu kobaran tempat lambang baru muncul.
    lit(1, () => {
      const fire = at(t, .8, 1.1) * (1 - at(t, land + .1, land + .9))
      if (fire > 0) for (let i = 0; i < 90; i++) { const life = (t * (1.1 + rnd(i, 1)) + rnd(i, 2)) % 1, x = (rnd(i, 3) - .5) * .95 * (1 - life * .5), y = mix(burn < 1 ? line : .48, -.75, life * (burn < 1 ? .45 : 1)); dot(x + Math.sin(t * 6 + i) * .03, y, (.1 - .07 * life) * (.6 + rnd(i, 4) * .7), fire * (1 - life) * .5, i % 3 ? gem : metal) }
    })
    const born = at(t, gone - .1, land)
    if (after < 0) shield(to, { s: .82 + .18 * born, a: born, hot: 1 - .2 * born, color: metal }); else arrive()
  } else if (tier === 4) {
    const shake = at(t, .2, .75)
    if (t < .75) shield(from, { ...shiver(.1, .75, 1.3), hot: .25 * shake, color: gem })
    // Lambang lama runtuh per bata; yang baru jatuh per baris dari bawah ke atas.
    const N = 6
    const brick = (img: Pic, row: number, col: number, x: number, y: number, rot: number, a: number, hot = 0) => {
      if (!img || a <= 0) return
      const s = 1 / N, px = img.naturalWidth / N, bx = -.5 + (col + .5) * s, by = -.5 + (row + .5) * s
      g.save(); g.globalAlpha = a; g.translate(bx + x, by + y); g.rotate(rot); g.drawImage(img, col * px, row * px, px, px, -s / 2, -s / 2, s + .002, s + .002)
      if (hot > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * hot; const gh = ghost(img, metal), gp = gh.width / N; g.drawImage(gh, col * gp, row * gp, gp, gp, -s / 2, -s / 2, s, s) }
      g.restore()
    }
    if (t >= .75 && t < gone + .3) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const id = r * N + c, age = Math.max(0, t - .75 - (N - r) * .03 - rnd(id) * .08); brick(from, r, c, (c - 2.5) * .25 * age + (rnd(id, 1) - .5) * .4 * age, 3.4 * age * age - .5 * age, (rnd(id, 2) - .5) * 7 * age, 1 - at(t, gone - .1, gone + .3)) }
    if (after < 0) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const b = beats[N - 1 - r] + Math.abs(c - 2.5) * .022, p = at(t, b - .24, b); if (p > 0) brick(to, r, c, 0, -1.1 * (1 - p * p), 0, at(p, 0, .4), .8 * (1 - at(t, b, b + .3))) } else arrive(.9 * (1 - at(after, 0, .5)))
    beats.forEach((b, i) => burst(b, 12, .5, .5, [metal, gem], 20 + i, 0, .42 - i * .16, .12))
    if (after > 0) for (let i = 0; i < 12; i++) { const p = at(after, 0, 1.1), d = i % 2 ? 1 : -1; fog(d * (.2 + .75 * out(p) * (.5 + rnd(i))), .5 - .08 * p * rnd(i, 1), .16 + .2 * p, .07 + .1 * p, (1 - p) * .22, '#cfd8d8') }
  } else if (tier === 5) {
    const shut = at(t, 1.6, gone), open = at(t, land - .28, land + .35)
    beats.forEach((b, i) => { const a = i / 8 * TAU - TAU / 4, p = out(at(t, b - .12, b + .15)), fade = 1 - shut; ray(Math.cos(a) * .2, Math.sin(a) * .2, Math.cos(a) * far, Math.sin(a) * far, p, .014 + .01 * shut, .85 * fade, i % 2 ? gem : metal) })
    if (t < gone) shield(from, { ...shiver(.3, 1.7), s: 1 - into(shut), rot: into(shut) * 4, hot: .15 + .85 * shut, color: gem })
    // Serbuk cahaya berpusar masuk, lalu terlempar keluar lagi sebagai gelang permata.
    lit(1, () => { const pull = at(t, .9, 1.5) * (1 - at(t, gone + .2, land)); if (pull > 0) for (let i = 0; i < 110; i++) { const life = (t * .9 + rnd(i)) % 1, r = (1 - into(life)) * (.5 + rnd(i, 1) * .9), a = rnd(i, 2) * TAU + life * 5; dot(Math.cos(a) * r, Math.sin(a) * r, .014 + .02 * rnd(i, 3), pull * Math.min(1, life * 4), i % 3 ? gem : metal) } })
    const core = at(t, 1.8, gone) * (1 - at(t, land - .1, land + .3)); lit(core, () => { const r = .16 + .06 * Math.sin(t * 40) + .5 * at(t, land - .15, land); dot(0, 0, r, core, gem) })
    if (open > 0) shield(to, { s: back(open), rot: -(1 - out(open)) * 3, hot: 1 - at(after, .05, .7), color: metal, y: breathe })
    if (after > 0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + after * .5, r = .64 * out(at(after, 0, .6)); lit(1, () => dot(Math.cos(a) * r, Math.sin(a) * r, .045, at(after, 0, .3) * .9, i % 2 ? gem : metal)) }
  } else if (tier === 6) {
    const hit = beats.filter((b) => t > b).length, last = beats[2]
    if (t < last) shield(from, { ...shiver(.2, last, .5 + hit * .3), s: 1 - .03 * hit, hot: Math.max(.12 * hit, ...beats.map((b) => (t > b ? Math.exp(-(t - b) * 6) : 0))), color: '#cfe0ff' })
    beats.forEach((b, k) => {
      const age = t - b
      if (age < -.02 || age > .42) return
      const path = (seed: number, x0: number, y0: number, x1: number, y1: number, n: number) => { g.beginPath(); g.moveTo(x0, y0); for (let i = 1; i <= n; i++) { const p = i / n; g.lineTo(mix(x0, x1, p) + (i < n ? (rnd(i, seed) - .5) * .26 : 0), mix(y0, y1, p)) } g.stroke() }
      const a = Math.exp(-Math.max(0, age) * 8), x = [-.5, .55, .05][k]
      lit(a, () => { g.lineJoin = 'round'; for (const [lw, c, v] of [[.06, gem, .35], [.026, '#bcd2ff', .7], [.01, '#ffffff', 1]] as const) { g.lineWidth = lw; g.strokeStyle = c; g.globalAlpha = a * v; path(k * 9, x, top, 0, -.28, 9); path(k * 9 + 3, x * .6, top * .55, x * 1.7 + .3, -.1, 5); path(k * 9 + 5, 0, -.1, (rnd(k, 8) - .5) * 1.4, .6, 5) } })
      fog(0, 0, far, far, a * .3, '#9dbcff')
    })
    shatter(from, last, 1, 1.3, 12); burst(last, 60, 1.1, 1.1, [gem, '#cfe0ff'], 61)
    // Tiang cahaya emas dari langit; lambang turun perlahan di dalamnya.
    const pillar = at(t, 2.5, 3.1) * (1 - .72 * at(after, .2, 1.3)), fallp = at(t, 2.85, land)
    if (pillar > 0) lit(1, () => { for (const [wide, a, c] of [[.62, .3, metal], [.34, .38, metal], [.1, .42, '#fff3cf']] as const) { const ww = wide * (.9 + .1 * Math.sin(t * 9)), f = g.createLinearGradient(-ww, 0, ww, 0); f.addColorStop(0, `${c}00`); f.addColorStop(.5, c); f.addColorStop(1, `${c}00`); g.globalAlpha = pillar * a; g.fillStyle = f; g.fillRect(-ww, top, ww * 2, bottom - top) }
      for (let i = 0; i < 46; i++) { const life = (t * (.3 + .3 * rnd(i)) + rnd(i, 1)) % 1; dot((rnd(i, 2) - .5) * .9, mix(bottom, top, life), .01 + .016 * rnd(i, 3), pillar * Math.sin(life * Math.PI), metal) } })
    if (fallp > 0 && after < 0) shield(to, { y: mix(top - .6, 0, fallp < .8 ? out(fallp / .8) * .86 : .86 + .14 * into((fallp - .8) / .2)), hot: .5, color: metal, sx: Math.cos((1 - out(fallp)) * 6) || .03 }); else if (after >= 0) arrive()
  } else if (tier === 7) {
    // Tujuh lambang sebelumnya menyala satu per satu, berputar makin cepat, lalu menyatu.
    const spin = .35 * t + 7 * into(at(t, 1.6, gone)), close = into(at(t, 2.3, gone)), r = Math.min(.92, vx * .8, -top - .2) * (1 - close)
    if (t < gone) {
      lit(.6 * at(t, .2, 1.8), () => { g.strokeStyle = metal; g.lineWidth = .006; g.beginPath(); g.arc(0, 0, Math.max(.01, r), 0, TAU * at(t, .2, 1.9)); g.stroke() })
      past.forEach((img, i) => {
        const p = back(at(t, beats[i] - .1, beats[i] + .3)), flare = t > beats[i] ? Math.exp(-(t - beats[i]) * 4) : 0
        for (let k = 3; k >= 0; k--) { const a = i / past.length * TAU - TAU / 4 + spin - k * .1 * at(t, 1.8, 2.6); if (!k || t > 1.8) shield(img, { x: Math.cos(a) * r, y: Math.sin(a) * r, s: .34 * p * (1 - .5 * close), a: k ? .28 - k * .06 : 1, hot: k ? 1 : Math.max(flare, close * .9), color: metal }) }
      })
      shield(from, { ...shiver(.6, gone, 1.2), s: .72 * (1 - into(at(t, 3.1, gone))), hot: at(t, 1.8, 3.4), color: '#fff3cf' })
      lit(1, () => { const pull = at(t, 1.8, 2.6); for (let i = 0; i < 130 * pull; i++) { const life = (t * .8 + rnd(i)) % 1, q = (1 - into(life)) * (.7 + rnd(i, 1)), a = rnd(i, 2) * TAU + life * 4; dot(Math.cos(a) * q, Math.sin(a) * q, .012 + .02 * rnd(i, 3), pull * Math.min(1, life * 3) * .9, i % 4 ? metal : gem) } })
    }
    // Hening: tinggal satu bintang yang mengecil sebelum meledak.
    const star = at(t, 2.9, gone) * (1 - at(t, gone, land - .12) * .82) * (after < 0 ? 1 : 0)
    lit(star, () => { dot(0, 0, .5 * star, 1, metal); const f = 1.3 * star; g.fillStyle = '#fff'; g.globalAlpha = .9; for (const q of [0, 1]) { g.beginPath(); g.ellipse(0, 0, q ? .006 : f, q ? f * .7 : .006, 0, 0, TAU); g.fill() } })
    if (after >= 0) arrive(1 - at(after, .1, 1.1))
  }

  /* ---------- Saat mendarat ---------- */
  const rings = [1, 1, 2, 2, 3, 3, 4, 5][tier]
  for (let i = 0; i < rings; i++) ring(land + i * .13, .9 + tier * .12 + i * .22, .7 + tier * .05, i % 2 ? gem : metal, .03 + tier * .004)
  burst(land, 22 + tier * 18, .75 + tier * .1, .8 + tier * .12, [metal, gem, '#fff3cf'], 3)
  if (after > 0) {
    // Satu kilat yang cepat padam, tidak pernah putih penuh.
    const flash = Math.exp(-after * (9 - tier * .6)) * (.16 + tier * .075); fog(0, 0, far * 1.5, far * 1.5, flash, '#fff3dc')
    lit(Math.exp(-after * 2.6) * .8, () => { const wide = (.7 + tier * .2) * out(at(after, 0, .25)); g.drawImage(orb(metal), -wide, -.035, wide * 2, .07) })
  }
  // Kembang api untuk Raja dan Maharaja.
  if (tier >= 6) for (let i = 0; i < (tier === 7 ? 7 : 3); i++) burst(land + .7 + i * .33, 26, .42, 1, [[gem, metal], [metal, '#fff3cf'], ['#8fb8ff', '#fff3cf']][i % 3], 80 + i, (i % 2 ? 1 : -1) * vx * (.45 + .4 * rnd(i, 9)), mix(top, 0, .25 + .45 * rnd(i, 10)), .25)
  // Hujan emas yang terus turun, mulai Menteri.
  if (tier >= 5 && after > 0) for (let i = 0; i < (tier - 4) * 22; i++) {
    const life = after * (.16 + .14 * rnd(i)) - rnd(i, 1) * .5
    if (life <= 0) continue
    const y = mix(top, bottom, life % 1)
    g.save(); g.globalAlpha = .85 * (1 - (life % 1) ** 3); g.translate((rnd(i, 2) * 2 - 1) * vx + Math.sin(t + i) * .04, y); g.rotate(t * (1 + rnd(i, 3)) + i); g.scale(1, Math.cos(t * 3 + i)); g.fillStyle = i % 4 ? metal : gem; g.fillRect(-.011, -.018, .022, .036); g.restore()
  }
  // Kilau permata yang terus hidup sesudahnya.
  if (after > .5) lit(1, () => { for (let i = 0; i < tier + 1; i++) { const q = (after * .45 + rnd(i, 30)) % 1, a = Math.sin(clamp(q / .35) * Math.PI), id = i + Math.floor(after * .45 + rnd(i, 30)) * 9, x = (rnd(id, 31) - .5) * .62, y = (rnd(id, 32) - .5) * .7 + breathe, s = .07 * a; if (a <= 0) continue; dot(x, y, s * .7, a * .7, metal); g.globalAlpha = a; g.fillStyle = '#fff'; for (const k of [0, 1]) { g.beginPath(); g.ellipse(x, y, k ? .004 : s, k ? s : .004, 0, 0, TAU); g.fill() } } })
}
/** Melepas gambar sementara setelah selesai. */
export const forget = () => cached.clear()
