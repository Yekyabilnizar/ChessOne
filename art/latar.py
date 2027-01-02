"""Merender latar lobi: dataran berkabut dengan gunung berapi, gapura candi bentar, dan bidak raksasa di kejauhan.

Pakai: python latar.py model.blend keluaran [nama ...] [--preview]
Garis cakrawala ada tepat di tengah gambar, sama dengan tinggi kamera panggung di src/client/jaka/stage.ts.
"""
import sys
from pieces import *

# nama: (tinggi matahari, arah matahari, kuat langit, warna kabut dekat, warna kabut di arah matahari, pencahayaan)
LOOKS = {
    'senja': dict(sun=4.0, az=14, sky=.09, fog=(.36, .25, .24), glow=(1.0, .52, .22), light=(1, .55, .26), power=5.2),
    'fajar': dict(sun=9.0, az=-20, sky=.085, fog=(.42, .50, .58), glow=(.98, .84, .66), light=(1, .86, .66), power=3.6),
    'malam': dict(sun=None, az=22, sky=.05, fog=(.060, .098, .175), glow=(.24, .36, .54), light=(.55, .72, 1), power=2.2),
    'gerhana': dict(sun=None, el=10, az=17, sky=.05, fog=(.085, .062, .045), glow=(.95, .62, .26), light=(1, .74, .42), power=2.0),
    'kencana': dict(sun=None, el=7.6, az=8, sky=.05, fog=(.25, .135, .062), glow=(1.0, .62, .22), light=(1, .66, .30), power=4.2),
    'lentera': dict(sun=None, el=5, az=6, sky=.05, fog=(.046, .043, .052), glow=(.62, .36, .15), light=(1, .72, .44), power=1.3),
}

def noise(shape, cells, seed):
    rng = np.random.default_rng(seed)
    g = rng.normal(size=(cells + 3, cells + 3))
    yy, xx = np.meshgrid(np.linspace(0, cells, shape), np.linspace(0, cells, shape), indexing='ij')
    return map_coordinates(g, [yy + 1, xx + 1], order=3)

def terrain():
    """Dataran 6 km dengan kaldera di tengah dan punggung bukit berlapis."""
    n, half = 1100, 3000
    y, x = np.meshgrid(np.linspace(0, 2 * half, n) , np.linspace(-half, half, n), indexing='ij')
    ridge = sum((1 - np.abs(noise(n, c, 10 + c))) * a for c, a in ((5, 1), (11, .5), (23, .26), (47, .13), (95, .06), (190, .03)))
    near = np.clip((y - 260) / 900, 0, 1) ** 1.4
    side = np.clip((np.abs(x) - 120 - .05 * y) / 700, 0, 1)
    z = near * (70 + 150 * side) * np.maximum(ridge, 0) * (.35 + .65 * side)
    def cone(cx, cy, r, h, crater, seed):
        d = np.hypot(x - cx, y - cy); a = np.arctan2(y - cy, x - cx)
        gully = 1 + .10 * np.sin(a * 23 + 2 * noise(n, 14, seed)) + .07 * np.sin(a * 41 + 3 * noise(n, 20, seed + 1))
        t = np.clip(1 - d / (r * gully), 0, 1)
        return h * np.minimum(t ** 1.75, (1 - crater / r) ** 1.75 - .02 * noise(n, 40, seed + 2) * (d < crater * 2)) * (1 + .03 * ridge)
    z = np.maximum(z, cone(-760, 3300, 1500, 560, 150, 3)); z = np.maximum(z, cone(1250, 4300, 1700, 800, 70, 5)); z = np.maximum(z, cone(300, 2500, 520, 150, 150, 8))
    v = np.stack([x, y - 60, z - 3 * near], -1).reshape(-1, 3)
    i = np.arange(n * n).reshape(n, n)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('tanah'); me.from_pydata(v.tolist(), [], f.tolist()); me.shade_smooth()
    o = bpy.data.objects.new('tanah', me); bpy.context.collection.objects.link(o)
    return o

def gate(x, y, s, mat):
    """Separuh gapura candi bentar; s = -1 kiri, 1 kanan. Sisi dalamnya lurus, sisi luarnya bertingkat."""
    z, parts = 0, []
    steps = [(9, 1.6), (8.2, .8), (7.4, 6.5), (8.4, .7), (7.6, .7), (6.4, 3.2), (7.2, .6), (6.3, .6), (5.2, 2.6), (5.9, .5), (5.1, .5), (4.0, 2.1), (4.6, .45), (3.8, .45), (2.8, 1.7), (3.3, .4), (2.6, .4), (1.7, 1.4), (2.1, .35), (1.1, 1.2), (.5, 1.1)]
    for w, h in steps:
        o = box((w, w * .62 + 1, h), (x + s * w / 2, y, z + h / 2)); m = o.modifiers.new('b', 'BEVEL'); m.width = .06; m.segments = 2
        o.data.materials.append(mat)
        if h < .9 and w > 2:  # hiasan sudut
            for q in (-1, 1): e = box((.7, .7, 1.1), (x + s * (w - .35), y + q * (w * .31 + .2), z + h + .4)); e.data.materials.append(mat)
        z += h

def scene(name, models, out, w, h, samples):
    L = LOOKS[name]
    s = reset(samples)
    s.view_settings.view_transform, s.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
    ground = terrain()
    soil = material('soil', 'granite', '#5a4f43', '#3a342c', rough=1, coat=0, scale=.002); ground.data.materials.append(soil)
    stone = material('batu', 'granite', '#7a5645', '#55392d', rough=.95, coat=0, scale=.25)
    gate(-15, 150, -1, stone); gate(15, 150, 1, stone)
    for k, side in enumerate((-1, 1)):
        for d in range(5):
            wall = box((26, 1.6, 4.2), (side * (37 + 26 * d), 151, 2.1)); wall.data.materials.append(stone)
            cap = box((26.4, 2.4, .5), (side * (37 + 26 * d), 151, 4.4)); cap.data.materials.append(stone)
            post = box((2.6, 2.6, 6.4), (side * (24.5 + 26 * d), 151, 3.2)); post.data.materials.append(stone)
            tip = box((1.5, 1.5, 1.6), (side * (24.5 + 26 * d), 151, 7.1)); tip.data.materials.append(stone)
    M = load_models(models)
    for kind, x, y, sc, turn in (('r', -52, 205, 7, 0), ('n', 62, 215, 8, .5), ('b', -110, 300, 10, 0), ('q', 122, 330, 11, 0), ('k', -205, 460, 14, 0)):
        put(M[kind], stone, (x, y, -1), turn, sc)
    wd = s.world.node_tree; bg = wd.nodes['Background']
    if L['sun']:
        sky = wd.nodes.new('ShaderNodeTexSky')
        sky.sky_type = next(t for t in ('MULTIPLE_SCATTERING', 'NISHITA') if t in {i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items})
        sky.sun_elevation, sky.sun_rotation, sky.sun_disc = math.radians(L['sun']), math.radians(L['az']), False
        wd.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = L['sky']
    elif name in ('gerhana', 'lentera', 'kencana'): world((.16, .11, .08), .35)
    else: world((.05, .10, .24), .35)
    sun = bpy.data.lights.new('m', 'SUN'); sun.energy, sun.color, sun.angle = L['power'], L['light'], .02
    o = bpy.data.objects.new('m', sun); el, az = math.radians(max(L['sun'] or 16, 7)), math.radians(L['az'])
    from mathutils import Vector
    o.rotation_euler = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    cam = camera((0, 0, 1.7), (0, 100, 1.7), lens=36); cam.data.clip_end = 20000
    render(f'{out}/{name}-dasar.png', w, h)
    # Render kedua menyimpan jarak tiap titik, untuk menambahkan kabut di finish().
    white = material('z', 'plain', '#ffffff'); t = white.node_tree
    em, cd, mp = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeCameraData'), t.nodes.new('ShaderNodeMath')
    mp.operation = 'DIVIDE'; mp.inputs[0].default_value = 40; t.links.new(cd.outputs['View Distance'], mp.inputs[1]); t.links.new(mp.outputs[0], em.inputs['Strength']); t.links.new(em.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    s.view_layers[0].material_override = white; s.cycles.samples = 8; s.cycles.use_denoising = False
    s.view_settings.view_transform, s.view_settings.look = 'Raw', 'None'; bg.inputs[1].default_value = 0
    s.render.image_settings.color_depth = '16'; render(f'{out}/{name}-jarak.png', w, h); s.render.image_settings.color_depth = '8'

def lanterns(img, w, h):
    """Lentera kertas yang dilepas dari kaki gapura: banyak dan kecil di kejauhan, sedikit dan besar di dekat."""
    import cv2
    rng = np.random.default_rng(21); k = 3; out = img.astype(np.float32)
    spots = []
    for depth, n in ((900, 330), (430, 150), (210, 56), (105, 16)):
        for _ in range(n):
            lift = rng.beta(1.25, 1.9) * .47; drift = rng.normal(0, .12 + lift * .75) + .05
            x, y, s = w / 2 + drift * w, h / 2 - (lift + .012) * w * .98, 4.6 / depth * w * rng.uniform(.8, 1.2)
            bright, tilt = rng.uniform(.72, 1), rng.uniform(-.12, .12)
            if s + 3 < x < w - s - 3 and y > s + 3: spots.append((x, y, s, depth, bright, tilt))
    halo = np.zeros((h, w), np.float32)
    for x, y, s, depth, p, _ in spots:
        cv2.circle(halo, (int(x), int(y)), max(1, int(s * .6)), float(p), -1, cv2.LINE_AA)
    for blur, amt in ((w / 300, .55), (w / 70, .75)): out += cv2.GaussianBlur(halo, (0, 0), blur)[..., None] * np.array([1, .52, .17]) * amt
    for x, y, s, depth, p, tilt in sorted(spots, key=lambda q: -q[3]):
        r = int(math.ceil(s)) + 2; x0, y0 = int(x) - r, int(y) - r
        if x0 < 0 or y0 < 0 or x0 + 2 * r >= w or y0 + 2 * r >= h: continue
        yy, xx = (np.mgrid[0:2 * r * k, 0:2 * r * k] + .5) / k; u = (xx - (x - x0)) / s; v = (yy - (y - y0)) / s; u = u - tilt * v
        # Badan kertas: kubah di atas, mengecil ke bawah, dengan api di dasarnya.
        half = np.where(v < -.12, .36 * np.sqrt(np.clip(1 - ((v + .12) / .36) ** 2, 0, 1)), .36 - .11 * (v + .12) / .6)
        body = ((np.abs(u) < half) & (v > -.48) & (v < .48)).astype(np.float32)
        rib = 1 - .16 * (np.abs(np.sin(u / np.maximum(half, .05) * 4.7)) < .16)
        fire = np.exp(-((v - .36) / .42) ** 2 - (u / .34) ** 2)
        col = (np.array([.80, .33, .085]) * (.5 + .5 * np.clip(v + .6, 0, 1))[..., None] + np.array([.55, .55, .34]) * fire[..., None]) * rib[..., None] * p * 1.15
        lip = ((np.abs(u) < half) & (v > .43) & (v < .48))[..., None]; col = np.where(lip, np.array([.32, .15, .05]), col)
        box_ = lambda a: a.reshape(2 * r, k, 2 * r, k, -1).mean((1, 3))
        a = box_(body); cc = box_(col * body[..., None]); part = out[y0:y0 + 2 * r, x0:x0 + 2 * r]
        out[y0:y0 + 2 * r, x0:x0 + 2 * r] = part * (1 - a) + cc
    return np.clip(out, 0, 1)

def finish(name, out):
    """Kabut menurut jarak dan tinggi, cahaya matahari yang memendar, dan awan tipis."""
    import cv2
    L = LOOKS[name]
    c = cv2.imread(f'{out}/{name}-dasar.png')[:, :, ::-1].astype(np.float32) / 255
    d = cv2.imread(f'{out}/{name}-jarak.png', cv2.IMREAD_UNCHANGED)[:, :, 0].astype(np.float32) / 65535
    h, w = d.shape; far = 40 / np.maximum(d, 1e-5); sky = d < .0025
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); up = (h / 2 - yy) / w; right = (xx - w / 2) / w
    sx = math.tan(math.radians(L['az'])); sy = math.tan(math.radians(L['sun'] or L.get('el', 13)))
    r = np.hypot(right - sx, (up - sy) * 1.25)
    fog, glow = np.array(L['fog'], np.float32), np.array(L['glow'], np.float32)
    tint = fog + (glow - fog) * np.exp(-(r / .3) ** 1.3)[..., None]
    z = np.where(sky, 9e3, far * up * 1.0) + 1.7  # tinggi titik di atas tanah
    # Integral kabut yang menipis menurut ketinggian; lautan kabut di dataran rendah.
    thick = lambda dens, hh: 1 - np.exp(-dens * far * hh * (1 - np.exp(-np.maximum(z, .01) / hh)) / np.maximum(z, .01))
    a = 1 - (1 - thick(.0021, 60)) * (1 - thick(.00022, 700))
    a = np.where(sky, .0, a)[..., None]
    rng = np.random.default_rng(3)
    def cloud(sx_, sy_, seed):
        g = np.random.default_rng(seed); t = np.zeros((h, w), np.float32); amp = 1
        for o in range(6):
            q = g.normal(size=(int(sy_ * 2 ** o) + 3, int(sx_ * 2 ** o) + 3)).astype(np.float32); t += amp * cv2.resize(q, (w, h), interpolation=cv2.INTER_CUBIC); amp *= .55
        return t
    img = c
    if name == 'malam':
        base = np.array([.012, .024, .062]) + np.array([.055, .095, .16]) * np.exp(-np.maximum(up, 0) / .1)[..., None]
        star = np.zeros((h, w), np.float32); n = 2600 * w * h // (2560 * 1280)
        for x, y, m in zip(rng.integers(2, w - 2, n), rng.integers(2, h // 2, n), rng.pareto(2.2, n)): cv2.circle(star, (int(x), int(y)), 1 if m > 2.5 else 0, float(min(1, .16 + m * .2)), -1, cv2.LINE_AA)
        band = np.exp(-((up - .15 - .45 * (right + .1)) / .06) ** 2) * np.clip(.55 + .35 * cloud(7, 4, 5), 0, 1.4)
        moon = np.clip((.0125 - np.hypot(right - sx, up - sy)) / .0010, 0, 1); skyc = base + star[..., None] * np.array([.9, .95, 1]) + band[..., None] * np.array([.055, .07, .115]) + moon[..., None] * np.array([.95, .96, .9]) + np.exp(-r / .05)[..., None] * np.array([.10, .14, .2])
        img = np.where(sky[..., None], skyc, c)
    if name == 'gerhana':
        # Gerhana matahari total: cakram hitam, cincin emas tipis, dan korona yang berserat.
        disc = np.hypot(right - sx, up - sy); R = .030; ang = np.arctan2(up - sy, right - sx)
        ray = .62 + .22 * np.sin(ang * 3 + .6) + .12 * np.sin(ang * 7 + 2) + .08 * np.sin(ang * 17 + 1) + .05 * np.sin(ang * 31)
        gold = np.array([1.0, .74, .38]); out_ = np.maximum(disc - R, 0)
        corona = np.exp(-out_ / (.020 * ray + .006)) * .95 + np.exp(-out_ / .075) * .34 * ray
        ring = np.exp(-((disc - R) / .0011) ** 2); bead = np.exp(-(np.hypot(right - sx - R * .72, up - sy - R * .69) / .0042) ** 2)
        star = np.zeros((h, w), np.float32); n = 1500 * w * h // (2560 * 1280)
        for x, y, m in zip(rng.integers(2, w - 2, n), rng.integers(2, h // 2, n), rng.pareto(2.2, n)): cv2.circle(star, (int(x), int(y)), 1 if m > 2.5 else 0, float(min(1, .12 + m * .16)), -1, cv2.LINE_AA)
        skyc = np.array([.020, .016, .018]) + np.array([.17, .105, .055]) * np.exp(-np.maximum(up, 0) / .085)[..., None] + star[..., None] * np.array([1, .93, .8]) * np.clip((disc - .07) / .1, 0, 1)[..., None]
        skyc = skyc + corona[..., None] * gold + (ring * 1.2 + bead * 1.6)[..., None] * np.array([1, .93, .78])
        skyc = skyc * (1 - np.clip((R - disc) / .0008, 0, 1)[..., None] * .985)
        img = np.where(sky[..., None], skyc, c)
    if name == 'lentera':
        star = np.zeros((h, w), np.float32); n = 1700 * w * h // (2560 * 1280)
        for x, y, m in zip(rng.integers(2, w - 2, n), rng.integers(2, h // 2, n), rng.pareto(2.2, n)): cv2.circle(star, (int(x), int(y)), 1 if m > 2.5 else 0, float(min(1, .12 + m * .16)), -1, cv2.LINE_AA)
        skyc = np.array([.016, .017, .026]) + np.array([.26, .135, .055]) * np.exp(-np.maximum(up, 0) / .07)[..., None] * (.45 + .55 * np.exp(-((right - sx) / .35) ** 2))[..., None] + star[..., None] * np.array([1, .94, .84])
        img = np.where(sky[..., None], skyc, c)
    if name == 'kencana':
        # Matahari raksasa di belakang gapura; pita awannya melengkung seperti bilah parang.
        disc = np.hypot(right - sx, up - sy); R = .085
        base = np.array([.045, .022, .014]) + np.array([.62, .27, .075]) * np.exp(-np.maximum(up, 0) / .10)[..., None]
        ang = np.arctan2(up - sy, right - sx); ray = .5 + .5 * np.sin(ang * 28 + .8 * np.sin(ang * 5))
        base = base + np.array([.75, .40, .12]) * (np.exp(-np.maximum(disc - R, 0) / .11) * (.62 + .17 * ray))[..., None]
        face = np.clip((R - disc) / .0016, 0, 1); shade = .80 + .20 * np.clip((up - sy) / R * .5 + .5, 0, 1)
        skyc = base * (1 - face[..., None]) + np.array([1.0, .80, .42]) * (shade * face)[..., None]
        warp = (up + .020 * np.sin(right * 21) + .010 * cloud(4, 6, 12) * .5) / .034
        band = np.clip(1 - np.abs(warp % 1 - .5) / .19, 0, 1) ** .7 * np.clip(.5 + .8 * cloud(3, 9, 31), 0, 1) * np.exp(-((up - .10) / .085) ** 2)
        skyc = skyc * (1 - .62 * band[..., None]) + np.array([.34, .13, .045]) * .62 * band[..., None]
        img = np.where(sky[..., None], skyc, c)
    wisps = np.clip(cloud(3, 14, 9) * .5 - .15, 0, 1) * np.exp(-((up - .13) / .09) ** 2) * sky
    img = img * (1 - .55 * wisps[..., None]) + (tint * 1.1) * .55 * wisps[..., None]
    a = np.clip(a * (1 + .10 * cloud(5, 26, 4)[..., None] * (a < .97)), 0, 1)
    img = img * (1 - a) + tint * a
    img = 1 - (1 - np.clip(img, 0, 1)) * (1 - glow * ((.42 if name != 'gerhana' else .1 * (np.hypot(right - sx, up - sy) > .0305)) * np.exp(-r / .085) + (.16 if name != 'gerhana' else .1) * np.exp(-r / .3))[..., None])
    if name == 'lentera': img = lanterns(img, w, h)
    # Fokus ada di panggung: latar sedikit kabur, lalu butiran halus supaya gradasinya tidak bergaris.
    img = cv2.GaussianBlur(img.astype(np.float32), (0, 0), w / 2560 * 1.5)
    img += rng.normal(0, .006, (h, w, 1))
    cv2.imwrite(f'{out}/{name}.png', (np.clip(img, 0, 1) * 255).astype(np.uint8)[:, :, ::-1])

if __name__ == '__main__':
    preview = '--preview' in sys.argv
    models, out, *names = [a for a in sys.argv[1:] if a != '--preview']
    for n in names or LOOKS:
        scene(n, models, out, *((960, 480, 12) if preview else (2560, 1280, 28)))
        finish(n, out)
