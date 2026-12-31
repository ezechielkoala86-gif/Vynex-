"""Prépare le décor de la page 3D à partir de orvane-1er.blend : panorama du hangar, reflets, sol avec l'ombre de la voiture.

    python decor_web.py panorama reflets sol       -> web/decor/*.jpg

Les images gardent les fortes lumières : pixel = (lumière / MAX) ** 1/4.
"""
import os
import sys

import bpy
import numpy as np
from PIL import Image

import outils
import studio
from outils import R, T, repere, texte

ICI = os.path.dirname(os.path.abspath(__file__))
MAX = 32.
VOITURE = ('Carrosserie', 'Chassis', 'Roues', 'Interieur', 'Moteur')


def noms():
    """Le nom sur trois murs, pour qu'il soit visible en tournant autour de la voiture."""
    for o in bpy.data.objects:
        if o.name.startswith('Mur.nom.'):
            o.hide_render = True
    for m in bpy.data.materials:
        if m.name.startswith('Decor '):
            outils._mat[m.name[6:]] = m
    for a in (30, 150, 270):
        m = R('Z', a) @ T(9.05, 0, 2.5) @ R('Y', 7) @ repere((0, 0, 0), (0, -1, 0), (0, 0, 1), (-1, 0, 0))
        w, w2 = outils.largeur_texte('ORVANE', .5, 1.08), outils.largeur_texte('1er', .5, 1.)
        tot = w + w2 + .375
        texte(f'Web.nom.{a}', 'ORVANE', .5, m @ T(-tot / 2 + w / 2), .09, 'lettre_blanche', 'Decor', espace=1.08)
        texte(f'Web.nom.1er.{a}', '1er', .5, m @ T(tot / 2 - w2 / 2), .09, 'lettre_rouge', 'Decor')


def rendre(nom):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ICI, '..', 'orvane-1er.blend'))
    bpy.ops.preferences.addon_enable(module='cycles')
    s = bpy.context.scene
    studio.cadrer(s, 'avant')
    noms()
    for c in VOITURE:
        bpy.data.collections[c].hide_render = nom != 'sol'
    cam = bpy.data.cameras.new('Web')
    o = bpy.data.objects.new('Web', cam)
    s.collection.objects.link(o)
    s.camera = o
    if nom == 'sol':
        for c in VOITURE:
            for q in bpy.data.collections[c].objects:
                q.visible_camera = False
        cam.type, cam.ortho_scale = 'ORTHO', 9.
        o.location, l, h, ech, qual = (0, 0, 5.5), 2048, 2048, 40, 86
    else:
        cam.type, cam.panorama_type = 'PANO', 'EQUIRECTANGULAR'
        o.location, o.rotation_euler = (0, 0, 1.25 if nom == 'panorama' else .8), (np.pi / 2, 0, -np.pi / 2)
        l, h, ech, qual = (4096, 2048, 28, 80) if nom == 'panorama' else (1024, 512, 40, 88)
        for q in bpy.data.objects:
            if q.type == 'LIGHT':
                q.visible_camera = nom == 'reflets'
    s.render.resolution_x, s.render.resolution_y, s.cycles.samples = l, h, ech
    s.render.image_settings.file_format = 'OPEN_EXR'
    f = f'/tmp/orvane-{nom}.exr'
    s.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f)
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(l * h * im.channels, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(h, l, im.channels)[::-1, :, :3]
    print(nom, 'max', a.max(), 'médiane', np.median(a))
    d = os.path.join(ICI, '..', 'web', 'decor')
    os.makedirs(d, exist_ok=True)
    Image.fromarray(np.uint8(np.clip(a / MAX, 0, 1) ** .25 * 255 + .5)).save(os.path.join(d, nom + '.jpg'), quality=qual, subsampling=0, optimize=True)


if __name__ == '__main__':
    for n in sys.argv[1:] or ('panorama', 'reflets', 'sol'):
        rendre(n)
