"""Studio photo virtuel : fond sombre, sol réfléchissant, boîtes à lumière, caméra."""

import math

import bpy
from mathutils import Vector


def _aire(nom, pos, cible, puissance, taille, couleur=(1, 1, 1), taille_y=None):
    l = bpy.data.lights.new(nom, "AREA")
    l.energy = puissance
    l.color = couleur
    l.shape = "RECTANGLE" if taille_y else "SQUARE"
    l.size = taille
    if taille_y:
        l.size_y = taille_y
    o = bpy.data.objects.new(nom, l)
    bpy.context.scene.collection.objects.link(o)
    o.location = Vector(pos)
    o.rotation_euler = (Vector(cible) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    return o


def decor():
    sc = bpy.context.scene
    monde = bpy.data.worlds.new("studio")
    sc.world = monde
    monde.use_nodes = True
    nt = monde.node_tree
    nt.nodes.clear()
    sortie = nt.nodes.new("ShaderNodeOutputWorld")
    fond = nt.nodes.new("ShaderNodeBackground")
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rampe = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(coord.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], rampe.inputs["Fac"])
    cr = rampe.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.010, 0.011, 0.014, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.10, 0.11, 0.14, 1)
    for pos, col in ((0.06, (0.030, 0.032, 0.040, 1)), (0.30, (0.009, 0.010, 0.013, 1))):
        e = cr.elements.new(pos)
        e.color = col
    nt.links.new(rampe.outputs["Color"], fond.inputs["Color"])
    fond.inputs["Strength"].default_value = 1.0
    nt.links.new(fond.outputs[0], sortie.inputs[0])

    # sol
    me = bpy.data.meshes.new("sol")
    n, r = 96, 14.0
    vs = [(0, 0, 0)] + [(r * math.cos(math.tau * i / n), r * math.sin(math.tau * i / n), 0)
                        for i in range(n)]
    me.from_pydata(vs, [], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])
    m = bpy.data.materials.new("sol_studio")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.006, 0.0065, 0.008, 1)
    p.inputs["Roughness"].default_value = 0.20
    p.inputs["IOR"].default_value = 1.35
    me.materials.append(m)
    sol = bpy.data.objects.new("sol", me)
    sc.collection.objects.link(sol)
    sol.location.z = -0.001

    cible = (0.0, 0.0, 0.55)
    _aire("toit", (0.1, 0.1, 2.55), cible, 42, 2.6, (1.0, 0.97, 0.93), 0.9)
    _aire("cle_droite", (1.7, -2.3, 1.75), cible, 70, 1.3, (1.0, 0.95, 0.88))
    _aire("remplissage", (-2.4, -1.5, 0.75), cible, 18, 1.6, (0.72, 0.82, 1.0))
    _aire("contre_bleu", (-2.1, 1.7, 1.30), cible, 90, 0.35, (0.30, 0.55, 1.0), 1.6)
    _aire("contre_rouge", (1.9, 1.8, 1.05), cible, 60, 0.30, (1.0, 0.22, 0.10), 1.4)
    _aire("bande_droite", (-0.2, -2.6, 0.55), (0.0, 0.0, 0.55), 16, 3.2, (1.0, 1.0, 1.0), 0.22)
    _aire("cle_gauche", (0.9, 2.5, 1.55), cible, 34, 1.3, (0.95, 0.96, 1.0))
    _aire("face_avant", (3.0, -0.4, 0.9), cible, 22, 0.8, (0.9, 0.93, 1.0))
    return sol


def camera(position, cible, focale=62.0, ouverture=None):
    sc = bpy.context.scene
    cam = sc.camera
    if cam is None:
        c = bpy.data.cameras.new("camera")
        cam = bpy.data.objects.new("camera", c)
        sc.collection.objects.link(cam)
        sc.camera = cam
    cam.location = Vector(position)
    cam.rotation_euler = (Vector(cible) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = focale
    cam.data.sensor_width = 36
    if ouverture:
        cam.data.dof.use_dof = True
        cam.data.dof.focus_distance = (Vector(cible) - Vector(position)).length
        cam.data.dof.aperture_fstop = ouverture
    else:
        cam.data.dof.use_dof = False
    return cam


def reglages(largeur, hauteur, echantillons, seuil=0.02):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.device = "CPU"
    c.samples = echantillons
    c.use_adaptive_sampling = True
    c.adaptive_threshold = seuil
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.max_bounces = 7
    c.diffuse_bounces = 2
    c.glossy_bounces = 4
    c.transmission_bounces = 6
    c.transparent_max_bounces = 16
    c.sample_clamp_indirect = 6.0
    c.caustics_reflective = False
    c.caustics_refractive = False
    sc.render.resolution_x = largeur
    sc.render.resolution_y = hauteur
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.15


def rendre(chemin):
    bpy.context.scene.render.filepath = chemin
    bpy.ops.render.render(write_still=True)
