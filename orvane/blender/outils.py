"""Petite boîte à outils au-dessus de Blender : maillages, tubes, pièces tournées, textes, matières."""
import os
import numpy as np
import bmesh
import bpy
import shapely
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
POLICE = os.path.join(ICI, '..', 'polices', 'Michroma-Regular.ttf')
FIN = True          # False : version légère pour le web


def n_seg(haut, bas=None):
    return haut if FIN else (bas or max(8, haut // 3))


# --- Scène et collections ------------------------------------------------------------------------------------------
def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    _mat.clear()
    _txt.clear()
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1
    return s


def coll(nom, parent=None):
    c = bpy.data.collections.get(nom)
    if not c:
        c = bpy.data.collections.new(nom)
        (coll(parent) if parent else bpy.context.scene.collection).children.link(c)
    return c


def objet(nom, vf, mat, c, normales=None, lisse=35, parent=None, matrice=None):
    """Crée un objet. lisse : angle au-delà duquel une arête reste vive (None = facettes)."""
    if isinstance(vf, bpy.types.Mesh):
        me = vf
    else:
        v, f = vf
        me = bpy.data.meshes.new(nom)
        f = f.tolist() if isinstance(f, np.ndarray) else f
        me.from_pydata(np.asarray(v, float).tolist(), [], [[i for i in q if i >= 0] for q in f])
        me.materials.append(M(mat))
        if normales is not None:
            me.normals_split_custom_set_from_vertices(np.asarray(normales, float).tolist())
        elif lisse is not None:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=np.radians(lisse))
    o = bpy.data.objects.new(nom, me)
    coll(c).objects.link(o)
    if matrice is not None:
        o.matrix_world = Matrix(np.asarray(matrice).tolist())
    if parent is not None:
        o.parent = parent
    return o


def vide(nom, c, pos=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(nom, None)
    o.empty_display_size = .1
    coll(c).objects.link(o)
    o.location = pos
    o.parent = parent
    return o


# --- Géométrie -----------------------------------------------------------------------------------------------------
def fusion(*vfs):
    V, F, n = [], [], 0
    for v, f in vfs:
        v = np.asarray(v, float)
        V.append(v)
        F += [[i + n for i in q if i >= 0] for q in (f.tolist() if isinstance(f, np.ndarray) else f)]
        n += len(v)
    return np.concatenate(V), F


def appliquer(vf, m):
    v, f = vf
    m = np.asarray(m, float)
    v = np.asarray(v, float) @ m[:3, :3].T + m[:3, 3]
    if np.linalg.det(m[:3, :3]) < 0:
        f = [list(q)[::-1] for q in f]
    return v, f


def T(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = x, y, z
    return m


def R(axe, deg):
    return np.array(Matrix.Rotation(np.radians(deg), 4, axe))


def E(x=1, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.])


def repere(o, x, y, z):
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
    return m


def tourner(profil, n=64, axe='X', ferme=False, bouts=True):
    """Pièce de révolution. profil : liste de (position sur l'axe, rayon)."""
    n = n_seg(n)
    pr = np.array(profil, float)
    a = np.arange(n) * 2 * np.pi / n
    k = len(pr)
    v = np.stack([np.repeat(pr[:, 0], n), np.outer(pr[:, 1], np.cos(a)).ravel(), np.outer(pr[:, 1], np.sin(a)).ravel()], -1)
    f = []
    for i in range(k if ferme else k - 1):
        i2 = (i + 1) % k
        for j in range(n):
            j2 = (j + 1) % n
            f.append([i * n + j, i * n + j2, i2 * n + j2, i2 * n + j])
    if bouts and not ferme:
        if pr[0, 1] > 1e-6:
            f.append(list(range(n))[::-1])
        if pr[-1, 1] > 1e-6:
            f.append([(k - 1) * n + j for j in range(n)])
    f = [q[::-1] for q in f] if pr[-1, 0] < pr[0, 0] and not ferme else f
    v = {'X': v, 'Y': v[:, [2, 0, 1]], 'Z': v[:, [1, 2, 0]]}[axe]
    return v, f


def cyl(r, a, b, n=48, axe='X', ch=.0015):
    """Cylindre chanfreiné entre a et b sur l'axe."""
    c = min(ch, r * .4, abs(b - a) * .3)
    return tourner([(a, r - c), (a + c, r), (b - c, r), (b, r - c)], n, axe)


def lisser_points(P, n):
    P = np.asarray(P, float)
    if len(P) == 2:
        return P[0] + np.linspace(0, 1, n)[:, None] * (P[1] - P[0])
    from scipy.interpolate import CubicSpline
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .5)])
    fin = CubicSpline(d, P)(np.linspace(0, d[-1], n * 4))
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fin, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, fin[:, i]) for i in range(3)], -1)


def tube(points, r, n=20, pas=40, ferme=False, bouts=True, lisse=True, section=None):
    """Tube le long d'une courbe. r : rayon constant ou liste. section : contour (u, v) à balayer au lieu d'un cercle."""
    n, pas = n_seg(n, 8), n_seg(pas, max(6, pas // 2)) if lisse else len(points)
    P = lisser_points(points, pas) if lisse else np.asarray(points, float)
    k = len(P)
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0) if ferme else np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    u = np.cross(t[0], [0, 0, 1])
    if np.linalg.norm(u) < 1e-3:
        u = np.cross(t[0], [0, 1, 0])
    U = []
    for i in range(k):
        u = u - (u @ t[i]) * t[i]
        u = u / np.linalg.norm(u)
        U.append(u)
    U = np.array(U)
    W = np.cross(t, U)
    if section is None:
        a = np.arange(n) * 2 * np.pi / n
        c = np.stack([np.cos(a), np.sin(a)], -1)
    else:
        c, n = np.asarray(section, float), len(section)
    rr = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, np.size(r)), np.atleast_1d(r).astype(float)) if np.size(r) > 1 else np.full(k, float(np.ravel(r)[0]))
    v = (P[:, None] + rr[:, None, None] * (c[None, :, :1] * U[:, None] + c[None, :, 1:] * W[:, None])).reshape(-1, 3)
    f = []
    for i in range(k if ferme else k - 1):
        for j in range(n):
            f.append([i * n + j, i * n + (j + 1) % n, ((i + 1) % k) * n + (j + 1) % n, ((i + 1) % k) * n + j])
    if bouts and not ferme:
        f += [list(range(n))[::-1], [(k - 1) * n + j for j in range(n)]]
    return v, f


def _bm_sortie(bm):
    bm.verts.index_update()
    v = np.array([x.co[:] for x in bm.verts])
    f = [[x.index for x in q.verts] for q in bm.faces]
    bm.free()
    return v, f


def biseauter(vf, b, seg=2, angle=35):
    if not FIN:
        seg = 1
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in np.asarray(vf[0]).tolist()]
    for q in vf[1]:
        try:
            bm.faces.new([vs[i] for i in q if i >= 0])
        except ValueError:
            pass
    bm.normal_update()
    e = [x for x in bm.edges if len(x.link_faces) == 2 and x.calc_face_angle(0) > np.radians(angle)]
    bmesh.ops.bevel(bm, geom=e, offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return _bm_sortie(bm)


def prisme(poly, a, b, biseau=.0015, axe='Z', seg=2):
    """Extrusion d'un contour shapely (trous compris) entre les hauteurs a et b."""
    if not isinstance(poly, shapely.Geometry):
        poly = shapely.Polygon(poly)
    poly = shapely.geometry.polygon.orient(poly)
    tri = shapely.constrained_delaunay_triangles(poly).geoms if poly.interiors else None
    pts, idx = [], {}

    def ix(p):
        k = (round(p[0], 7), round(p[1], 7))
        if k not in idx:
            idx[k] = len(pts)
            pts.append(k)
        return idx[k]
    cot = []
    for an in [poly.exterior, *poly.interiors]:
        c = [ix(p) for p in an.coords[:-1]]
        cot.append(c)
    faces = [cot[0]] if tri is None else [[ix(p) for p in shapely.geometry.polygon.orient(t).exterior.coords[:-1]] for t in tri]
    n = len(pts)
    P = np.array(pts)
    v = np.concatenate([np.c_[P, np.full(n, a)], np.c_[P, np.full(n, b)]])
    f = [[i + n for i in q] for q in faces] + [q[::-1] for q in faces]
    for c in cot:
        for i in range(len(c)):
            j = (i + 1) % len(c)
            f.append([c[i], c[j], c[j] + n, c[i] + n])
    if biseau:
        v, f = biseauter((v, f), biseau, seg)
    m = {'Z': np.eye(4), 'X': repere((0, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'Y': repere((0, 0, 0), (0, 0, 1), (1, 0, 0), (0, 1, 0))}[axe]
    return appliquer((v, f), m)


def boite(dx, dy, dz, r=.004, seg=3, centre=(0, 0, 0)):
    x, y, z = dx / 2, dy / 2, dz / 2
    v = np.array([(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]) + centre
    f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    return biseauter((v, f), min(r, .49 * min(dx, dy, dz)), seg) if r else (v, f)


def rond(points, r):
    """Polygone aux coins arrondis."""
    q = 6 if FIN else 2
    return shapely.Polygon(points).buffer(-r, q).buffer(2 * r, q).buffer(-r, q)


def volume(vf):
    v = np.asarray(vf[0])
    s = 0.
    for q in vf[1]:
        q = [i for i in q if i >= 0]
        for i in range(1, len(q) - 1):
            s += np.dot(v[q[0]], np.cross(v[q[i]], v[q[i + 1]])) / 6
    return abs(s)


def booleen(a, b, op='DIFFERENCE'):
    """a - b (ou autre) avec le solveur exact. a, b : (v, f)."""
    obs = []
    for k, vf in enumerate((a, b)):
        me = bpy.data.meshes.new('_b%d' % k)
        me.from_pydata(np.asarray(vf[0]).tolist(), [], [[i for i in q if i >= 0] for q in vf[1]])
        o = bpy.data.objects.new('_b%d' % k, me)
        bpy.context.scene.collection.objects.link(o)
        obs.append(o)
    m = obs[0].modifiers.new('b', 'BOOLEAN')
    m.object, m.operation, m.solver = obs[1], op, 'EXACT'
    m.use_self = True
    me = bpy.data.meshes.new_from_object(obs[0].evaluated_get(bpy.context.evaluated_depsgraph_get()))
    v = np.array([x.co[:] for x in me.vertices])
    f = [list(p.vertices) for p in me.polygons]
    bpy.data.meshes.remove(me)
    for o in obs:
        d = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(d)
    return v, f


# --- Textes --------------------------------------------------------------------------------------------------------
_txt = {}


def lettres(s, espace=1.0, biseau=.03, finesse=None):
    """Maillage du texte, hauteur de capitale = 1, centré en x, base à y = 0, relief de z = 0 à 1."""
    k = (s, espace, biseau, FIN)
    if k not in _txt:
        cu = bpy.data.curves.new('t', 'FONT')
        cu.font = bpy.data.fonts.load(POLICE, check_existing=True)
        cu.body, cu.align_x, cu.space_character = s, 'CENTER', espace
        cu.resolution_u = 5 if FIN else 2
        cu.extrude = .5
        cu.bevel_depth, cu.bevel_resolution = 0, 0
        o = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        v = np.array([x.co[:] for x in me.vertices])
        f = [list(p.vertices) for p in me.polygons]
        bpy.data.objects.remove(o)
        bpy.data.curves.remove(cu)
        bpy.data.meshes.remove(me)
        if 'O' not in _txt:
            _txt['O'] = .72      # hauteur de capitale de la police, mesurée au premier texte
            if s != 'E':
                e, _ = lettres_brutes('E')
                _txt['O'] = e[:, 1].max() - e[:, 1].min()
        v = v / _txt['O']
        v[:, 2] = np.where(v[:, 2] > 0, 1., 0.)
        # souder les sommets doublés par Blender
        q, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True)
        inv = inv.ravel()
        f = [[int(inv[i]) for i in x] for x in f]
        f = [x for x in f if len(set(x)) == len(x)]
        _txt[k] = q, f
    v, f = _txt[k]
    return v.copy(), f


def lettres_brutes(s):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.font = bpy.data.fonts.load(POLICE, check_existing=True)
    cu.body = s
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    v = np.array([x.co[:] for x in me.vertices])
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    return v, []


def couper_aretes(vf, lmax):
    """Raccourcit les longues arêtes pour pouvoir épouser une surface courbe."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in vf[0].tolist()]
    for q in vf[1]:
        try:
            bm.faces.new([vs[i] for i in q])
        except ValueError:
            pass
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    for _ in range(5):
        e = [x for x in bm.edges if x.calc_length() > lmax]
        if not e:
            break
        bmesh.ops.subdivide_edges(bm, edges=e, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    return _bm_sortie(bm)


def texte(nom, s, h, m, relief=.002, mat='chrome', c='Orvane', parent=None, espace=1., italique=0., fonction=None, lmax=None):
    """Texte en relief. h : hauteur des capitales. m : repère (x = sens de lecture, y = haut, z = vers le lecteur).
    fonction(u, v, w) : pose sur une surface courbe à la place du repère."""
    v, f = lettres(s, espace)
    v = v * [h, h, 1e-4]
    v[:, 1] -= h / 2
    v[:, 0] += v[:, 1] * italique
    dos = v[:, 2] < .5e-4                # l'arrière des lettres est caché : on l'enlève
    f = [q for q in f if not all(dos[i] for i in q)]
    if lmax and FIN:
        v, f = couper_aretes((v, f), lmax)
    v[:, 2] = np.where(v[:, 2] > .5e-4, relief, -min(relief, .002))
    v = fonction(v[:, 0], v[:, 1], v[:, 2]) if fonction else v @ np.asarray(m)[:3, :3].T + np.asarray(m)[:3, 3]
    return objet(nom, (v, f), mat, c, lisse=30, parent=parent)


def largeur_texte(s, h, espace=1.):
    v, _ = lettres(s, espace)
    return (v[:, 0].max() - v[:, 0].min()) * h


# --- Matières ------------------------------------------------------------------------------------------------------
_mat = {}
VERRES = dict(vitre=((.42, .46, .48), 1.34), verre_phare=((.97, .98, 1.), 1.5), verre_feu=((.85, .035, .03), 1.5))
# nom : couleur (linéaire), métal, rugosité, puis réglages éventuels du Principled BSDF
MATIERES = dict(
    peinture=((.52, .004, .008), .25, .32, {'Coat Weight': 1., 'Coat Roughness': .015, 'Coat IOR': 1.6}),
    noir_satin=((.012, .012, .013), 0, .42, {}),
    noir_mat=((.008, .008, .009), 0, .8, {}),
    noir_brillant=((.004, .004, .005), 0, .08, {'Coat Weight': 1., 'Coat Roughness': .02}),
    vitre=((.10, .125, .135), 0, .0, {'Transmission Weight': 1., 'IOR': 1.0001, 'Coat Weight': 1., 'Coat Roughness': .0, 'Coat IOR': 1.6}),
    verre_phare=((.95, .97, 1.), 0, .0, {'Transmission Weight': 1., 'IOR': 1.0001, 'Coat Weight': 1., 'Coat Roughness': .0, 'Coat IOR': 1.5}),
    verre_feu=((.75, .010, .012), 0, .02, {'Transmission Weight': 1., 'IOR': 1.0001, 'Coat Weight': 1., 'Coat Roughness': .0, 'Coat IOR': 1.55}),
    lentille=((.9, .95, 1.), 0, .0, {'Transmission Weight': 1., 'IOR': 1.5}),
    chrome=((.82, .83, .85), 1, .06, {}),
    coupe=((.62, .10, .015), 0, .45, {}),
    lettre=((.86, .87, .89), .55, .28, {'Emission Color': (.9, .93, 1., 1), 'Emission Strength': .16}),
    chrome_noir=((.08, .08, .085), 1, .16, {}),
    alu=((.60, .61, .63), 1, .30, {}),
    alu_brut=((.42, .43, .44), 1, .48, {}),
    jante=((.68, .69, .71), 1, .24, {'Coat Weight': .6, 'Coat Roughness': .05}),
    acier=((.50, .50, .51), 1, .24, {}),
    fonte=((.06, .06, .065), .6, .55, {}),
    disque=((.40, .40, .41), 1, .30, {'Anisotropic': .7}),
    inox=((.62, .58, .53), 1, .22, {}),
    pneu=((.011, .011, .012), 0, .66, {}),
    blanc=((.80, .80, .78), 0, .45, {}),
    blanc_pneu=((.62, .62, .59), 0, .6, {}),
    rouge_moteur=((.42, .004, .006), .1, .38, {'Coat Weight': .5, 'Coat Roughness': .12}),
    rouge_etrier=((.55, .006, .008), 0, .28, {'Coat Weight': 1., 'Coat Roughness': .05}),
    cuir=((.016, .015, .015), 0, .46, {}),
    cuir_rouge=((.28, .006, .008), 0, .46, {}),
    tissu=((.02, .02, .022), 0, .9, {}),
    plastique=((.022, .022, .024), 0, .5, {}),
    caoutchouc=((.012, .012, .012), 0, .6, {}),
    cuivre=((.72, .32, .16), 1, .3, {}),
    laiton=((.70, .48, .18), 1, .3, {}),
    ceramique=((.8, .8, .78), 0, .25, {}),
    bleu=((.01, .06, .35), 0, .35, {}),
    jaune=((.75, .42, .01), 0, .35, {}),
    plaque=((.78, .78, .76), 0, .35, {}),
    encre_bleue=((.010, .018, .12), 0, .4, {}),
    led_blanche=((.9, .95, 1.), 0, .3, {'Emission Color': (.85, .93, 1., 1), 'Emission Strength': 14.}),
    led_blanche_douce=((.85, .86, .88), 0, .3, {'Emission Color': (1., .97, .92, 1), 'Emission Strength': 1.2}),
    led_phare=((.9, .95, 1.), 0, .3, {'Emission Color': (.80, .92, 1., 1), 'Emission Strength': 45.}),
    led_rouge=((.8, .02, .02), 0, .3, {'Emission Color': (1., .015, .010, 1), 'Emission Strength': 9.}),
    rouge_feu=((.40, .004, .005), 0, .25, {}),
    ecran=((.0, .0, .0), 0, .2, {'Emission Color': (.15, .45, 1., 1), 'Emission Strength': .8}),
    trace_blanche=((.8, .8, .8), 0, .4, {'Emission Color': (1, 1, 1, 1), 'Emission Strength': .25}),
)


def M(nom):
    if nom in _mat:
        return _mat[nom]
    c, metal, rug, plus = MATIERES[nom]
    m = bpy.data.materials.new('Orvane ' + nom)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rug
    for k, v in plus.items():
        b.inputs[k].default_value = v
    m.diffuse_color = (*c, 1)
    _mat[nom] = m
    if FIN:
        _details(nom, m, b)
    return m


def _details(nom, m, b):
    """Grain fin des matières, seulement pour les images Blender."""
    nt = m.node_tree
    if nom in VERRES:              # verre mince : transparent pour la lumière, reflet de Fresnel par-dessus
        teinte, ior = VERRES[nom]
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        tr.inputs['Color'].default_value = (*teinte, 1)
        gl = nt.nodes.new('ShaderNodeBsdfGlossy')
        gl.inputs['Roughness'].default_value = .0
        fr = nt.nodes.new('ShaderNodeFresnel')
        fr.inputs['IOR'].default_value = ior
        mx = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(fr.outputs[0], mx.inputs[0])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(gl.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    elif nom == 'peinture':          # paillettes sous le vernis
        v = nt.nodes.new('ShaderNodeTexVoronoi')
        v.inputs['Scale'].default_value = 2600
        g = nt.nodes.new('ShaderNodeNewGeometry')
        nt.links.new(g.outputs['Position'], v.inputs['Vector'])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .035
        bump.inputs['Distance'].default_value = .0004
        nt.links.new(v.outputs['Distance'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    elif nom in ('alu_brut', 'fonte', 'rouge_moteur', 'pneu', 'cuir', 'tissu', 'plastique', 'cuir_rouge', 'noir_mat'):
        ech, force = dict(alu_brut=(900, .25), fonte=(700, .3), rouge_moteur=(900, .12), pneu=(1500, .15), cuir=(700, .3), tissu=(1500, .5),
                          plastique=(1600, .15), cuir_rouge=(700, .3), noir_mat=(1200, .2))[nom]
        t = nt.nodes.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = ech
        t.inputs['Detail'].default_value = 3
        g = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(g.outputs['Object'], t.inputs['Vector'])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = force
        bump.inputs['Distance'].default_value = .0006
        nt.links.new(t.outputs['Fac'] if 'Fac' in t.outputs else t.outputs[0], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
