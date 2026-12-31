"""Décor et prises de vue : hangar sombre, cercle orange au sol et grand nom ORVANE 1er sur les murs."""
import numpy as np
import bpy
import moteur
import outils
from mathutils import Vector
from outils import (R, T, appliquer, boite, cyl, fusion, objet, prisme, repere, texte)
import shapely

C = 'Decor'

VUES = {
    # nom : (caméra, visée, focale, ouverture, ouverture du capot en degrés, mur qui porte le nom)
    'avant': ((6.35, -3.30, 1.16), (.16, .02, .70), 56, 11., 0, 150),
    'profil': ((.02, -8.3, 1.02), (-.04, 0, .74), 56, 11., 0, 90),
    'arriere': ((-6.25, -3.40, 1.30), (-.14, .02, .84), 56, 11., 0, 30),
    'face': ((7.6, -.35, .98), (0, 0, .74), 62, 11., 0, 180),
    'capot': ((4.55, -1.80, 2.02), (1.22, .02, .93), 45, 11., 62, 150),
    'pneu': ((2.62, -2.62, .66), (1.40, -.86, .36), 62, 7., 0, 90),
    'moteur': ((2.70, 1.28, .90), (1.38, .02, .425), 48, 8., 0, 180),
    'moteur-coupe': ((2.34, -1.34, .60), (1.40, -.03, .435), 47, 9., 0, 150),
}


def matiere_sol():
    m = bpy.data.materials.new('Decor sol')
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    co = nt.nodes.new('ShaderNodeTexCoord')
    n1, n2 = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value, n1.inputs['Detail'].default_value = 1.1, 8
    n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = 26, 6
    for n in (n1, n2):
        nt.links.new(co.outputs['Object'], n.inputs['Vector'])
    s = [x for x in n1.outputs if x.type == 'VALUE'][0]
    s2 = [x for x in n2.outputs if x.type == 'VALUE'][0]
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = .35, .68
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = .13, .34
    nt.links.new(s, r.inputs['Value'])
    nt.links.new(r.outputs['Result'], b.inputs['Roughness'])
    c = nt.nodes.new('ShaderNodeMapRange')
    c.inputs['From Min'].default_value, c.inputs['From Max'].default_value = .3, .7
    c.inputs['To Min'].default_value, c.inputs['To Max'].default_value = .012, .034
    nt.links.new(s, c.inputs['Value'])
    nt.links.new(c.outputs['Result'], b.inputs['Base Color'])
    bu = nt.nodes.new('ShaderNodeBump')
    bu.inputs['Strength'].default_value, bu.inputs['Distance'].default_value = .06, .004
    nt.links.new(s2, bu.inputs['Height'])
    nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])
    return m


def _mat(nom, c, rug, metal=0., em=0.):
    m = bpy.data.materials.new('Decor ' + nom)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rug
    b.inputs['Metallic'].default_value = metal
    if em:
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = em
    outils._mat[nom] = m
    return nom


def lampe(nom, pos, vers, taille, force, coul=(1, 1, 1), visible=False):
    l = bpy.data.lights.new(nom, 'AREA')
    l.shape, (l.size, l.size_y), l.energy, l.color = 'RECTANGLE', taille, force, coul
    o = bpy.data.objects.new(nom, l)
    o.location = pos
    o.rotation_euler = (Vector(vers) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    outils.coll(C).objects.link(o)
    o.visible_camera = visible
    return o


def decor(s):
    _mat('sol', (.02, .02, .02), .3)
    outils._mat['sol'] = matiere_sol()
    _mat('mur', (.020, .021, .024), .55)
    _mat('mur_clair', (.045, .047, .052), .5)
    _mat('orange', (.80, .22, .012), .45)
    _mat('blanc_sol', (.55, .55, .55), .45)
    _mat('neon', (.80, .88, 1.), .4, 0, 5.5)
    _mat('lettre_blanche', (.75, .75, .75), .4, 0, .55)
    _mat('lettre_rouge', (.75, .012, .016), .4, 0, 1.1)
    objet('Sol', (np.array([(-16, -16, 0), (16, -16, 0), (16, 16, 0), (-16, 16, 0.)]), [[0, 1, 2, 3]]), 'sol', C)
    cercle = lambda r: shapely.Point(0, 0).buffer(r, 128)
    objet('Cercle.orange', prisme(cercle(3.38).difference(cercle(3.28)), .0005, .002, 0), 'orange', C)
    objet('Cercle.blanc', prisme(cercle(4.30).difference(cercle(4.16)), .0, .05, .01), 'blanc_sol', C)
    # murs : douze pans inclinés, nervures, néons
    ray, n = 9.6, 12
    for k in range(n):
        a = 360 / n * k
        m = R('Z', a) @ T(ray, 0, 0) @ R('Y', 7)
        l = 2 * ray * np.tan(np.pi / n) + .1
        objet(f'Mur.{k}', appliquer(boite(.15, l, 7.4, .03, 2, (0, 0, 3.5)), m), 'mur', C)
        objet(f'Mur.nervures.{k}', fusion(*[appliquer(boite(.10, .16, 7.2, .02, 2, (-.10, y, 3.5)), m) for y in np.linspace(-l / 2 + .25, l / 2 - .25, 5)]), 'mur_clair', C)
        if k in (0, 2, 4, 8, 10):
            objet(f'Mur.neon.{k}', appliquer(boite(.05, .055, 5.6, .01, 1, (-.20, 0, 3.2)), m @ R('X', 16 if k % 4 else -16)), 'neon', C)
    objet('Plafond', prisme(cercle(ray + .5), 6.4, 6.5, 0), 'mur', C)
    # le nom, en grand, derrière la voiture pour chaque prise de vue
    for a in sorted({v[5] for v in VUES.values()}):
        k = a
        m = R('Z', a) @ T(ray - .55, 0, {90: 2.42, 30: 2.34}.get(a, 2.55)) @ R('Y', 7) @ repere((0, 0, 0), (0, -1, 0), (0, 0, 1), (-1, 0, 0))
        h = .56 if a == 90 else .50
        w = outils.largeur_texte('ORVANE', h, 1.08)
        w2 = outils.largeur_texte('1er', h, 1.)
        tot = w + w2 + h * .75
        texte(f'Mur.nom.{k}', 'ORVANE', h, m @ T(-tot / 2 + w / 2), .09, 'lettre_blanche', C, espace=1.08)
        texte(f'Mur.nom.1er.{k}', '1er', h, m @ T(tot / 2 - w2 / 2), .09, 'lettre_rouge', C)
    # lumières : grandes boîtes au-dessus et sur les côtés, pour de longs reflets sur la tôle
    lampe('Boite.dessus', (0, 0, 4.6), (0, 0, 0), (5.6, 1.5), 330, (1, .98, .95))
    lampe('Boite.cote.D', (.3, -5.2, 3.3), (0, 0, .7), (6.2, 1.2), 210, (.92, .96, 1))
    lampe('Boite.cote.G', (.3, 5.2, 3.3), (0, 0, .7), (6.2, .85), 170, (.92, .96, 1))
    lampe('Boite.avant', (5.6, .4, 3.4), (1.2, 0, .6), (3.0, .8), 120, (1, .97, .93))
    lampe('Boite.arriere', (-5.6, -.4, 3.4), (-1.2, 0, .6), (3.0, .8), 120, (1, .97, .93))
    for k, a in enumerate((30, 90, 150, 270)):       # rasants sur les murs
        p = np.array(R('Z', a) @ [ray - 2.4, 0, .5, 1])[:3]
        q = np.array(R('Z', a) @ [ray, 0, 2.6, 1])[:3]
        lampe(f'Rasant.{k}', p, q, (5., .3), 70, (.75, .86, 1))
    lampe('Baladeuse.capot', (2.15, 0, 1.72), (1.30, 0, .55), (1.1, .35), 26, (1, .97, .93))
    lampe('Baladeuse.pneu', (2.75, -2.15, 1.75), (1.36, -.9, .33), (1.2, .5), 34, (1, .98, .95))
    lampe('Baladeuse.moteur', (2.6, 1.6, 1.9), (1.38, 0, .45), (1.4, .5), 42, (1, .98, .95))
    lampe('Baladeuse.moteur-coupe', (2.5, -1.7, 1.5), (1.38, 0, .42), (1.4, .6), 46, (1, .98, .95))
    # socle du moteur seul
    objet('Socle', appliquer(cyl(.62, .0, .135, 128, 'Z', .012), T(1.36)), 'mur_clair', C)
    objet('Socle.anneau', prisme(cercle(.56).difference(cercle(.545)), .135, .1365, 0), 'orange', C, matrice=T(1.36))
    objet('Socle.cale', fusion(*[boite(.05, .24, .03, .006, centre=(1.36 + x, 0, .148)) for x in (-.16, .16)]), 'mur_clair', C)
    objet('Pied', fusion(boite(.022, .16, .135, .004, centre=(1.36 + .274, 0, .2025)), boite(.10, .20, .014, .004, centre=(1.36 + .274, 0, .142)),
                         boite(.022, .07, .160, .004, centre=(1.36 - .258, 0, .2150)), boite(.10, .20, .014, .004, centre=(1.36 - .258, 0, .142))), 'orange', C)
    w = bpy.data.worlds.new('Orvane')
    s.world = w
    w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .36, .48, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .035
    for nom, (cam, vis, foc, ouv, _, _) in VUES.items():
        c = bpy.data.cameras.new('Camera.' + nom)
        o = bpy.data.objects.new('Camera.' + nom, c)
        outils.coll('Cameras').objects.link(o)
        o.location = cam
        o.rotation_euler = (Vector(vis) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
        c.lens, c.clip_start = foc, .02
        c.dof.use_dof, c.dof.aperture_fstop, c.dof.focus_distance = True, ouv, (Vector(vis) - Vector(cam)).length * (.80 if max(cam) > 4 else .93)
    reglages(s)
    cadrer(s, 'avant')


def cadrer(s, nom):
    """Choisit une prise de vue : caméra, capot, et le mur qui porte le nom."""
    ob = bpy.data.objects
    s.camera = ob['Camera.' + nom]
    ob['Capot.charniere'].rotation_euler.y = -np.radians(VUES[nom][4])
    seul = nom.startswith('moteur')
    for c in ('Carrosserie', 'Chassis', 'Roues', 'Interieur'):
        bpy.data.collections[c].hide_render = seul
    ec = bpy.data.collections['Ecorche']
    ec.hide_render = ec.hide_viewport = nom != 'moteur-coupe'
    for o in bpy.data.collections['Moteur'].objects:
        o.hide_render = nom == 'moteur-coupe' and o.name.startswith(moteur.CACHEES)
    for o in ob:
        if o.name.startswith('Socle'):
            o.hide_render = o.hide_viewport = not seul or (o.name == 'Socle.cale' and nom != 'moteur')
        if o.name == 'Pied':
            o.hide_render = o.hide_viewport = nom != 'moteur-coupe'
        if o.name.startswith('Baladeuse.'):
            o.hide_render = o.name != 'Baladeuse.' + nom
        if o.name.startswith('Mur.nom.'):
            o.hide_render = o.hide_viewport = not o.name.endswith(f'.{VUES[nom][5]}')


def reglages(s, echantillons=80):
    s.render.engine = 'CYCLES'
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 3840, 2160, 100
    s.render.image_settings.file_format = 'PNG'
    c = s.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = echantillons, True, .02
    c.use_denoising = True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 10, 3, 5, 6, 16
    c.sample_clamp_indirect = 6
    c.caustics_reflective = c.caustics_refractive = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = .35
