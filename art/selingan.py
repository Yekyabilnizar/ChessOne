"""Merender papan Ludo, papan Ular Tangga, dan baki dadu.

Pakai: python art/selingan.py huruf.ttf keluaran [ludo ular baki] [--coba], lalu node scripts/selingan.mjs keluaran
huruf.ttf adalah Plus Jakarta Sans tebal. Petak, tangga, ular, dan liukannya harus sama dengan
src/shared/selingan.ts dan serpent() di src/client/SelinganBoard.tsx, karena bidak berjalan di atas gambarnya.
"""
import random
import sys
from pieces import *

LADDERS = {2: 17, 7: 27, 12: 37, 33: 50, 38: 54, 44: 60}
SNAKES = {62: 35, 58: 42, 56: 24, 52: 29, 30: 14, 26: 8}
GOLD, PAL = '#f0bf62', ['#fbf6ea', '#d79f3a', '#131417', '#8c1b20']  # lak putih, emas, hitam, merah
rnd = random.Random(8)


def stage(n, samples):
    """Cahaya datang dari kiri atas; bidang datar memantulkan langit yang rata sehingga lak dan emasnya tidak silau."""
    s = reset(samples)
    s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
    t = s.world.node_tree; N, L = t.nodes, t.links
    co, dot, ramp = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeVectorMath'), N.new('ShaderNodeValToRGB')
    dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = (-.56, .56, .61)
    L.new(co.outputs['Generated'], dot.inputs[0]); L.new(dot.outputs['Value'], ramp.inputs['Fac']); L.new(ramp.outputs['Color'], N['Background'].inputs['Color'])
    e = ramp.color_ramp.elements; e[0].color, e[1].color = (.16, .15, .15, 1), (1, .97, .9, 1); e[0].position, e[1].position = .05, .97
    e.new(.61).color = (.30, .295, .28, 1)
    N['Background'].inputs['Strength'].default_value = 1
    light((-n * .8, n * .95, n * 1.5), (0, 0, 0), n * .45, n * n * 17.5, (1, .965, .92))
    camera((0, 0, 20), (0, 0, 0), ortho=n)
    return s


class Board:
    """Koordinat papan: x ke kanan, y ke bawah, diputar `spin` kali seperti turnBy di klien."""
    def __init__(self, n, spin=0): self.n, self.spin = n, spin

    def p(self, x, y):
        for _ in range(self.spin): x, y = self.n - y, x
        return x - self.n / 2, self.n / 2 - y

    def slab(self, pts, z0, z1, mat, bevel=.03, raw=False):
        """Bidang bersisi tegak dengan tepi atas yang dibulatkan. Teksturnya digeser acak supaya tiap petak berbeda."""
        pts = pts if raw else [self.p(*q) for q in pts]
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0: pts = pts[::-1]
        ox, oy = rnd.uniform(-60, 60), rnd.uniform(-60, 60)
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x + ox, y + oy, z0)) for x, y in pts])
        up = bmesh.ops.extrude_face_region(bm, geom=[f])
        top = [v for v in up['geom'] if isinstance(v, bmesh.types.BMVert)]; bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=top)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if all(v in top for v in e.verts)], offset=bevel, segments=3, affect='EDGES', clamp_overlap=True)
        me = bpy.data.meshes.new('s'); bm.to_mesh(me); me.materials.append(mat)
        o = bpy.data.objects.new('s', me); o.location = (-ox, -oy, 0); bpy.context.collection.objects.link(o)
        return o

    def tile(self, x, y, mat, z=.06, gap=.035, bevel=.03): return self.slab([(x + gap, y + gap), (x + 1 - gap, y + gap), (x + 1 - gap, y + 1 - gap), (x + gap, y + 1 - gap)], -.1, z, mat, bevel)

    def wire(self, pts, r, mat, z, closed=True, raw=False):
        c = bpy.data.curves.new('w', 'CURVE'); c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', r, 3
        sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = closed
        for q, v in zip(pts, sp.points): v.co = (*(q if raw else self.p(*q))[:2], q[2] if len(q) > 2 else z, 1)
        c.materials.append(mat); o = bpy.data.objects.new('w', c); bpy.context.collection.objects.link(o)
        return o


def carved(x0, y0, x1, y1, r):
    """Persegi bersudut cekung, bentuk bingkai ukir ChessOne."""
    out = []
    for cx, cy, a in ((x0, y0, 90), (x1, y0, 180), (x1, y1, 270), (x0, y1, 0)):
        out += [(cx + r * math.cos(math.radians(a - t)), cy + r * math.sin(math.radians(a - t))) for t in np.linspace(0, 90, 12)]
    return out

def round_(cx, cy, r, k=72): return [(cx + r * math.cos(2 * math.pi * i / k), cy + r * math.sin(2 * math.pi * i / k)) for i in range(k)]
def petal(cx, cy, a, b, turn, k=28): return [(cx + a * math.cos(t) * math.cos(turn) - b * math.sin(t) * math.sin(turn), cy + a * math.cos(t) * math.sin(turn) + b * math.sin(t) * math.cos(turn)) for t in np.linspace(0, 2 * math.pi, k, endpoint=False)]

CROWN = [(-.5, .30), (-.62, -.24), (-.31, -.02), (0, -.44), (.31, -.02), (.62, -.24), (.5, .30)]
ROOK = [(-.36, .42), (-.36, .30), (-.25, .20), (-.20, -.10), (-.30, -.20), (-.30, -.42), (-.17, -.42), (-.17, -.31), (-.065, -.31), (-.065, -.42), (.065, -.42), (.065, -.31), (.17, -.31), (.17, -.42), (.30, -.42), (.30, -.20), (.20, -.10), (.25, .20), (.36, .30), (.36, .42)]
def icon(B, shape, x, y, s, z, mat, h=.05):
    """Lambang selalu tegak walau papannya diputar."""
    cx, cy = B.p(x, y)
    B.slab([(cx + a * s, cy - b * s) for a, b in shape], z - .02, z + h, mat, .018 * min(1, s * 1.6), raw=True)
    if shape is CROWN: B.slab([(cx + a * s, cy - b * s) for a, b in ((-.5, .36), (.5, .36), (.5, .48), (-.5, .48))], z - .02, z + h, mat, .012, raw=True)


def satin(m):
    """Emas satin: sebagian logam, supaya bidang lebarnya tetap terang."""
    m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .5
    return m

def stuff():
    return dict(
        gold=material('emas', 'metal', GOLD, rough=.24), dull=material('kuningan', 'metal', '#a87a34', rough=.38),
        base=material('dasar', 'plain', '#15110c', rough=.5, coat=.2), groove=material('alur', 'metal', '#c79443', rough=.34),
        ivory=material('gading', 'marble', '#f4dfba', '#e7cb9a', rough=.4, coat=.15, scale=.3), sand=material('pasir', 'marble', '#e0bd88', '#d0a769', rough=.4, coat=.15, scale=.3),
        taupe=material('cokelat', 'marble', '#7e4d2c', '#96653b', rough=.4, coat=.15, scale=.3),
        ink=material('tinta', 'plain', '#2a1c10', rough=.5, coat=0),
        lak=[material('lak0', 'plain', PAL[0], rough=.3, coat=.3), satin(material('lak1', 'metal', PAL[1], rough=.38)), material('lak2', 'plain', PAL[2], rough=.28, coat=.3), material('lak3', 'plain', PAL[3], rough=.28, coat=.3)],
        walnut=material('kenari', 'wood', '#6b4226', '#3d2213', rough=.4, coat=.4, scale=.6))


TRACK = [(1, 6), (2, 6), (3, 6), (4, 6), (5, 6), (6, 5), (6, 4), (6, 3), (6, 2), (6, 1), (6, 0), (7, 0), (8, 0)]  # seperempat lintasan; sisanya diputar
def turn(c, r):
    x, y = c
    for _ in range(r): x, y = 14 - y, x
    return x, y

def ludo(out, size, samples, spin):
    stage(15, samples); M, B = stuff(), Board(15, spin); rnd.seed(8)
    B.slab([(-1, -1), (16, -1), (16, 16), (-1, 16)], -.3, -.1, M['base'], 0)
    for a, b, c, d in ((6, 0, 9, 15), (0, 6, 15, 9)): B.slab([(a, b), (c, b), (c, d), (a, d)], -.12, .0, M['groove'], 0)
    for s in range(4):
        lak = M['lak'][s]
        for i, c in enumerate(TRACK):
            x, y = turn(c, s); gate, safe = i == 0, i in (0, 8)
            B.tile(x, y, lak if gate else M['ivory' if (x + y) % 2 else 'sand'])
            if safe: icon(B, ROOK, x + .5, y + .5, .68, .06, M['gold'] if gate and s > 1 else M['ink'], .045)
        for k in range(1, 6): B.tile(*turn((k, 7), s), lak)
        # Markas: panel lak berbingkai emas, ukiran kawung, alas gading, dan empat ceruk.
        def w(pts):
            r = []
            for x, y in pts:
                for _ in range(s): x, y = 15 - y, x
                r.append((x, y))
            return r
        B.slab(w([(.06, .06), (5.94, .06), (5.94, 5.94), (.06, 5.94)]), -.12, .16, lak, .05)
        B.wire(w(carved(.24, .24, 5.76, 5.76, .3)), .03, M['gold'], .165)
        line = M['dull'] if s in (0, 1) else M['gold']
        for i in range(9):
            for cx, cy in ((.93 + i * .5175, .62), (.93 + i * .5175, 5.38), (.62, .93 + i * .5175), (5.38, .93 + i * .5175)):
                for t in range(4): B.wire(w(petal(cx + .115 * math.cos(math.pi / 4 + t * math.pi / 2), cy + .115 * math.sin(math.pi / 4 + t * math.pi / 2), .115, .05, math.pi / 4 + t * math.pi / 2)), .0085, M['ink'] if s == 1 else line, .162)
        B.slab(w(carved(1, 1, 5, 5, .36)), .1, .2, M['ivory'], .03)
        B.wire(w(carved(1, 1, 5, 5, .36)), .038, M['gold'], .185)
        for cx in (2, 4):
            for cy in (2, 4):
                B.slab(w(round_(cx, cy, .66)), .1, .215, lak, .02); B.wire(w(round_(cx, cy, .66)), .045, M['gold'], .215)
                B.slab(w(round_(cx, cy, .44)), .1, .235, M['sand'], .03); B.wire(w(round_(cx, cy, .44)), .02, M['gold'], .235)
        B.slab(w([(6.03, 6.06), (7.47, 7.5), (6.03, 8.94)]), -.1, .1, lak, .04)
    B.wire([(6, 6), (9, 6), (9, 9), (6, 9)], .05, M['gold'], .06)
    for a, b in (((6, 6), (9, 9)), ((9, 6), (6, 9))): B.wire([a, b], .045, M['gold'], .06, False)
    B.slab([(7.5, 6.78), (8.22, 7.5), (7.5, 8.22), (6.78, 7.5)], 0, .2, M['lak'][2], .05); B.wire([(7.5, 6.78), (8.22, 7.5), (7.5, 8.22), (6.78, 7.5)], .04, M['gold'], .18)
    icon(B, CROWN, 7.5, 7.5, .56, .2, M['gold'], .08)
    render(f'{out}/ludo-{spin}.png', size, size)


def square(n):
    r, k = divmod(n - 1, 8)
    return (k if r % 2 == 0 else 7 - k) + .5, 7 - r + .5

def serpent(head, tail):
    a, b = np.array(square(head)), np.array(square(tail)); d = b - a; L = math.hypot(*d); nx, ny = -d[1] / L, d[0] / L
    waves, flip, t = max(1, math.floor(L / 1.7 + .5)), 1 if head % 4 else -1, np.linspace(0, 1, 193)
    w = np.sin(t * math.pi * 2 * waves) * .2 * flip * np.minimum(1, (1 - t) * 4)
    return np.stack([a[0] + d[0] * t + nx * w, a[1] + d[1] * t + ny * w], -1)

def scales(a, b, c):
    """Sisik belah ketupat bertepi emas; u sepanjang badan, v mengelilinginya."""
    h = 256; v, u = np.mgrid[0:h, 0:h] / h
    k = np.minimum(np.abs((u + v * 2) % 1 - .5), np.abs((u - v * 2) % 1 - .5)) * 2
    rgb = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    edge = np.clip(1 - np.abs(k - .0) / .16, 0, 1)[..., None] ** .7
    big = (np.abs((u * 1) % 1 - .5) * 2 + np.abs(((v * 2) % 1) - .5) * 2 < .62)[..., None]
    px = np.where(big, rgb(b), rgb(a)) * (1 - edge) + rgb(c) * edge
    im = bpy.data.images.new('sisik', h, h); im.pixels.foreach_set(np.concatenate([px, np.ones((h, h, 1))], -1).astype(np.float32).ravel()); im.pack()
    return im

def skin(name, a, b, c):
    m = material(name, 'plain', a, rough=.24, coat=.9); n, l = m.node_tree.nodes, m.node_tree.links
    t = n.new('ShaderNodeTexImage'); t.image = scales(a, b, c); l.new(t.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m

def snake(B, head, tail, body, eye, gold, red):
    P = np.array([B.p(*q) for q in serpent(head, tail)]); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.stack([-T[:, 1], T[:, 0]], -1)
    t = np.linspace(0, 1, len(P)); R = .175 - .145 * t ** 1.7; R *= .72 + .28 * np.clip(t / .09, 0, 1); z = .07 + R * .8
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); seg = 32; v, uv = [], []
    for i in range(len(P)):
        for j in range(seg + 1):
            a = 2 * math.pi * j / seg; v.append((*(P[i] + N[i] * R[i] * math.cos(a)), z[i] + R[i] * .85 * math.sin(a))); uv.append((run[i] / .2, j / seg * 2))
    f = [(i * (seg + 1) + j, i * (seg + 1) + j + 1, (i + 1) * (seg + 1) + j + 1, (i + 1) * (seg + 1) + j) for i in range(len(P) - 1) for j in range(seg)]
    me = bpy.data.meshes.new('ular'); me.from_pydata(v, [], f); lay = me.uv_layers.new(); lay.data.foreach_set('uv', [c for p in me.polygons for k in p.vertices for c in uv[k]]); me.materials.append(body)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); bpy.context.collection.objects.link(bpy.data.objects.new('ular', me))
    d = P[0] - P[6]; d /= np.linalg.norm(d); g = math.atan2(d[1], d[0]); at = Matrix.Translation((*P[0], .22)) @ Matrix.Rotation(g, 4, 'Z')
    def ball_(loc, size, mat):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1); o = bpy.context.object; o.matrix_world = at @ Matrix.Translation(loc) @ Matrix.Diagonal((*size, 1)); o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
    hm = eye['head']
    ball_((.0, 0, 0), (.24, .2, .13), hm); ball_((.16, 0, -.01), (.17, .135, .1), hm)
    for s in (-1, 1):
        ball_((.1, s * .125, .085), (.05, .042, .04), gold); ball_((.112, s * .128, .112), (.024, .022, .02), eye['pupil']); ball_((.29, s * .045, .06), (.012, .01, .01), eye['pupil'])
    local = lambda x, y: tuple((at @ Matrix.Translation((x, y, 0))).translation.to_2d())
    B.wire([local(.3, 0), local(.42, 0), local(.47, .045)], .012, red, .17, False, True); B.wire([local(.42, 0), local(.47, -.045)], .012, red, .17, False, True)
    crown = [local(*q) for q in ((-.17, -.1), (.0, -.13), (-.03, -.055), (.07, 0), (-.03, .055), (.0, .13), (-.17, .1))]
    B.slab(crown, .3, .385, gold, .012, raw=True)


def ladder(B, a, b, wood, gold):
    p, q = np.array(square(a)), np.array(square(b)); d = q - p; L = math.hypot(*d); u = d / L; n = np.array([-u[1], u[0]]); w = .19; k = round(L / .3)
    for s in (-1, 1):
        e0, e1 = p + n * w * s - u * .24, p + n * w * s + u * (L + .24)
        B.slab([tuple(e0 - n * .047), tuple(e1 - n * .047), tuple(e1 + n * .047), tuple(e0 + n * .047)], .12, .25, wood, .03)
        for e in (e0, e1): B.slab(round_(*e, .068, 24), .1, .275, gold, .03)
    for i in range(k):
        c = p + u * (L / (k - 1)) * i; B.wire([tuple(c - n * (w + .02)), tuple(c + n * (w + .02))], .032, gold, .2, False)

def side(a, b):
    d = np.subtract(square(b), square(a)); return np.array((-d[1], d[0])) / math.hypot(*d)

def text(B, s, x, y, size, font, mat, z):
    c = bpy.data.curves.new('t', 'FONT'); c.body, c.font, c.size, c.extrude = s, font, size, .004; c.align_x, c.align_y = 'LEFT', 'TOP'; c.materials.append(mat)
    o = bpy.data.objects.new('t', c); o.location = (*B.p(x, y), z); bpy.context.collection.objects.link(o)

def ular(out, size, samples, font):
    stage(8, samples); M, B = stuff(), Board(8); rnd.seed(8); font = bpy.data.fonts.load(font)
    B.slab([(-1, -1), (9, -1), (9, 9), (-1, 9)], -.3, 0, M['groove'], 0)
    rails = [np.array(square(a)) + k * n_ + t * (np.array(square(b)) - square(a)) for a, b in LADDERS.items() for n_ in [side(a, b)] for k in (-.19, .19) for t in np.linspace(-.08, 1.08, 60)]
    cover = rails + [q for a, b in SNAKES.items() for q in serpent(a, b)[::4]]
    for n in range(1, 65):
        cx, cy = square(n); x, y = cx - .5, cy - .5; dark = int(x + y) % 2 == 1
        B.tile(x, y, M['lak'][1] if n == 64 else M['taupe' if dark else 'ivory'], .05, .014, .016)
        if n < 64:  # angka pindah ke pojok kanan bila pojok kirinya tertutup tangga atau ular
            free = [min(math.hypot(*(q - np.array((x + k, y + .18)))) for q in cover) for k in (.2, .8)]
            text(B, str(n), x + (.07 if free[0] > .3 or free[0] >= free[1] else .93 - .135 * len(str(n))), y + .08, .215, font, M['cream'] if dark and 'cream' in M else M['ink'] if not dark else M.setdefault('cream', material('krem', 'plain', '#f6e6c4', rough=.5, coat=0)), .052)
    B.wire(carved(.07, .07, .93, .93, .12), .018, M['ink'], .05); icon(B, CROWN, .5, .48, .5, .05, M['ink'], .06)
    wood = material('tangga', 'wood', '#7a3b20', '#4a1f10', rough=.3, coat=.7, scale=.8)
    for a, b in LADDERS.items(): ladder(B, a, b, wood, M['gold'])
    dark, red = skin('onyx', '#17181c', '#3a3326', '#c9953f'), skin('merah', '#861d22', '#5a0f14', '#d9a750')
    pupil, tongue = material('pupil', 'plain', '#060606', rough=.1), material('lidah', 'plain', '#c8383c', rough=.4)
    heads = [material('kepala0', 'plain', '#1e1f24', rough=.2, coat=1), material('kepala1', 'plain', '#8f2227', rough=.2, coat=1)]
    for i, (a, b) in enumerate(SNAKES.items()): snake(B, a, b, red if i % 2 else dark, dict(pupil=pupil, head=heads[i % 2]), M['gold'], tongue)
    render(f'{out}/ular.png', size, size)


def baki(out, size, samples):
    """Baki bundar tempat dadu dilempar, dilihat agak dari depan."""
    s = reset(samples); s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'; M, B = stuff(), Board(0)
    line = [(0, .0), (1.5, .0), (1.56, .03), (1.6, .34), (1.66, .42), (1.76, .44), (1.86, .40), (1.92, .2), (1.86, -.1), (1.7, -.16), (0, -.16)]
    seg = 200; v, f = [], []
    for r, z in line: v += [(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z) for i in range(seg)]
    for k in range(len(line) - 1): f += [(k * seg + i, (k + 1) * seg + i, (k + 1) * seg + (i + 1) % seg, k * seg + (i + 1) % seg) for i in range(seg)]
    o = mesh('baki', v, f); o.data.materials.append(material('eboni', 'wood', '#2b1a10', '#120a06', rough=.25, coat=.9, scale=.6))
    B.slab(round_(0, 0, 1.52, 160), -.02, .02, material('beludru', 'plain', '#3c0c10', rough=1, coat=0), 0, raw=True)
    for r, z, t in ((1.52, .03, .022), (1.76, .445, .028), (1.90, .22, .022)): B.wire(round_(0, 0, r, 200), t, M['gold'], z, raw=True)
    for i in range(-5, 6):
        for j in range(-5, 6):
            cx, cy = i * .36, j * .36
            for t in range(4):
                a = math.pi / 4 + t * math.pi / 2
                if math.hypot(cx + .22 * math.cos(a), cy + .22 * math.sin(a)) < 1.44: B.wire(petal(cx + .125 * math.cos(a), cy + .125 * math.sin(a), .12, .05, a), .0065, M['dull'], .022, raw=True)
    world((.8, .8, .82), .3); light((-3, 2, 6), (0, 0, 0), 2, 420, (1, .95, .86)); light((3, -4, 3), (0, 0, 0), 2, 90)
    e = math.radians(48); camera((0, -12 * math.cos(e), 12 * math.sin(e)), (0, 0, .1), ortho=4.1)
    render(f'{out}/baki.png', size, round(size * .82), True)


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x != '--coba']; quick = '--coba' in sys.argv; font, out, *names = a
    names = names or ['ludo', 'ular', 'baki']; S = (750, 12) if quick else (1440, 40)
    if 'ludo' in names:
        for spin in ([3] if quick else range(4)): ludo(out, *S, spin)
    if 'ular' in names: ular(out, *S, font)
    if 'baki' in names: baki(out, S[0] // 2, S[1])
