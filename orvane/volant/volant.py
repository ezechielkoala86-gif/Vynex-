"""Volant de l'Orvane 1er, une seule pièce 3D, avec le nom ORVANE 1er sur le moyeu.

    python volant.py    -> volant-orvane-1er.glb (à mettre dans ton jeu) et volant-apercu.png

Dimensions : diamètre 38 cm, comme un vrai volant. Axe de rotation : Z (le volant tourne dans le plan XY).
"""
import math
import os

import bpy

ICI = os.path.dirname(os.path.abspath(__file__))
POLICE = os.path.join(ICI, '..', 'polices', 'Michroma-Regular.ttf')


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(nom, couleur, metal=0., rugosite=.5, vernis=0.):
    m = bpy.data.materials.new(nom)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*couleur, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rugosite
    if vernis:
        b.inputs['Coat Weight'].default_value = vernis
        b.inputs['Coat Roughness'].default_value = .05
    return m


def ranger(o, m):
    o.data.materials.append(m)
    return o


def lisser(o):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
    return o


def main():
    vider()
    cuir = mat('Cuir', (.012, .012, .014), rugosite=.7)
    rouge = mat('Rouge Orvane', (.55, .02, .03), rugosite=.3, vernis=1.)
    chrome = mat('Chrome', (.85, .86, .88), metal=1., rugosite=.12)
    lettre = mat('Lettres blanches', (.9, .92, .95), metal=.5, rugosite=.25)
    parts = []

    # jante ovale en cuir : tore légèrement aplati
    bpy.ops.mesh.primitive_torus_add(major_radius=.17, minor_radius=.02, major_segments=96, minor_segments=24, location=(0, 0, 0))
    jante = lisser(bpy.context.object)
    jante.scale = (1, 1.12, 1)
    jante.data.materials.append(cuir)
    jante.name = 'Jante'
    parts.append(jante)

    # trois branches : rouges, avec un liseré chrome
    for a in (90, 210, 330):
        rad = math.radians(a)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(rad) * .105, math.sin(rad) * .105, 0))
        br = bpy.context.object
        br.scale = (.17, .036, .016)
        br.rotation_euler = (0, 0, rad)
        br.data.materials.append(rouge)
        br.name = f'Branche.{a}'
        parts.append(br)

    # moyeu rouge, bord chrome
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=.07, depth=.02, location=(0, 0, 0))
    moyeu = bpy.context.object
    moyeu.data.materials.append(rouge)
    moyeu.name = 'Moyeu'
    parts.append(moyeu)

    bpy.ops.mesh.primitive_torus_add(major_radius=.07, minor_radius=.004, major_segments=72, minor_segments=8)
    anneau = lisser(bpy.context.object)
    anneau.data.materials.append(chrome)
    anneau.name = 'Anneau.chrome'
    parts.append(anneau)

    # le nom, sur les deux faces du moyeu
    police = bpy.data.fonts.load(POLICE)
    for face, sens in (('avant', 1), ('arriere', -1)):
        bpy.ops.object.text_add(location=(0, 0, 0))
        t = bpy.context.object
        t.data.body = 'ORVANE 1er'
        t.data.font = police
        t.data.size = .019
        t.data.extrude = .002
        t.data.align_x = 'CENTER'
        t.data.align_y = 'CENTER'
        t.data.space_character = 1.1
        t.scale = (1, 1, 1)
        t.location = (0, 0, .011 * sens)
        if sens < 0:
            t.rotation_euler = (0, math.radians(180), 0)
        t.data.materials.append(lettre)
        bpy.ops.object.convert(target='MESH')
        t.name = f'Nom.{face}'
        parts.append(t)

    # tout ensemble, sous un seul objet parent, centré
    bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 0))
    racine = bpy.context.object
    racine.name = 'Volant.ORVANE_1er'
    for p in parts:
        p.parent = racine
    bpy.ops.object.select_all(action='DESELECT')

    # export pour un jeu : une seule pièce, en mètres, Y en haut pour les moteurs 3D
    bpy.ops.object.select_all(action='SELECT')
    sortie = os.path.join(ICI, 'volant-orvane-1er.glb')
    bpy.ops.export_scene.gltf(filepath=sortie, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('exporté :', sortie, os.path.getsize(sortie) // 1024, 'Ko')

    # aperçu rapide
    bpy.ops.object.light_add(type='AREA', location=(.3, -.5, .8))
    bpy.context.object.data.energy = 60
    bpy.context.object.data.size = .6
    bpy.ops.object.light_add(type='AREA', location=(-.6, -.2, .5))
    bpy.context.object.data.energy = 18
    bpy.ops.object.camera_add(location=(0, -.14, .82), rotation=(math.radians(8), 0, 0))
    cam = bpy.context.object
    bpy.context.scene.camera = cam
    bpy.context.scene.world = bpy.data.worlds.new('Fond')
    bpy.context.scene.world.use_nodes = True
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.08, .09, .11, 1)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = 800, 600
    sc.render.filepath = os.path.join(ICI, 'volant-apercu.png')
    bpy.ops.render.render(write_still=True)
    print('aperçu :', sc.render.filepath)


if __name__ == '__main__':
    main()
