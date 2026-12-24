"""Merender maskot Jaka (transparan) dan latar beranda. Pakai: python scenes.py model.blend keluaran [jaka|hero|heromobile ...]"""
import sys
from pieces import *
from mathutils import Vector

def crown(gold, parent, loc, tilt):
    def pts(R, Z, a):
        k = np.clip((Z - .16) / .14, 0, 1)
        return R, Z - .16 * k * (0.5 + 0.5 * np.cos(7 * a)) ** .8
    c = lathe('crown', [bead(.05, .05, .30, .035), flare(.05, .265, .34, .36, 1.4)], .338, pts, rings=260)
    s = [c]
    for i in range(7):
        a = (2 * i + 1) * math.pi / 7
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.042, location=(.365 * math.cos(a), .365 * math.sin(a), .355), segments=24, ring_count=16)
        s.append(smooth(bpy.context.object))
    c = join(s, 'crown')
    c.data.materials.clear(); c.data.materials.append(gold)
    c.matrix_world = parent @ Matrix.Translation(loc) @ tilt
    return c

def collar(gold, parent):
    c = lathe('collar', [bead(.92, .07, .74, .06)], 1.0, rings=300)
    c.data.materials.append(gold)
    c.matrix_world = parent
    return c

def jaka(M, wood, gold, pose=Matrix(), hat=False):
    put(M['n'], wood).matrix_world = pose
    ring = lathe('ring', [bead(.40, .035, .925, .03)], .45, rings=240)
    ring.data.materials.append(gold); ring.matrix_world = pose
    if hat:
        crown(gold, pose, (-.05, 0, 2.40), Matrix.Rotation(math.radians(-6), 4, 'Y'))

def mascot(models, out):
    R = lambda d, ax: Matrix.Rotation(math.radians(d), 4, ax)
    poses = {  # putaran, kemiringan, mahkota
        'santai': (R(28, 'Z'), False), 'pikir': (R(8, 'Z') @ R(-9, 'Y'), False), 'senang': (R(34, 'Z') @ R(7, 'Y'), True),
        'kaget': (R(58, 'Z') @ R(8, 'Y'), False), 'sedih': (Matrix.Translation((1.2, 0, .93)) @ R(20, 'Z') @ R(-84, 'Y'), False),
    }
    for name, (pose, hat) in poses.items():
        reset(56).view_settings.view_transform = 'Khronos PBR Neutral'
        bpy.context.scene.view_settings.look = 'None'
        M = load_models(models)
        wood, gold = material('w', 'wood', '#e9c085', '#b97f40', rough=.22, coat=.8), material('g', 'metal', '#e9b949', rough=.18)
        floor = box((30, 30, .02), (0, 0, -.01)); floor.is_shadow_catcher = True
        jaka(M, wood, gold, pose, hat)
        world((.6, .64, .7), .35)
        light((-5, -6, 7), (0, 0, 1.4), 3, 560); light((6, -3, 4), (0, 0, 1.4), 2.5, 220, (1, .9, .8)); light((3, 6, 6), (0, 0, 2), 2, 600); light((-5, 4, 4), (0, 0, 2), 2, 380)
        camera((0, -14, 3.6), (0, 0, 1.46), lens=128)
        render(f'{out}/jaka-{name}.png', 720, 720, True)

# "Partai Abadi", Anderssen lawan Kieseritzky, London 1851: posisi sebelum 23. Be7 skakmat.
IMMORTAL = ['r.bk...r', 'p..p.pNp', 'n..B.n..', '.p.NP..P', '......P.', '...P....', 'P.P.K...', 'q.....b.']

def hero(models, out, mobile=False):
    s = reset(64)
    M = load_models(models)
    sq = 2.62
    lightw, darkw = material('l', 'wood', '#e2bd88', '#c4955a', rough=.3, coat=.5), material('d', 'wood', '#7d4a27', '#532d15', rough=.3, coat=.5)
    for m in (lightw, darkw):
        for n in m.node_tree.nodes:
            if n.type == 'MAPPING': n.inputs['Scale'].default_value = (1.3, .07, 1)
    white, black, gold = material('w', 'wood', '#e9c68f', '#c18c4c', rough=.24), material('b', 'wood', '#33201a', '#120a07', rough=.2), material('g', 'metal', '#e9b949', rough=.18)
    rng = np.random.default_rng(4)
    for f in range(8):
        for r in range(8):
            ox, oy = rng.uniform(-60, 60, 2); h = sq / 2 - .006
            me = bpy.data.meshes.new('t'); me.from_pydata([(ox - h, oy - h, 0), (ox + h, oy - h, 0), (ox + h, oy + h, 0), (ox - h, oy + h, 0)], [], [(0, 1, 2, 3)])
            me.materials.append(darkw if (f + r) % 2 == 0 else lightw)
            o = bpy.data.objects.new('t', me); o.location = ((f - 3.5) * sq - ox, (r - 3.5) * sq - oy, 0); bpy.context.collection.objects.link(o)
    rim = box((8 * sq + 2.4, 8 * sq + 2.4, .7), (0, 0, -.36)); rim.data.materials.append(material('rim', 'wood', '#4a2917', '#2b160b', rough=.3))
    table = box((200, 200, .1), (0, 0, -.8)); table.data.materials.append(material('t', 'plain', '#0f1216', rough=.35, coat=.2))
    at = lambda f, r: ((f - 3.5) * sq, (r - 3.5) * sq, 0)
    for i, row in enumerate(IMMORTAL):
        for f, c in enumerate(row):
            # Raja dan pion di latar depan dilewati karena menutupi Jaka.
            if c == '.' or c == 'K' or (f, i) in ((3, 3), (3, 5)): continue
            turn = math.radians(rng.uniform(-14, 14)) + (math.pi if c == 'n' else 0)
            put(M[c.lower()], white if c.isupper() else black, at(f, 7 - i), turn)
    # Jaka di petak d5, menghadap sedikit ke penonton.
    x, y, _ = at(3, 4)
    wall = box((300, .1, 120), (0, 90, 0)); wall.data.materials.append(material('wall', 'plain', '#0c0e11', rough=1, coat=0))
    jaka(M, white, gold, Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(30), 4, 'Z'), False)
    world((.35, .42, .5), .10)
    light((-9, -4, 13), (x, y, 1), 4, 3000, (1, .93, .84)); light((14, 10, 9), (x, y, 1.5), 5, 2600, (.78, .88, 1)); light((-14, 12, 7), (x, y, 1.5), 4, 1500, (1, .86, .7))
    if mobile:
        cam = camera((x + 3.6, y - 13.5, 4.4), (x - .25, y, 1.9), lens=72)
    else:
        cam = camera((x + 2.6, y - 12.5, 3.7), (x - 3.0, y, 1.6), lens=50)
    cam.data.dof.use_dof, cam.data.dof.aperture_fstop = True, .32
    cam.data.dof.focus_distance = (Vector((x - .3, y - .3, 1.7)) - cam.location).length
    w, h = (1080, 1200) if mobile else (2400, 1200)
    if PREVIEW: w, h, s.cycles.samples = w // 3, h // 3, 24
    render(f'{out}/{"hero-mobile" if mobile else "hero"}.png', w, h)

if __name__ == '__main__':
    PREVIEW = '--preview' in sys.argv
    models, out, *jobs = [a for a in sys.argv[1:] if a != '--preview']
    for j in jobs or ['jaka', 'hero', 'heromobile']:
        mascot(models, out) if j == 'jaka' else hero(models, out, j == 'heromobile')
