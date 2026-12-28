"""Merender ikon aplikasi. Pakai: python scenes.py model.blend keluaran"""
import sys
from pieces import *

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
    icon(*sys.argv[1:])
