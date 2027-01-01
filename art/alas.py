"""Merapikan kuda di bidak.bin setelah panggung.py: alasnya diganti cakram bubut yang bersih, karena penyederhanaan
segitiga meninggalkan lubang kecil di cincinnya, dan dada kuda ditahan supaya tidak menembus cincin itu.

Pakai: python alas.py bidak.bin   (cukup numpy, tidak perlu Blender)
"""
import json, struct, sys
import numpy as np

SEG, TOP = 64, 0.79
z = np.linspace(0, TOP, 4001)
bead = lambda z0, h, R, b: np.where(np.abs(z - z0) < h, R - b + b * np.sqrt(np.clip(1 - ((z - z0) / h) ** 2, 0, 1)), 0)
taper = np.where((z >= .40) & (z <= .66), .70 + .16 * np.clip((.66 - z) / .26, 0, 1) ** 1.6, 0)
# Sama dengan BASE dan cincin kuda di pieces.py.
r = np.maximum.reduce([bead(.15, .15, 1, .09), bead(.40, .13, .90, .12), taper, bead(.66, .05, .71, .05), bead(.74, .05, .69, .05)])

def simplify(p, a, b, tol):
    d = p[b] - p[a]; q = p[a + 1:b] - p[a]
    if not len(q): return [a]
    e = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / np.hypot(*d); i = a + 1 + e.argmax()
    return simplify(p, a, i, tol) + simplify(p, i, b, tol) if e.max() > tol else [a]

r[0] = r[1]; r[-1] = r[-2]
line = np.concatenate([[[0, 0]], np.stack([r, z], 1), [[0, TOP]]])
line = line[[0] + [1 + i for i in simplify(line[1:-1], 0, len(z) - 1, .0025)] + [len(z), len(z) + 1]]
t = np.diff(line, axis=0); n = np.stack([t[:, 1], -t[:, 0]], 1) / np.hypot(*t.T)[:, None]
pos, nor, index = [], [], []
a = np.arange(SEG + 1) * 2 * np.pi / SEG
for i in range(len(t)):
    at = len(pos) * (SEG + 1)
    for j, k in ((i, i - 1), (i + 1, i + 1)):
        m = n[i] + n[k] if 0 <= k < len(n) and n[i] @ n[k] > .6 else n[i]
        m = m / np.hypot(*m)
        pos.append(np.stack([line[j, 0] * np.cos(a), np.full(SEG + 1, line[j, 1]), line[j, 0] * np.sin(a)], 1))
        nor.append(np.stack([m[0] * np.cos(a), np.full(SEG + 1, m[1]), m[0] * np.sin(a)], 1))
    q = at + np.arange(SEG)
    if line[i, 0] > 0: index.append(np.stack([q, q + SEG + 1, q + 1], 1))
    if line[i + 1, 0] > 0: index.append(np.stack([q + 1, q + SEG + 1, q + SEG + 2], 1))
pos, nor, index = map(np.concatenate, (pos, nor, index))

data = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', data[:4])[0]; parts = json.loads(data[4:4 + size]); body = data[4 + size:]
take = lambda s, t: np.frombuffer(body, t, s[1], s[0]).reshape(-1, 3)
blob = b''
def store(a, t):
    global blob
    blob += b'\0' * (-len(blob) % 4); at = len(blob); a = np.asarray(a).astype(t); blob += a.tobytes()
    return [at, a.size]
for p in parts:
    P, N, I = take(p['pos'], '<u2'), take(p['nor'], 'i1'), take(p['index'], '<u2')
    if p['name'] == 'n':
        v = P / 65535 * p['size'] + np.array(p['lo'])
        # Badan kuda adalah bagian tersambung yang memuat titik tertinggi.
        _, w = np.unique(P, axis=0, return_inverse=True); w = w.ravel(); body_ = np.zeros(w.max() + 1, bool); body_[w[v[:, 1].argmax()]] = True
        while True:
            f = body_[w[I]].any(1); m = body_.copy(); m[w[I[f]].ravel()] = True
            if (m == body_).all(): break
            body_ = m
        I = I[f]; used = np.unique(I); to = np.zeros(len(P), int); to[used] = np.arange(len(used))
        v, N, I = v[used].copy(), N[used], to[I]
        # Permukaan harus menghadap keluar, karena panggung hanya menggambar sisi itu.
        if (v[I[:, 0]] * np.cross(v[I[:, 1]], v[I[:, 2]])).sum() < 0: I = I[:, ::-1]; N = -np.maximum(N, -127)
        far = np.hypot(v[:, 0], v[:, 2]); m = (v[:, 1] < .77) & (v[:, 0] < .3) & (far > .6)
        v[m] *= np.stack([.6 / far[m], np.ones(m.sum()), .6 / far[m]], 1)
        I = np.concatenate([I, index + len(v)]); v = np.concatenate([v, pos]); N = np.concatenate([N, np.round(nor * 127)])
        lo = v.min(0); p['lo'] = lo.tolist(); p['size'] = float(np.ptp(v, 0).max()); P = np.round((v - lo) / p['size'] * 65535)
        print('kuda', len(v), 'titik', len(I), 'segitiga')
    p['pos'], p['nor'], p['index'] = store(P, '<u2'), store(N, 'i1'), store(I, '<u2')
head = json.dumps(parts, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(sys.argv[1], 'wb').write(struct.pack('<I', len(head)) + head + blob)
