"""Membangun model 3D maskot, Jaka atau Rara (tubuh, setelan, rambut, kerangka, ekspresi) dari data manusia CC0 MakeHuman.

Data: paket npm `ara3d-data` (CC0 1.0). Perlu numpy, pillow, dan mathutils (ikut bpy).
Pakai: python jaka.py folder-ara3d-data/assets keluaran.bin rambut-wajah.png [jaka|rara]
Keluaran dibaca oleh src/client/jaka/model.ts. Satuan meter, y ke atas, Jaka menghadap +z.
"""
import gzip, json, struct, sys
import numpy as np
import bpy  # noqa: F401  mathutils baru tersedia setelah bpy dimuat
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter

DATA, OUT = sys.argv[1], sys.argv[2]
WHO = sys.argv[4] if len(sys.argv) > 4 else 'jaka'; RARA = WHO == 'rara'
TYPES = {'Uint32Array': 'u4', 'Float32Array': 'f4', 'Uint8Array': 'u1', 'Uint16Array': 'u2', 'Int16Array': 'i2'}

def load(name):
    b = open(f'{DATA}/{name}.pack', 'rb').read()
    b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n])
    return h['meta'], {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], 8 + n + a['offset']) for a in h['arrays']}

base_meta, base = load('base')
tmeta, tarr = load('targets')
BASE = base['positions'].reshape(-1, 3).astype(float)

def delta(name):
    start, count, step = tmeta['targets'][name]
    s = slice(start, start + count)
    d = np.zeros_like(BASE)
    xyz = [np.cumsum(tarr[k + 'lo'][s].astype(int) | tarr[k + 'hi'][s].astype(int) << 8).astype(np.uint16).astype(np.int16) for k in 'xyz']
    d[np.cumsum(tarr['idx'][s].astype(int))] = np.stack(xyz, 1) * step
    return d

# ---------- Bentuk tubuh dan wajah ----------
SHAPE = {
    'macrodetails/asian-male-young': .62, 'macrodetails/caucasian-male-young': .2, 'macrodetails/asian-male-old': .18,
    'macrodetails/universal-male-young-averagemuscle-averageweight': .42, 'macrodetails/universal-male-young-averagemuscle-minweight': .42, 'macrodetails/universal-male-old-averagemuscle-averageweight': .16,
    'torso/torso-scale-horiz-decr': .25,
    **{f'armslegs/{s}-upperarm-fat-decr': .8 for s in 'lr'}, **{f'armslegs/{s}-upperarm-muscle-decr': .6 for s in 'lr'},
    'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': .7,
    # Wajah: penuh, pipi lembut dengan dagu membulat, hidung lebar berujung bulat, bibir penuh, kelopak mata agak turun.
    'head/head-round': .15, 'head/head-oval': .3, 'head/head-fat-incr': .12,
    'chin/chin-width-incr': .12, 'chin/chin-height-incr': .1, 'chin/chin-prominent-incr': .2, 'chin/chin-jaw-drop-decr': .1,
    'forehead/forehead-scale-vert-decr': .5, 'forehead/forehead-nubian-decr': .3,
    'nose/nose-scale-horiz-incr': .25, 'nose/nose-point-width-incr': .6, 'nose/nose-width3-incr': .3, 'nose/nose-width2-incr': .15, 'nose/nose-volume-incr': .1, 'nose/nose-flaring-incr': .15,
    'mouth/mouth-scale-horiz-incr': .45, 'mouth/mouth-lowerlip-volume-incr': .3, 'mouth/mouth-upperlip-volume-incr': .3, 'mouth/mouth-angles-up': .3, 'mouth/mouth-scale-vert-decr': .15,
    'eyebrows/eyebrows-trans-down': .25,
    **{f'eyes/{s}-eye-{k}': v for s in 'lr' for k, v in {'scale-incr': .32, 'height2-decr': .15, 'bag-decr': .3, 'corner1-up': .1, 'eyefold-convex': .25}.items()},
    **{f'cheek/{s}-cheek-volume-incr': .28 for s in 'lr'}, **{f'cheek/{s}-cheek-bones-incr': .2 for s in 'lr'},
    **{f'ears/{s}-ear-wing-incr': .3 for s in 'lr'},
}
if RARA:
    # Rara: wajah oval lembut, mata agak besar, hidung kecil, dan tubuh ramping dengan pundak santai.
    SHAPE = {
        'macrodetails/asian-female-young': .72, 'macrodetails/caucasian-female-young': .28,
        'macrodetails/universal-female-young-averagemuscle-averageweight': .5, 'macrodetails/universal-female-young-averagemuscle-minweight': .5,
        'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions': .3, 'hip/hip-scale-horiz-decr': .45, 'hip/hip-scale-depth-decr': .2,
        'macrodetails/height/female-young-averagemuscle-averageweight-maxheight': .18,
        'torso/torso-scale-horiz-decr': .75, **{f'armslegs/{s}-upperarm-fat-decr': .8 for s in 'lr'}, **{f'armslegs/{s}-upperarm-muscle-decr': .8 for s in 'lr'},
        'neck/neck-scale-vert-incr': .1, 'neck/neck-scale-horiz-decr': .15,
        'head/head-oval': .35, 'head/head-scale-horiz-decr': .15, 'head/head-fat-decr': .3, 'chin/chin-width-decr': .5, 'chin/chin-bones-decr': .3, 'chin/chin-jaw-drop-decr': .25, 'chin/chin-prominent-incr': .1,
        'forehead/forehead-nubian-decr': .1,
        'nose/nose-scale-horiz-decr': .4, 'nose/nose-scale-vert-decr': .15, 'nose/nose-point-width-decr': .2, 'nose/nose-width2-decr': .2, 'nose/nose-flaring-decr': .25, 'nose/nose-scale-depth-decr': .15, 'nose/nose-point-up': .15,
        'mouth/mouth-lowerlip-volume-incr': .4, 'mouth/mouth-upperlip-volume-incr': .4, 'mouth/mouth-cupidsbow-incr': .25, 'mouth/mouth-angles-up': .3, 'mouth/mouth-scale-horiz-incr': .1,
        'eyebrows/eyebrows-trans-up': .2, 'eyebrows/eyebrows-angle-up': .8,
        **{f'eyes/{s}-eye-{k}': v for s in 'lr' for k, v in {'scale-incr': .6, 'height2-incr': .2, 'bag-decr': .5, 'corner2-up': .12}.items()},
        **{f'cheek/{s}-cheek-bones-incr': .25 for s in 'lr'},
        **{f'ears/{s}-ear-scale-decr': .3 for s in 'lr'},
    }
V = BASE.copy()
for k, w in SHAPE.items(): V += w * delta(k)

# ---------- Ekspresi ----------
X = 'expression/units/asian/'
MORPHS = {
    'blinkL': {'eye-left-closure': 1}, 'blinkR': {'eye-right-closure': 1},
    'wide': {'eye-left-opened-up': 1, 'eye-right-opened-up': 1}, 'squint': {'eye-left-slit': 1, 'eye-right-slit': 1},
    'browDown': {'eyebrows-left-down': 1, 'eyebrows-right-down': 1}, 'browUp': {'eyebrows-left-up': 1, 'eyebrows-right-up': 1},
    'browSad': {'eyebrows-left-inner-up': 1, 'eyebrows-right-inner-up': 1}, 'browL': {'eyebrows-left-extern-up': 1},
    'smile': {'mouth-corner-puller': .5, 'mouth-retraction': .35}, 'grin': {'mouth-retraction': .3, 'mouth-upward-retraction': .45, 'mouth-part-later': .15}, 'open': {'mouth-open': 1},
    'frown': {'mouth-depression': 1}, 'press': {'mouth-compression': 1}, 'pucker': {'mouth-protusion': 1}, 'sneer': {'mouth-elevation': 1},
}
DELTAS = [sum(w * delta(X + k) for k, w in m.items()) for m in MORPHS.values()]

# ---------- Kerangka: tulang wajah dan jari kaki digabung ke induknya ----------
parents = {b['name']: b['parent'] for b in base_meta['bones']}
heads = {b['name']: b['head'] for b in base_meta['bones']}
tails = {b['name']: b['tail'] for b in base_meta['bones']}
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw']
for s in 'RL':
    KEEP += [f'{b}.{s}' for b in ('clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')]
    KEEP += [f'finger{f}-{j}.{s}' for f in range(1, 6) for j in range(1, 4)]
for s in 'RL': KEEP += [f'{b}.{s}' for b in ('upperleg01', 'lowerleg01', 'foot')]
def kept(b):
    while b not in KEEP: b = parents[b]
    return b
def joint(name): return V[base_meta['joints'][name]].mean(0)
names = [b['name'] for b in base_meta['bones']]
to = np.array([KEEP.index(kept(n)) for n in names])
W = np.zeros((len(V), len(KEEP)))
row = np.repeat(np.arange(len(V)), np.diff(base['wOff']))
np.add.at(W, (row, to[base['wBone']]), base['wVal'])

# ---------- Jala ----------
def fit(meta, a, deltas):
    refs, w, off = a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3).astype(float), a['offsets'].reshape(-1, 3)
    scale = np.array([abs(V[i, k] - V[j, k]) / d for k, (i, j, d) in enumerate(meta['scale'])]) if meta.get('scale') else np.ones(3)
    pos = (V[refs] * w[..., None]).sum(1) + off * scale
    # Bobot negatif muncul bila titik berada di luar segitiga acuannya.
    skin = np.clip((W[refs] * w[..., None]).sum(1), 0, None)
    return pos, skin, [(d[refs] * w[..., None]).sum(1) for d in deltas]

def tris(sizes, verts, uvs):
    out, o = [], 0
    for n in sizes.tolist() if hasattr(sizes, "tolist") else sizes:
        for k in range(1, n - 1): out += [(verts[o], uvs[o]), (verts[o + k], uvs[o + k]), (verts[o + k + 1], uvs[o + k + 1])]
        o += n
    return out

blob, parts, shade = b'', [], []
def put(arr, dtype):
    global blob
    blob += b'\0' * (-len(blob) % 4)
    at = len(blob); arr = np.asarray(arr, dtype); blob += arr.tobytes()
    return [at, arr.size]

def emit(name, corners, uv, pos, skin, morphs, cut=None):
    """Menyatukan titik (posisi, uv), membuang yang tak terpakai, lalu menulis bentuk ringkas."""
    if cut is not None: corners = [c for i in range(0, len(corners), 3) for c in corners[i:i + 3] if cut([corners[i + k][0] for k in range(3)])]
    ids, index = {}, []
    for c in corners: index.append(ids.setdefault((int(c[0]), int(c[1])), len(ids)))
    v = np.array([k[0] for k in ids]); t = np.array([k[1] for k in ids])
    # Normal dihitung per titik asli supaya jahitan UV tidak terlihat.
    order, weld = np.unique(v, return_inverse=True)
    top = np.argsort(-skin[v], 1)[:, :4]; sw = np.take_along_axis(skin[v], top, 1); sw /= sw.sum(1, keepdims=True)
    q = np.round(sw * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    P = pos[v] / 10
    lo, size = P.min(0), float(np.ptp(P, 0).max())
    part = {'name': name, 'count': len(v), 'lo': lo.tolist(), 'size': size, 'pos': put(np.round((P - lo) / size * 65535), 'u2'), 'uv': put(np.round(np.clip(uv[t], 0, 1) * 65535), 'u2'),
            'joints': put(top, 'u1'), 'weights': put(q, 'u1'), 'weld': put(weld, 'u2'), 'index': put(index, 'u2'), 'morphs': {}}
    if name in ('skin', 'suit', 'shoes', 'eyes', 'teeth'): shade.append((part, v, pos, np.array([c[0] for c in corners])))
    for key, d in zip(MORPHS, morphs):
        d = d[v] / 10; hit = np.nonzero(np.abs(d).max(1) > 5e-5)[0]
        if len(hit): part['morphs'][key] = [put(hit, 'u2'), put(np.round(d[hit] * 1e5), 'i2')]
    parts.append(part)
    print(name, len(v), len(index) // 3, list(part['morphs']))

def proxy(file, name, cut=None):
    m, a = load(f'proxies/{file}')
    pos, skin, mo = fit(m, a, DELTAS)
    emit(name, tris(a['faceSizes'], a['faceVerts'], a['faceUVs']), a['uvs'].reshape(-1, 2), pos, skin, mo, (lambda vs: cut(pos[vs])) if cut else None)
    return m, a, pos

FLOOR = joint('spine05____head')[1] - 1.2
above = lambda p: p[:, 1].min() > FLOOR
SUIT = 'outfit_toigo_female_double-breasted_suit' if RARA else 'outfit_toigo_suit_with_dinner_jacket'
sm, sa = load(f'proxies/{SUIT}')
hidden = set(sa['deleteVerts'].tolist())
n = len(base['faceVerts']) // 4
emit('skin', tris([4] * n, base['faceVerts'], base['faceUVs']), base['uvs'].reshape(-1, 2), V, W, DELTAS, lambda vs: not all(v in hidden for v in vs) and above(V[vs]))
# Setelan ditulis utuh. Segitiga di atas meja ditaruh lebih dulu, supaya tampilan setengah badan cukup menggambar bagian itu.
pos, skin, mo = fit(sm, sa, DELTAS)
# Bobot kerangka setelan diratakan antar titik bertetangga, supaya kain di ketiak tidak terlipat tajam saat lengan turun.
o, pair = 0, []
for n in sa['faceSizes'].tolist():
    f = sa['faceVerts'][o:o + n]; pair += [(f[k], f[(k + 1) % n]) for k in range(n)]; o += n
pair = np.array(pair); pair = np.concatenate([pair, pair[:, ::-1]]).astype(int)
near = np.bincount(pair[:, 0], minlength=len(pos))[:, None]
for _ in range(9):
    mean = np.zeros_like(skin); np.add.at(mean, pair[:, 0], skin[pair[:, 1]])
    skin = .4 * skin + .6 * mean / np.maximum(near, 1)
corners = tris(sa['faceSizes'], sa['faceVerts'], sa['faceUVs'])
tri = [corners[i:i + 3] for i in range(0, len(corners), 3)]
if RARA:
    # Bagian blus yang tertutup jas dibuang, supaya tidak menembus kerah saat badan bergerak.
    pic = np.asarray(Image.open(f'{DATA}/textures/{SUIT}.jpg').convert('L'), float); suv = sa['uvs'].reshape(-1, 2)
    white = np.array([pic[int((1 - y) * 1023), int(x * 1023)] > 150 for x, y in (suv[[c[1] for c in t]].mean(0) for t in tri)])
    ids = np.array([[c[0] for c in t] for t in tri])
    jacket = BVHTree.FromPolygons((pos / 10).tolist(), ids[~white].tolist())
    def covered(q):
        r = jacket.ray_cast(Vector(q), Vector((0, 0, 1)), .05)
        return r[0] is not None and r[3] > -1
    cover = [w and pos[t, 1].max() / 10 < .56 and pos[t, 2].min() > .3 and all(covered(q) for q in [*(pos[t] / 10), pos[t].mean(0) / 10]) for t, w in zip(ids, white)]
    # Pinggul jas dirampingkan supaya siluetnya lurus. Lengan (jauh dari sumbu badan) tidak ikut.
    hem = pos[ids[~white]].reshape(-1, 3); y, x = pos[:, 1] / 10, np.abs(pos[:, 0]) / 10
    legs = np.array([not any(k in b for k in ('arm', 'wrist', 'finger', 'metacarpal', 'hand')) for b in KEEP]); body = skin[:, legs].sum(1)
    ease = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    slim = ease(-.42, -.14, y) * (1 - ease(.06, .2, y)) * body
    pos[:, 0] *= 1 - .15 * slim; pos[:, 2] = pos[:, 2] - (pos[:, 2] - .25) * .06 * slim
    waist = ease(.08, .18, y) * (1 - ease(.2, .36, y)) * body; pos[:, 0] *= 1 + .1 * waist
    # Kancing adalah potongan kecil yang terpisah; dimajukan sedikit supaya tidak tenggelam di kain.
    root = np.arange(len(pos))
    for _ in range(60):
        low = np.minimum(root[pair[:, 0]], root[pair[:, 1]]); new = root.copy(); np.minimum.at(new, pair[:, 0], low)
        if (new == root).all(): break
        root = new
    for g in np.unique(root):
        at = root == g; q = pos[at] / 10
        if np.ptp(q, 0).max() < .035 and q[:, 2].min() > .05 and np.abs(q[:, 0]).max() < .1 and q[:, 1].max() < .4: pos[at, 2] += .045; print('kancing', q.mean(0).round(3))
    print('blus dibuang', sum(cover), 'dari', int(white.sum()))
    tri = [t for t, c in zip(tri, cover) if not c]
upper = [above(pos[[c[0] for c in t]]) for t in tri]
emit('suit', [c for keep in (True, False) for t, u in zip(tri, upper) if u == keep for c in t], sa['uvs'].reshape(-1, 2), pos, skin, mo)
parts[-1]['upper'] = int(sum(upper)) * 3
SHOES, BROWS, LASHES = ('shoes_shoes03', 'eyebrows_eyebrow004', 'eyelashes_eyelashes02') if RARA else ('shoes_shoes04', 'eyebrows_eyebrow008', 'eyelashes_eyelashes01')
proxy(SHOES, 'shoes')
proxy(BROWS, 'brows'); proxy(LASHES, 'lashes'); proxy('teeth_teeth_base', 'teeth')
em, ea, ep = proxy('eyes_high-poly', 'eyes')
# Mata: setengah pertama titik kiri/kanan dipisah menurut sumbu x; pusatnya dipakai untuk melirik.
eye = {s: (ep[(ep[:, 0] > 0) == (s == 'L')].max(0) + ep[(ep[:, 0] > 0) == (s == 'L')].min(0)) / 20 for s in 'LR'}

# ---------- Bayangan halus (ambient occlusion) per titik ----------
solid = [(pos / 10, t.reshape(-1, 3)) for part, v, pos, t in shade if part['name'] in ('skin', 'suit', 'shoes')]
at = np.cumsum([0] + [len(p) for p, _ in solid])
tree = BVHTree.FromPolygons(np.concatenate([p for p, _ in solid]).tolist(), np.concatenate([t + o for (_, t), o in zip(solid, at)]).tolist())
def normal_of(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
rng = np.random.default_rng(7)
k = np.arange(56) + .5
ray = np.stack([np.cos(np.pi * (1 + 5 ** .5) * k) * np.sqrt(k / 56), np.sin(np.pi * (1 + 5 ** .5) * k) * np.sqrt(k / 56), np.sqrt(1 - k / 56)], 1)
for part, v, pos, t in shade:
    P = pos / 10; N = normal_of(P, t.reshape(-1, 3)); ao = np.ones(len(P))
    for i in np.unique(v):
        n = N[i]; a = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(n, a)
        o = Vector(P[i] + n * .0012); hit = 0.
        for d in ray @ np.stack([a, b, n]):
            r = tree.ray_cast(o, Vector(d), .1)
            if r[0] is not None: hit += 1 - r[3] / .1
        ao[i] = 1 - hit / 56
    part['ao'] = put(np.round(ao[v] * 255), 'u1')

# ---------- Rambut: helai pemandu yang disisir ke samping ----------
tex = lambda f: Image.open(f'{DATA}/textures/{f}.jpg').convert('RGB')
A, B = (np.asarray(tex(f).filter(ImageFilter.GaussianBlur(5)), float) for f in (('skin_young_asian_female', 'skin_young_asian_female_bare') if RARA else ('skin_young_asian_male', 'skin_young_asian_male_bare')))
mask = np.clip(np.abs(A - B).max(2) / 34, 0, 1)
skin_part, sv, spos, scorn = shade[0]
P = V / 10
quads = base['faceVerts'].reshape(-1, 4); quv = base['faceUVs'].reshape(-1, 4); UV = base['uvs'].reshape(-1, 2)
T = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); TU = np.concatenate([quv[:, [0, 1, 2]], quv[:, [0, 2, 3]]])
N = normal_of(P, T)
hd = W[T, KEEP.index('head')].min(1) > .5
T, TU = T[hd], TU[hd]
scalp = BVHTree.FromPolygons(P.tolist(), T.tolist())
area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
top_y = P[T].reshape(-1, 3)[:, 1].max(); ear_y = eye['L'][1]
GUIDES, STEPS = (2600, 14) if RARA else (3600, 8)
unit = lambda x: x / max(np.linalg.norm(x), 1e-9)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
def comb(p, n):
    """Arah sisiran: lurus dan rapi, atas menyapu ke samping belakang, samping dan belakang ke bawah."""
    up = step(.35, .8, n[1])
    side = np.array([.62 * step(.07, .015, p[0]), 0, -.8])
    low = np.array([0, -1, -.55 - 1.1 * step(.05, .11, p[2])])
    d = up * side + (1 - up) * low
    return unit(d - n * d.dot(n))
guides, roots = [], []
# ---------- Rambut Rara: belah samping, jatuh membingkai wajah sampai di atas bahu ----------
if RARA:
    H = P[T].reshape(-1, 3)
    ear = H[np.abs(H[:, 0]) > np.abs(H[:, 0]).max() - .006]; ear_c = np.array([np.abs(ear[:, 0]).mean(), ear[:, 1].mean(), ear[:, 2].mean()])
    lobe = {s: H[(H[:, 0] * k > ear_c[0] - .016) & (np.abs(H[:, 2] - ear_c[2]) < .022) & (H[:, 1] > ear_c[1] - .05)] for s, k in (('L', 1), ('R', -1))}
    near_skin = (P[quads].max(1)[:, 1] > .5) & (np.abs(P[quads][:, :, 0]).max(1) < .14)
    skull = BVHTree.FromPolygons(P.tolist(), np.concatenate([quads[near_skin][:, [0, 1, 2]], quads[near_skin][:, [0, 2, 3]]]).tolist())
    PART, DOWN = .026, np.array([0, -1., 0])
    def flow(p, n, ds=.004):
        side = 1 if p[0] > PART + rng.normal(0, .0015) else -1
        thick = .004 + .013 * rng.random() ** .8          # letak helai di dalam ketebalan rambut
        front = step(.03, .1, p[2]); end = .592 + .014 * rng.random() - .012 * front
        q, path, d = p.copy(), [p - n * .001], unit(n + np.array([side * .6, .2, 0]))
        for i in range(140):
            if q[1] < end: break
            loc, nn, _, _ = skull.find_nearest(Vector(q)); loc, nn = np.array(loc), np.array(nn)
            high = step(ear_y - .005, top_y - .012, q[1]); grow = step(0, 5, i)
            if q[1] > ear_y + .008:
                # Di kepala: menyusuri permukaan, dari belahan ke samping lalu turun. Rambut depan menyapu dahi dulu.
                want = DOWN + np.array([side * 1.6 * high, 0, -.55 * high * (1 - front) - .12])
                if front > .2 and abs(q[0]) < .066 and q[2] > .045: want = want + np.array([side * 2.4 * front, -.1 * front, -.05])
                want = want - nn * want.dot(nn)
                d = unit(.55 * d + .45 * unit(want)); q = q + d * ds
                loc, nn, _, _ = skull.find_nearest(Vector(q)); loc, nn = np.array(loc), np.array(nn)
                q = loc + nn * (thick * (.55 + .3 * high) + .003) * max(.15, grow)
            else:
                # Di bawah telinga: jatuh lurus, ujungnya melengkung ke dalam.
                tip = step(end + .055, end, q[1]); want = DOWN + np.array([-q[0] * 7, 0, -(q[2] - .03) * 6]) * tip
                d = unit(.6 * d + .4 * unit(want)); q = q + d * ds
                loc, nn, _, _ = skull.find_nearest(Vector(q)); loc, nn = np.array(loc), np.array(nn); out = (q - loc).dot(nn)
                if out < thick * .5 + .003: q = q + nn * (thick * .5 + .003 - out) * .5
            path.append(q.copy())
        path = np.array(path); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        return [np.array([np.interp(x, s, path[:, k]) for k in range(3)]) for x in np.linspace(0, s[-1], STEPS)]
pick = rng.choice(len(T), 40000, p=area / area.sum())
for t in pick:
    if len(guides) == GUIDES: break
    r = rng.random(2); r = 1 - r if r.sum() > 1 else r
    w = np.array([1 - r.sum(), *r]); uv = w @ UV[TU[t]]
    m = mask[min(2047, int((1 - uv[1]) * 2048)), min(2047, int(uv[0] * 2048))]
    p, n = w @ P[T[t]], unit(w @ N[T[t]])
    # Garis rambut dahi diturunkan sedikit dari yang ada di tekstur, telinga dibiarkan bersih.
    line = ear_y + (.06 if RARA else .057) - 4 * max(0, abs(p[0]) - .022) ** 1.5
    if p[2] > .03: m = max(m, step(line - .004, line + .006, p[1]))
    if m < .3 + .5 * rng.random(): continue
    if p[1] < ear_y - .055 or (abs(p[0]) > .066 and p[1] < ear_y + .016 and p[2] > -.014): continue
    high = step(ear_y + .035, top_y - .022, p[1]); front = step(.09, .15, p[2]) * high
    length = (.013 + .036 * high) * (.94 + .12 * rng.random())
    lift = .003 + .011 * high + .006 * front
    if RARA: guides.append(flow(p, n)); roots.append(uv); continue
    q, pts = p.copy(), [p - n * .001]
    for s in range(1, STEPS):
        u = s / (STEPS - 1)
        d = comb(q, n)
        if front > .1: d = unit(d + np.array([.1, 1.1, -.5]) * front * (1 - u))
        q = q + d * length / (STEPS - 1)
        loc, nn, _, _ = scalp.find_nearest(Vector(q))
        n = unit(.5 * n + .5 * np.array(nn)); q = np.array(loc) + n * lift * (1 - (1 - min(1, u / .5)) ** 2) * (1 - .25 * u)
        pts.append(q)
    guides.append(pts); roots.append(uv)
print('garis rambut', ear_y, top_y, max(g[0][2] for g in guides))
G = np.array(guides); lo, size = G.reshape(-1, 3).min(0), float(np.ptp(G.reshape(-1, 3), 0).max())
hair = {'count': len(G), 'steps': STEPS, 'lo': lo.tolist(), 'size': size, 'pos': put(np.round((G - lo) / size * 65535), 'u2'), 'center': [0, float(ear_y) + .02, float((lo + G.reshape(-1, 3).max(0))[2] / 2)]}
if RARA: hair['long'] = True
print('rambut', len(G))

# ---------- Kumis: goresan halus pada tekstur kulit ----------
# Titik acuan diambil dari tulang bibir, jadi ikut berubah bila bentuk wajah diubah.
lip_top, lip_low = (joint(heads[b]) / 10 for b in ('oris05', 'oris01'))
mid = float(lip_top[1] + lip_low[1]) / 2
def beard(p):
    """Kerapatan rambut wajah: kumis tipis yang menebal ke ujung."""
    x, y = abs(p[0]), p[1] - mid
    if p[2] < .075: return 0
    top = .0185 - 6 * x * x - .1 * x
    kumis = np.exp(-((y - top) / .0031) ** 2) * (.1 + .3 * step(.006, .022, x)) * (1 - step(.031, .036, x))
    return kumis
SIZE = 4096
ink = Image.new('L', (SIZE, SIZE)); pen = ImageDraw.Draw(ink)
FT = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); FU = np.concatenate([quv[:, [0, 1, 2]], quv[:, [0, 2, 3]]])
low = P[FT]; front = (low[:, :, 2].min(1) > .07) & (low[:, :, 1].min(1) > mid - .08) & (low[:, :, 1].max(1) < mid + .05)
FT, FU = FT[front], FU[front]
size = np.linalg.norm(np.cross(P[FT[:, 1]] - P[FT[:, 0]], P[FT[:, 2]] - P[FT[:, 0]]), axis=1)
face = BVHTree.FromPolygons(P.tolist(), FT.tolist())
share = size / size.sum()
def uv_at(q):
    loc, _, t, _ = face.find_nearest(Vector(q))
    a, b, c = P[FT[t]]; m = np.linalg.lstsq(np.stack([a, b, c], 1), np.array(loc), rcond=None)[0]
    u = m @ UV[FU[t]]
    return np.array(loc), (u[0] * SIZE, (1 - u[1]) * SIZE)
for t in [] if RARA else rng.choice(len(FT), 140000, p=share):
    r = rng.random(2); r = 1 - r if r.sum() > 1 else r
    q = np.array([1 - r.sum(), *r]) @ P[FT[t]]; k = beard(q)
    if rng.random() > k * .62: continue
    d = unit(np.array([q[0] * 28 + rng.normal(0, .35), -1 + rng.normal(0, .2), .2]))
    pts = [uv_at(q)]
    for _ in range(3): pts.append(uv_at(pts[-1][0] + d * (.0006 + .0006 * rng.random())))
    line = [xy for _, xy in pts]
    if max(np.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(line, line[1:])) < 40: pen.line(line, fill=int(110 + 110 * rng.random()), width=int(rng.integers(1, 4)))
# Kulit di bawah akar rambut ikut digelapkan supaya garis rambutnya lembut (saluran hijau).
under = Image.new('L', (2048, 2048)); pen = ImageDraw.Draw(under)
for u in roots:
    x, y = u[0] * 2048, (1 - u[1]) * 2048; pen.ellipse((x - 11, y - 11, x + 11, y + 11), fill=255)
Image.merge('RGB', (ink.resize((2048, 2048), Image.LANCZOS), under.filter(ImageFilter.GaussianBlur(5)), Image.new('L', (2048, 2048)))).save(sys.argv[3])

bones = [{'name': b, 'parent': KEEP.index(kept(parents[b])) if parents[b] else -1, 'at': (joint(heads[b]) / 10).round(5).tolist(), 'to': (joint(tails[b]) / 10).round(5).tolist()} for b in KEEP]
extra = {}
if RARA:
    # Lencana di dada kiri dan anting di cuping, dicari dengan menembakkan garis ke kain dan telinga.
    cloth = BVHTree.FromPolygons((shade[1][1 + 1] / 10).tolist(), shade[1][3].reshape(-1, 3).tolist())
    y = float(joint('spine01____head')[1] / 10) if 'spine01____head' in base_meta['joints'] else .42
    for px, py in ((.075, y + .01),):
        loc, nn, _, _ = cloth.ray_cast(Vector((px, py, .5)), Vector((0, 0, -1))); nn = np.array(nn); nn *= np.sign(nn[2])
        extra['pin'] = [*(np.array(loc) + nn * .002).tolist(), *nn.tolist()]
    extra['studs'] = [(lambda a: (a[a[:, 1].argmin()] + [k * .001, .004, .003]).tolist())(lobe[s]) for s, k in (('L', 1), ('R', -1))]
    print(extra)
head = json.dumps({**extra, 'bones': bones, 'eyes': {k: v.tolist() for k, v in eye.items()}, 'parts': parts, 'hair': hair}, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
open(OUT, 'wb').write(struct.pack('<I', len(head)) + head + blob)
print(len(head), len(blob), {b['name']: b['at'] for b in bones if b['name'] in ('head', 'wrist.L', 'upperarm01.L', 'spine05')}, eye)
