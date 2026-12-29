"""Boîte à outils : géométrie, matériaux et objets pour la moto.

Repère : +X = avant, +Y = côté gauche, +Z = haut. Unités en mètres.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

TAU = math.pi * 2
MATS = {}
GROUPES = {}
_BOULONS = {}


def V(*c):
    return Vector(c)


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    GROUPES.clear()
    _BOULONS.clear()


# --------------------------------------------------------------- matériaux

def mat(nom, couleur, metal=0.0, rugosite=0.5, vernis=0.0, rug_vernis=0.04,
        emission=None, force=0.0, transmission=0.0, ior=1.45, aniso=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    e = p.inputs
    e["Base Color"].default_value = (*couleur, 1.0)
    e["Metallic"].default_value = metal
    e["Roughness"].default_value = rugosite
    e["Coat Weight"].default_value = vernis
    e["Coat Roughness"].default_value = rug_vernis
    e["IOR"].default_value = ior
    e["Transmission Weight"].default_value = transmission
    if aniso:
        e["Anisotropic"].default_value = aniso
    if emission:
        e["Emission Color"].default_value = (*emission, 1.0)
        e["Emission Strength"].default_value = force
    m.diffuse_color = (*couleur, 1.0)
    m.metallic = metal
    m.roughness = rugosite
    MATS[nom] = m
    return m


# ---------------------------------------------------------------- groupes

def groupe(nom):
    if nom not in GROUPES:
        o = bpy.data.objects.new(nom, None)
        o.empty_display_size = 0.05
        bpy.context.scene.collection.objects.link(o)
        GROUPES[nom] = o
    return GROUPES[nom]


# ------------------------------------------------- géométrie : (sommets, faces)

def fusion(*geos):
    vs, fs = [], []
    for g in geos:
        if g is None:
            continue
        n = len(vs)
        vs.extend(g[0])
        fs.extend(tuple(i + n for i in f) for f in g[1])
    return vs, fs


def transforme(geo, m):
    vs = [m @ v for v in geo[0]]
    fs = geo[1]
    if m.determinant() < 0:
        fs = [tuple(reversed(f)) for f in fs]
    return vs, fs


def deplace(geo, d):
    d = Vector(d)
    return [v + d for v in geo[0]], geo[1]


def miroir_y(geo):
    return transforme(geo, Matrix.Scale(-1, 4, (0, 1, 0)))


def base_axe(axe):
    """Deux vecteurs perpendiculaires à l'axe (repère direct u, v, axe)."""
    a = Vector(axe).normalized()
    ref = Vector((1, 0, 0)) if abs(a.x) < 0.9 else Vector((0, 0, 1))
    u = (ref - a * ref.dot(a)).normalized()
    v = a.cross(u)
    return u, v, a


def revolution(profil, centre=(0, 0, 0), axe=(0, 0, 1), seg=48,
               ferme=False, debut=0.0, angle=TAU, u0=None):
    """Tour : profil = [(rayon, hauteur le long de l'axe)]."""
    c = Vector(centre)
    u, v, a = base_axe(axe)
    if u0 is not None:
        u = Vector(u0).normalized()
        v = a.cross(u)
    complet = abs(angle - TAU) < 1e-6
    n = seg if complet else seg + 1
    vs, idx = [], []
    for r, h in profil:
        if r < 1e-6:
            vs.append(c + a * h)
            idx.append([len(vs) - 1] * n)
        else:
            ligne = []
            for i in range(n):
                t = debut + angle * i / seg
                vs.append(c + a * h + (u * math.cos(t) + v * math.sin(t)) * r)
                ligne.append(len(vs) - 1)
            idx.append(ligne)
    fs = []
    paires = len(profil) if ferme else len(profil) - 1
    for k in range(paires):
        l0, l1 = idx[k], idx[(k + 1) % len(profil)]
        for i in range(seg):
            j = (i + 1) % n
            f = [l0[i], l0[j], l1[j], l1[i]]
            f = list(dict.fromkeys(f))
            if len(f) >= 3:
                fs.append(tuple(f))
    return vs, fs


def cylindre(p0, p1, r, seg=32, r1=None, bouts=True, chanfrein=0.0):
    p0, p1 = Vector(p0), Vector(p1)
    a = p1 - p0
    h = a.length
    r1 = r if r1 is None else r1
    c = min(chanfrein, r * 0.4, r1 * 0.4, h * 0.3)
    if c > 0:
        profil = [(r - c, 0), (r, c), (r1, h - c), (r1 - c, h)]
    else:
        profil = [(r, 0), (r1, h)]
    if bouts:
        profil = [(0, 0)] + profil + [(0, h)]
    return revolution(profil, p0, a, seg)


def anneau(centre, axe, r_ext, r_int, epaisseur, seg=48, chanfrein=0.0015):
    """Rondelle épaisse centrée."""
    e = epaisseur / 2
    c = min(chanfrein, e * 0.8, (r_ext - r_int) * 0.4)
    profil = [(r_int, -e + c), (r_int + c, -e), (r_ext - c, -e), (r_ext, -e + c),
              (r_ext, e - c), (r_ext - c, e), (r_int + c, e), (r_int, e - c)]
    return revolution(profil, centre, axe, seg, ferme=True)


def tore(centre, axe, R, r, seg=48, rseg=12, debut=0.0, angle=TAU, u0=None):
    profil = [(R + r * math.cos(TAU * i / rseg), r * math.sin(TAU * i / rseg))
              for i in range(rseg)]
    return revolution(profil, centre, axe, seg, ferme=True, debut=debut,
                      angle=angle, u0=u0)


def catmull(pts, par_segment=8):
    pts = [Vector(p) for p in pts]
    if len(pts) < 3:
        return pts
    p = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(par_segment):
            t = k / par_segment
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * b) + (-a + c) * t
                              + (2 * a - 5 * b + 4 * c - d) * t2
                              + (-a + 3 * b - 3 * c + d) * t3))
    out.append(pts[-1])
    return out


def tube(pts, r, seg=16, lisse=8, bouts=True, rayon=None, ecrase=None):
    """Balaye un cercle le long d'un chemin (repères à torsion minimale).

    rayon : fonction t (0..1) -> rayon ; ecrase : (su, sv) section ovale.
    """
    path = catmull(pts, lisse) if lisse else [Vector(p) for p in pts]
    n = len(path)
    tans = []
    for i in range(n):
        t = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        tans.append(t.normalized())
    u, _, _ = base_axe(tans[0])
    vs, rings = [], []
    prec = tans[0]
    for i in range(n):
        t = tans[i]
        q = prec.rotation_difference(t)
        u = q @ u
        u = (u - t * u.dot(t)).normalized()
        w = t.cross(u)
        prec = t
        ri = rayon(i / (n - 1)) if rayon else r
        su, sv = ecrase if ecrase else (1.0, 1.0)
        ring = []
        for k in range(seg):
            a = TAU * k / seg
            vs.append(path[i] + (u * (math.cos(a) * su) + w * (math.sin(a) * sv)) * ri)
            ring.append(len(vs) - 1)
        rings.append(ring)
    fs = []
    for i in range(n - 1):
        for k in range(seg):
            j = (k + 1) % seg
            fs.append((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]))
    if bouts:
        fs.append(tuple(reversed(rings[0])))
        fs.append(tuple(rings[-1]))
    return vs, fs


def raccords(pts, r, seg=16):
    """Tubes droits soudés (cadre treillis) avec boules aux nœuds."""
    geos = []
    for a, b in zip(pts[:-1], pts[1:]):
        geos.append(cylindre(a, b, r, seg, bouts=False))
    for p in pts:
        geos.append(sphere(p, r * 1.04, seg, seg // 2))
    return fusion(*geos)


def sphere(centre, r, seg=24, anneaux=12, echelle=(1, 1, 1)):
    profil = [(0, -r)]
    for i in range(1, anneaux):
        t = -math.pi / 2 + math.pi * i / anneaux
        profil.append((r * math.cos(t), r * math.sin(t)))
    profil.append((0, r))
    g = revolution(profil, (0, 0, 0), (0, 0, 1), seg)
    m = Matrix.Translation(Vector(centre)) @ Matrix.Diagonal((*echelle, 1))
    return transforme(g, m)


def prisme(contour, epaisseur, origine=(0, 0, 0), u=(1, 0, 0), v=(0, 0, 1),
           trous=(), centre=True):
    """Extrude un contour 2D (plan u, v) le long de u×v."""
    o, u, v = Vector(origine), Vector(u), Vector(v)
    w = u.cross(v).normalized()
    boucles = [list(contour)] + [list(t) for t in trous]

    def aire(b):
        return sum(b[i - 1][0] * b[i][1] - b[i][0] * b[i - 1][1] for i in range(len(b))) / 2

    for k, b in enumerate(boucles):
        if (aire(b) < 0) == (k == 0):
            b.reverse()
    plat = [p for b in boucles for p in b]
    n = len(plat)
    w0 = -epaisseur / 2 if centre else 0.0
    vs = [o + u * x + v * y + w * w0 for x, y in plat]
    vs += [o + u * x + v * y + w * (w0 + epaisseur) for x, y in plat]
    tris = tessellate_polygon([[Vector((x, y, 0)) for x, y in b] for b in boucles])
    fs = []
    for t in tris:
        a = (plat[t[1]][0] - plat[t[0]][0]) * (plat[t[2]][1] - plat[t[0]][1]) - \
            (plat[t[2]][0] - plat[t[0]][0]) * (plat[t[1]][1] - plat[t[0]][1])
        if a < 0:
            t = (t[0], t[2], t[1])
        fs.append((t[0] + n, t[1] + n, t[2] + n))
        fs.append((t[2], t[1], t[0]))
    d = 0
    for b in boucles:
        m = len(b)
        for i in range(m):
            a, c = d + i, d + (i + 1) % m
            fs.append((a, c, c + n, a + n))
        d += m
    return vs, fs


def boite(centre, taille, rot=None):
    sx, sy, sz = (t / 2 for t in taille)
    vs = [Vector((x, y, z)) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    m = Matrix.Translation(Vector(centre))
    if rot is not None:
        m = m @ rot
    return transforme((vs, fs), m)


def rot_y(a):
    """Rotation autour de Y : envoie +Z vers (sin a, 0, cos a)."""
    return Matrix.Rotation(a, 4, "Y")


def helice(p0, p1, rayon, spires, fil, seg=10, pas_par_spire=20):
    p0, p1 = Vector(p0), Vector(p1)
    u, v, a = base_axe(p1 - p0)
    h = (p1 - p0).length
    n = int(spires * pas_par_spire)
    pts = []
    for i in range(n + 1):
        t = i / n
        ang = TAU * spires * t
        pts.append(p0 + a * (h * t) + (u * math.cos(ang) + v * math.sin(ang)) * rayon)
    return tube(pts, fil, seg, lisse=0)


def loft(anneaux, ferme=True, bouts=True):
    """Relie des sections (listes de points de même longueur)."""
    vs, idx = [], []
    for ring in anneaux:
        ligne = []
        for p in ring:
            vs.append(Vector(p))
            ligne.append(len(vs) - 1)
        idx.append(ligne)
    n = len(anneaux[0])
    fs = []
    for a, b in zip(idx[:-1], idx[1:]):
        for k in range(n if ferme else n - 1):
            j = (k + 1) % n
            fs.append((a[k], a[j], b[j], b[k]))
    if bouts and ferme:
        fs.append(tuple(reversed(idx[0])))
        fs.append(tuple(idx[-1]))
    return vs, fs


def arrondi(cx, cy, w, h, r, n=4):
    """Contour 2D d'un rectangle arrondi."""
    pts = []
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + qx * (w / 2 - r) + r * math.cos(a),
                        cy + qy * (h / 2 - r) + r * math.sin(a)))
    return pts


def cercle(cx, cy, r, n=24):
    return [(cx + r * math.cos(TAU * i / n), cy + r * math.sin(TAU * i / n)) for i in range(n)]


# ------------------------------------------------------------------ objets

def _uv_boite(me, echelle):
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != ax]
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co[a] * echelle, co[b] * echelle)


def maillage(nom, parties, origine=None, lisse=True, angle_vif=38.0, uv=0.0, recalcule=True):
    """Crée un maillage à partir de [(géométrie, nom_matériau), ...] en repère monde."""
    o = Vector(origine) if origine is not None else Vector((0, 0, 0))
    vs, fs, fm, slots = [], [], [], []
    for geo, m in parties:
        if m not in slots:
            slots.append(m)
        i = slots.index(m)
        n = len(vs)
        vs.extend(v - o for v in geo[0])
        for f in geo[1]:
            fs.append(tuple(k + n for k in f))
            fm.append(i)
    me = bpy.data.meshes.new(nom)
    me.from_pydata(vs, [], fs)
    me.validate(clean_customdata=False)
    for m in slots:
        me.materials.append(MATS[m])
    if len(me.polygons) == len(fm):
        me.polygons.foreach_set("material_index", fm)
    if recalcule:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    me.update()
    if lisse:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(angle_vif))
    if uv:
        _uv_boite(me, uv)
    return me


def objet(nom, parties, groupe_nom, piece=None, origine=None, eclate=(0, 0, 0),
          biseau=0.0, subdiv=0, lisse=True, angle_vif=38.0, uv=0.0, recalcule=True, **props):
    if isinstance(parties, tuple) and len(parties) == 2 and isinstance(parties[1], str):
        parties = [parties]
    me = maillage(nom, parties, origine, lisse, angle_vif, uv, recalcule)
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    if origine is not None:
        o.location = Vector(origine)
    o.parent = groupe(groupe_nom)
    o["piece"] = piece or nom
    o["systeme"] = groupe_nom
    o["eclate"] = [float(x) for x in eclate]
    for k, val in props.items():
        o[k] = val
    if biseau > 0:
        md = o.modifiers.new("biseau", "BEVEL")
        md.width = biseau
        md.segments = 2
        md.limit_method = "ANGLE"
        md.angle_limit = math.radians(40)
        md.harden_normals = False
    if subdiv:
        md = o.modifiers.new("subdivision", "SUBSURF")
        md.levels = subdiv
        md.render_levels = subdiv
    return o


def _mesh_boulon(taille, m):
    cle = (round(taille, 4), m)
    if cle not in _BOULONS:
        r = taille
        rondelle = anneau((0, 0, r * 0.14), (0, 0, 1), r * 1.45, r * 0.5, r * 0.28, seg=20)
        hexa = revolution([(0, r * 0.2), (r, r * 0.2), (r, r * 0.95), (r * 0.82, r * 1.12),
                           (r * 0.5, r * 1.12), (r * 0.46, r * 0.75), (0, r * 0.75)], seg=6)
        _BOULONS[cle] = maillage(f"boulon_{int(taille * 1000)}_{m}",
                                 [(rondelle, m), (hexa, m)], angle_vif=30)
    return _BOULONS[cle]


_compteur = [0]


def boulon(pos, normale, groupe_nom, taille=0.006, m="acier", eclate=(0, 0, 0), origine_rot=None):
    """Vis à tête hexagonale (maillage partagé entre toutes les vis de même taille)."""
    _compteur[0] += 1
    o = bpy.data.objects.new(f"vis_{_compteur[0]:03d}", _mesh_boulon(taille, m))
    bpy.context.scene.collection.objects.link(o)
    n = Vector(normale).normalized()
    q = Vector((0, 0, 1)).rotation_difference(n)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q
    o.location = Vector(pos)
    o.parent = groupe(groupe_nom)
    o["piece"] = "Vis"
    o["systeme"] = groupe_nom
    o["eclate"] = [float(x) for x in Vector(eclate) + n * 0.07]
    return o


def couronne_boulons(centre, axe, rayon, n, groupe_nom, taille=0.005, m="acier",
                     eclate=(0, 0, 0), phase=0.0):
    u, v, a = base_axe(axe)
    c = Vector(centre)
    return [boulon(c + (u * math.cos(phase + TAU * i / n) + v * math.sin(phase + TAU * i / n)) * rayon,
                   a, groupe_nom, taille, m, eclate) for i in range(n)]
