/** Menghaluskan jala saat dimuat (subdivisi Loop), supaya berkas model tetap kecil tetapi tampilannya HD. */
type Floats = Float32Array<ArrayBuffer>
export interface Mesh {
  /** Segitiga berisi nomor sudut (titik + uv). */
  index: ArrayLike<number>
  /** Nomor titik asli tiap sudut; sudut di jahitan tekstur berbagi titik. */
  weld: ArrayLike<number>
  uv: Floats; joints: Uint8Array<ArrayBuffer>; weights: Floats
  /** Nilai per titik asli yang ikut dihaluskan: posisi, ekspresi, bayangan. */
  fields: { data: Floats; size: number }[]
}

export function smooth(m: Mesh): Mesh & { index: Uint32Array<ArrayBuffer>; weld: Uint32Array<ArrayBuffer> } {
  const corners = m.weld.length, points = m.fields[0].data.length / m.fields[0].size
  // Tepi antar titik asli: [a, b, seberang 1, seberang 2, jumlah segitiga].
  const edges = new Map<number, number>(), E: number[][] = []
  const edge = (a: number, b: number, opp: number) => {
    const key = Math.min(a, b) * points + Math.max(a, b)
    let id = edges.get(key)
    if (id === undefined) { id = E.length; edges.set(key, id); E.push([a, b, opp, opp, 0]) }
    if (E[id][4]++ === 1) E[id][3] = opp
    return id
  }
  const cut = new Map<number, number>(), C: [number, number, number][] = [], index: number[] = []
  const middle = (i: number, j: number, opp: number) => {
    const e = edge(m.weld[i], m.weld[j], opp), key = Math.min(i, j) * corners + Math.max(i, j)
    let id = cut.get(key)
    if (id === undefined) { id = corners + C.length; cut.set(key, id); C.push([i, j, e]) }
    return id
  }
  for (let t = 0; t < m.index.length; t += 3) {
    const [a, b, c] = [m.index[t], m.index[t + 1], m.index[t + 2]]
    const ab = middle(a, b, m.weld[c]), bc = middle(b, c, m.weld[a]), ca = middle(c, a, m.weld[b])
    index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
  }
  const degree = new Uint8Array(points), rim = new Uint8Array(points)
  for (const [a, b, , , n] of E) { degree[a]++; degree[b]++; if (n !== 2) { rim[a]++; rim[b]++ } }

  const fields = m.fields.map(({ data, size }) => {
    const out = new Float32Array((points + E.length) * size), sum = new Float32Array(points * size)
    E.forEach(([a, b, c, d, n], i) => {
      const inner = n === 2
      for (let k = 0; k < size; k++) {
        const va = data[a * size + k], vb = data[b * size + k]
        out[(points + i) * size + k] = inner ? .375 * (va + vb) + .125 * (data[c * size + k] + data[d * size + k]) : .5 * (va + vb)
        if (!inner || !rim[a]) sum[a * size + k] += vb
        if (!inner || !rim[b]) sum[b * size + k] += va
      }
    })
    for (let p = 0; p < points; p++) {
      const n = degree[p], beta = n === 3 ? 3 / 16 : 3 / (8 * n)
      for (let k = 0; k < size; k++) {
        const i = p * size + k
        out[i] = !n || (rim[p] && rim[p] !== 2) ? data[i] : rim[p] ? .75 * data[i] + .125 * sum[i] : (1 - n * beta) * data[i] + beta * sum[i]
      }
    }
    return { data: out, size }
  })

  const total = corners + C.length, uv = new Float32Array(total * 2), weld = new Uint32Array(total), joints = new Uint8Array(total * 4), weights = new Float32Array(total * 4)
  uv.set(m.uv); weld.set(m.weld); joints.set(m.joints); weights.set(m.weights)
  C.forEach(([i, j, e], n) => {
    const at = corners + n, mix = new Map<number, number>()
    uv[at * 2] = (m.uv[i * 2] + m.uv[j * 2]) / 2; uv[at * 2 + 1] = (m.uv[i * 2 + 1] + m.uv[j * 2 + 1]) / 2; weld[at] = points + e
    for (const s of [i, j]) for (let k = 0; k < 4; k++) mix.set(m.joints[s * 4 + k], (mix.get(m.joints[s * 4 + k]) ?? 0) + m.weights[s * 4 + k])
    const top = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((a, b) => a + b[1], 0)
    top.forEach(([joint, w], k) => { joints[at * 4 + k] = joint; weights[at * 4 + k] = w / all })
  })
  return { index: new Uint32Array(index), weld, uv, joints, weights, fields }
}
