"""Turbo de l'Orvane 1er : une seule pièce 3D, avec le nom ORVANE 1er sur le couvercle du compresseur.

    python turbo.py    -> turbo-orvane-1er.glb (à mettre dans ton jeu) et turbo-apercu.png

Dimensions : environ 18 cm de long, 12 cm de large. L'axe du turbo est l'axe Z en Blender, Y dans le fichier GLB.
"""
import math
import os

import bpy

ICI = os.path.dirname(os.path.abspath(__file__))
POLICE = os.path.join(ICI, '..', 'polices', 'Michroma-Regular.ttf')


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


def lisser(o):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
    return o


def cylindre(nom, rayon, longueur, axe, pos, m, sommets=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sommets, radius=rayon, depth=longueur, location=pos)
    o = bpy.context.object
    if axe == 'X':
        o.rotation_euler = (0, math.radians(90), 0)
    elif axe == 'Y':
        o.rotation_euler = (math.radians(90), 0, 0)
    o.data.materials.append(m)
    o.name = nom
    return lisser(o)


def tore(nom, grand, petit, pos, m):
    bpy.ops.mesh.primitive_torus_add(major_radius=grand, minor_radius=petit, major_segments=72, minor_segments=16, location=pos)
    o = bpy.context.object
    o.data.materials.append(m)
    o.name = nom
    return lisser(o)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    alu = mat('Aluminium', (.72, .73, .75), metal=1., rugosite=.3)
    fonte = mat('Fonte noire', (.03, .03, .035), metal=.4, rugosite=.55)
    rouge = mat('Rouge Orvane', (.55, .02, .03), rugosite=.3, vernis=1.)
    chrome = mat('Chrome', (.88, .89, .9), metal=1., rugosite=.1)
    lettre = mat('Lettres rouges', (.6, .02, .03), rugosite=.3, vernis=.6)
    pieces = []

    # corps central rouge, axe Z
    pieces.append(cylindre('Corps.central', .042, .09, 'Z', (0, 0, 0), rouge))
    # compresseur (aluminium, côté haut) et turbine (fonte, côté bas)
    pieces.append(cylindre('Compresseur.carter', .075, .05, 'Z', (0, 0, .07), alu))
    pieces.append(cylindre('Turbine.carter', .07, .055, 'Z', (0, 0, -.072), fonte))
    # couvercle du compresseur, plat, avec le nom
    pieces.append(cylindre('Couvercle', .062, .006, 'Z', (0, 0, .1), alu))
    # arrivée d'air et sortie d'échappement
    pieces.append(cylindre('Entree.air', .03, .07, 'X', (.09, 0, .07), alu))
    pieces.append(cylindre('Sortie.echappement', .036, .07, 'X', (-.09, 0, -.072), fonte))
    # bride et tuyau d'huile
    pieces.append(cylindre('Bride.huile', .02, .02, 'Z', (0, .048, 0), chrome))
    pieces.append(cylindre('Tuyau.huile', .007, .09, 'Y', (.02, .09, -.02), chrome, 24))
    pieces.append(tore('Bague.compresseur', .07, .004, (0, 0, .095), chrome))

    # axe et roues : aubes du compresseur (8) et de la turbine (10)
    pieces.append(cylindre('Axe', .005, .24, 'Z', (0, 0, 0), chrome, 16))
    for i in range(8):
        a = i / 8 * 2 * math.pi
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * .03, math.sin(a) * .03, .07))
        b = bpy.context.object
        b.scale = (.028, .006, .02)
        b.rotation_euler = (0, 0, a + .5)
        b.data.materials.append(alu)
        b.name = f'Aube.compresseur.{i}'
        pieces.append(b)
    for i in range(10):
        a = i / 10 * 2 * math.pi
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * .032, math.sin(a) * .032, -.072))
        b = bpy.context.object
        b.scale = (.03, .005, .026)
        b.rotation_euler = (0, 0, a - .6)
        b.data.materials.append(fonte)
        b.name = f'Aube.turbine.{i}'
        pieces.append(b)

    # le nom, sur le couvercle du compresseur
    police = bpy.data.fonts.load(POLICE)
    bpy.ops.object.text_add(location=(0, 0, .1045))
    t = bpy.context.object
    t.data.body = 'ORVANE 1er'
    t.data.font = police
    t.data.size = .02
    t.data.extrude = .001
    t.data.align_x = 'CENTER'
    t.data.align_y = 'CENTER'
    t.data.space_character = 1.1
    t.data.materials.append(lettre)
    bpy.ops.object.convert(target='MESH')
    t.name = 'Nom.ORVANE_1er'
    pieces.append(t)

    bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 0))
    racine = bpy.context.object
    racine.name = 'Turbo.ORVANE_1er'
    for p in pieces:
        p.parent = racine
    bpy.ops.object.select_all(action='SELECT')
    sortie = os.path.join(ICI, 'turbo-orvane-1er.glb')
    bpy.ops.export_scene.gltf(filepath=sortie, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('exporté :', sortie, os.path.getsize(sortie) // 1024, 'Ko')

    # aperçu
    bpy.ops.object.light_add(type='AREA', location=(.4, -.5, .5))
    bpy.context.object.data.energy = 35
    bpy.context.object.data.size = .6
    bpy.ops.object.light_add(type='AREA', location=(-.5, .2, .3))
    bpy.context.object.data.energy = 25
    bpy.ops.object.camera_add(location=(.28, -.36, .2), rotation=(math.radians(70), 0, math.radians(38)))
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
    sc.render.filepath = os.path.join(ICI, 'turbo-apercu.png')
    bpy.ops.render.render(write_still=True)
    print('aperçu :', sc.render.filepath)


if __name__ == '__main__':
    main()
