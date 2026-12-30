"""Le pilote de la FAUVE V4 : un adulte (personnage inventé), équipé et assis sur la moto.

    python pilote.py dossier [--femme] [--peau=claire|moyenne|foncee] [--vues=conduite,profil,couche,portrait]

Écrit fauve_v4_pilote.blend (moto + pilote avec son squelette, lecture = il se couche),
pilote.glb (le pilote seul, pour le garage 3D) et les images demandées.
"""

import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import ConvexHull

import construire
import outils
import posture
import studio
from humain import Humain, norme

# couleur moyenne (sRGB), couleur des lèvres, couleur des poils
TEINTES = {
    "claire": ((206, 160, 136), (176, 98, 96), (62, 42, 30)),
    "moyenne": ((166, 114, 84), (138, 76, 70), (32, 22, 17)),
    "foncee": ((104, 68, 50), (98, 55, 52), (18, 13, 11)),
}


def lineaire(c):
    c = np.asarray(c, float) / 255.0
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


# ------------------------------------------------------------------ maillages

def normales(v, faces):
    n = np.zeros_like(v)
    f = np.asarray(faces)
    nf = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])
    for k in range(4):
        np.add.at(n, f[:, k], nf)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def lisser(v, faces, passes, force=None):
    """Lissage de Taubin : efface les détails du corps sans le faire rétrécir."""
    f = np.asarray(faces)
    a = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]])
    a = np.unique(np.sort(a, axis=1), axis=0)
    degre = np.zeros(len(v))
    np.add.at(degre, a[:, 0], 1)
    np.add.at(degre, a[:, 1], 1)
    bord_aretes = {}
    for face in f:
        for k in range(4):
            e = tuple(sorted((int(face[k]), int(face[(k + 1) % 4]))))
            bord_aretes[e] = bord_aretes.get(e, 0) + 1
    bord = np.unique([i for e, n in bord_aretes.items() if n == 1 for i in e]).astype(int)
    force = np.ones(len(v)) if force is None else force.copy()
    if len(bord):
        force[bord] = 0
    v = v.copy()
    for _ in range(passes):
        for lam in (0.55, -0.56):
            s = np.zeros_like(v)
            np.add.at(s, a[:, 0], v[a[:, 1]])
            np.add.at(s, a[:, 1], v[a[:, 0]])
            v += (lam * force)[:, None] * (s / np.maximum(degre, 1)[:, None] - v)
    return v


def extraire(h, masque_faces):
    """Sous-maillage du corps : sommets, faces, UV par coin, indices d'origine."""
    faces = h.faces[masque_faces]
    ids, inverse = np.unique(faces, return_inverse=True)
    return h.sommets[ids].copy(), inverse.reshape(-1, 4), h.uv[h.uv_faces[masque_faces]], ids


def subdiviser(h, v, faces, uv, poids, niveaux=1):
    """Catmull-Clark (modificateur de Blender) en conservant UV et poids."""
    me = bpy.data.meshes.new("tmp")
    me.from_pydata(v.tolist(), [], np.asarray(faces).tolist())
    couche = me.uv_layers.new(name="UVMap")
    couche.uv.foreach_set("vector", np.asarray(uv, np.float32).reshape(-1))
    o = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(o)
    groupes = [o.vertex_groups.new(name=n) for n in h.os]
    for i, j in zip(*np.nonzero(poids)):
        groupes[j].add([int(i)], float(poids[i, j]), "REPLACE")
    md = o.modifiers.new("s", "SUBSURF")
    md.levels = md.render_levels = niveaux
    md.uv_smooth = "PRESERVE_BOUNDARIES"
    dg = bpy.context.evaluated_depsgraph_get()
    res = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    v2 = np.array([p.co for p in res.vertices], float)
    f2 = np.array([list(p.vertices) for p in res.polygons])
    uv2 = np.zeros(len(res.loops) * 2, np.float32)
    res.uv_layers[0].uv.foreach_get("vector", uv2)
    w2 = np.zeros((len(v2), len(h.os)), np.float32)
    for i, s in enumerate(res.vertices):
        for g in s.groups:
            w2[i, g.group] = g.weight
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(res)
    w2 /= np.maximum(w2.sum(1, keepdims=True), 1e-9)
    return v2, f2, uv2.reshape(-1, 4, 2).astype(float), w2


class Piece:
    def __init__(self, nom, titre, v, faces, poids, mats, face_mat=None, uv=None, **props):
        self.nom, self.titre = nom, titre
        self.v = np.asarray(v, float)
        self.faces = [list(map(int, f)) for f in faces]
        self.poids = poids
        self.mats = mats
        self.face_mat = face_mat
        self.uv = uv
        self.props = props


def rigide(h, nb, *os_poids):
    w = np.zeros((nb, len(h.os)), np.float32)
    for nom, p in os_poids:
        w[:, h.colonne(nom)] = p
    return w


def ellipsoide(centre, axes, rayons, n=24, m=14):
    """axes : matrice 3x3 dont les colonnes sont les directions des trois rayons."""
    v = []
    for i in range(m + 1):
        t = math.pi * i / m
        for j in range(n):
            p = 2 * math.pi * j / n
            local = np.array([math.cos(t) * rayons[0], math.sin(t) * math.cos(p) * rayons[1],
                              math.sin(t) * math.sin(p) * rayons[2]])
            v.append(centre + axes @ local)
    f = [[i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n]
         for i in range(m) for j in range(n)]
    return np.array(v), f


def anneaux_vers_maillage(anneaux, boucher=True):
    n = len(anneaux[0])
    v = np.concatenate(anneaux)
    f = [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]
         for i in range(len(anneaux) - 1) for j in range(n)]
    if boucher:
        f.append(list(range(n))[::-1])
        f.append([(len(anneaux) - 1) * n + j for j in range(n)])
    return v, f


def contour(points2d, n, marge):
    """Enveloppe convexe d'une coupe, rééchantillonnée en n points autour de son centre."""
    enveloppe = points2d[ConvexHull(points2d).vertices]
    c = (enveloppe.max(0) + enveloppe.min(0)) / 2
    sortie = []
    a, b = enveloppe - c, np.roll(enveloppe, -1, axis=0) - c
    for k in range(n):
        d = np.array([math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)])
        e = b - a
        det = d[0] * -e[:, 1] + d[1] * e[:, 0]
        ok = np.abs(det) > 1e-12
        t = np.where(ok, (a[:, 0] * -e[:, 1] + a[:, 1] * e[:, 0]) / np.where(ok, det, 1), -1)
        u = np.where(ok, (d[0] * a[:, 1] - d[1] * a[:, 0]) / np.where(ok, det, 1), -1)
        bons = t[(t > 0) & (u >= -1e-6) & (u <= 1 + 1e-6)]
        r = bons.max() if len(bons) else 0.01
        sortie.append(c + d * (r + marge))
    return np.array(sortie)


def tranche(points, z, mini=14):
    """Les points proches de la hauteur z ; la fenêtre s'élargit là où le maillage est lâche."""
    fenetre = 0.016
    while (np.abs(points[:, 2] - z) < fenetre).sum() < min(mini, len(points)):
        fenetre += 0.006
    return points[np.abs(points[:, 2] - z) < fenetre]


# ------------------------------------------------------------------- textures

_RESEAU = np.random.default_rng(7).random((64, 64, 64))


def bruit(p, frequence):
    q = p * frequence
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    r = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                poids = ((f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1])
                         * (f[:, 2] if dz else 1 - f[:, 2]))
                r = r + poids * _RESEAU[(i[:, 0] + dx) % 64, (i[:, 1] + dy) % 64, (i[:, 2] + dz) % 64]
    return r


def peindre(faces, coins_uv, attributs, taille):
    """Projette des attributs par sommet dans l'espace UV. Renvoie (indices de pixels, valeurs)."""
    l, ht = taille
    image = np.zeros((ht, l, attributs.shape[1]), np.float32)
    couvert = np.zeros((ht, l), bool)
    for face, uv in zip(faces, coins_uv):
        for tri in ((0, 1, 2), (0, 2, 3)):
            a = uv[list(tri)] * (l, ht) - 0.5
            x0, y0 = np.floor(a.min(0)).astype(int)
            x1, y1 = np.ceil(a.max(0)).astype(int)
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            (ax, ay), (bx, by), (cx, cy) = a
            det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if abs(det) < 1e-9:
                continue
            w1 = ((xs - ax) * (cy - ay) - (cx - ax) * (ys - ay)) / det
            w2 = ((bx - ax) * (ys - ay) - (xs - ax) * (by - ay)) / det
            w0 = 1 - w1 - w2
            dedans = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
            if not dedans.any():
                continue
            val = (w0[dedans, None] * attributs[face[tri[0]]] + w1[dedans, None] * attributs[face[tri[1]]]
                   + w2[dedans, None] * attributs[face[tri[2]]])
            py, px = ys[dedans] % ht, xs[dedans] % l
            image[py, px] = val
            couvert[py, px] = True
    return image, couvert


def image_blender(nom, rgb, couvert):
    """rgb : (H, L, 3) en 0..255, ligne 0 = bas. Comble les vides autour des îlots UV."""
    _, (iy, ix) = ndimage.distance_transform_edt(~couvert, return_indices=True)
    rgb = rgb[iy, ix]
    ht, l = couvert.shape
    img = bpy.data.images.new(nom, l, ht, alpha=True)
    px = np.ones((ht, l, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 255) / 255.0
    img.pixels.foreach_set(px.reshape(-1))
    img.file_format = "PNG"
    img.pack()
    return img


def materiau_image(nom, image, rugosite, vernis=0.0, sous_surface=0.0, grain=0.0, echelle_grain=600.0):
    m = outils.mat(nom, (0.5, 0.5, 0.5), 0.0, rugosite, vernis, 0.15)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = image
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    if sous_surface:
        p.inputs["Subsurface Weight"].default_value = sous_surface
        p.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.25)
        p.inputs["Subsurface Scale"].default_value = 0.004
    if grain:
        _grain(nt, p, grain, echelle_grain)
    return m


def _grain(nt, p, force, echelle):
    uv = nt.nodes.new("ShaderNodeUVMap")
    b = nt.nodes.new("ShaderNodeTexNoise")
    b.inputs["Scale"].default_value = echelle
    b.inputs["Detail"].default_value = 3.0
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = force
    bosse.inputs["Distance"].default_value = 0.0006
    nt.links.new(uv.outputs["UV"], b.inputs["Vector"])
    nt.links.new(b.outputs["Fac"], bosse.inputs["Height"])
    nt.links.new(bosse.outputs["Normal"], p.inputs["Normal"])


def materiaux(teinte):
    peau, levres, poils = TEINTES[teinte]
    outils.mat("p_cuir_noir", lineaire((24, 24, 28)), 0.0, 0.36, 0.25, 0.2)
    outils.mat("p_cuir_rouge", lineaire((148, 14, 22)), 0.0, 0.34, 0.35, 0.15)
    outils.mat("p_coque_noire", lineaire((16, 16, 19)), 0.0, 0.22, 0.5, 0.05)
    outils.mat("p_coque_rouge", lineaire((158, 12, 20)), 0.25, 0.20, 1.0, 0.03)
    outils.mat("p_coque_blanche", lineaire((226, 228, 232)), 0.0, 0.25, 0.8, 0.05)
    outils.mat("p_caoutchouc", lineaire((18, 18, 19)), 0.0, 0.75)
    outils.mat("p_metal", lineaire((150, 152, 158)), 1.0, 0.30)
    outils.mat("p_cheveux", lineaire(poils), 0.0, 0.62)
    outils.mat("p_blanc_oeil", lineaire((214, 208, 204)), 0.0, 0.12)
    outils.mat("p_iris", lineaire((50, 29, 15)), 0.0, 0.08)
    outils.mat("p_pupille", lineaire((6, 5, 5)), 0.0, 0.05)
    v = outils.mat("p_visiere", lineaire((20, 26, 36)), 0.9, 0.06)
    v.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.55
    for nom, force, echelle in (("p_cuir_noir", 0.35, 260.0), ("p_cuir_rouge", 0.35, 260.0),
                                ("p_cheveux", 1.0, 900.0)):
        m = outils.MATS[nom]
        _grain(m.node_tree, m.node_tree.nodes["Principled BSDF"], force, echelle)


# ----------------------------------------------------------------- repères du visage

def visage(h):
    def centre(groupe):
        return h.sommets[np.unique(h.faces[h.groupes == groupe])].mean(0)

    og, od = centre("oeil_g"), centre("oeil_d")
    yeux = (og + od) / 2
    corps = np.unique(h.faces[h.groupes == "peau"])
    p = h.sommets[corps]
    zone = (np.abs(p[:, 1]) < 0.006) & (p[:, 2] < yeux[2]) & (p[:, 2] > yeux[2] - 0.07)
    nez = p[zone][np.argmax(p[zone][:, 0])]
    tete = h.poids_de("head")[corps] > 0.5
    return {"og": og, "od": od, "yeux": yeux, "nez": nez,
            "sommet": p[:, 2].max(), "tete": p[tete]}


def cheveux_ici(p, f, flou=0.0):
    """Densité des cheveux (0 à 1). L'implantation dépend de l'angle : front, tempes, oreilles, nuque."""
    az = np.degrees(np.abs(np.arctan2(p[:, 1], p[:, 0] - (f["yeux"][0] - 0.085))))
    limite = f["yeux"][2] + np.interp(az, [0, 30, 50, 68, 80, 95, 108, 125, 150, 180],
                                      [0.066, 0.068, 0.058, 0.024, 0.034, 0.030, 0.008, -0.030, -0.050, -0.055])
    ecart = p[:, 2] - limite
    if flou:
        ecart = ecart + (bruit(p, 260) - 0.5) * flou
    return np.clip(0.5 + ecart / 0.007, 0, 1)


# ------------------------------------------------------------------ la peau

def peau(h, f, sexe, teinte, niveaux):
    z_col = h.tete["neck_01"][2] + 0.040
    centres = h.sommets[h.faces].mean(1)
    qui = (h.groupes == "peau") & (centres[:, 2] > z_col - 0.055)
    v, faces, uv, ids = extraire(h, qui)
    v, faces, uv, w = subdiviser(h, v, faces, uv, h.poids[ids], niveaux)

    # UV cylindriques autour de la tête : tout le visage en haute définition
    cx = f["yeux"][0] - 0.085
    zmin, zmax = v[:, 2].min() - 0.002, v[:, 2].max() + 0.002
    u = np.arctan2(v[:, 1], v[:, 0] - cx) / (2 * math.pi) + 0.5
    t = (v[:, 2] - zmin) / (zmax - zmin)
    cyl = np.stack([u[faces], t[faces]], axis=2)
    saut = np.ptp(cyl[..., 0], axis=1) > 0.5
    cyl[saut, :, 0] += (cyl[saut, :, 0] < 0.5)

    # position au repos + UV d'origine (pour les masques), par coin
    coins = faces.reshape(-1)
    attr = np.column_stack([v[coins], uv.reshape(-1, 2)])
    taille = (2048, 1024)
    champs, couvert = peindre(np.arange(len(coins)).reshape(-1, 4), cyl, attr, taille)
    p = champs[couvert][:, :3].astype(float)
    uv0 = champs[couvert][:, 3:5].astype(float)

    teint, levres, poils = (np.array(c, float) for c in TEINTES[teinte])
    col = np.tile(teint, (len(p), 1))
    grand, moyen, fin = bruit(p, 45), bruit(p, 190), bruit(p, 1100)
    col *= (1 + (grand - 0.5) * 0.14 + (moyen - 0.5) * 0.09 + (fin - 0.5) * 0.10)[:, None]
    col[:, 0] *= 1 + (bruit(p + 3.1, 90) - 0.5) * 0.10

    def melanger(poids, couleur):
        k = np.clip(poids, 0, 1)[:, None]
        col[:] = col * (1 - k) + np.asarray(couleur, float) * k

    def tache(centre, rayon):
        return np.exp(-((p - centre) ** 2).sum(1) / rayon ** 2)

    yeux, nez = f["yeux"], f["nez"]
    rouge = teint * (1.10, 0.80, 0.80)
    for s in (-1, 1):
        melanger(0.45 * tache(np.array([yeux[0] - 0.008, s * 0.043, yeux[2] - 0.040]), 0.022), rouge)
        melanger(0.40 * tache(np.array([yeux[0] - 0.095, s * 0.078, yeux[2] - 0.012]), 0.024), rouge)
    melanger(0.35 * tache(nez, 0.017), rouge)

    def masque(m):
        n = m.shape[0]
        x = np.clip((uv0[:, 0] * n).astype(int), 0, n - 1)
        y = np.clip(((1 - uv0[:, 1]) * n).astype(int), 0, n - 1)
        return m[y, x]

    levre = masque(h.masque_levres)
    melanger(levre, np.minimum(levres * (1.08, 0.94, 0.96), 255))
    melanger(masque(h.masque_paupieres) * 0.30, teint * 0.55)

    # sourcils : un arc au-dessus de chaque œil
    for oeil, s in ((f["og"], 1), (f["od"], -1)):
        a = p[:, 1] * s
        t_ = (a - 0.010) / 0.048
        arc = oeil[2] + 0.0185 + 0.0065 * np.sin(np.clip(t_, 0, 1) * 2.2) - 0.004 * np.clip(t_, 0, 1) ** 2
        epaisseur = 0.0040 * (1 - 0.55 * np.clip(t_, 0, 1))
        dedans = np.clip(1.6 - np.abs(p[:, 2] - arc) / epaisseur, 0, 1)
        dedans *= np.clip(t_ * 6, 0, 1) * np.clip((1 - t_) * 4, 0, 1) * (p[:, 0] > oeil[0] - 0.012)
        poil = bruit(p * (1.0, 4.0, 1.0), 420)
        melanger(dedans * np.clip(0.20 + poil * 1.0, 0, 1) * 0.66, poils)
        # ligne des cils
        d = np.sqrt(((p - (oeil + (0.0125, 0, 0.0004))) * (0.8, 0.55, 1.7)) ** 2).sum(1)
        melanger(np.exp(-((d - 0.0095) / 0.0016) ** 2) * (p[:, 2] > oeil[2] + 0.001) * 0.75, poils)

    if sexe == "homme":                                   # barbe de trois jours
        zone = np.clip((nez[2] - 0.010 - p[:, 2]) / 0.012, 0, 1) * np.clip((p[:, 0] - yeux[0] + 0.085) / 0.03, 0, 1)
        zone *= np.clip((p[:, 2] - nez[2] + 0.10) / 0.015, 0, 1) * (1 - levre)
        grain = np.clip((bruit(p, 1500) - 0.45) * 4, 0, 1)
        melanger(zone * (0.07 + 0.16 * grain), poils)

    melanger(cheveux_ici(p, f, 0.008) * 0.86, poils)

    rgb = np.zeros((taille[1], taille[0], 3))
    rgb[couvert] = col
    img = image_blender("p_texture_peau", rgb, couvert)
    materiau_image("p_peau", img, 0.46, 0.0, 0.55, grain=0.25, echelle_grain=520.0)
    return Piece("pilote_tete", "Tête", v, faces, w, ["p_peau"], uv=cyl), (v, faces, w)


def cheveux(h, f, tete):
    v, faces, w = tete
    n = normales(v, faces)
    centres = v[faces].mean(1)
    qui = cheveux_ici(centres, f) > 0.75
    fa = faces[qui]
    ids, inverse = np.unique(fa, return_inverse=True)
    fa = inverse.reshape(-1, 4)
    bord = {}
    for face in fa:
        for k in range(4):
            e = tuple(sorted((int(face[k]), int(face[(k + 1) % 4]))))
            bord[e] = bord.get(e, 0) + 1
    epais = 0.0014 + 0.0016 * bruit(v[ids], 260) + 0.0025 * np.clip((v[ids, 2] - f["sommet"] + 0.06) / 0.04, 0, 1)
    for e, nb in bord.items():
        if nb == 1:
            epais[list(e)] = 0.0006
    return Piece("pilote_cheveux", "Cheveux courts", v[ids] + n[ids] * epais[:, None], fa, w[ids], ["p_cheveux"])


def poils_visage(h, f, tete, sexe):
    """Des dizaines de milliers de brins : cheveux, sourcils et barbe naissante."""
    v, faces, _ = tete
    n = normales(v, faces)
    tris = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]])
    aire = np.linalg.norm(np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]]), axis=1) / 2
    centres = v[tris].mean(1)
    rng = np.random.default_rng(11)
    brins = []

    def semer(choix, nombre, longueur, direction, couche, desordre, rayon):
        ids = np.nonzero(choix)[0]
        t = rng.choice(ids, nombre, p=aire[ids] / aire[ids].sum())
        r1, r2 = np.sqrt(rng.random(nombre)), rng.random(nombre)
        b = np.column_stack([1 - r1, r1 * (1 - r2), r1 * r2])
        p = (v[tris[t]] * b[:, :, None]).sum(1)
        nn = (n[tris[t]] * b[:, :, None]).sum(1)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        d = direction(p, nn)
        d = d - nn * (d * nn).sum(1, keepdims=True)          # couché sur la peau
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        d = d + rng.normal(0, desordre, (nombre, 3))
        L = longueur(p) * (0.7 + 0.6 * rng.random(nombre))
        s = np.array([0.0, 0.34, 0.68, 1.0])
        montee = nn[:, None, :] * (s[None, :, None] * (1 - couche) * L[:, None, None])
        courbe = d[:, None, :] * (s[None, :, None] ** 1.3 * couche * L[:, None, None])
        brins.append((p[:, None, :] + montee + courbe, rayon))

    yeux = f["yeux"]
    scalp = cheveux_ici(centres, f, 0.006) > 0.5
    dessus = lambda p: np.clip((p[:, 2] - yeux[2] - 0.035) / 0.07, 0, 1)      # dégradé sur les côtés
    semer(scalp, 52000, lambda p: 0.0030 + 0.0095 * dessus(p),
          lambda p, nn: np.tile((0.9, 0.0, -0.2), (len(p), 1)), 0.62, 0.45, 0.000110)
    for oeil, s in ((f["og"], 1), (f["od"], -1)):
        a = centres[:, 1] * s
        t_ = np.clip((a - 0.010) / 0.048, 0, 1)
        arc = oeil[2] + 0.0185 + 0.0065 * np.sin(t_ * 2.2) - 0.004 * t_ ** 2
        sourcil = ((np.abs(centres[:, 2] - arc) < 0.0050 * (1 - 0.5 * t_)) & (a > 0.010) & (a < 0.058)
                   & (centres[:, 0] > oeil[0] - 0.012))
        if sourcil.any():
            semer(sourcil, 520, lambda p: np.full(len(p), 0.0065),
                  lambda p, nn, s=s: np.tile((0.0, s * 1.0, 0.18), (len(p), 1)), 0.86, 0.14, 0.000085)
    if sexe == "homme":
        nez = f["nez"]
        barbe = ((centres[:, 2] < nez[2] - 0.012) & (centres[:, 2] > nez[2] - 0.095)
                 & (centres[:, 0] > yeux[0] - 0.080) & (n[tris].mean(1)[:, 0] > -0.1))
        bouche = (np.abs(centres[:, 2] - (nez[2] - 0.030)) < 0.011) & (np.abs(centres[:, 1]) < 0.027)
        semer(barbe & ~bouche, 4200, lambda p: np.full(len(p), 0.0011),
              lambda p, nn: np.tile((0.0, 0.0, -1.0), (len(p), 1)), 0.45, 0.3, 0.000065)
    return brins


def creer_poils(brins):
    """Objet « courbes » de Blender (rendu par Cycles ; le glTF ne les transporte pas)."""
    courbes = bpy.data.hair_curves.new("poils_pilote")
    total = sum(len(p) for p, _ in brins)
    courbes.add_curves([4] * total)
    positions = np.concatenate([p.reshape(-1, 3) for p, _ in brins]).astype(np.float32)
    rayons = np.concatenate([np.tile(r * np.array([1.0, 0.85, 0.6, 0.15]), len(p)) for p, r in brins])
    courbes.attributes["position"].data.foreach_set("vector", positions.reshape(-1))
    attr = courbes.attributes.get("radius") or courbes.attributes.new("radius", "FLOAT", "POINT")
    attr.data.foreach_set("value", rayons.astype(np.float32))
    courbes.materials.append(outils.MATS["p_cheveux"])
    o = bpy.data.objects.new("poils_pilote", courbes)
    bpy.context.scene.collection.objects.link(o)
    o["piece"] = "Cheveux, sourcils et barbe"
    return o


def yeux(h, f):
    pieces = []
    for cote, oeil, groupe in (("g", f["og"], "oeil_g"), ("d", f["od"], "oeil_d")):
        ids = np.unique(h.faces[h.groupes == groupe])
        r = np.linalg.norm(h.sommets[ids] - oeil, axis=1).mean() * 1.02
        angles = [0, 6, 10, 15, 20, 25, 29, 40, 55, 75, 100, 130, 160, 180]
        n = 32
        v = [oeil + r * np.array([math.cos(math.radians(a)),
                                  math.sin(math.radians(a)) * math.cos(2 * math.pi * k / n),
                                  math.sin(math.radians(a)) * math.sin(2 * math.pi * k / n)])
             for a in angles for k in range(n)]
        faces, mats = [], []
        for i in range(len(angles) - 1):
            for k in range(n):
                faces.append([i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n])
                mats.append(2 if angles[i + 1] <= 10 else 1 if angles[i + 1] <= 29 else 0)
        pieces.append(Piece(f"pilote_oeil_{cote}", "Œil", v, faces, rigide(h, len(v), ("head", 1.0)),
                            ["p_blanc_oeil", "p_iris", "p_pupille"], mats))
    return pieces


# ------------------------------------------------------------- la combinaison

def _texte(mot, taille=(1024, 256)):
    im = Image.new("L", taille, 0)
    try:
        police = ImageFont.truetype("DejaVuSans-BoldOblique.ttf", int(taille[1] * 0.78))
    except OSError:
        police = ImageFont.load_default(int(taille[1] * 0.78))
    ImageDraw.Draw(im).text((taille[0] / 2, taille[1] / 2), mot, font=police, anchor="mm", fill=255)
    return np.asarray(im) / 255.0


def combinaison(h):
    z_col = h.tete["neck_01"][2] - 0.004
    z_botte = h.tete["foot_l"][2] + 0.135
    mains = h.poids_de(*[n for n in h.os if n.split("_")[0] in ("hand", "index", "middle", "ring", "pinky", "thumb")])
    centres = h.sommets[h.faces].mean(1)
    w_main = mains[h.faces].mean(1)
    qui = (h.groupes == "peau") & (centres[:, 2] < z_col) & (w_main < 0.5) & (centres[:, 2] > z_botte)
    v, faces, uv, ids = extraire(h, qui)
    poids = h.poids[ids]

    torse = h.poids_de("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r")[ids]
    lisse = lisser(v, faces, 8)
    fort = lisser(v, faces, 40, np.clip(torse * 1.4, 0, 1))      # poitrine et bassin effacés sous le cuir
    v = lisse + (fort - lisse) * np.clip(torse * 1.4, 0, 1)[:, None]
    n = normales(v, faces)
    v = v + n * (0.0075 + 0.0060 * torse)[:, None]
    v, faces, uv, poids = subdiviser(h, v, faces, uv, poids, 1)
    n = normales(v, faces)

    def groupe_poids(*noms):
        return sum(poids[:, h.colonne(x)] for x in noms)

    attr = np.column_stack([v, n,
                            groupe_poids("upperarm_l", "lowerarm_l"), groupe_poids("upperarm_r", "lowerarm_r"),
                            groupe_poids("thigh_l", "calf_l"), groupe_poids("thigh_r", "calf_r")])
    taille = (2048, 2048)
    coins = faces.reshape(-1)
    champs, couvert = peindre(np.arange(len(coins)).reshape(-1, 4), uv, attr[coins], taille)
    c = champs[couvert].astype(float)
    p, nn = c[:, 0:3], c[:, 3:6]
    bras_g, bras_d, jambe_g, jambe_d = c[:, 6], c[:, 7], c[:, 8], c[:, 9]
    bras = (bras_g + bras_d) > 0.5
    jambe = (jambe_g + jambe_d) > 0.5
    tronc = ~bras & ~jambe

    ep_z = h.tete["upperarm_l"][2]
    ha_z = h.tete["thigh_l"][2]
    f = np.full(len(p), -1.0)

    def ajouter(valeur, ou):
        f[ou] = np.maximum(f[ou], valeur[ou])

    ajouter(p[:, 2] - (ep_z - 0.015 + 0.55 * np.abs(p[:, 1]) - 0.06), tronc)            # empiècement
    flancs = np.minimum(np.abs(p[:, 1]) - 0.105 - 0.10 * (p[:, 2] - ha_z - 0.2) ** 2,
                        np.minimum(p[:, 2] - ha_z - 0.04, ep_z - 0.10 - p[:, 2]))
    ajouter(flancs, tronc)
    for s, cote, ici in ((1, "l", bras_g > 0.5), (-1, "r", bras_d > 0.5)):
        a, b = h.tete[f"upperarm_{cote}"], h.tete[f"lowerarm_{cote}"]
        d = norme(b - a)
        t = (p - a) @ d
        dehors = norme(np.array([0.0, s, 1.0]) - d * np.dot(d, (0.0, s, 1.0)))
        ajouter(np.minimum(np.linalg.norm(b - a) * 0.70 - t, (nn @ dehors - 0.10) * 0.05), ici)
    for s, cote, ici in ((1, "l", jambe_g > 0.5), (-1, "r", jambe_d > 0.5)):
        a, b = h.tete[f"thigh_{cote}"], h.tete[f"calf_{cote}"]
        d = norme(b - a)
        t = (p - a) @ d
        longueur = np.linalg.norm(b - a)
        ajouter(np.minimum((nn[:, 1] * s - 0.80) * 0.07, np.minimum(t - 0.05, longueur * 0.88 - t)), ici)

    noir, rouge, blanc = np.array((24, 24, 28.)), np.array((150, 14, 22.)), np.array((222, 224, 228.))
    col = np.tile(noir, (len(p), 1))
    col[f > 0] = rouge
    col[np.abs(f + 0.002) < 0.0042] = blanc
    piqure = (np.abs(f + 0.016) < 0.0011) | (np.abs(f - 0.014) < 0.0011)
    col[piqure] = col[piqure] * 0.45 + 40
    # soufflets en accordéon : genoux, coudes, taille
    soufflet = np.zeros(len(p), bool)
    for centre, rayon, ici in ((h.tete["calf_l"], 0.075, jambe_g > 0.5), (h.tete["calf_r"], 0.075, jambe_d > 0.5),
                               (h.tete["lowerarm_l"], 0.055, bras_g > 0.5), (h.tete["lowerarm_r"], 0.055, bras_d > 0.5)):
        soufflet |= ici & (np.linalg.norm(p - centre, axis=1) < rayon)
    soufflet |= tronc & (np.abs(p[:, 2] - ha_z - 0.13) < 0.035) & (nn[:, 0] < -0.3)
    col[soufflet & (np.abs((p[:, 2] * 85) % 1 - 0.5) < 0.22)] *= 0.45
    col[tronc & (np.abs(p[:, 1]) < 0.0035) & (nn[:, 0] > 0.5) & (p[:, 2] > ha_z)] = (120, 122, 128)   # fermeture
    col *= (1 + (bruit(p, 130) - 0.5) * 0.10)[:, None]

    # marquages : dos (lu depuis l'arrière), poitrine et manches
    def marquer(mot, largeur, hauteur, centre, u_axe, ou, couleur=blanc):
        masque = _texte(mot)
        u = 0.5 + ((p - centre) @ u_axe) / largeur
        t = 0.5 + (centre[2] - p[:, 2]) / hauteur
        ok = ou & (u >= 0) & (u < 1) & (t >= 0) & (t < 1)
        k = np.zeros(len(p))
        k[ok] = masque[(t[ok] * masque.shape[0]).astype(int), (u[ok] * masque.shape[1]).astype(int)]
        col[:] = col * (1 - k[:, None]) + couleur * k[:, None]

    marquer("FAUVE", 0.30, 0.085, np.array([0, 0, ep_z - 0.135]), np.array([0, -1.0, 0]), tronc & (nn[:, 0] < -0.35))
    marquer("V4", 0.085, 0.045, np.array([0, 0.075, ep_z - 0.10]), np.array([0, 1.0, 0]), tronc & (nn[:, 0] > 0.35))
    for s, cote, ici in ((1, "l", bras_g > 0.5), (-1, "r", bras_d > 0.5)):
        a, b = h.tete[f"upperarm_{cote}"], h.tete[f"lowerarm_{cote}"]
        m = a + (b - a) * 0.40
        marquer("FAUVE", 0.13, 0.034, m, np.array([-s * 1.0, 0, 0]), ici & (nn[:, 1] * s > 0.45))

    rgb = np.zeros((taille[1], taille[0], 3))
    rgb[couvert] = col
    img = image_blender("p_texture_combinaison", rgb, couvert)
    materiau_image("p_combinaison", img, 0.37, 0.30, grain=0.40, echelle_grain=1400.0)
    piece = Piece("pilote_combinaison", "Combinaison en cuir", v, faces, poids, ["p_combinaison"], uv=uv)

    # col montant, qui couvre le bord de la combinaison
    corps = np.unique(h.faces[h.groupes == "peau"])
    pc = h.sommets[corps]
    cou = pc[(h.poids_de("neck_01", "head")[corps] > 0.3)]
    axe_x = (h.tete["neck_01"][0] + h.tete["head"][0]) / 2
    cou = cou[np.hypot(cou[:, 0] - axe_x, cou[:, 1]) < 0.078]
    anneaux = []
    for dz, marge in ((-0.050, 0.022), (-0.026, 0.0185), (0.000, 0.0145), (0.016, 0.0105), (0.018, 0.004)):
        z = z_col + min(dz, 0.018)
        coupe = tranche(cou, z)[:, :2]
        ct = contour(coupe, 40, marge)
        zs = z + 0.007 * np.clip(-(ct[:, 0] - ct[:, 0].mean()) / 0.05, -1, 1)    # plus haut sur la nuque
        anneaux.append(np.column_stack([ct, zs]))
    vc, fc = anneaux_vers_maillage(anneaux, boucher=False)
    k = np.clip((vc[:, 2] - z_col + 0.045) / 0.05, 0, 1)
    wc = (rigide(h, len(vc), ("neck_01", 1.0)) * (0.6 * k)[:, None]
          + rigide(h, len(vc), ("spine_03", 1.0)) * (1 - 0.6 * k)[:, None])
    collet = Piece("pilote_col", "Col de la combinaison", vc, fc, wc, ["p_cuir_noir"])
    return [piece, collet], (v, faces, poids)


# -------------------------------------------------------------- gants et bottes

def gants(h):
    pieces = []
    for cote, s in (("l", 1), ("r", -1)):
        doigts = [f"{d}_0{k}_{cote}" for d in ("index", "middle", "ring", "pinky", "thumb") for k in (1, 2, 3)]
        w_main = h.poids_de(f"hand_{cote}", *doigts)
        w_bras = h.poids_de(f"lowerarm_{cote}")
        poignet = h.tete[f"hand_{cote}"]
        d = norme(poignet - h.tete[f"lowerarm_{cote}"])
        recul = (poignet - h.sommets) @ d
        sommet_ok = (w_main > 0.5) | ((w_bras + w_main > 0.5) & (recul < 0.085))
        qui = (h.groupes == "peau") & sommet_ok[h.faces].all(1)
        v, faces, uv, ids = extraire(h, qui)
        manchette = np.clip((recul[ids] + 0.005) / 0.035, 0, 1)
        v = lisser(v, faces, 3)
        v = v + normales(v, faces) * (0.0024 + 0.0125 * manchette)[:, None]
        v, faces, uv, w = subdiviser(h, v, faces, uv, h.poids[ids], 1)
        rouge = ((poignet - v) @ d > 0.052)
        mats = [1 if rouge[f].all() else 0 for f in faces]
        nom = "gauche" if s > 0 else "droit"
        pieces.append(Piece(f"pilote_gant_{cote}", f"Gant {nom}", v, faces, w, ["p_cuir_noir", "p_cuir_rouge"], mats))

        # coques sur les articulations
        travers = norme(h.tete[f"index_01_{cote}"] - h.tete[f"pinky_01_{cote}"])
        axe_doigts = norme(h.tete[f"middle_01_{cote}"] - poignet)
        dos = norme(np.cross(axe_doigts, travers))
        if np.dot(dos, h.tete[f"thumb_02_{cote}"] - poignet) > 0:
            dos = -dos
        nrm = normales(v, faces)
        for doigt in ("index", "middle", "ring", "pinky"):
            a = h.tete[f"{doigt}_01_{cote}"]
            proche = np.where((np.linalg.norm(v - a, axis=1) < 0.024) & (nrm @ dos > 0.5))[0]
            pt = v[proche[np.argmax((v[proche] - a) @ dos)]] if len(proche) else a + dos * 0.014
            axes = np.column_stack([axe_doigts, norme(np.cross(dos, axe_doigts)), dos])
            ve, fe = ellipsoide(pt - dos * 0.0012, axes, (0.0125, 0.0085, 0.0055), 16, 10)
            pieces.append(Piece(f"pilote_coque_{doigt}_{cote}", "Coque de protection", ve, fe,
                                rigide(h, len(ve), (f"hand_{cote}", 0.6), (f"{doigt}_01_{cote}", 0.4)),
                                ["p_coque_noire"]))
    return pieces


def bottes(h):
    pieces = []
    for cote, s in (("l", 1), ("r", -1)):
        nom = "gauche" if s > 0 else "droite"
        corps = np.unique(h.faces[h.groupes == "peau"])
        p = h.sommets[corps]
        pied = p[h.poids_de(f"foot_{cote}", f"ball_{cote}")[corps] > 0.5]
        cheville = h.tete[f"foot_{cote}"]
        axe = h.tete[f"ball_{cote}"] - cheville
        axe = norme(np.array([axe[0], axe[1], 0.0]))
        lat = np.array([-axe[1], axe[0], 0.0])
        long = (pied - cheville) @ axe
        s0, s1 = long.min(), long.max()
        semelle = pied[:, 2].min() - 0.016
        anneaux = []
        stations = np.linspace(s0 + 0.012, s1 - 0.010, 15)
        for k, st in enumerate([s0 - 0.012] + list(stations) + [s1 + 0.014]):
            bout = k in (0, len(stations) + 1)
            ref = float(np.clip(st, stations[0], stations[-1]))
            sel = pied[np.abs(long - ref) < 0.020]
            pts = np.column_stack([(sel - cheville) @ lat, sel[:, 2]])
            pts = np.vstack([pts, pts - (0, 0.016)])                       # épaisseur de semelle
            ct = contour(pts, 36, 0.0095)
            if bout:
                ct = ct.mean(0) + (ct - ct.mean(0)) * 0.55
            ct[:, 1] = np.maximum(ct[:, 1], semelle)
            centre = cheville * (1, 1, 0) + axe * st
            anneaux.append(np.array([centre + lat * a + (0, 0, b) for a, b in ct]))
        v, faces = anneaux_vers_maillage(anneaux)
        mats = [1 if v[f][:, 2].max() < semelle + 0.016 else 0 for f in faces]
        w = rigide(h, len(v), (f"foot_{cote}", 1.0))
        pieces.append(Piece(f"pilote_botte_{cote}", f"Botte {nom}", v, faces, w,
                            ["p_coque_noire", "p_caoutchouc"], mats))

        jambe = p[h.poids_de(f"calf_{cote}", f"foot_{cote}")[corps] > 0.5]
        tige = []
        niveaux = [(-0.012, 0.011), (0.015, 0.013), (0.055, 0.0135), (0.105, 0.014), (0.150, 0.0155),
                   (0.178, 0.017), (0.192, 0.0145), (0.194, 0.006)]
        for dz, marge in niveaux:
            z = cheville[2] + min(dz, 0.192)
            coupe = tranche(jambe, z, 16)
            if dz < 0:
                coupe = coupe[(coupe - cheville) @ axe < 0.05]
            ct = contour(coupe[:, :2], 36, marge)
            tige.append(np.column_stack([ct, np.full(36, z)]))
        v, faces = anneaux_vers_maillage(tige, boucher=False)
        w = rigide(h, len(v), (f"calf_{cote}", 1.0))
        mats = [1 if v[f][:, 2].min() > cheville[2] + 0.14 else 0 for f in faces]
        pieces.append(Piece(f"pilote_tige_{cote}", f"Tige de botte {nom}", v, faces, w,
                            ["p_cuir_noir", "p_cuir_rouge"], mats))
    return pieces


# ------------------------------------------------------------------ protections

def protections(h, combi):
    v, faces, poids = combi
    n = normales(v, faces)
    pieces = []

    def poser(nom, titre, pres_de, direction, long_axe, rayons, os_nom, mat, rayon_recherche, enfonce=0.4):
        d = norme(np.asarray(direction, float))
        proche = np.where((np.linalg.norm(v - pres_de, axis=1) < rayon_recherche) & (n @ d > 0.55))[0]
        i = proche[np.argmax((v[proche] - pres_de) @ d)]
        normale = norme(n[proche][np.linalg.norm(v[proche] - v[i], axis=1) < 0.04].mean(0))
        a = norme(long_axe - normale * np.dot(long_axe, normale))
        axes = np.column_stack([a, np.cross(normale, a), normale])
        ve, fe = ellipsoide(v[i] - normale * rayons[2] * enfonce, axes, rayons)
        pieces.append(Piece(nom, titre, ve, fe, rigide(h, len(ve), (os_nom, 1.0)), [mat]))

    for cote, s in (("l", 1), ("r", -1)):
        genou, hanche = h.tete[f"calf_{cote}"], h.tete[f"thigh_{cote}"]
        coude, epaule = h.tete[f"lowerarm_{cote}"], h.tete[f"upperarm_{cote}"]
        poser(f"pilote_slider_{cote}", "Slider de genou", genou, (0.75, s * 0.66, 0), hanche - genou,
              (0.060, 0.034, 0.016), f"calf_{cote}", "p_coque_rouge", 0.10)
        poser(f"pilote_genouillere_{cote}", "Genouillère", genou, (1.0, s * 0.05, 0), hanche - genou,
              (0.072, 0.040, 0.014), f"calf_{cote}", "p_coque_noire", 0.09, 0.55)
        poser(f"pilote_coude_{cote}", "Coudière", coude, (-1.0, s * 0.45, 0), epaule - coude,
              (0.058, 0.030, 0.015), f"lowerarm_{cote}", "p_coque_noire", 0.09)
        poser(f"pilote_epauliere_{cote}", "Épaulière", epaule, (-0.1, s * 0.55, 0.83),
              np.array([0.0, s, -0.6]), (0.070, 0.052, 0.018), f"upperarm_{cote}", "p_coque_noire", 0.13, 0.45)
    dos = (h.tete["spine_03"] + h.tete["neck_01"]) / 2
    poser("pilote_bosse", "Bosse dorsale", dos, (-1.0, 0, 0.05), np.array([0.0, 0, 1.0]),
          (0.115, 0.052, 0.034), "spine_03", "p_coque_rouge", 0.18, 0.35)
    return pieces


# ----------------------------------------------------------------------- casque

def casque(h, f, fin=True):
    tete = f["tete"]
    haut, avant, arriere = tete[:, 2].max(), tete[:, 0].max(), tete[:, 0].min()
    demi_y = np.abs(tete[tete[:, 2] > f["yeux"][2] - 0.02][:, 1]).max()
    centre = np.array([(avant + arriere) / 2 + 0.002, 0.0, f["yeux"][2] + 0.004])
    rx = (avant - arriere) / 2 + 0.030
    ry = demi_y + 0.028
    rz = haut - centre[2] + 0.040
    oeil_phi = 70.0
    el_c, el_d = 1.0, 20.0                                      # centre et demi-hauteur de l'ouverture (degrés)

    def point(phi, el, gonfle=0.0):
        """phi : azimut (0 = devant), el : élévation. Angles en degrés."""
        a, e = math.radians(phi), math.radians(el)
        d = np.array([math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)])
        k = 1 / (np.abs(d / (rx, ry, rz)) ** 2.3).sum() ** (1 / 2.3)
        p = d * (k + gonfle)
        devant = max(0.0, math.cos(a)) ** 2
        bas = np.clip((-el - 14) / 24, 0, 1)
        p[0] += 0.022 * devant * bas                            # mentonnière
        if p[2] < -0.095:                                       # bord inférieur
            p[2] = -0.095 + (p[2] + 0.095) * 0.45
        return centre + p

    def ouverture(phi, el):
        return (abs(phi) / oeil_phi) ** 4 + (abs(el - el_c) / el_d) ** 4

    phis = np.linspace(-180, 180, 241 if fin else 145)[:-1]
    els = np.linspace(-66, 90, 131 if fin else 79)
    nb = len(phis)
    angles = np.array([[(p, e) for p in phis] for e in els])
    # les points proches du bord de l'ouverture sont ramenés exactement dessus
    for i in range(len(els)):
        for j in range(nb):
            phi, el = angles[i, j]
            q = ouverture(phi, el) ** 0.25
            if 0.93 < q < 1.07:
                angles[i, j] = (phi / q, el_c + (el - el_c) / q)
    v = np.array([point(*angles[i, j]) for i in range(len(els)) for j in range(nb)])
    faces, mats = [], []
    for i in range(len(els) - 1):
        for j in range(nb):
            phi, el = phis[j] + 0.75, (els[i] + els[i + 1]) / 2
            phi = (phi + 180) % 360 - 180
            coins = angles[[i, i, i + 1, i + 1], [j, (j + 1) % nb, (j + 1) % nb, j]]
            if all(ouverture(*c) < 1.02 for c in coins) or ouverture(phi, el) < 0.93:
                continue
            face = [i * nb + j, i * nb + (j + 1) % nb, (i + 1) * nb + (j + 1) % nb, (i + 1) * nb + j]
            m = 0                                               # rouge
            if el < -34 or (el < -22 and abs(phi) > 95):
                m = 1                                           # noir
            faces.append(face)
            mats.append(m)
    w = rigide(h, len(v), ("head", 1.0))
    coque = Piece("pilote_casque", "Casque intégral", v, faces, w,
                  ["p_coque_rouge", "p_coque_noire", "p_coque_blanche"], mats, casque=1)
    coque.epaisseur = 0.009
    pieces = [coque]

    def boudin(nom, titre, pts, rayon, mat, ferme=True):
        n, m = len(pts), 10
        anneaux = []
        for i in range(n):
            t = norme(pts[(i + 1) % n] - pts[i - 1]) if ferme else norme(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
            u = norme(np.cross(t, pts[i] - centre))
            r = np.cross(t, u)
            anneaux.append(np.array([pts[i] + rayon * (math.cos(2 * math.pi * k / m) * u
                                                        + math.sin(2 * math.pi * k / m) * r) for k in range(m)]))
        if ferme:
            anneaux.append(anneaux[0])
        ve, fe = anneaux_vers_maillage(anneaux, boucher=False)
        pieces.append(Piece(nom, titre, ve, fe, rigide(h, len(ve), ("head", 1.0)), [mat], casque=1))

    bord = []
    for k in range(120):
        a = 2 * math.pi * k / 120
        c, s = math.cos(a), math.sin(a)
        bord.append(point(oeil_phi * math.copysign(abs(c) ** 0.5, c),
                          el_c + el_d * math.copysign(abs(s) ** 0.5, s), -0.002))
    boudin("pilote_joint", "Joint de visière", bord, 0.0050, "p_caoutchouc")
    bas = [point(phi, -66) for phi in np.linspace(-180, 180, 97)[:-1]]
    boudin("pilote_bourrelet", "Bourrelet du casque", bas, 0.0085, "p_caoutchouc")

    def ruban(nom, y0, y1, mat):
        """Bande qui court du front à la nuque, projetée sur la coque."""
        vr = []
        for theta in np.linspace(25, 172, 60):                  # 0° devant, 90° au sommet
            t = math.radians(theta)
            for y in np.linspace(y0, y1, 5):
                lat = math.asin(y / ry)
                d = np.array([math.cos(t) * math.cos(lat), math.sin(lat), math.sin(t) * math.cos(lat)])
                vr.append(point(math.degrees(math.atan2(d[1], d[0])), math.degrees(math.asin(d[2])), 0.0009))
        fr = [[i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j] for i in range(59) for j in range(4)]
        pieces.append(Piece(nom, "Décoration du casque", vr, fr, rigide(h, len(vr), ("head", 1.0)), [mat], casque=1))

    ruban("pilote_bande", -0.016, 0.016, "p_coque_blanche")
    ruban("pilote_filet_g", 0.022, 0.033, "p_coque_noire")
    ruban("pilote_filet_d", -0.033, -0.022, "p_coque_noire")

    # visière relevée : le visage reste visible
    bascule = np.array([[math.cos(math.radians(-44)), 0, math.sin(math.radians(-44))], [0, 1, 0],
                        [-math.sin(math.radians(-44)), 0, math.cos(math.radians(-44))]])
    pf, ef = np.linspace(-82, 82, 49), np.linspace(-13, 20, 14)
    vv = []
    for e in ef:
        for p_ in pf:
            serre = 1 - 0.55 * (abs(p_) / 82) ** 4
            q = point(p_, el_c + (e - el_c) * serre, 0.0075) - centre
            vv.append(centre + bascule @ q)
    n = len(pf)
    fv = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j]
          for i in range(len(ef) - 1) for j in range(n - 1)]
    pieces.append(Piece("pilote_visiere", "Visière relevée", vv, fv, rigide(h, len(vv), ("head", 1.0)),
                        ["p_visiere"], casque=1))
    for s in (-1, 1):
        c = point(s * 86, el_c, 0.006)
        axes = np.column_stack([(1.0, 0, 0), (0, 0, 1.0), (0, s, 0)])
        ve, fe = ellipsoide(c, axes, (0.022, 0.022, 0.009), 24, 12)
        pieces.append(Piece(f"pilote_pivot_{'g' if s > 0 else 'd'}", "Pivot de visière", ve, fe,
                            rigide(h, len(ve), ("head", 1.0)), ["p_metal"], casque=1))
    return pieces


# ------------------------------------------------------------------ assemblage

def fabriquer(sexe="homme", teinte="moyenne", fin=True):
    """fin=False : version allégée pour le navigateur."""
    h = Humain(sexe=sexe, taille=1.76 if sexe == "homme" else 1.68,
               details={"nose-scale-depth-incr": 0.15, "chin-prominent-incr": 0.25 if sexe == "homme" else 0.0,
                        "chin-width-incr": 0.30 if sexe == "homme" else 0.0, "head-oval": 0.35})
    materiaux(teinte)
    f = visage(h)
    piece_tete, tete = peau(h, f, sexe, teinte, 2 if fin else 1)
    combi, mesures = combinaison(h)
    pieces = [piece_tete, cheveux(h, f, tete)] + yeux(h, f) + combi + gants(h) + bottes(h)
    pieces += protections(h, mesures) + casque(h, f, fin)
    return h, pieces, poils_visage(h, f, tete, sexe)


def poses(h):
    corps = np.unique(h.faces[h.groupes == "peau"])
    resultat = {}
    for etat in (posture.DROIT, posture.COUCHE):
        pose, erreur = posture.asseoir(h, etat, h.sommets[corps], h.poids[corps])
        print(f"pose {etat['nom']} : écart mains/pieds {erreur * 1000:.1f} mm")
        resultat[etat["nom"]] = pose
    return resultat


def _objet(piece, v):
    me = bpy.data.meshes.new(piece.nom)
    me.from_pydata(v.tolist(), [], piece.faces)
    for m in piece.mats:
        me.materials.append(outils.MATS[m])
    if piece.face_mat is not None:
        me.polygons.foreach_set("material_index", piece.face_mat)
    if piece.uv is not None:
        me.uv_layers.new(name="UVMap").uv.foreach_set("vector", np.asarray(piece.uv, np.float32).reshape(-1))
    me.update()
    me.shade_smooth()
    o = bpy.data.objects.new(piece.nom, me)
    bpy.context.scene.collection.objects.link(o)
    o["piece"] = piece.titre
    o["systeme"] = "pilote"
    for k, val in piece.props.items():
        o[k] = val
    return o


def _epaissir(piece):
    """Donne une épaisseur à la coque du casque (modificateur appliqué au repos)."""
    o = _objet(piece, piece.v)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    bmesh.ops.dissolve_degenerate(bm, dist=0.0002, edges=bm.edges)
    bm.to_mesh(o.data)
    bm.free()
    md = o.modifiers.new("epaisseur", "SOLIDIFY")
    md.thickness = piece.epaisseur
    md.offset = -1
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    piece.v = np.array([p.co for p in me.vertices], float)
    piece.faces = [list(p.vertices) for p in me.polygons]
    piece.face_mat = [p.material_index for p in me.polygons]
    piece.poids = np.repeat(piece.poids[:1], len(piece.v), axis=0)
    bpy.data.objects.remove(o)


def squelette(h):
    arm = bpy.data.armatures.new("squelette_pilote")
    o = bpy.data.objects.new("squelette_pilote", arm)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    for n in h.ordre:
        b = arm.edit_bones.new(n)
        b.head = Vector(h.tete[n])
        b.tail = Vector(h.queue[n])
        if h.parent[n]:
            b.parent = arm.edit_bones[h.parent[n]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return o


def poser_squelette(h, arm, pose, image):
    delta = {}
    for n in h.ordre:
        m = Matrix([list(r) for r in pose.R[n]]).to_4x4()
        delta[n] = Matrix.Translation(Vector(pose.P[n])) @ m @ Matrix.Translation(-Vector(h.tete[n]))
    for n in h.ordre:
        repos = arm.data.bones[n].matrix_local
        parent = delta[h.parent[n]] if h.parent[n] else Matrix.Identity(4)
        pb = arm.pose.bones[n]
        pb.matrix_basis = repos.inverted() @ parent.inverted() @ delta[n] @ repos
        pb.rotation_mode = "QUATERNION"
        for canal in ("location", "rotation_quaternion"):
            pb.keyframe_insert(canal, frame=image)


def monter_avec_squelette(h, pieces, les_poses):
    """Le personnage riggé : maillages au repos + armature, animés de « droit » à « couché »."""
    arm = squelette(h)
    arm.hide_render = True
    objets = []
    for piece in pieces:
        o = _objet(piece, piece.v)
        for j, n in enumerate(h.os):
            idx = np.nonzero(piece.poids[:, j])[0]
            if len(idx):
                g = o.vertex_groups.new(name=n)
                for i in idx:
                    g.add([int(i)], float(piece.poids[i, j]), "REPLACE")
        o.parent = arm
        o.modifiers.new("squelette", "ARMATURE").object = arm
        objets.append(o)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 96
    for image, nom in ((1, "droit"), (24, "droit"), (60, "couche"), (96, "couche")):
        poser_squelette(h, arm, les_poses[nom], image)
    sc.frame_set(1)
    return arm, objets


def exporter_glb(chemin, pieces, les_poses):
    """Le pilote seul, déjà posé, avec la position couchée en clé de forme."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    outils.MATS.clear()
    racine = bpy.data.objects.new("pilote", None)
    bpy.context.scene.collection.objects.link(racine)
    images = {}
    for piece in pieces:
        for m in piece.mats:
            if m not in outils.MATS:
                _recreer(m, images)
        o = _objet(piece, les_poses["droit"].deformer(piece.v, piece.poids))
        o.parent = racine
        o.shape_key_add(name="droit", from_mix=False)
        cle = o.shape_key_add(name="couche", from_mix=False)
        cle.data.foreach_set("co", les_poses["couche"].deformer(piece.v, piece.poids).astype(np.float32).reshape(-1))
        cle.value = 0.0
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format="GLB", export_extras=True, export_apply=False, export_yup=True,
        export_cameras=False, export_lights=False, export_animations=False, export_morph=True,
        export_morph_normal=True, export_image_format="JPEG", export_jpeg_quality=88)


_FICHES_MAT = {}


def _noter_materiaux():
    """Mémorise les matériaux pour les recréer dans la scène d'export (sans les textures de relief)."""
    _FICHES_MAT.clear()
    for nom, m in outils.MATS.items():
        if not nom.startswith("p_"):
            continue
        p = m.node_tree.nodes["Principled BSDF"]
        image = None
        for noeud in m.node_tree.nodes:
            if noeud.type == "TEX_IMAGE":
                px = np.empty(len(noeud.image.pixels), np.float32)
                noeud.image.pixels.foreach_get(px)
                image = (noeud.image.name, tuple(noeud.image.size), px)
        _FICHES_MAT[nom] = dict(couleur=tuple(p.inputs["Base Color"].default_value)[:3],
                                metal=p.inputs["Metallic"].default_value,
                                rugosite=p.inputs["Roughness"].default_value,
                                vernis=p.inputs["Coat Weight"].default_value,
                                alpha=p.inputs["Alpha"].default_value, image=image)


def _recreer(nom, images):
    d = _FICHES_MAT[nom]
    m = outils.mat(nom, d["couleur"], d["metal"], d["rugosite"], d["vernis"], 0.1)
    p = m.node_tree.nodes["Principled BSDF"]
    if d["alpha"] < 1:
        p.inputs["Alpha"].default_value = d["alpha"]
        m.surface_render_method = "BLENDED"
    if d["image"]:
        titre, (l, ht), px = d["image"]
        img = bpy.data.images.new(titre, l, ht, alpha=True)
        img.pixels.foreach_set(px)
        img.file_format = "PNG"
        img.pack()
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = img
        m.node_tree.links.new(t.outputs["Color"], p.inputs["Base Color"])


VUES = {
    # nom : (position, cible, focale, image de l'animation, avec casque, largeur, hauteur)
    "conduite": ((2.95, -3.20, 1.60), (-0.02, 0.0, 0.89), 68, 1, True, 1600, 1200),
    "profil": ((0.05, -5.10, 1.10), (-0.02, 0.0, 0.89), 78, 1, True, 1600, 1200),
    "couche": ((-2.80, -2.75, 1.85), (0.02, 0.0, 0.83), 68, 96, True, 1600, 1200),
    # positions relatives à la tête
    "portrait": ((1.00, -0.55, 0.03), (0.012, 0.0, 0.055), 105, 1, False, 1200, 1400),
    "casque": ((1.05, -0.66, 0.06), (0.012, 0.0, 0.030), 80, 1, True, 1200, 1200),
}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    options = dict((a[2:].split("=") + [""])[:2] for a in sys.argv[1:] if a.startswith("--"))
    sortie = os.path.abspath(args[0] if args else "sortie")
    os.makedirs(sortie, exist_ok=True)
    sexe = "femme" if "femme" in options else "homme"
    teinte = options.get("peau") or "moyenne"
    vues = [x for x in options.get("vues", "conduite,profil,couche,portrait").split(",") if x]
    t0 = time.time()

    construire.construire()
    h, pieces, brins = fabriquer(sexe, teinte)
    for piece in pieces:
        if hasattr(piece, "epaisseur"):
            _epaissir(piece)
    les_poses = poses(h)
    _, objets = monter_avec_squelette(h, pieces, les_poses)
    for o in objets:                                        # la calotte ne sert qu'au garage 3D
        if o.name == "pilote_cheveux":
            o.hide_render = o.hide_viewport = True
    poils = creer_poils(brins)                              # suivent l'os de la tête, d'un bloc
    for image, etat in ((1, "droit"), (24, "droit"), (60, "couche"), (96, "couche")):
        pose = les_poses[etat]
        m = (Matrix.Translation(Vector(pose.P["head"])) @ Matrix([list(r) for r in pose.R["head"]]).to_4x4()
             @ Matrix.Translation(-Vector(h.tete["head"])))
        poils.location, poils.rotation_euler = m.to_translation(), m.to_euler()
        poils.keyframe_insert("location", frame=image)
        poils.keyframe_insert("rotation_euler", frame=image)
    tris = sum(sum(len(f) - 2 for f in p.faces) for p in pieces)
    print(f"pilote : {len(pieces)} pièces, {tris} triangles, {time.time() - t0:.0f} s")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(sortie, "fauve_v4_pilote.blend"), compress=True)

    if vues:
        studio.decor()
        sc = bpy.context.scene
        for nom in vues:
            position, cible, focale, image, avec_casque, l, ht = VUES[nom]
            sc.frame_set(image)
            if nom in ("portrait", "casque"):
                tete = Vector(les_poses["droit"].P["head"])
                position, cible = tete + Vector(position), tete + Vector(cible)
            for o in objets:
                if o.get("casque"):
                    o.hide_render = not avec_casque
            studio.camera(position, cible, focale, 4.0 if nom == "portrait" else None)
            apercu = "apercu" in options
            studio.reglages(l // 2 if apercu else l, ht // 2 if apercu else ht, 24 if apercu else 96, 0.03)
            t = time.time()
            studio.rendre(os.path.join(sortie, f"pilote_{nom}.png"))
            print(f"VUE {nom} : {time.time() - t:.0f} s", flush=True)

    _, legeres, _ = fabriquer(sexe, teinte, fin=False)
    for piece in legeres:
        if hasattr(piece, "epaisseur"):
            _epaissir(piece)
    _noter_materiaux()
    exporter_glb(os.path.join(sortie, "pilote.glb"), legeres, les_poses)
    print(f"terminé en {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
