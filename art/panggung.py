"""Menulis bidak 3D ringan untuk panggung lobi, dibaca oleh src/client/jaka/pieces.ts.

Pakai: python panggung.py model.blend bidak.bin, lalu python alas.py bidak.bin
Satuan sama dengan art/pieces.py (jari-jari alas 1), tetapi y ke atas. Normal diambil dari model halusnya.
"""
import json, struct, sys
from pieces import *
from mathutils.bvhtree import BVHTree

BUDGET = {'p': 2600, 'n': 7000, 'b': 3600, 'r': 7000, 'q': 4600, 'k': 4600}
models, out = sys.argv[1:]
reset()
blob, parts = b'', []
def store(a, dtype):
    global blob
    blob += b'\0' * (-len(blob) % 4)
    at = len(blob); a = np.asarray(a, dtype); blob += a.tobytes()
    return [at, a.size]
for k, me in load_models(models).items():
    o = put(me, None)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    full = o.data
    fv = np.array([v.co for v in full.vertices]); ft = np.array([p.vertices for p in full.polygons])
    corner = np.array([c.vector for c in full.corner_normals]).reshape(-1, 3, 3)
    tree = BVHTree.FromPolygons(fv.tolist(), ft.tolist())
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = BUDGET[k] / len(ft); bpy.ops.object.modifier_apply(modifier='d')
    v = np.array([x.co for x in o.data.vertices]); t = np.array([p.vertices for p in o.data.polygons])
    # Tiap sudut segitiga mengambil normal dari sisi yang sama pada model halus, jadi tepi tajam tetap tajam.
    ids, pos, nor, index = {}, [], [], []
    for tri in t:
        c = v[tri].mean(0)
        for i in tri:
            q = v[i] * .92 + c * .08
            _, _, f, _ = tree.find_nearest(q.tolist())
            a, b, d = fv[ft[f]]; w = np.clip(np.linalg.lstsq(np.stack([a, b, d], 1), q, rcond=None)[0], 0, 1)
            n = w @ corner[f]; n /= max(np.linalg.norm(n), 1e-9)
            key = (int(i), *np.round(n * 5).astype(int))
            if key not in ids: ids[key] = len(pos); pos.append(v[i]); nor.append(n)
            index.append(ids[key])
    turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    P, N = turn(np.array(pos)), turn(np.array(nor))
    lo, size = P.min(0), float(np.ptp(P, 0).max())
    parts.append({'name': k, 'lo': lo.tolist(), 'size': size, 'pos': store(np.round((P - lo) / size * 65535), 'u2'), 'nor': store(np.round(N * 127), 'i1'), 'index': store(index, 'u2')})
    print(k, len(P), len(index) // 3)
head = json.dumps(parts, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(out, 'wb').write(struct.pack('<I', len(head)) + head + blob)
print(len(head) + len(blob))
