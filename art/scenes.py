"""Merender meja dan bidak untuk latar beranda, transparan, supaya Jaka bisa digambar langsung di antaranya.

Pakai: python scenes.py model.blend keluaran [--preview]
"""
import sys
from pieces import *

# "Partai Abadi", Anderssen lawan Kieseritzky, London 1851: posisi sebelum 23. Be7 skakmat.
IMMORTAL = ['r.bk...r', 'p..p.pNp', 'n..B.n..', '.p.NP..P', '......P.', '...P....', 'P.P.K...', 'q.....b.']

# Kamera ini harus sama dengan bingkai "meja" di src/client/jaka/stage.ts. Satu satuan di sini = 0,021 m.
def hero(models, out):
    s = reset(64)
    M = load_models(models)
    sq = 2.62
    lightw, darkw = material('l', 'wood', '#e2bd88', '#c4955a', rough=.3, coat=.5), material('d', 'wood', '#7d4a27', '#532d15', rough=.3, coat=.5)
    for m in (lightw, darkw):
        for n in m.node_tree.nodes:
            if n.type == 'MAPPING': n.inputs['Scale'].default_value = (1.3, .07, 1)
    white, black = material('w', 'wood', '#e9c68f', '#c18c4c', rough=.24), material('b', 'wood', '#33201a', '#120a07', rough=.2)
    rng = np.random.default_rng(4)
    for f in range(8):
        for r in range(8):
            ox, oy = rng.uniform(-60, 60, 2); h = sq / 2 - .006
            me = bpy.data.meshes.new('t'); me.from_pydata([(ox - h, oy - h, 0), (ox + h, oy - h, 0), (ox + h, oy + h, 0), (ox - h, oy + h, 0)], [], [(0, 1, 2, 3)])
            me.materials.append(darkw if (f + r) % 2 == 0 else lightw)
            o = bpy.data.objects.new('t', me); o.location = ((f - 3.5) * sq - ox, (r - 3.5) * sq - oy, 0); bpy.context.collection.objects.link(o)
    rim = box((8 * sq + 2.4, 8 * sq + 2.4, .7), (0, 0, -.36)); rim.data.materials.append(material('rim', 'wood', '#4a2917', '#2b160b', rough=.3))
    table = box((260, 120, .5), (0, 27.4 - 60, -1)); table.data.materials.append(material('t', 'wood', '#2c1c13', '#1a100b', rough=.62, coat=0))
    at = lambda f, r: ((f - 3.5) * sq, (r - 3.5) * sq, 0)
    pieces = []
    for i, row in enumerate(IMMORTAL):
        for f, c in enumerate(row):
            if c == '.': continue
            turn = math.radians(rng.uniform(-14, 14)) + (math.pi if c == 'n' else 0)
            pieces.append(put(M[c.lower()], white if c.isupper() else black, at(f, 7 - i), turn))
    # Jaka sendiri digambar langsung oleh aplikasi, di antara kedua gambar ini.
    world((.35, .42, .5), .12)
    light((-18, -8, 46), (0, 0, 0), 14, 30000, (1, .93, .84)); light((34, 6, 22), (0, 0, 1.5), 9, 9000, (.78, .88, 1)); light((-26, 30, 20), (0, 0, 1.5), 8, 7000, (1, .86, .7))
    cam = camera((0, -76.2, 25), (0, 0, 25), lens=30, shift=(-.2, -265 / 2400))
    cam.data.clip_end = 1000
    w, h = 2400, 1200
    if PREVIEW: w, h, s.cycles.samples = w // 3, h // 3, 24
    render(f'{out}/hero-meja.png', w, h, True)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o not in pieces: o.is_holdout = True
    render(f'{out}/hero-bidak.png', w, h, True)

def icon(models, out):
    """Bidak kuda kayu untuk ikon aplikasi."""
    reset(56).view_settings.view_transform = 'Khronos PBR Neutral'
    bpy.context.scene.view_settings.look = 'None'
    put(load_models(models)['n'], material('w', 'wood', '#e9c085', '#b97f40', rough=.22, coat=.8)).rotation_euler = (0, 0, math.radians(28))
    world((.6, .64, .7), .35)
    light((-5, -6, 7), (0, 0, 1.4), 3, 560); light((6, -3, 4), (0, 0, 1.4), 2.5, 220, (1, .9, .8)); light((3, 6, 6), (0, 0, 2), 2, 600); light((-5, 4, 4), (0, 0, 2), 2, 380)
    camera((0, -14, 3.6), (0, 0, 1.46), lens=128)
    render(f'{out}/ikon.png', 720, 720, True)

if __name__ == '__main__':
    PREVIEW = '--preview' in sys.argv
    folders = [a for a in sys.argv[1:] if a != '--preview']
    hero(*folders)
    icon(*folders)
