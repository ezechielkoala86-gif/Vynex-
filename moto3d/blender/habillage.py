"""Carrosserie, éclairage, radiateur, échappement et faisceau."""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from outils import (MATS, TAU, V, anneau, arrondi, boite, boulon, catmull, cercle, couronne_boulons,
                    cylindre, fusion, groupe, helice, loft, maillage, miroir_y, objet, prisme,
                    raccords, revolution, rot_y, sphere, tore, transforme, tube)
from roues import AVANT, ARRIERE

# ------------------------------------------------------------------ réservoir

# x, demi-largeur, z bas, z épaule, z sommet, demi-largeur du dos
SECTIONS_RESERVOIR = [
    (-0.205, 0.080, 0.792, 0.820, 0.845, 0.040),
    (-0.150, 0.092, 0.775, 0.855, 0.890, 0.048),
    (-0.085, 0.098, 0.765, 0.905, 0.955, 0.055),
    (-0.010, 0.140, 0.775, 0.950, 1.000, 0.078),
    (0.085, 0.176, 0.800, 0.962, 1.022, 0.095),
    (0.180, 0.170, 0.826, 0.962, 1.018, 0.092),
    (0.262, 0.135, 0.852, 0.950, 0.996, 0.076),
    (0.325, 0.082, 0.872, 0.930, 0.958, 0.048),
]


def section_reservoir(x, w, zb, ze, zs, wd):
    demi = [(0.0, zs + 0.000), (wd * 0.55, zs - 0.002), (wd, zs - 0.016),
            (w * 0.93, ze), (w, ze - 0.030), (w * 0.90, (zb + ze) / 2 - 0.010),
            (w * 0.66, zb + 0.006), (w * 0.30, zb), (0.0, zb)]
    pts = [V(x, y, z) for y, z in demi]
    pts += [V(x, -y, z) for y, z in reversed(demi[1:-1])]
    return pts


def reservoir():
    geo = loft([section_reservoir(*s) for s in SECTIONS_RESERVOIR])
    objet("reservoir", (geo, "peinture_rouge"), "carrosserie", "Réservoir d'essence", subdiv=2,
          eclate=(0, 0, 0.66), angle_vif=60)
    # bande carbone sur le dos
    bande = []
    for x, w, zb, ze, zs, wd in SECTIONS_RESERVOIR[1:-1]:
        bande.append([V(x, y, zs + dz) for y, dz in ((0.034, -0.0012), (0.015, 0.0030),
                                                    (-0.015, 0.0030), (-0.034, -0.0012),
                                                    (-0.015, -0.008), (0.015, -0.008))])
    objet("dos_reservoir", (loft(bande), "carbone"), "carrosserie", "Protection de réservoir carbone",
          subdiv=2, uv=9.0, eclate=(0, 0, 0.84), angle_vif=60)
    c = V(0.150, 0, 1.018)
    objet("bouchon_reservoir", [
        (cylindre(c, c + V(0.001, 0, 0.012), 0.043, 48, chanfrein=0.004), "acier_noir"),
        (cylindre(c + V(0, 0, 0.012), c + V(0.001, 0, 0.018), 0.030, 48, chanfrein=0.003), "alu_brosse"),
        (cylindre(c + V(0, 0, 0.018), c + V(0.001, 0, 0.021), 0.008, 16), "acier_noir")],
        "carrosserie", "Bouchon de réservoir aviation", eclate=(0, 0, 0.98))
    couronne_boulons(c + V(0, 0, 0.013), (0, 0, 1), 0.0365, 7, "carrosserie", 0.0034, "titane_or",
                     eclate=(0, 0, 0.98))


# ------------------------------------------------------------- selle et coque

def nappe(sections, fn):
    return loft([fn(*s) for s in sections])


def selle():
    def sec(x, w, zb, zt):
        demi = [(0.0, zt), (w * 0.55, zt - 0.002), (w * 0.92, zt - 0.012), (w, zt - 0.028),
                (w * 0.92, zb), (w * 0.4, zb - 0.004), (0.0, zb - 0.004)]
        pts = [V(x, y, z) for y, z in demi]
        return pts + [V(x, -y, z) for y, z in reversed(demi[1:-1])]

    s = [(-0.405, 0.108, 0.806, 0.862), (-0.335, 0.118, 0.800, 0.846), (-0.260, 0.100, 0.796, 0.842),
         (-0.190, 0.078, 0.806, 0.856), (-0.130, 0.060, 0.842, 0.884)]
    objet("selle", (loft([sec(*p) for p in s]), "cuir"), "carrosserie", "Selle pilote", subdiv=2,
          eclate=(-0.04, 0, 0.62), angle_vif=60)
    for y in (-0.062, 0.062):
        pts = [V(x, y * (w / 0.11), zt - 0.0085) for x, w, zb, zt in s[:4]]
        objet(f"surpiqure_{'g' if y > 0 else 'd'}", (tube(pts, 0.0017, 6), "couture"), "carrosserie",
              "Surpiqûre", eclate=(-0.04, 0, 0.66))
    s2 = [(-0.640, 0.052, 0.916, 0.945), (-0.565, 0.070, 0.900, 0.936), (-0.485, 0.078, 0.880, 0.920),
          (-0.445, 0.070, 0.868, 0.904)]
    objet("selle_passager", (loft([sec(*p) for p in s2]), "cuir"), "carrosserie", "Selle passager",
          subdiv=2, eclate=(-0.22, 0, 0.66), angle_vif=60)


def coque_arriere():
    def sec(x, w, zb, zt, creux):
        demi = [(0.0, zt - creux), (w * 0.55, zt - creux * 0.6), (w * 0.86, zt), (w, zt - 0.014),
                (w * 0.90, zb + 0.014), (w * 0.62, zb), (0.0, zb + 0.012)]
        pts = [V(x, y, z) for y, z in demi]
        return pts + [V(x, -y, z) for y, z in reversed(demi[1:-1])]

    s = [(-0.150, 0.060, 0.775, 0.838, 0.020), (-0.240, 0.138, 0.752, 0.835, 0.030),
         (-0.360, 0.132, 0.762, 0.852, 0.030), (-0.470, 0.116, 0.800, 0.897, 0.026),
         (-0.590, 0.092, 0.846, 0.926, 0.018), (-0.700, 0.060, 0.890, 0.942, 0.008),
         (-0.775, 0.026, 0.912, 0.944, 0.002)]
    objet("coque_arriere", (loft([sec(*p) for p in s]), "peinture_rouge"), "carrosserie",
          "Coque arrière", subdiv=2, eclate=(-0.34, 0, 0.44), angle_vif=60)
    # ouïes carbone et filet blanc
    for cote in (-1, 1):
        lame = prisme([(-0.245, 0.790), (-0.400, 0.792), (-0.575, 0.858), (-0.470, 0.838),
                       (-0.300, 0.822)], 0.006, (0, 0, 0))
        vs = [V(v.x, cote * (interp(v.x, [(-0.575, 0.104), (-0.47, 0.124), (-0.36, 0.138),
                                           (-0.245, 0.142)]) + v.y * cote), v.z) for v in lame[0]]
        objet(f"ouie_{'g' if cote > 0 else 'd'}", ((vs, lame[1]), "carbone"), "carrosserie",
              "Ouïe latérale carbone", uv=9.0, biseau=0.002, eclate=(-0.34, cote * 0.20, 0.44))
        filet = [V(x, cote * y, z) for x, y, z in ((-0.200, 0.128, 0.832), (-0.360, 0.136, 0.842),
                                                    (-0.470, 0.119, 0.884), (-0.600, 0.092, 0.915),
                                                    (-0.720, 0.053, 0.934))]
        objet(f"filet_{'g' if cote > 0 else 'd'}", (tube(filet, 0.0032, 8), "filet_blanc"),
              "carrosserie", "Filet de décoration", eclate=(-0.34, cote * 0.12, 0.44))
    # feu arrière
    geo = [tube([(-0.760, -0.040, 0.915), (-0.790, -0.018, 0.922), (-0.794, 0.0, 0.922),
                 (-0.790, 0.018, 0.922), (-0.760, 0.040, 0.915)], 0.0052, 10)]
    objet("feu_arriere", [(fusion(*geo), "led_rouge"),
                          (boite((-0.764, 0, 0.915), (0.020, 0.064, 0.018)), "noir_brillant")],
          "eclairage", "Feu arrière à LED", eclate=(-0.60, 0, 0.44))


def interp(x, table):
    table = sorted(table)
    if x <= table[0][0]:
        return table[0][1]
    for (a, va), (b, vb) in zip(table[:-1], table[1:]):
        if x <= b:
            return va + (vb - va) * (x - a) / (b - a)
    return table[-1][1]


def support_plaque():
    objet("support_plaque", (tube([(-0.640, 0.0, 0.862), (-0.760, 0.0, 0.790), (-0.840, 0.0, 0.680)],
                                  0.018, 14, ecrase=(1.0, 2.2)), "noir_mat"), "carrosserie",
          "Support de plaque", eclate=(-0.56, 0, 0.14))
    incl = rot_y(math.radians(18))
    c = V(-0.862, 0, 0.652)
    objet("plaque", (boite(c, (0.006, 0.170, 0.125), incl), "plaque"), "carrosserie",
          "Plaque d'immatriculation", biseau=0.002, eclate=(-0.66, 0, 0.12))
    texte("VX·V4·11", 0.030, "noir_mat", c + incl @ V(-0.0042, 0, 0), (-1, 0, 0), "plaque_texte",
          "carrosserie", "Immatriculation", eclate=(-0.67, 0, 0.12), incl=18)
    for s in (-1, 1):
        a, b = V(-0.800, s * 0.020, 0.735), V(-0.815, s * 0.105, 0.735)
        objet(f"clignotant_{'g' if s > 0 else 'd'}", [
            (tube([a, b], 0.0075, 10, lisse=0), "noir_mat"),
            (sphere(b + V(0, s * 0.012, 0), 0.016, 20, 10, (1.0, 1.7, 0.75)), "noir_brillant"),
            (tube([b + V(-0.014, -s * 0.006, 0), b + V(-0.017, s * 0.012, 0),
                   b + V(-0.012, s * 0.032, 0)], 0.0038, 8), "led_ambre")],
            "eclairage", "Clignotant arrière à LED", eclate=(-0.58, s * 0.26, 0.14))


# ------------------------------------------------------------------- lettrage

def texte(chaine, taille, matiere, position, normale, nom, groupe_nom, piece, eclate=(0, 0, 0),
          incl=0.0, epaisseur=0.0008, surface=None):
    cu = bpy.data.curves.new(nom, "FONT")
    cu.body = chaine
    cu.size = taille
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.extrude = epaisseur
    cu.resolution_u = 4
    for chemin in ("/usr/share/fonts/opentype/inter/InterDisplay-BlackItalic.otf",
                   "/usr/share/fonts/truetype/inter/InterDisplay-BlackItalic.ttf",
                   "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf"):
        try:
            cu.font = bpy.data.fonts.load(chemin, check_existing=True)
            break
        except RuntimeError:
            continue
    o = bpy.data.objects.new(nom + "_courbe", cu)
    bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    n = Vector(normale).normalized()
    haut = V(0, 0, 1)
    droite = haut.cross(n).normalized()
    haut = n.cross(droite)
    m = Matrix((droite, haut, n)).transposed().to_4x4()
    if incl:
        m = rot_y(math.radians(incl)) @ m
    me.transform(Matrix.Translation(Vector(position)) @ m)
    me.materials.clear()
    me.materials.append(MATS[matiere])
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = groupe(groupe_nom)
    ob["piece"] = piece
    ob["systeme"] = groupe_nom
    ob["eclate"] = [float(x) for x in eclate]
    if surface is not None:
        # on découpe finement puis on projette sur la carrosserie : pas de lettres qui flottent
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        for _ in range(3):
            longues = [e for e in bm.edges if e.calc_length() > 0.006]
            if not longues:
                break
            bmesh.ops.subdivide_edges(bm, edges=longues, cuts=1)
            bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        md = ob.modifiers.new("plaquage", "SHRINKWRAP")
        md.target = surface
        md.wrap_method = "PROJECT"
        md.use_project_x = md.use_project_z = False
        md.use_project_y = True
        md.use_negative_direction = md.use_positive_direction = True
        md.offset = 0.0012
        md.wrap_mode = "ABOVE_SURFACE"
    return ob


# ------------------------------------------------------- écopes et ailerons

def ecopes():
    for s in (-1, 1):
        c = "gauche" if s > 0 else "droite"
        ecl = (0.14, s * 0.72, 0.18)
        # panneau latéral : surface courbe entre deux contours
        haut = [(0.388, 0.168, 0.860), (0.300, 0.202, 0.892), (0.190, 0.205, 0.905),
                (0.080, 0.196, 0.900), (-0.020, 0.178, 0.876)]
        milieu = [(0.405, 0.176, 0.795), (0.300, 0.214, 0.805), (0.180, 0.218, 0.822),
                  (0.070, 0.206, 0.830), (-0.010, 0.182, 0.838)]
        bas = [(0.352, 0.162, 0.700), (0.270, 0.188, 0.700), (0.180, 0.194, 0.735),
               (0.085, 0.188, 0.778), (0.010, 0.176, 0.806)]
        anneaux = []
        for ligne in (haut, milieu, bas):
            anneaux.append([V(x, s * y, z) for x, y, z in ligne])
        colonnes = []
        for i in range(5):
            a, b, d = anneaux[0][i], anneaux[1][i], anneaux[2][i]
            ep = V(0, s * 0.007, 0)
            colonnes.append([a, b, d, d - ep, b - ep, a - ep])
        ecope = objet(f"ecope_{c}", (loft(colonnes), "peinture_rouge"), "carrosserie",
              "Écope de radiateur", subdiv=2, eclate=ecl, angle_vif=60)
        texte("FAUVE", 0.052, "filet_blanc", V(0.200, s * 0.2185, 0.842), (0.0, s, 0.06),
              f"lettrage_{c}", "carrosserie", "Lettrage FAUVE", eclate=(0.14, s * 0.76, 0.18),
              surface=ecope, epaisseur=0.0)
        texte("V4 · 1100", 0.020, "filet_blanc", V(0.160, s * 0.2120, 0.790), (0.0, s, -0.10),
              f"lettrage2_{c}", "carrosserie", "Lettrage V4 1100", eclate=(0.14, s * 0.76, 0.18),
              surface=ecope, epaisseur=0.0)
        # ailerons en carbone
        for k, (z0, env, corde) in enumerate(((0.752, 0.150, 0.105), (0.690, 0.118, 0.085))):
            profils = []
            for t, ch, dz, dx in ((0.0, corde, 0.0, 0.0), (0.5, corde * 0.85, 0.006, -0.014),
                                  (1.0, corde * 0.55, 0.020, -0.038)):
                y = s * (0.180 + env * t * 0.62)
                x0 = 0.345 - k * 0.030 + dx
                forme = [(0.0, 0.0), (-0.012, 0.0065), (-0.040, 0.0080), (-ch, 0.0016),
                         (-0.050, -0.0026), (-0.012, -0.0048)]
                profils.append([V(x0 + px, y, z0 + pz + dz - px * 0.16) for px, pz in forme])
            objet(f"aileron_{c}_{k}", (loft(profils), "carbone"), "carrosserie",
                  "Aileron aérodynamique carbone", uv=9.0, biseau=0.0012,
                  eclate=(0.30 + 0.05 * k, s * (0.92 + 0.08 * k), 0.10 - 0.08 * k))
        bout = [(0.335, 0.773), (0.210, 0.778), (0.196, 0.712), (0.285, 0.700)]
        objet(f"derive_{c}", (prisme(bout, 0.006, (0, s * 0.2745, 0)), "carbone"),
              "carrosserie", "Dérive d'aileron", biseau=0.002, uv=9.0, eclate=(0.34, s * 1.06, 0.08))


# ------------------------------------------------------------ tête et phare

def phare():
    def sec(x, w, zb, zt, chanf):
        zc = (zb + zt) / 2
        demi = [(0.0, zt), (w * 0.62, zt - 0.004), (w, zt - chanf), (w * 0.94, zc - 0.012),
                (w * 0.55, zb), (0.0, zb - 0.008)]
        pts = [V(x, y, z) for y, z in demi]
        return pts + [V(x, -y, z) for y, z in reversed(demi[1:-1])]

    s = [(0.500, 0.070, 0.868, 0.990, 0.030), (0.548, 0.096, 0.855, 0.985, 0.036),
         (0.595, 0.090, 0.852, 0.962, 0.040), (0.628, 0.070, 0.858, 0.936, 0.030)]
    objet("tete_de_fourche", (loft([sec(*p) for p in s], bouts=True), "peinture_rouge"),
          "carrosserie", "Tête de fourche", biseau=0.008, subdiv=1, eclate=(0.66, 0, 0.30),
          angle_vif=50)
    face = V(0.6295, 0, 0.897)
    objet("fond_phare", (prisme(arrondi(0, 0, 0.116, 0.058, 0.022, 5), 0.006, face, (0, 1, 0), (0, 0, 1)),
                         "noir_brillant"), "eclairage", "Bloc optique", biseau=0.002,
          eclate=(0.80, 0, 0.30))
    for y in (-0.026, 0.026):
        c = face + V(0.004, y, -0.008)
        objet(f"optique_{'g' if y > 0 else 'd'}", [
            (anneau(c, (1, 0, 0), 0.0175, 0.0135, 0.010, 32), "alu_poli"),
            (sphere(c, 0.0135, 24, 12, (0.55, 1, 1)), "verre"),
            (cylindre(c - V(0.004, 0, 0), c - V(0.001, 0, 0), 0.012, 24), "led_blanche")],
            "eclairage", "Projecteur à LED", eclate=(0.88, y * 2.0, 0.30))
    for s_ in (-1, 1):
        objet(f"feu_jour_{'g' if s_ > 0 else 'd'}", (tube(
            [(0.634, s_ * 0.004, 0.912), (0.633, s_ * 0.034, 0.921), (0.624, s_ * 0.066, 0.933),
             (0.600, s_ * 0.084, 0.946)], 0.0050, 10), "led_blanche"), "eclairage",
            "Feu de jour à LED", eclate=(0.92, s_ * 0.16, 0.34))
        objet(f"joue_phare_{'g' if s_ > 0 else 'd'}", (prisme(
            [(0.500, 0.868), (0.590, 0.846), (0.566, 0.822), (0.500, 0.838)], 0.005,
            (0, s_ * 0.070, 0)), "carbone"), "carrosserie", "Joue de phare carbone", uv=9.0,
            biseau=0.0015, eclate=(0.66, s_ * 0.24, 0.18))
    # saute-vent fumé
    profils = []
    for x, z, w in ((0.555, 0.984, 0.082), (0.515, 1.035, 0.072), (0.468, 1.080, 0.046)):
        ligne = []
        for i in range(9):
            a = -1 + i / 4
            ligne.append(V(x - 0.030 * a * a, a * w, z - 0.016 * a * a))
        profils.append(ligne + [p + V(-0.0035, 0, 0.0005) for p in reversed(ligne)])
    objet("saute_vent", (loft(profils), "verre_fume"), "carrosserie", "Saute-vent fumé", subdiv=1,
          eclate=(0.74, 0, 0.58), angle_vif=60)


def image_tableau():
    from PIL import Image, ImageDraw, ImageFont
    w, h = 512, 300
    im = Image.new("RGB", (w, h), (6, 8, 12))
    d = ImageDraw.Draw(im)

    def police(n):
        for c in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",):
            try:
                return ImageFont.truetype(c, n)
            except OSError:
                pass
        return ImageFont.load_default()

    for i in range(56):
        a0 = 150 + i * 240 / 56
        coul = (40, 190, 255) if i < 38 else (255, 170, 30) if i < 48 else (255, 35, 35)
        d.arc((46, 30, 466, 450), a0, a0 + 3.0, fill=coul, width=26)
    for k in range(0, 15, 2):
        a = math.radians(150 + k * 240 / 14)
        x, y = 256 + 160 * math.cos(a), 240 + 160 * math.sin(a)
        d.text((x, y), str(k), font=police(19), fill=(190, 200, 215), anchor="mm")
    d.text((256, 190), "N", font=police(92), fill=(60, 255, 130), anchor="mm")
    d.text((256, 258), "FAUVE V4", font=police(30), fill=(235, 240, 250), anchor="mm")
    d.text((70, 275), "MODE PISTE", font=police(17), fill=(255, 60, 60), anchor="mm")
    d.text((446, 275), "86 °C", font=police(19), fill=(170, 190, 210), anchor="mm")
    px = np.asarray(im.convert("RGBA"), dtype=np.float32)[::-1] / 255.0
    img = bpy.data.images.new("tableau_de_bord", w, h, alpha=True)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def tableau_de_bord():
    m = bpy.data.materials.new("ecran")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image_tableau()
    p.inputs["Base Color"].default_value = (0.01, 0.01, 0.01, 1)
    p.inputs["Roughness"].default_value = 0.08
    nt.links.new(tex.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 1.6
    MATS["ecran"] = m

    centre = V(0.468, 0, 1.040)
    n = V(-0.55, 0, 0.835).normalized()          # vers le pilote
    droite = V(0, -1, 0)
    haut = n.cross(droite).normalized()
    if haut.z < 0:
        haut = -haut
    mm = Matrix((droite, haut, n)).transposed().to_4x4()
    mm.translation = centre
    boitier = prisme(arrondi(0, 0, 0.130, 0.084, 0.012, 5), 0.022, (0, 0, -0.012), (1, 0, 0), (0, 1, 0))
    objet("tableau_boitier", (transforme(boitier, mm), "noir_brillant"), "electrique",
          "Tableau de bord TFT", biseau=0.003, eclate=(0.20, 0, 0.70))
    vs = [mm @ V(x, y, 0.0008) for x, y in ((-0.056, -0.034), (0.056, -0.034), (0.056, 0.034),
                                            (-0.056, 0.034))]
    o = objet("tableau_ecran", ((vs, [(0, 1, 2, 3)]), "ecran"), "electrique", "Écran TFT couleur",
              eclate=(0.20, 0, 0.74), lisse=False, recalcule=False)
    uv = o.data.uv_layers.new(name="UVMap")
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = c


# ------------------------------------------------------------------- garde-boue

def arc_garde_boue(nom, centre, rayon, a0, a1, demi, retombee, matiere, piece, eclate, n=22,
                   effile=True):
    anneaux = []
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + (a1 - a0) * t)
        f = 1.0 if not effile else max(0.35, math.sin(math.pi * (0.08 + 0.84 * t)) ** 0.5)
        ligne = []
        for k in range(9):
            u = -1 + k / 4
            r = rayon - retombee * (u * u) ** 1.2
            ligne.append(centre + V(math.cos(a) * r, u * demi * f, math.sin(a) * r))
        dessous = []
        for k in range(8, -1, -1):
            u = -1 + k / 4
            r = rayon - retombee * (u * u) ** 1.2 - 0.006
            dessous.append(centre + V(math.cos(a) * r, u * demi * f * 0.97, math.sin(a) * r))
        anneaux.append(ligne + dessous)
    objet(nom, (loft(anneaux), matiere), "carrosserie", piece, uv=9.0, eclate=eclate, angle_vif=50)


def garde_boue():
    arc_garde_boue("garde_boue_avant", AVANT, 0.338, 38, 150, 0.078, 0.036, "carbone",
                   "Garde-boue avant carbone", (0.40, 0, 0.46))
    for s in (-1, 1):
        patte = [(0.650, s * 0.072, 0.566), (0.655, s * 0.108, 0.520), (0.672, s * 0.118, 0.430)]
        objet(f"patte_garde_boue_{'g' if s > 0 else 'd'}", (tube(patte, 0.012, 10, ecrase=(0.5, 1.6)),
                                                          "carbone"), "carrosserie",
              "Patte de garde-boue", uv=9.0, eclate=(0.46, s * 0.22, 0.34))
    arc_garde_boue("garde_boue_arriere", ARRIERE, 0.352, 62, 128, 0.102, 0.050, "carbone",
                   "Lèche-roue carbone", (-0.34, 0, 0.16))
    # sabot sous le moteur (les tubes d'échappement restent visibles)
    profils = []
    for x, w, zb, h in ((0.335, 0.060, 0.195, 0.040), (0.240, 0.105, 0.140, 0.055),
                        (0.090, 0.122, 0.112, 0.052), (-0.070, 0.112, 0.112, 0.040),
                        (-0.140, 0.075, 0.130, 0.022)):
        demi = [(w, zb + h), (w * 0.92, zb + h * 0.45), (w * 0.62, zb + 0.004), (0.0, zb)]
        ligne = [V(x, y, z) for y, z in demi] + [V(x, -y, z) for y, z in reversed(demi[:-1])]
        profils.append(ligne + [p + V(0, -p.y * 0.05, 0.006) for p in reversed(ligne)])
    objet("sabot", (loft(profils), "peinture_noire"), "carrosserie", "Sabot moteur", subdiv=1,
          eclate=(0.08, 0, -0.52), angle_vif=50)


# -------------------------------------------------------------------- radiateur

def radiateur():
    centre = V(0.362, 0, 0.615)
    r = rot_y(math.radians(-14))
    loc = lambda x, y, z: centre + r @ V(x, y, z)
    ecl = (0.56, 0, -0.04)
    cadre_geo = []
    for y, z, ty, tz in ((0, 0.103, 0.300, 0.016), (0, -0.103, 0.300, 0.016)):
        cadre_geo.append(boite(loc(0, y, z), (0.040, ty, tz), r))
    for y in (-0.166, 0.166):
        cadre_geo.append(boite(loc(0, y, 0), (0.048, 0.034, 0.222), r))
    objet("radiateur_cadre", (fusion(*cadre_geo), "acier_noir"), "refroidissement",
          "Radiateur — boîtes à eau", biseau=0.006, eclate=ecl)
    ailettes = []
    for i in range(61):
        y = -0.147 + 0.0049 * i
        ailettes.append(boite(loc(0, y, 0), (0.022, 0.0011, 0.192), r))
    tubes = [boite(loc(0, 0, -0.088 + 0.0147 * k), (0.026, 0.296, 0.0026), r) for k in range(13)]
    objet("radiateur_faisceau", [(fusion(*ailettes), "ailettes"), (fusion(*tubes), "acier_noir")],
          "refroidissement", "Faisceau à ailettes", eclate=ecl)
    pales = [anneau(loc(-0.030, 0.060, 0), r @ V(1, 0, 0), 0.090, 0.082, 0.016, 48),
             cylindre(loc(-0.040, 0.060, 0), loc(-0.022, 0.060, 0), 0.024, 24, chanfrein=0.004)]
    for k in range(7):
        a = TAU * k / 7
        base = Matrix.Translation(loc(-0.030, 0.060, 0)) @ r @ Matrix.Rotation(a, 4, "X")
        pale = boite((0, 0, 0.052), (0.004, 0.030, 0.058), Matrix.Rotation(0.5, 4, "Z"))
        pales.append(transforme(pale, base))
    objet("ventilateur", (fusion(*pales), "noir_mat"), "refroidissement", "Ventilateur",
          eclate=(0.40, 0, -0.02))
    objet("bouchon_radiateur", (cylindre(loc(0, 0.120, 0.112), loc(0, 0.120, 0.128), 0.017, 20,
                                         chanfrein=0.004), "alu_poli"), "refroidissement",
          "Bouchon de radiateur", eclate=ecl)
    durites = [
        [loc(-0.020, -0.160, 0.085), (0.310, -0.150, 0.705), (0.245, -0.135, 0.655),
         (0.200, -0.112, 0.615)],
        [loc(-0.020, 0.160, -0.085), (0.300, 0.165, 0.470), (0.220, 0.155, 0.380),
         (0.150, 0.140, 0.345)],
        [(0.118, 0.140, 0.345), (0.060, 0.150, 0.450), (0.040, 0.140, 0.560), (-0.070, 0.118, 0.585),
         (-0.140, 0.112, 0.575)]]
    for i, chemin in enumerate(durites):
        objet(f"durite_eau_{i}", (tube(chemin, 0.0150, 16), "durite"), "refroidissement",
              "Durite de refroidissement", eclate=(0.34, 0.20 if i else -0.30, 0.10))
        colliers = []
        for p, q in ((chemin[0], chemin[1]), (chemin[-1], chemin[-2])):
            p, q = Vector(p), Vector(q)
            d = (q - p).normalized()
            colliers.append(anneau(p + d * 0.018, d, 0.0172, 0.0150, 0.009, 28, chanfrein=0.001))
        objet(f"colliers_{i}", (fusion(*colliers), "chrome"), "refroidissement", "Colliers",
              eclate=(0.34, 0.20 if i else -0.30, 0.10))


# ------------------------------------------------------------------ échappement

def tube_teinte(chemin, r, couleurs, groupe_nom, nom, piece, eclate):
    """Tube en titane avec la chauffe colorée près de la culasse."""
    path = catmull(chemin, 12)
    longueurs = [0.0]
    for a, b in zip(path[:-1], path[1:]):
        longueurs.append(longueurs[-1] + (b - a).length)
    total = longueurs[-1]
    parties, debut = [], 0
    for matiere, fin in couleurs:
        i = next((k for k, l in enumerate(longueurs) if l >= total * fin - 1e-9), len(path) - 1)
        i = max(i, debut + 1)
        parties.append((tube(path[debut:i + 1], r, 20, lisse=0, bouts=False), matiere))
        debut = i
    geo_brides = []
    for p, q in ((path[0], path[1]), (path[-1], path[-2])):
        d = (q - p).normalized()
        geo_brides.append(anneau(p + d * 0.006, d, r + 0.010, r - 0.002, 0.009, 32))
    parties.append((fusion(*geo_brides), "acier"))
    soudures = []
    for f in (0.34, 0.66):
        k = next(k for k, l in enumerate(longueurs) if l >= total * f)
        d = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
        soudures.append(tore(path[k], d, r, 0.0016, 28, 6))
    parties.append((fusion(*soudures), "titane_or"))
    objet(nom, parties, groupe_nom, piece, eclate=eclate, angle_vif=50)


def echappement():
    teintes = [("titane_bleu", 0.07), ("titane_violet", 0.14), ("titane_or", 0.27), ("titane", 1.0)]
    avant = {
        "g": [(0.232, 0.068, 0.530), (0.292, 0.072, 0.486), (0.308, 0.082, 0.370),
              (0.270, 0.092, 0.230), (0.160, 0.072, 0.158), (0.050, 0.020, 0.160),
              (-0.020, -0.050, 0.172)],
        "d": [(0.232, -0.048, 0.530), (0.292, -0.070, 0.488), (0.312, -0.095, 0.375),
              (0.272, -0.103, 0.232), (0.150, -0.102, 0.165), (0.030, -0.096, 0.165),
              (-0.030, -0.080, 0.175)]}
    arriere = {
        "g": [(-0.152, 0.048, 0.530), (-0.232, 0.052, 0.478), (-0.262, 0.030, 0.380),
              (-0.246, -0.010, 0.270), (-0.180, -0.040, 0.205), (-0.085, -0.055, 0.180),
              (-0.040, -0.064, 0.178)],
        "d": [(-0.152, -0.068, 0.530), (-0.228, -0.074, 0.482), (-0.276, -0.084, 0.385),
              (-0.266, -0.092, 0.275), (-0.200, -0.098, 0.205), (-0.110, -0.098, 0.182),
              (-0.050, -0.084, 0.176)]}
    for c, chemin in avant.items():
        tube_teinte(chemin, 0.0215, teintes, "echappement", f"collecteur_av_{c}",
                    "Collecteur avant en titane", (0.36, 0.14 if c == "g" else -0.36, -0.30))
    for c, chemin in arriere.items():
        tube_teinte(chemin, 0.0215, teintes, "echappement", f"collecteur_ar_{c}",
                    "Collecteur arrière en titane", (-0.30, 0.06 if c == "g" else -0.40, -0.34))
    chemin = [(-0.040, -0.076, 0.176), (-0.130, -0.110, 0.182), (-0.230, -0.138, 0.212),
              (-0.310, -0.162, 0.268), (-0.350, -0.170, 0.298)]
    objet("boite_collecteur", [(tube(chemin, 0.034, 28, rayon=lambda t: 0.030 + 0.010 * math.sin(math.pi * t)),
                                "titane"),
                               (fusion(*[tore(Vector(chemin[i]), Vector(chemin[i + 1]) - Vector(chemin[i - 1]),
                                              0.038, 0.0022, 32, 6) for i in (1, 3)]), "titane_or")],
          "echappement", "Collecteur 4-en-1", eclate=(-0.10, -0.62, -0.30))
    a, b = V(-0.345, -0.170, 0.295), V(-0.665, -0.196, 0.455)
    d = (b - a).normalized()
    corps = tube([a, a.lerp(b, 0.14), a.lerp(b, 0.40), b], 0.062, 40, lisse=6,
                 rayon=lambda t: 0.040 + 0.024 * min(1.0, t * 3.4), ecrase=(1.0, 1.08))
    cerclage = anneau(a.lerp(b, 0.60), d, 0.0705, 0.0630, 0.034, 48)
    embout = revolution([(0.066, -0.008), (0.071, 0.004), (0.068, 0.030), (0.052, 0.040),
                         (0.030, 0.038), (0.030, 0.000)], b, d, 48)
    sorties = []
    for s in (-1, 1):
        u = d.cross(V(0, 1, 0)).normalized()
        p = b + u * (s * 0.026)
        sorties.append(revolution([(0.0215, 0.020), (0.0240, 0.064), (0.0222, 0.068), (0.0190, 0.064),
                                   (0.0180, 0.015), (0.0, 0.015)], p, d, 32))
    patte = tube([a.lerp(b, 0.60) + V(0, 0.062, 0), (-0.500, -0.150, 0.470)], 0.009, 10, lisse=0)
    objet("silencieux", [(corps, "titane"), (cerclage, "carbone"), (embout, "carbone"),
                         (fusion(*sorties), "titane_bleu"), (patte, "acier_noir")],
          "echappement", "Silencieux double sortie titane", uv=9.0,
          eclate=(-0.36, -0.82, -0.16), angle_vif=40)


# ------------------------------------------------------------- finitions

def finitions():
    for s in (-1, 1):
        c = "gauche" if s > 0 else "droit"
        flanc = [(-0.225, 0.668), (-0.222, 0.790), (-0.300, 0.808), (-0.452, 0.812), (-0.386, 0.738),
                 (-0.268, 0.668)]
        objet(f"cache_lateral_{c}", (prisme(flanc, 0.007, (0, s * 0.121, 0)), "carbone"), "carrosserie",
            "Cache latéral carbone", uv=9.0, biseau=0.0025, eclate=(-0.16, s * 0.48, 0.20))
        for x, z in ((-0.240, 0.782), (-0.410, 0.796), (-0.266, 0.684)):
            boulon((x, s * 0.126, z), (0, s, 0), "carrosserie", 0.0045, "titane_or",
                   eclate=(-0.16, s * 0.48, 0.20))
    supports = [tube([(-0.720, 0.165, 0.350), (-0.790, 0.120, 0.520), (-0.812, 0.060, 0.600),
                      (-0.818, 0.000, 0.612)], 0.011, 10),
                tube([(-0.818, 0.000, 0.612), (-0.842, 0.000, 0.650)], 0.011, 10, lisse=0)]
    objet("bras_leche_roue", (fusion(*supports), "acier_noir"), "carrosserie",
          "Bras de lèche-roue", eclate=(-0.46, 0.34, 0.06))
    texte("V4 · 1100", 0.0165, "alu_poli", V(-0.010, -0.1082, 0.283), (0, -1, 0),
          "marquage_carter_d", "moteur", "Marquage moteur", eclate=(0, -0.10, -0.10),
          epaisseur=0.0012)
    texte("FAUVE V4", 0.0200, "alu_poli", V(0.000, 0.1082, 0.295), (0, 1, 0),
          "marquage_carter_g", "moteur", "Marquage moteur", eclate=(0, 0.10, -0.10),
          epaisseur=0.0012)


# ------------------------------------------------------------------- électrique

def electrique():
    objet("batterie", [(boite((-0.335, 0, 0.738), (0.125, 0.095, 0.070)), "noir_mat"),
                       (boite((-0.335, 0, 0.775), (0.110, 0.080, 0.006)), "caoutchouc"),
                       (cylindre((-0.295, 0.028, 0.775), (-0.295, 0.028, 0.788), 0.009, 12),
                        "raccord_rouge"),
                       (cylindre((-0.295, -0.028, 0.775), (-0.295, -0.028, 0.788), 0.009, 12),
                        "acier_noir")],
          "electrique", "Batterie lithium", biseau=0.008, eclate=(-0.10, 0, 0.36))
    objet("faisceau", (fusion(
        tube([(-0.295, 0.028, 0.788), (-0.200, 0.075, 0.775), (-0.050, 0.070, 0.745),
              (0.150, 0.075, 0.780), (0.330, 0.050, 0.850), (0.470, 0.030, 0.930)], 0.0060, 8),
        tube([(-0.295, -0.028, 0.788), (-0.230, -0.080, 0.740), (-0.180, -0.110, 0.620),
              (-0.130, -0.115, 0.525)], 0.0055, 8),
        tube([(-0.340, 0.020, 0.772), (-0.500, 0.040, 0.838), (-0.650, 0.020, 0.895),
              (-0.755, 0.000, 0.915)], 0.0040, 8)), "cable"), "electrique", "Faisceau électrique",
        eclate=(0, 0, 0.50))
    # fils d'allumage des bobines
    import cinematique as cin
    fils = []
    for nom, beta, _, y, _, _ in cin.CYLINDRES:
        dx, dz = cin.direction(beta)
        p = V(cin.CENTRE[0] + dx * 0.343, y, cin.CENTRE[1] + dz * 0.343)
        cible = V(0.150 if beta > 0 else -0.080, 0.075 if y > 0 else -0.075, 0.770)
        fils.append(tube([p, p.lerp(cible, 0.45) + V(dx * 0.030, 0, dz * 0.030), cible], 0.0036, 8))
    objet("fils_allumage", (fusion(*fils), "cable"), "electrique", "Fils d'allumage",
          eclate=(0, 0, 0.62))
    objet("klaxon", (cylindre((0.405, 0.060, 0.745), (0.440, 0.060, 0.745), 0.034, 32, chanfrein=0.008),
                     "noir_brillant"), "electrique", "Avertisseur sonore", eclate=(0.66, 0.18, 0.04))
    objet("boite_air", (loft([section_air(*p) for p in (
        (-0.090, 0.070, 0.752, 0.800), (-0.020, 0.108, 0.732, 0.805), (0.110, 0.110, 0.732, 0.815),
        (0.210, 0.085, 0.760, 0.825))]), "noir_mat"), "admission", "Boîte à air", biseau=0.014,
        subdiv=1, eclate=(0, 0, 0.50))


def section_air(x, w, zb, zt):
    return [V(x, y, z) for y, z in ((w * 0.7, zt), (w, zt - 0.018), (w, zb + 0.016), (w * 0.7, zb),
                                    (-w * 0.7, zb), (-w, zb + 0.016), (-w, zt - 0.018),
                                    (-w * 0.7, zt))]


def construire():
    reservoir()
    selle()
    coque_arriere()
    support_plaque()
    ecopes()
    phare()
    tableau_de_bord()
    garde_boue()
    radiateur()
    echappement()
    electrique()
    finitions()
