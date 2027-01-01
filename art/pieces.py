"""Model 3D bidak Staunton ChessOne. Bidak bubut dibuat dari profil radius, kuda dipahat dari siluet dan peta ketebalan."""
import math
import bpy
import bmesh  # tersedia setelah bpy dimuat
import numpy as np
from mathutils import Matrix
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from skimage.measure import marching_cubes


def bead(z0, h, R, b):
    """Cincin membulat: jari-jari R, setengah tinggi h, tonjolan b."""
    return lambda z: np.where(np.abs(z - z0) < h, R - b + b * np.sqrt(np.clip(1 - ((z - z0) / h) ** 2, 0, 1)), 0)

def taper(z1, r1, z2, r2, p=2.2):
    """Badan cekung dari r1 di bawah ke r2 di atas."""
    return lambda z: np.where((z >= z1) & (z <= z2), r2 + (r1 - r2) * np.clip((z2 - z) / (z2 - z1), 0, 1) ** p, 0)

def flare(z1, r1, z2, r2, p=2.0):
    return lambda z: np.where((z >= z1) & (z <= z2), r1 + (r2 - r1) * np.clip((z - z1) / (z2 - z1), 0, 1) ** p, 0)

def ball(z0, R, squash=1.0):
    return lambda z: R * np.sqrt(np.clip(1 - ((z - z0) / (R * squash)) ** 2, 0, 1))

def ogive(z0, h_down, h_up, R):
    def f(z):
        t = np.where(z < z0, (z0 - z) / h_down, (z - z0) / h_up)
        return R * np.where(z < z0, np.sqrt(np.clip(1 - t ** 2, 0, 1)), np.clip(1 - np.clip(t, 0, 1) ** 1.75, 0, 1) ** 0.8)
    return f

BASE = [bead(0.15, 0.15, 1.0, 0.09), bead(0.40, 0.13, 0.90, 0.12), taper(0.40, 0.86, 0.66, 0.70, 1.6), bead(0.66, 0.05, 0.71, 0.05)]

def lathe(name, parts, top, modulate=None, rings=900, seg=192):
    z = np.linspace(0, top, rings)
    r = np.maximum.reduce([p(z) for p in parts])
    r = np.maximum(r, 0.0015)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    R = np.repeat(r[:, None], seg, 1)
    Z = np.repeat(z[:, None], seg, 1)
    if modulate:
        R, Z = modulate(R, Z, a[None, :])
    v = np.stack([R * np.cos(a), R * np.sin(a), Z], -1).reshape(-1, 3)
    i = np.arange((rings - 1) * seg).reshape(rings - 1, seg)
    j = np.roll(i, -1, 1)
    f = np.stack([i, j, j + seg, i + seg], -1).reshape(-1, 4).tolist()
    f += [list(range(seg))[::-1], list(range((rings - 1) * seg, rings * seg))]
    return mesh(name, v, f)

def mesh(name, v, f):
    m = bpy.data.meshes.new(name)
    m.from_pydata(v.tolist() if hasattr(v, 'tolist') else v, [], f)
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    return smooth(o)

def smooth(o, angle=0.6):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=angle)
    return o

def box(size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    return o

def cut(o, tools):
    for t in tools:
        m = o.modifiers.new('cut', 'BOOLEAN')
        m.operation, m.object, m.solver = 'DIFFERENCE', t, 'EXACT'
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    for t in tools:
        bpy.data.objects.remove(t)
    return smooth(o)

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def pawn():
    return lathe('p', BASE + [taper(0.66, 0.62, 1.52, 0.27, 2.0), bead(1.50, 0.07, 0.50, 0.10), bead(1.60, 0.05, 0.36, 0.05), ball(1.98, 0.46)], 2.45)

def rook():
    o = lathe('r', BASE + [taper(0.66, 0.70, 1.85, 0.46, 1.8), bead(1.84, 0.06, 0.60, 0.07), flare(1.88, 0.50, 2.12, 0.70, 0.7), lambda z: np.where((z > 2.1) & (z < 2.62), 0.70, 0)], 2.62)
    well = lathe('w', [lambda z: np.where(z >= 0, 0.50, 0)], 0.6, rings=8)
    well.location.z = 2.36
    return cut(o, [well] + [box((2, 0.20, 0.5), (0, 0, 2.66), (0, 0, math.radians(a))) for a in (15, 75, 135)])

def bishop():
    o = lathe('b', BASE + [taper(0.66, 0.64, 1.95, 0.25, 2.1), bead(1.88, 0.06, 0.54, 0.09), bead(1.99, 0.06, 0.40, 0.06), bead(2.09, 0.05, 0.32, 0.05), ogive(2.48, 0.42, 0.72, 0.45), ball(3.24, 0.12)], 3.36)
    return cut(o, [box((0.10, 1.2, 0.62), (-0.33, 0, 2.86), (0, math.radians(-38), 0))])

def queen():
    def crown(R, Z, a):
        k = np.clip((Z - 2.98) / 0.24, 0, 1) * (Z < 3.225)
        return R, Z - 0.13 * k * (0.5 + 0.5 * np.cos(9 * a)) ** 1.6
    body = lathe('q', BASE + [taper(0.66, 0.68, 2.30, 0.28, 2.1), bead(2.20, 0.07, 0.60, 0.10), bead(2.32, 0.06, 0.45, 0.06), bead(2.42, 0.05, 0.36, 0.05), flare(2.42, 0.31, 3.22, 0.62, 1.9)], 3.222, crown)
    dome = lathe('qd', [taper(3.0, 0.52, 3.40, 0.10, 0.55), ball(3.46, 0.14)], 3.60, rings=500)
    return join([body, dome], 'q')

def king():
    body = lathe('k', BASE + [taper(0.66, 0.70, 2.50, 0.30, 2.1), bead(2.40, 0.07, 0.62, 0.10), bead(2.52, 0.06, 0.47, 0.06), bead(2.62, 0.05, 0.38, 0.05), flare(2.62, 0.34, 3.34, 0.60, 1.5), bead(3.36, 0.045, 0.62, 0.045), taper(3.38, 0.56, 3.62, 0.12, 0.6), bead(3.64, 0.05, 0.17, 0.05)], 3.69)
    # Salib patee: empat lengan yang melebar ke ujung.
    bm = bmesh.new()
    pts = []
    for q in range(4):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
        for x, y in [(0.055, -0.055), (0.24, -0.125), (0.24, 0.125)]:
            pts.append((x * c - y * s, x * s + y * c))
    front = [bm.verts.new((x, -0.055, z + 3.92)) for x, z in pts]
    face = bm.faces.new(front)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0.11, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.018, segments=3, affect='EDGES')
    m = bpy.data.meshes.new('cross')
    bm.to_mesh(m)
    o = bpy.data.objects.new('cross', m)
    bpy.context.collection.objects.link(o)
    return join([body, smooth(o)], 'k')


# ---------- Kuda ----------
OUTLINE = [(-0.60, 0.50), (-0.66, 0.80), (-0.60, 1.08), (-0.40, 1.34), (-0.20, 1.56), (-0.22, 1.68), (-0.42, 1.58), (-0.62, 1.40), (-0.80, 1.24), (-0.94, 1.20), (-1.05, 1.29), (-1.09, 1.42),
           (-1.03, 1.58), (-0.90, 1.78), (-0.76, 2.00), (-0.62, 2.22), (-0.46, 2.40), (-0.24, 2.50), (0.02, 2.51), (0.28, 2.42), (0.52, 2.22), (0.70, 1.94), (0.80, 1.60), (0.82, 1.24), (0.76, 0.86), (0.68, 0.50)]

def spline(p, n=40):
    p = np.array(p)
    out = []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out)

def knight(res=0.0085):
    S = 500  # piksel per satuan pada peta 2D
    x0, x1, z0, z1 = -1.3, 1.1, 0.4, 2.7
    W, H = int((x1 - x0) * S), int((z1 - z0) * S)
    X, Z = np.meshgrid(np.linspace(x0, x1, W), np.linspace(z0, z1, H))
    curve = spline(OUTLINE)
    img = Image.new('L', (W, H), 0)
    ImageDraw.Draw(img).polygon([((x - x0) * S, (z - z0) * S) for x, z in curve], fill=255)
    mask = np.array(img) > 0
    d = (distance_transform_edt(mask) - distance_transform_edt(~mask)) / S

    def soft(pts, sig):
        w = np.stack([np.exp(-((X - a) ** 2 + (Z - b) ** 2) / (2 * sig ** 2)) + 1e-9 for a, b, _ in pts])
        return (w * np.array([t for *_, t in pts])[:, None, None]).sum(0) / w.sum(0)
    tmax = soft([(-0.1, 0.5, 0.66), (0.5, 0.5, 0.60), (0.1, 1.0, 0.52), (0.4, 1.4, 0.42), (0.3, 1.9, 0.35), (-0.05, 2.2, 0.33), (-0.4, 1.95, 0.34), (-0.65, 1.7, 0.27), (-0.95, 1.4, 0.23), (-0.4, 1.0, 0.50)], 0.22)
    w = soft([(-0.1, 0.5, 0.60), (0.2, 1.3, 0.42), (0.2, 2.0, 0.34), (-0.5, 1.9, 0.26), (-0.95, 1.4, 0.17)], 0.3)
    q = np.clip(d / w, 0, 1)
    t = tmax * np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1))

    def bump(cx, cz, r, soft_=0.25):
        e = np.hypot(X - cx, Z - cz) / r
        return np.clip((1 - e) / soft_, 0, 1) ** 2 * (3 - 2 * np.clip((1 - e) / soft_, 0, 1))
    def seg(p, r):
        best = np.full_like(X, 9.0)
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            u = np.clip(((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
            best = np.minimum(best, np.hypot(X - ax - u * (bx - ax), Z - az - u * (bz - az)))
        return np.exp(-(best / r) ** 2)
    def path(p):
        return spline(p, 12)[:12 * (len(p) - 1)].tolist()
    in_ = np.clip(d / 0.07, 0, 1)
    # rahang, tulang pipi, mata, alis, lubang hidung, mulut
    t += in_ * 0.055 * bump(-0.36, 1.82, 0.27, 0.30)
    t += in_ * 0.028 * seg([(-0.52, 1.88), (-0.86, 1.56)], 0.05)
    t -= in_ * 0.075 * np.exp(-(((X + 0.60) / 0.13) ** 2 + ((Z - 2.045) / 0.075) ** 2))
    t += in_ * 0.075 * np.sqrt(np.clip(1 - ((X + 0.60) / 0.072) ** 2 - ((Z - 2.04) / 0.052) ** 2, 0, 1))
    t += in_ * 0.050 * seg([(-0.72, 2.07), (-0.60, 2.135), (-0.47, 2.09)], 0.034)
    t -= in_ * 0.080 * np.exp(-(((X + 0.985) / 0.042) ** 2 + ((Z - 1.475) / 0.055) ** 2))
    t += in_ * 0.035 * seg([(-1.03, 1.53), (-0.95, 1.55), (-0.91, 1.47)], 0.032)
    t -= np.clip(d / 0.02, 0, 1) * 0.060 * seg([(-1.12, 1.325), (-0.96, 1.345), (-0.80, 1.43)], 0.018)
    # surai: helai melengkung dari puncak kepala ke punggung
    back = np.array(OUTLINE[17:25] + [(0.68, 0.62)])
    bc = spline(back.tolist(), 30)[:30 * (len(back) - 1)]
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(bc, axis=0).T))])
    small = 4
    xs, zs = X[::small, ::small], Z[::small, ::small]
    D = np.hypot(xs[..., None] - bc[:, 0], zs[..., None] - bc[:, 1])
    k = D.argmin(-1)
    up = lambda a: map_coordinates(a, np.mgrid[0:H, 0:W] / small, order=1, mode='nearest')
    along, dist = up(gaussian_filter(s[k], 1.5)), up(D.min(-1))
    width = 0.34 - 0.05 * np.cos(along * 9)
    region = np.clip((width - dist) / 0.05, 0, 1) * np.clip((along - 0.02) / 0.12, 0, 1) * np.clip((2.35 - along) / 0.25, 0, 1)
    phase = (along * 1.0 - dist * 0.85) * 26
    lock = np.abs(np.sin(phase / 2))
    t += in_ * region * (0.050 * lock ** 0.6 - 0.012 + 0.010 * np.sin(phase * 2.5))
    t = np.where(d > 0, np.maximum(t, 0), d)
    t = gaussian_filter(t, 1.6)

    xs = np.arange(x0, x1, res); zs = np.arange(0.44, 2.95, res); ys = np.arange(-0.80, 0.80, res)
    gx, gz = np.meshgrid(xs, zs, indexing='ij')
    T = map_coordinates(t, [(gz - z0) * S, (gx - x0) * S], order=1, mode='nearest')
    T = np.where(gz > z1 - 0.02, -0.2, T).astype(np.float32)
    vol = np.abs(ys)[None, :, None].astype(np.float32) - T[:, None, :]
    # telinga: kerucut lengkung dengan cekungan di depan, satu di tiap sisi
    GY = np.abs(ys)[None, :, None]
    def cone(a, b, ra, rb, scale=1.0):
        a, b = np.array(a), np.array(b)
        ab = b - a
        px, py, pz = gx[:, None, :] - a[0], GY - a[1], gz[:, None, :] - a[2]
        u = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / (ab @ ab), 0, 1)
        dist_ = np.sqrt((px - u * ab[0]) ** 2 + ((py - u * ab[1]) * scale) ** 2 + (pz - u * ab[2]) ** 2)
        return (dist_ - (ra + (rb - ra) * u ** 1.4)).astype(np.float32)
    def smin(a, b, k):
        h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
        return b + (a - b) * h - k * h * (1 - h)
    ear = np.maximum(cone((-0.26, 0.15, 2.40), (-0.30, 0.17, 2.84), 0.115, 0.012), -cone((-0.37, 0.19, 2.50), (-0.36, 0.19, 2.80), 0.075, 0.008))
    vol = smin(vol, ear, 0.05)
    v, f, *_ = marching_cubes(vol, 0, spacing=(res, res, res))
    v += np.array([xs[0], ys[0], zs[0]])
    horse = mesh('n', v, f.tolist())  # sisi luar menghadap keluar; panggung 3D hanya menggambar sisi itu
    m = horse.modifiers.new('s', 'SMOOTH'); m.iterations = 5; m.factor = 0.5
    bpy.context.view_layer.objects.active = horse
    bpy.ops.object.modifier_apply(modifier='s')
    smooth(horse, 1.2)
    base = lathe('nb', BASE + [bead(0.74, 0.05, 0.69, 0.05)], 0.80, rings=500)
    return join([horse, base], 'n')

MAKE = {'p': pawn, 'n': knight, 'b': bishop, 'r': rook, 'q': queen, 'k': king}
HEIGHT = {'p': 2.45, 'n': 2.86, 'b': 3.36, 'r': 2.62, 'q': 3.6, 'k': 4.18}


# ---------- Bahan ----------
def material(name, kind, a, b=None, rough=0.28, coat=0.6, scale=1.0, bump=0.0):
    """kind: plain, wood, marble, metal, granite."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    rgb = lambda h: tuple((((int(h[i:i + 2], 16) / 255) + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)) + (1,)
    p.inputs['Base Color'].default_value = rgb(a)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = 0.08
    if kind == 'metal':
        p.inputs['Metallic'].default_value = 1
    if kind in ('wood', 'marble', 'granite'):
        co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); ramp = n.new('ShaderNodeValToRGB'); no = n.new('ShaderNodeTexNoise')
        l.new(co.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], no.inputs['Vector']); l.new(no.outputs['Fac'], ramp.inputs['Fac']); l.new(ramp.outputs['Color'], p.inputs['Base Color'])
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = rgb(b), rgb(a)
        if kind == 'wood':
            mp.inputs['Scale'].default_value = (5 * scale, 5 * scale, 0.45 * scale)
            no.inputs['Scale'].default_value, no.inputs['Detail'].default_value, no.inputs['Distortion'].default_value = 2.2, 9, 1.2
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.30, 0.68
        elif kind == 'marble':
            no.inputs['Scale'].default_value, no.inputs['Detail'].default_value, no.inputs['Distortion'].default_value = 1.1 * scale, 10, 1.6
            e = ramp.color_ramp.elements
            e[0].position, e[1].position = 0.0, 1.0
            e[0].color = rgb(a)
            for pos, c in ((0.478, a), (0.5, b), (0.522, a)):
                e.new(pos).color = rgb(c)
        else:
            no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 26 * scale, 6
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.38, 0.62
    return m


def reset(samples=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'CPU', samples, True
    s.cycles.use_adaptive_sampling = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    return s

def world(color=(0.5, 0.52, 0.55), strength=0.35):
    bg = bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*color, 1), strength

def light(loc, target, size, power, color=(1, 1, 1), size_y=None):
    from mathutils import Vector
    d = bpy.data.lights.new('l', 'AREA')
    d.energy, d.color, d.size = power, color, size
    if size_y:
        d.shape, d.size_y = 'RECTANGLE', size_y
    o = bpy.data.objects.new('l', d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    return o

def camera(loc, target, lens=50, ortho=None, shift=(0, 0)):
    from mathutils import Vector
    c = bpy.data.cameras.new('c')
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
    c.lens, c.shift_x, c.shift_y = lens, *shift
    o = bpy.data.objects.new('c', c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o

def render(path, w, h, transparent=False):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.film_transparent, r.filepath = w, h, transparent, path
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA' if transparent else 'RGB'
    bpy.ops.render.render(write_still=True)

def save_models(path):
    reset()
    for make in MAKE.values():
        make()
    bpy.ops.wm.save_as_mainfile(filepath=path)

def load_models(path):
    with bpy.data.libraries.load(path) as (src, dst):
        dst.meshes = [m for m in src.meshes if m in MAKE]
    return {m.name: m for m in dst.meshes}

def put(me, mat, loc=(0, 0, 0), turn=0.0, scale=1.0, tilt=None):
    o = bpy.data.objects.new(me.name, me.copy())
    o.data.materials.clear(); o.data.materials.append(mat)
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(turn, 4, 'Z') @ (tilt or Matrix()) @ Matrix.Scale(scale, 4)
    bpy.context.collection.objects.link(o)
    return o
