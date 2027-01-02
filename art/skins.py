"""Merender papan dan bidak untuk setiap skin. Pakai: python skins.py model.blend keluaran [skin ...]"""
import os
import random
import sys
from pieces import *

W, PL, MA, ME, GR = 'wood', 'plain', 'marble', 'metal', 'granite'
# papan: (jenis, terang, dasar) dan (jenis, gelap, dasar); bidak: argumen material()
SKINS = {
    'jati':      dict(board=[(W, '#e6c594', '#cfa468'), (W, '#94602f', '#6d411d')], w=dict(kind=W, a='#efcf9c', b='#cf9c5c'), b=dict(kind=W, a='#43271b', b='#1b0e09')),
    'pandan':    dict(board=[(PL, '#e9e8d2', None), (PL, '#567f52', None)], w=dict(kind=PL, a='#f3ead2', rough=.34, coat=.3), b=dict(kind=PL, a='#1b1c1d', rough=.3, coat=.4)),
    'banda':     dict(board=[(PL, '#dde4e8', None), (PL, '#4b708f', None)], w=dict(kind=PL, a='#f6f4ee', rough=.3, coat=.5), b=dict(kind=PL, a='#1d2b3a', rough=.28, coat=.6)),
    'parang':    dict(board=[(W, '#dcb98a', '#c1935a'), (W, '#5f2c1e', '#3a170f')], w=dict(kind=W, a='#f0d6aa', b='#d6a869'), b=dict(kind=W, a='#7c2a1b', b='#42110b')),
    'candi':     dict(board=[(MA, '#eceae6', '#b9b6b1'), (MA, '#7f868c', '#b4babf')], w=dict(kind=MA, a='#f4f2ee', b='#c3bdb4', rough=.16), b=dict(kind=MA, a='#1a1c1f', b='#6d7278', rough=.14)),
    'bromo':     dict(board=[(GR, '#cfc6b8', '#bdb2a1'), (GR, '#6e6257', '#594e44')], w=dict(kind=ME, a='#e3e5e8', rough=.24), b=dict(kind=ME, a='#8f5327', rough=.27)),
    'bima':      dict(board=[(GR, '#a9b4c4', '#97a3b5'), (GR, '#26324a', '#1a2438')], w=dict(kind=PL, a='#eef1f6', rough=.12, coat=1), b=dict(kind=ME, a='#23479a', rough=.25)),
    'majapahit': dict(board=[(MA, '#efe6d2', '#cfb377'), (MA, '#1f4a3d', '#c09a4a')], w=dict(kind=ME, a='#e8b84a', rough=.2), b=dict(kind=PL, a='#111214', rough=.12, coat=1)),
    # Koleksi Shop dan Magic Roulette
    'gading':    dict(board=[(PL, '#e9e1d0', None), (MA, '#46474b', '#77746e')], w=dict(kind=MA, a='#f6eedd', b='#dccdb0', rough=.14), b=dict(kind=ME, a='#4d5157', rough=.3)),
    'merapi':    dict(board=[(GR, '#b3a698', '#8f8175'), (MA, '#2a2221', '#a8482a')], w=dict(kind=MA, a='#e6dccb', b='#a89682', rough=.2), b=dict(kind=MA, a='#1c1615', b='#c4532a', rough=.16)),
    'mutiara':   dict(board=[(MA, '#efe9e2', '#d8c8bd'), (MA, '#8c7b78', '#c9b6ae')], w=dict(kind=PL, a='#f5efe8', rough=.1, coat=1), b=dict(kind=ME, a='#8a6a6c', rough=.22)),
    # Hadiah tingkat koleksi: pualam berurat emas, petaknya ditatah garis emas, dan kaki bidaknya bercincin emas.
    'mataram':   dict(board=[(MA, '#e0d7c5', '#cdb88f'), (MA, '#25262a', '#5d4f35')], tatah=True, w=dict(kind=MA, a='#f8f4ec', b='#d9ae5c', rough=.12, coat=1), b=dict(kind=MA, a='#141518', b='#8a6a35', rough=.1, coat=1), cincin=True),
    # Tiket Musim 1, jalur gratis: cokelat sogan bertatah garis emas.
    'sogan':     dict(board=[(MA, '#e6d6b6', '#d3bb8c'), (W, '#4a2a17', '#2c160b')], tatah=True, w=dict(kind=MA, a='#f3e6ca', b='#d9c193', rough=.18), b=dict(kind=W, a='#4b2a18', b='#1f0e07')),
}
# Bagian bidak yang dilapisi emas, menurut tingginya.
CINCIN = [(.27, .53), (.605, .72)]
# Proporsi khusus petak kecil: badan dipendekkan dan kepala dilebarkan supaya jenis bidak langsung terbaca.
# bidak: (tinggi leher, skala badan, lebar kepala)
FIT = {'p': (1.45, .68, 1.2), 'n': (2.86, .95, 1.0), 'b': (1.80, .50, 1.3), 'r': (1.80, .85, 1.12), 'q': (2.10, .60, 1.26), 'k': (2.30, .50, 1.28)}


def fit(me, k):
    neck, body, head = FIT[k]
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    z = co[:, 2]
    t = np.clip((z - .7) / (neck - .7), 0, 1)
    co[:, :2] *= (1 + (head - 1) * t * t * (3 - 2 * t))[:, None]
    co[:, 2] = np.minimum(z, .66) + (np.clip(z, .66, neck) - .66) * body + np.maximum(z - neck, 0)
    me.vertices.foreach_set('co', co.ravel())
    me.update()


def board(name, out):
    s = reset(32)
    s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
    rnd = random.Random(name)
    mats = [material(f'm{i}', k, a, b, rough=.5, coat=.15, scale=.55 if k == W else .8) for i, (k, a, b) in enumerate(SKINS[name]['board'])]
    for m in mats:  # serat kayu papan memanjang ke atas
        for n in m.node_tree.nodes:
            if n.type == 'MAPPING' and SKINS[name]['board'][0][0] == W:
                n.inputs['Scale'].default_value = (3.4, .16, 1)
    for f in range(8):
        for r in range(8):
            h = .4965
            ox, oy = rnd.uniform(-40, 40), rnd.uniform(-40, 40)
            v = np.array([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)]) + (ox, oy, 0)
            me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], [(0, 1, 2, 3)]); me.materials.append(mats[(f + r + 1) % 2 == 0 and 1 or 0])
            o = bpy.data.objects.new('t', me); o.location = (f - 3.5 - ox, r - 3.5 - oy, 0); bpy.context.collection.objects.link(o)
    back = box((9, 9, .1), (0, 0, -.06)); back.data.materials.append(material('b', PL, '#1a120d', rough=1, coat=0))
    world((1, 1, 1), .78)
    light((-5, 6, 9), (0, 0, 0), 6, 230)
    camera((0, 0, 10), (0, 0, 0), ortho=8)
    render(f'{out}/{name}-board.png', 1600, 1600)
    if SKINS[name].get('tatah'): inlay(f'{out}/{name}-board.png')


def inlay(file):
    """Garis emas tipis di dalam tiap petak dan permata kecil di tiap pertemuan petak."""
    k, big = 2, Image.open(file).convert('RGB')
    n = big.width; c = n // 8; mask = Image.new('L', (n * k, n * k)); d = ImageDraw.Draw(mask)
    for f in range(8):
        for r in range(8):
            x, y, m, q = f * c * k, r * c * k, 17 * k, 13 * k
            a, b = (x + m, y + m), (x + c * k - m, y + c * k - m)
            pts = [(a[0] + q, a[1]), (b[0] - q, a[1]), (b[0] - q, a[1] + q), (b[0], a[1] + q), (b[0], b[1] - q), (b[0] - q, b[1] - q), (b[0] - q, b[1]), (a[0] + q, b[1]), (a[0] + q, b[1] - q), (a[0], b[1] - q), (a[0], a[1] + q), (a[0] + q, a[1] + q)]
            d.line([*pts, pts[0]], fill=255, width=2 * k, joint='curve')
    for f in range(1, 8):
        for r in range(1, 8):
            x, y, s = f * c * k, r * c * k, 9 * k
            d.polygon([(x, y - s), (x + s, y), (x, y + s), (x - s, y)], fill=255)
    mask = np.asarray(mask.resize((n, n), Image.LANCZOS), np.float32)[..., None] / 255
    yy, xx = np.mgrid[0:n, 0:n]; shine = (.5 + .5 * np.sin((xx + yy) / 46))[..., None]
    gold = np.array([150, 104, 40]) * (1 - shine) + np.array([240, 204, 130]) * shine
    img = np.asarray(big, np.float32); under = np.roll(mask, (2, 2), (0, 1))
    img = img * (1 - .45 * under * (1 - mask)); img = img * (1 - mask * .9) + gold * mask * .9
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(file)


def pieces(name, models, out):
    s = reset(28)
    s.render.use_persistent_data = True
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    M = load_models(models)
    floor = box((30, 30, .02), (0, 0, -.01)); floor.is_shadow_catcher = True
    world((.62, .66, .72), .42)
    light((-5, -6, 9), (0, 0, 1), 4, 620)
    light((6, -5, 3), (0, 0, 1.4), 3, 170, (1, .93, .86))
    light((4, 6, 6), (0, 0, 2), 2.5, 900)
    light((-6, 4, 4), (0, 0, 2), 2.5, 420)
    e, view = math.radians(19), 3.86
    mid = 1.62
    camera((0, -20 * math.cos(e), mid + 20 * math.sin(e)), (0, 0, mid), ortho=view)
    for color in 'wb':
        mat = material(color, **SKINS[name][color])
        gold = material(color + 'emas', ME, '#e3ae55', rough=.2)
        for k, me in M.items():
            o = put(me, mat, turn=math.radians(12) if k == 'n' else math.radians(8))
            fit(o.data, k)
            if SKINS[name].get('cincin'):
                o.data.materials.append(gold)
                for p in o.data.polygons:
                    if any(a < p.center[2] < b for a, b in CINCIN): p.material_index = 1
            render(f'{out}/{name}-{color}{k}.png', 288, 288, True)
            bpy.data.objects.remove(o)


if __name__ == '__main__':
    models, out, *names = sys.argv[1:]
    for n in names or SKINS:
        if not os.path.exists(f'{out}/{n}-board.png'): board(n, out)
        pieces(n, models, out)
