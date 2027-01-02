"""Merender lima bundel Legendaris Magic Roulette dan set Tiket Musim: bidak berhias emas dan batu, papan bertatah, dan gambar pamerannya.

Pakai: python pusaka.py model.blend keluaran [bagian:nama ...]   (bagian: bidak, papan, pamer; tanpa pilihan berarti semuanya)
Hasilnya diubah menjadi WebP oleh scripts/art.mjs (bidak dan papan) dan scripts/latar.mjs (pamer).
"""
import sys
from pieces import *
from skins import fit, PL, MA, ME, GR

GOLD = '#e9b755'
# motif: hiasan yang ditatah di badan bidak dan di papan; permata: batu di puncak menteri dan gajah
# papan: bahan petak terang dan gelap, lalu (warna tatahan, kekuatan) untuk keduanya
SETS = {
    'obsidian': dict(motif=None, gem='#0d0e10', w=dict(kind=ME, a='#e9c27a', rough=.16), b=dict(kind=MA, a='#0d0e10', b='#c8953f', rough=.1, coat=1), trim=dict(w='#15130f', b=GOLD),
                     board=[(MA, '#d3bf98', '#b99c64'), (MA, '#121317', '#7d6234')], inlay=[('#8a6a34', 0), (GOLD, 0)]),
    'kawung':   dict(motif='kawung', gem='#f4e6c4', w=dict(kind=PL, a='#f5ecd9', rough=.16, coat=1), b=dict(kind=PL, a='#0b0b0c', rough=.1, coat=1), trim=dict(w=GOLD, b=GOLD),
                     board=[(MA, '#ebe0c8', '#dccba8'), (PL, '#131211', None)], inlay=[('#c2a267', .5), ('#b9893a', .55)]),
    'garuda':   dict(motif='bulu', besar=1.35, gem='#b3101c', w=dict(kind=MA, a='#f3e9dc', b='#dcc7ac', rough=.14, coat=1), b=dict(kind=PL, a='#330a0d', rough=.12, coat=1), trim=dict(w=GOLD, b=GOLD),
                     board=[(MA, '#e6d6b8', '#d4bb8c'), (PL, '#300d0f', None)], inlay=[('#bd9a5e', .5), ('#b9853a', .72)]),
    'naga':     dict(motif='sisik', gem='#0c7a55', w=dict(kind=MA, a='#e6ece0', b='#c3d1bd', rough=.12, coat=1), b=dict(kind=PL, a='#04231d', rough=.1, coat=1), trim=dict(w=GOLD, b=GOLD),
                     board=[(MA, '#d9dfcf', '#bccab6'), (PL, '#08281f', None)], inlay=[('#a3ab84', .55), ('#b08a40', .66)]),
    'pamor':    dict(motif='pamor', besar=2.7, gem='#dfe6ee', w=dict(kind=ME, a='#e4e7ea', rough=.2), b=dict(kind=ME, a='#23262b', rough=.3), trim=dict(w=GOLD, b=GOLD), line=dict(w='#8b939c', b='#b9c2cb'),
                     board=[(ME, '#c9ced3', None), (ME, '#23272d', None)], inlay=[('#9aa2ab', .5), ('#77818c', .55)]),
    # Tiket Musim 1, Parang: gading dan cokelat sogan, warna batik keraton.
    'kencana':  dict(motif='parang', besar=1.5, gem='#8f1d14', w=dict(kind=MA, a='#f6ead2', b='#e3cda3', rough=.14, coat=1), b=dict(kind=PL, a='#1f0f07', rough=.1, coat=1), trim=dict(w=GOLD, b=GOLD),
                     board=[(MA, '#e9d9b8', '#d9c193'), (PL, '#24120a', None)], inlay=[('#b98f4e', .55), ('#b9853a', .7)]),
}
# Bagian yang disepuh, menurut tinggi pada model asli: cincin kaki, kerah, dan puncak. Batu ada di GEM.
TRIM = {'p': [(1.43, 1.66)], 'n': [(.68, .80)], 'b': [(1.81, 2.06)], 'r': [(1.77, 1.93), (2.50, 2.64)], 'q': [(2.12, 2.38), (3.02, 3.26)], 'k': [(2.32, 2.58), (3.31, 3.41), (3.585, 4.3)]}
GEM = {'b': 3.11, 'q': 3.31}
COLLAR = {'p': 1.40, 'n': .70, 'b': 1.79, 'r': 1.76, 'q': 2.10, 'k': 2.30}


def motif(name, n=768, lipat=3.2):
    """Ubin motif yang menyambung ke segala arah, 0 sampai 1 (1 = emas)."""
    v, u = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij')
    soft = lambda d, w=.012: np.clip(.5 - d / w, 0, 1)
    line = lambda d, w: soft(np.abs(d) - w)
    if name == 'kawung':  # empat biji lonjong bertemu di tengah, dengan titik di dalamnya
        out = np.zeros((n, n))
        for cx, cy in ((0, 0), (1, 0), (0, 1), (1, 1), (.5, .5)):
            for a in (45, 135, 225, 315):
                c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
                x, y = u - cx - c * .245, v - cy - s * .245
                p, q = (x * c + y * s) / .195, (-x * s + y * c) / (.098 * (1 + .12 * (x * c + y * s) / .195))
                d = (np.hypot(p, q) - 1) * .11
                out = np.maximum(out, np.maximum(line(d, .016), soft((np.hypot(p * 2.0, q * 2.6) - 1) * .06)))
            out = np.maximum(out, soft(np.hypot(u - cx, v - cy) - .026))
        return out
    if name in ('sisik', 'bulu'):  # baris bertumpuk; bulu meruncing ke bawah dan bertulang tengah
        rows = 4 if name == 'sisik' else 2
        out, done = np.zeros((n, n)), np.zeros((n, n), bool)
        for r in range(-2, rows + 4) if name == 'sisik' else range(rows + 3, -3, -1):
            for k in range(-1, 4):
                x, y = (u - (k + (r % 2) * .5) / 2) * 2, (v - r / rows) * 2
                if name == 'sisik': d = np.hypot(x, y) - .5
                else: d = np.where(y > 0, np.abs(x) - .5, (np.abs(x) - .5 * np.sqrt(np.clip(1 - np.clip(-y / .95, 0, 1) ** 1.7, 0, 1))) * .8)
                new = (d < 0) & (y < (.5 if name == 'sisik' else 1.3)) & (y > -.95) & ~done
                if name == 'sisik': g = np.maximum(line(d + .035, .032), line(d + .17, .014))
                else:
                    barb = soft(np.abs(((y + np.abs(x) * -.9) * 5.5) % 1 - .5) / 5.5 - .022) * (d < -.085) * (np.abs(x) > .05)
                    g = np.maximum(np.maximum(line(d + .03, .03), line(x, .024)), barb * .7)
                out[new] = g[new]; done |= new
        return out
    if name == 'parang':  # lereng miring: bilah berbentuk S yang berjajar, diselingi pita mlinjon
        s, t = u - v, u + v; x = (2 * s) % 1; y = 4 * t; lebar = .74
        q = np.clip(x / lebar, 0, 1); bend = y + .62 * q + .2 * np.sin(2 * np.pi * q); ph = bend % 1 - .5
        d = np.abs(ph) * .17; inside = soft(np.abs(x - lebar / 2) * .35 - (lebar / 2 - .05) * .35)
        out = np.maximum(line(d - .052, .010), soft(d - .020 * np.sin(np.pi * q) ** .7)) * inside
        edge_ = np.minimum(np.abs(x - .0), np.minimum(np.abs(x - 1), np.abs(x - lebar))) * .354
        mx, my = (x - (1 + lebar) / 2) * .354, ((y * 1) % 1 - .5) * .177
        return np.maximum(np.maximum(out, soft(edge_ - .007)), soft(np.abs(mx) * 1.5 + np.abs(my) - .042))
    # pamor: lipatan baja, garis tinggi dari medan yang menyambung
    rng = np.random.default_rng(4); f = np.zeros((n, n))
    for i in range(1, 5):
        for j in range(-4, 5): f += rng.normal() / (i * i + j * j) ** .8 * np.cos(2 * np.pi * (i * u + j * v) + rng.uniform(0, 7))
    w = np.abs(((f * lipat + .8 * np.sin(2 * np.pi * v)) % 1) - .5) * 2
    return np.clip((.42 - w) / .16, 0, 1)


def image(name, a, color=False):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=not color)
    px = np.ones((h, w, 4), np.float32); px[..., :3] = a if a.ndim == 3 else a[..., None]
    im.pixels.foreach_set(px.ravel()); im.pack()
    return im


def rgb(h): return tuple((((int(h[i:i + 2], 16) / 255) + .055) / 1.055) ** 2.4 for i in (1, 3, 5)) + (1,)


def inlay(m, img, color, metal=1, rough=.2, bump=.25, attr=None):
    """Menatah logam ke bahan `m` menurut gambar `img` pada UV."""
    n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']
    t = n.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Cubic'
    fac = t.outputs['Color']
    if attr:
        a = n.new('ShaderNodeAttribute'); a.attribute_name = attr
        x = n.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; l.new(fac, x.inputs[0]); l.new(a.outputs['Fac'], x.inputs[1]); fac = x.outputs[0]
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(fac, mix.inputs[0]); A, B = [i for i in mix.inputs if i.type == 'RGBA']
    base = p.inputs['Base Color']
    if base.links: l.new(base.links[0].from_socket, A)
    else: A.default_value = base.default_value
    B.default_value = rgb(color); l.new([o for o in mix.outputs if o.type == 'RGBA'][0], base)
    for key, to in (('Metallic', metal), ('Roughness', rough), ('Coat Weight', 0)):
        r = n.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = p.inputs[key].default_value, to
        l.new(fac, r.inputs['Value']); l.new(r.outputs[0], p.inputs[key])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = bump, .03
    l.new(fac, b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m


def looks(name, color):
    """Bahan satu set: badan bertatah, sepuhan, dan batu."""
    S = SETS[name]; body = material('badan', **S[color])
    if S['motif']: inlay(body, image('motif', motif(S['motif'], lipat=1.5)), S.get('line', {}).get(color, '#d9a445' if color == 'b' else '#c8923a'), attr='kuat', rough=.22)
    trim = material('sepuh', ME, S['trim'][color], rough=.17) if S['trim'][color] == GOLD else material('sepuh-gelap', PL, S['trim'][color], rough=.12, coat=1)
    gem = material('batu', PL, S['gem'], rough=.04, coat=1)
    return [body, trim, gem]


def dress(me, k, mats, besar=1.0):
    """Memberi bahan pada bagian-bagian bidak, motif pada badannya, dan butiran emas di cincin kaki. `besar`: ukuran motif."""
    o = put(me, mats[0]); m = o.data
    for x in mats[1:]: m.materials.append(x)
    co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3); z = co[:, 2].copy()
    ce = np.empty(len(m.polygons) * 3, np.float32); m.polygons.foreach_get('center', ce); ce = ce.reshape(-1, 3); cz = ce[:, 2]
    idx = np.zeros(len(cz), np.int32)
    for a, b in [(.585, .72)] + TRIM[k]: idx[(cz > a) & (cz < b)] = 1
    idx[cz < .05] = 1
    ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
    if k == 'n':
        back = spline(OUTLINE[17:25] + [(.68, .62)], 30)[:240]
        near = np.min(np.hypot(ce[:, None, 0] - back[None, ::6, 0], ce[:, None, 2] - back[None, ::6, 1]), 1)
        horse = ce[:, 2] > .82
        idx[horse & (near < .27) & (ce[:, 0] > -.24) & (ce[:, 2] < 2.56)] = 1
        kuat = ramp(z, .84, .95) * ramp(co[:, 0] * .8 - z + 2.05, 0, .55)
        uv = np.stack([co[:, 0], z], 1) / (.42 * besar)
    else:
        kuat = ramp(z, .76, .84) * (1 - ramp(z, COLLAR[k] - .10, COLLAR[k] - .03)); uv = None
    if k in GEM: idx[cz > GEM[k]] = 2
    if k == 'k' and mats[1].name.startswith('sepuh-gelap'): idx[cz > 3.66] = 0  # salib gelap hilang di petak gelap
    m.polygons.foreach_set('material_index', idx)
    m.attributes.new('kuat', 'FLOAT', 'POINT').data.foreach_set('value', kuat.astype(np.float32))
    # Cincin butiran di atas kaki.
    fit(m, k)
    m.vertices.foreach_get('co', co.reshape(-1)); co = co.reshape(-1, 3)
    vi = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', vi)
    if uv is None:
        reps = round(8 / besar); th = np.arctan2(co[:, 1], co[:, 0]) / (2 * np.pi) * reps
        U = th[vi]; start = np.empty(len(m.polygons), np.int32); m.polygons.foreach_get('loop_start', start); tot = np.empty(len(m.polygons), np.int32); m.polygons.foreach_get('loop_total', tot)
        first = np.repeat(U[start], tot); U = U - np.round((U - first) / reps) * reps
        LUV = np.stack([U, co[vi, 2] / (.36 * besar)], 1)
    else: LUV = uv[vi]
    while m.uv_layers: m.uv_layers.remove(m.uv_layers[0])  # sisa UV dari balok pemotong gajah dan benteng
    m.uv_layers.new(name='uv').data.foreach_set('uv', LUV.astype(np.float32).ravel())
    N, R = 34, .745
    for i in range(N):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.052, location=(R * math.cos(2 * math.pi * i / N), R * math.sin(2 * math.pi * i / N), .60))
        s = bpy.context.object; bpy.ops.object.shade_smooth(); s.data.materials.append(mats[1]); s.parent = o
    return o


def drop(o):
    for c in list(o.children): bpy.data.objects.remove(c)
    bpy.data.objects.remove(o)


def pieces_of(name, models, out, kinds='pnbrqk'):
    s = reset(28); s.render.use_persistent_data = True
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    M = load_models(models)
    floor = box((30, 30, .02), (0, 0, -.01)); floor.is_shadow_catcher = True
    # Cahaya dan kamera sama dengan skins.py.
    world((.62, .66, .72), .42)
    for a in (((-5, -6, 9), (0, 0, 1), 4, 620), ((6, -5, 3), (0, 0, 1.4), 3, 170, (1, .93, .86)), ((4, 6, 6), (0, 0, 2), 2.5, 900), ((-6, 4, 4), (0, 0, 2), 2.5, 420)): light(*a)
    e, mid = math.radians(19), 1.62
    camera((0, -20 * math.cos(e), mid + 20 * math.sin(e)), (0, 0, mid), ortho=3.86)
    for color in 'wb':
        mats = looks(name, color)
        for k in kinds:
            o = dress(M[k], k, mats, SETS[name].get('besar', 1)); o.rotation_euler.z = math.radians(12 if k == 'n' else 8)
            render(f'{out}/{name}-{color}{k}.png', 288, 288, True); drop(o)


def face(name, n=1600):
    """Peta tatahan seluruh papan: bingkai tiap petak dan motif di dalamnya. Mengembalikan (petak terang, petak gelap)."""
    S = SETS[name]; q = n // 8
    v, u = np.meshgrid((np.arange(q) + .5) / q, (np.arange(q) + .5) / q, indexing='ij')
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    soft = lambda d, w=.012: np.clip(.5 - d / w, 0, 1)
    frame = soft(np.abs(edge - .055) - .0065)
    corner = np.minimum(u, 1 - u) + np.minimum(v, 1 - v)
    frame = np.maximum(frame * (corner > .2), soft(np.abs(corner - .2) - .006) * (edge > .05))  # sudut terpotong, seperti ukiran tombol
    full, rng = np.zeros((2, n, n)), np.random.default_rng(7)
    tile = motif(S['motif'], q) if S['motif'] and S['motif'] != 'pamor' else None
    steel = motif('pamor', q * 3) if S['motif'] == 'pamor' else None
    for r in range(8):
        for f in range(8):
            dark = (f + r) % 2 == 0; k = S['inlay'][dark][1]
            inner = np.zeros((q, q))
            if tile is not None: inner = tile
            if steel is not None: a, b = rng.integers(0, q * 2, 2); inner = steel[a:a + q, b:b + q]
            if name == 'garuda': inner = np.rot90(tile, 0) if f < 4 else tile[:, ::-1]
            inner = inner * soft(.082 - edge) * soft(.245 - corner) * k
            full[int(dark), r * q:(r + 1) * q, f * q:(f + 1) * q] = np.maximum(inner, frame * (.95 if dark else .6))
    return full


def slab(name):
    """Papan satu petak = satu satuan, berpusat di titik nol, dengan UV untuk peta tatahan."""
    S = SETS[name]; maps = face(name); rnd = np.random.default_rng(3); mats = []
    for i, (kind, a, b) in enumerate(S['board']):
        m = material(f'petak{i}', kind, a, b, rough=.42 if kind != ME else .46, coat=.2 if kind != ME else 0, scale=.8)
        mats.append(inlay(m, image(f'peta{i}', maps[i]), S['inlay'][i][0] if S['inlay'][i][1] else (GOLD if i else '#9c7a3e'), metal=.85 if i else .2, rough=.36, bump=.16))
    for f in range(8):
        for r in range(8):
            h, (ox, oy) = .498, rnd.uniform(-40, 40, 2)
            me = bpy.data.meshes.new('t'); me.from_pydata([(x + ox, y + oy, 0) for x, y in ((-h, -h), (h, -h), (h, h), (-h, h))], [], [(0, 1, 2, 3)]); me.materials.append(mats[int((f + r) % 2 == 0)])
            me.uv_layers.new(name='uv').data.foreach_set('uv', [c for x, y in ((0, 0), (1, 0), (1, 1), (0, 1)) for c in ((f + x) / 8, (r + y) / 8)])
            o = bpy.data.objects.new('t', me); o.location = (f - 3.5 - ox, r - 3.5 - oy, 0); bpy.context.collection.objects.link(o)
    back = box((8.02, 8.02, .1), (0, 0, -.06)); back.data.materials.append(material('b', PL, '#0c0a08', rough=1, coat=0))


def board_of(name, out):
    s = reset(16); s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
    slab(name); world((1, 1, 1), .78); light((-5, 6, 9), (0, 0, 0), 6, 230)
    camera((0, 0, 10), (0, 0, 0), ortho=8); render(f'{out}/{name}-board.png', 1600, 1600)


def show(name, models, out, w=1600, h=900):
    """Gambar pameran bundel: bidaknya berdiri di papannya, disinari dari belakang dalam gelap."""
    s = reset(36); s.view_settings.view_transform, s.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
    M = load_models(models); slab(name)
    W, B = looks(name, 'w'), looks(name, 'b'); k = .40
    for kind, mats, f, r, turn in (('k', B, 4, 3, 0), ('q', W, 3, 2, 0), ('n', W, 5, 1, 205), ('n', B, 2, 4, 20), ('b', B, 6, 4, 0), ('r', W, 1, 3, 20), ('p', W, 4, 1, 0), ('p', B, 6, 2, 0), ('b', W, 5, 5, 0), ('q', B, 3, 6, 0), ('r', B, 7, 6, 10)):
        o = dress(M[kind], kind, mats, SETS[name].get('besar', 1)); o.scale = (k, k, k * 1.12); o.rotation_euler.z = math.radians(turn); o.location = (f - 3.5, r - 3.5, 0)
    world((.05, .045, .04), .5)
    light((-4, 6, 5), (0, 0, .5), 3, 900, (1, .78, .5)); light((5, 5, 3), (0, 0, .6), 2, 420, (1, .86, .66)); light((-3, -7, 5), (0, -.5, .7), 3, 330, (1, .95, .88)); light((2, -6, 1.6), (0, 0, .8), 1.5, 60, (1, .9, .78))
    c = camera((-.9, -7.6, 2.5), (.35, -.7, .78), lens=62); c.data.dof.use_dof = True; c.data.dof.focus_distance = 6.1; c.data.dof.aperture_fstop = .9
    render(f'{out}/bundel-{"gerhana" if name == "obsidian" else name}.png', w, h)


if __name__ == '__main__':
    models, out, *only = sys.argv[1:]
    for n in SETS:
        for part, run in (('bidak', lambda: pieces_of(n, models, out)), ('papan', lambda: board_of(n, out)), ('pamer', lambda: show(n, models, out))):
            if not only or f'{part}:{n}' in only: run()
