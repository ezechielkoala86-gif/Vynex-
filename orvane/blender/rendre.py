"""Rend les images 4K à partir de orvane-1er.blend.

    python rendre.py avant arriere profil          -> rendus/orvane-1er-avant.png …
    python rendre.py --essai avant                 -> petite image de contrôle
"""
import os
import sys
import time

import bpy

import studio

ICI = os.path.dirname(os.path.abspath(__file__))


def preparer(nom):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ICI, '..', 'orvane-1er.blend'))
    bpy.ops.preferences.addon_enable(module='cycles')
    s = bpy.context.scene
    studio.cadrer(s, nom)
    return s


def rendre(nom, sortie, essai=False, ech=None):
    s = preparer(nom)
    if essai:
        s.render.resolution_percentage = 25 if essai is True else essai
        s.cycles.samples = 24
    else:
        s.cycles.samples = ech or 28      # le débruiteur fait le reste ; 80 pour une image encore plus fine, trois fois plus longue
    s.render.filepath = sortie
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(nom, f'{time.time() - t:.0f} s', flush=True)


if __name__ == '__main__':
    essai = '--essai' in sys.argv
    for n in [a for a in sys.argv[1:] if not a.startswith('--')] or list(studio.VUES):
        rendre(n, os.path.abspath(os.path.join(ICI, '..', 'rendus', f'orvane-1er-{n}.png')) if not essai else f'/tmp/orvane-essai-{n}.png', essai)
