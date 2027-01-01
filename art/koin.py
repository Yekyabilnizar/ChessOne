"""Merender Coin One (emas, raja) dan Token One (perak, kuda) beserta tumpukannya untuk Shop.

Pakai: python koin.py model.blend keluaran [nama ...], lalu node scripts/koin.mjs keluaran
"""
import random
import sys
from pieces import *

KINDS = {
    'koin':  dict(metal='#f5cb78', field='#d9a044', enamel=False, piece='k', size=.352, drop=-.74),
    'token': dict(metal='#dfe3e8', field='#14171c', enamel=True, piece='n', size=.44, drop=-.60),
}
# Susunan tumpukan: (x, y, jumlah keping)
PILES = {
    1: [(0, 0, 3)], 2: [(-.62, .1, 5), (1.0, -.1, 2)], 3: [(-1.05, .1, 4), (.98, .25, 7), (0, 1.5, 9)],
    4: [(-1.1, 0, 7), (1.0, .1, 10), (-.1, 1.7, 14), (2.2, 1.5, 5)], 5: [(-1.15, 0, 10), (.95, 0, 13), (-.2, 1.75, 19), (1.9, 1.75, 15), (-2.3, 1.7, 7)],
    6: [(-1.15, 0, 12), (.95, 0, 16), (-.2, 1.75, 25), (1.95, 1.75, 21), (-2.35, 1.75, 17), (3.0, 0, 8), (-3.1, 0, 5)],
}


def disc(name):
    """Keping dengan bibir yang menonjol dan tepi bergerigi."""
    line = [(0, .055), (.80, .055), (.83, .075), (.845, .115), (.865, .13), (.955, .13), (.985, .115), (1, .09), (1, -.09), (.985, -.115), (.955, -.13), (0, -.13)]
    seg = 720
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    v, f = [], []
    for r, z in line:
        R = r * (1 + (.006 * np.cos(a * 90) if r > .99 else 0))
        v += np.stack([R * np.cos(a), R * np.sin(a), np.full(seg, z)], -1).tolist()
    for k in range(len(line) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            f.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    for p in me.polygons: p.use_smooth = p.index // seg not in (7,)
    return me


def parts(kind, models):
    """Mesh satu keping: badan, lantai berenamel, manik, dan relief bidak."""
    K = KINDS[kind]
    gold = material('logam', 'metal', K['metal'], rough=.2)
    floor = material('lantai', 'plain', K['field'], rough=.22, coat=1) if K['enamel'] else material('lantai', 'metal', K['field'], rough=.36)
    out = []
    body = disc('badan'); body.materials.append(gold); out.append((body, Matrix()))
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, radius=.80, segments=128)
    me = bpy.data.meshes.new('lantai'); bm.to_mesh(me); me.materials.append(floor); out.append((me, Matrix.Translation((0, 0, .058))))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=.02)
    me = bpy.data.meshes.new('manik'); bm.to_mesh(me); me.materials.append(gold)
    for i in range(56): out.append((me, Matrix.Rotation(i / 56 * 2 * math.pi, 4, 'Z') @ Matrix.Translation((.745, 0, .062))))
    rel = models[K['piece']].copy(); rel.materials.clear(); rel.materials.append(gold)
    s = K['size'] * (.92 if kind == 'koin' else 1)
    # Bidak direbahkan di atas keping, lalu ditipiskan menjadi relief.
    flat = Matrix.Translation((.03 if kind == 'token' else 0, K['drop'] * .92, .06)) @ Matrix.Diagonal((s * (1.3 if kind == 'koin' else 1), s, s * .22, 1)) @ Matrix.Rotation(math.radians(-90), 4, 'X')
    out.append((rel, flat))
    return out


def coin(kit, at, tilt=None):
    for me, m in kit:
        o = bpy.data.objects.new('k', me); o.matrix_world = Matrix.Translation(at) @ (tilt or Matrix()) @ m
        bpy.context.collection.objects.link(o)


def studio():
    s = reset(48)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    world((.55, .5, .44), .35)
    return s


def single(kind, models, out):
    studio(); kit = parts(kind, load_models(models))
    coin(kit, (0, 0, 0), Matrix.Rotation(math.radians(-16), 4, 'Y') @ Matrix.Rotation(math.radians(10), 4, 'X'))
    world((.62, .58, .52), .55); light((-3.2, 2.6, 5.2), (0, 0, 0), 3.4, 420); light((3.4, -1.5, 3.2), (0, 0, 0), 1.2, 80, (1, .9, .75)); light((0, -4, 2.5), (0, 0, 0), 3, 90); light((1.5, 4.5, 1), (0, 0, 0), 2, 90)
    camera((0, 0, 12), (0, 0, 0), ortho=2.12)
    render(f'{out}/{kind}.png', 512, 512, True)


def pile(kind, n, models, out):
    studio(); kit = parts(kind, load_models(models)); rnd = random.Random(n * 7 + len(kind))
    face = lambda: Matrix.Rotation(rnd.uniform(-.5, .5), 4, 'Z')
    stacks, top = PILES[n], 0
    for x, y, k in stacks:
        for i in range(k): coin(kit, (x + rnd.uniform(-.045, .045), y + rnd.uniform(-.045, .045), .13 + i * .262), face())
        top = max(top, k * .262)
    # Satu keping bersandar di depan supaya reliefnya terlihat.
    x, y, k = min(stacks, key=lambda s: s[1] * 10 + abs(s[0]))
    if k > 2: coin(kit, (x + .55, y - 1.28, .84), Matrix.Rotation(math.radians(-14), 4, 'Z') @ Matrix.Rotation(math.radians(66), 4, 'X'))
    wide = max(abs(s[0]) for s in stacks) + 1.2
    light((-6, -5, 8), (0, 0, 1), 4, 900); light((6, -4, 3), (0, 0, 1), 2.5, 260, (1, .88, .7)); light((3, 7, 6), (0, 0, 1.5), 3, 900); light((-5, 5, 4), (0, 0, 1.5), 2.5, 420)
    mid, e = top / 2 - .05, math.radians(27)
    camera((0, -24 * math.cos(e), mid + 24 * math.sin(e)), (0, 0, mid), ortho=max(wide * 2.02, top * .95 + 3.2))
    render(f'{out}/{kind}-{n}.png', 560, 560, True)


if __name__ == '__main__':
    models, out, *names = sys.argv[1:]
    for kind in KINDS:
        if not names or kind in names: single(kind, models, out)
        for n in PILES:
            if kind == 'token' and n > 4: continue
            if not names or f'{kind}-{n}' in names: pile(kind, n, models, out)
