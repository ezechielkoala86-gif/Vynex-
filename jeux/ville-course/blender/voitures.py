"""Voitures originales : cage + surface de subdivision, passages de roue découpés, optiques posées sur la carrosserie."""
import sys
from commun import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree
# repère de travail : x = côté, f = avant, h = hauteur ; dans Blender l'avant est -Y (donc +Z dans le jeu)
V = lambda x, f, h: (x, -f, h)
# stations : f, demi-largeur, bas, épaule, milieu du capot
MOD = {
 'comete': dict(st=[(-2.26, .86, .40, .80, .84), (-2.16, .93, .30, .87, .92), (-1.8, .985, .20, .93, .95), (-1.35, 1.0, .15, .945, .93), (-.9, .975, .13, .89, .90), (-.4, .915, .12, .80, .86), (.2, .90, .12, .765, .84), (.75, .93, .12, .76, .79), (1.05, .965, .12, .785, .735), (1.4, .975, .13, .785, .675), (1.75, .94, .15, .70, .60), (2.05, .85, .18, .56, .49), (2.27, .66, .23, .42, .385)],
   ca=[(-1.95, .62, .50, .90), (-1.45, .70, .50, 1.0), (-.9, .76, .52, 1.115), (-.35, .79, .545, 1.18), (.1, .80, .55, 1.175), (.5, .79, .55, 1.08), (.9, .76, .55, .90), (1.25, .70, .52, .70)], toit=(1, 4), roue=(-1.33, 1.38, .345, .36), aile=1),
 'boreal': dict(st=[(-2.3, .80, .42, .84, .88), (-2.18, .90, .30, .90, .95), (-1.8, .97, .20, .94, .97), (-1.35, .995, .16, .94, .95), (-.9, .96, .14, .90, .92), (-.4, .92, .13, .86, .90), (.2, .91, .13, .845, .90), (.7, .93, .13, .84, .90), (1.05, .955, .13, .85, .865), (1.45, .97, .14, .845, .815), (1.8, .94, .16, .78, .74), (2.12, .86, .20, .66, .62), (2.32, .70, .26, .52, .50)],
   ca=[(-2.0, .58, .44, .91), (-1.5, .68, .48, 1.08), (-1.0, .74, .52, 1.215), (-.5, .77, .55, 1.275), (-.1, .785, .565, 1.265), (.25, .785, .57, 1.17), (.6, .77, .57, .99), (.9, .74, .56, .80)], toit=(1, 4), roue=(-1.36, 1.46, .355, .375), aile=0),
 'pepite': dict(st=[(-1.86, .78, .40, .90, .92), (-1.8, .85, .28, .95, .97), (-1.55, .885, .19, .97, 1.0), (-1.22, .90, .17, .97, .98), (-.8, .885, .15, .955, .96), (-.35, .875, .15, .945, .95), (.15, .87, .15, .93, .95), (.6, .875, .15, .915, .94), (.95, .89, .15, .905, .91), (1.25, .90, .16, .89, .875), (1.55, .87, .18, .82, .82), (1.8, .80, .22, .70, .72), (1.93, .68, .28, .56, .56)],
   ca=[(-1.84, .69, .52, .92), (-1.72, .72, .57, 1.18), (-1.45, .745, .60, 1.40), (-.8, .765, .625, 1.47), (-.1, .77, .63, 1.47), (.35, .765, .62, 1.38), (.75, .75, .60, 1.13), (1.05, .73, .58, .88)], toit=(2, 4), roue=(-1.2, 1.26, .325, .345), aile=2),
 'berline': dict(st=[(-2.3, .76, .42, .92, .95), (-2.2, .84, .30, .97, 1.0), (-1.8, .885, .22, .985, 1.02), (-1.35, .90, .19, .98, 1.0), (-.9, .89, .17, .965, .98), (-.4, .885, .17, .95, .96), (.2, .88, .17, .94, .95), (.75, .885, .17, .93, .94), (1.05, .895, .17, .92, .92), (1.4, .90, .18, .90, .88), (1.8, .87, .20, .84, .82), (2.1, .79, .24, .72, .72), (2.25, .66, .30, .58, .58)],
   ca=[(-1.85, .66, .52, .97), (-1.45, .71, .57, 1.17), (-1.0, .74, .60, 1.37), (-.4, .76, .62, 1.44), (.1, .765, .62, 1.43), (.5, .76, .61, 1.31), (.9, .75, .59, 1.08), (1.2, .73, .57, .88)], toit=(1, 4), roue=(-1.38, 1.36, .325, .345), aile=0),
}
def interp(a, f, k): return float(np.interp(f, [q[0] for q in a], [q[k] for q in a]))

def fabrique(nom, sub=2):
    p = MOD[nom]; st = p['st']; ca = p['ca']; rar, rav, R, RA = p['roue']; col = bpy.data.collections.new(nom); bpy.context.scene.collection.children.link(col)
    def maille(n, v, f, mats, mi, s, crease=()):
        me = bpy.data.meshes.new(nom + '_' + n); me.from_pydata(v, [], f); [me.materials.append(MATS[m]) for m in mats]; me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.update()
        o = bpy.data.objects.new(nom + '_' + n, me); col.objects.link(o)
        if crease:
            at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE'); ed = {tuple(sorted(e.vertices)): e.index for e in me.edges}
            for a, b, c in crease:
                k = ed.get(tuple(sorted((a, b))))
                if k is not None: at.data[k].value = c
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = s; return o
    # ── coque : 9 colonnes par demi-section, miroir
    v = []; f = []; mi = []; cr = []
    def section(F, w, b, e, c):
        fl = 1 if F < 0 else .5; return [(0, b), (w * .80, b), (w * .955, b + .05), (w * .985, b + (e - b) * .36), (w, b + (e - b) * .66), (w * .975, e - .045), (w * .885, e + .004), (w * .60, max(c, e - .06) * .55 + c * .45), (w * .28, c + .006), (0, c + .01)]
    n = 10; m = 2 * n - 2
    for s in st:
        q = section(*s); L_ = [V(x, s[0], h) for x, h in q] + [V(-x, s[0], h) for x, h in q[-2:0:-1]]; v += L_
    for i in range(len(st) - 1):
        for k in range(m):
            a, b = i * m + k, i * m + (k + 1) % m; f.append([a, b, b + m, a + m]); kk = min(k, m - 1 - k); mi.append(1 if kk < 2 else 0)
        for k in (2, m - 2): cr.append((i * m + k, i * m + k + m, .55))
        for k in (5, m - 5): cr.append((i * m + k, i * m + k + m, .35))
    for e, i in ((0, 0), (1, len(st) - 1)): # faces avant et arrière en bandes
        for k in range(n - 1):
            a, b = i * m + k, i * m + k + 1; c, d = i * m + (m - k - 1) % m, i * m + (m - k) % m
            q = [a, b, c, d]; q = [x for j, x in enumerate(q) if x not in q[:j]]; f.append(q if e else q[::-1]); mi.append(0)
        for k in range(m): cr.append((i * m + k, i * m + (k + 1) % m, .5))
    coque = maille('coque', v, f, ['peinture', 'noir'], mi, sub, cr)
    # ── habitacle : vitres, montants et toit peints
    v = []; f = []; mi = []; cr = []; t0, t1 = p['toit']
    for F, wb, wt, h in ca:
        e = interp(st, F, 3); base = min(e, h) - .10; q = [(wb + .03, base - .06), (wb, max(base, min(e, h - .06) - .02)), (wb * .45 + wt * .55 + .035, (e * .42 + h * .58) if h > e + .08 else h - .03), (wt + .035, h - .045), (wt - .03, h - .008), (wt * .5, h + .012), (0, h + .018)]
        v += [V(x, F, z) for x, z in q] + [V(-x, F, z) for x, z in q[-2::-1]]
    n2 = 13
    for i in range(len(ca) - 1):
        for k in range(n2 - 1):
            a = i * n2 + k; f.append([a, a + 1, a + n2 + 1, a + n2]); kk = min(k, n2 - 2 - k); toit = t0 <= i < t1
            mi.append(1 if kk == 3 else (1 if toit and p['aile'] != 9 and i > t0 - 1 else 0) if kk > 3 else (1 if (i == 0 and nom != 'pepite') or i == len(ca) - 2 and kk < 1 else 0))
        for k in (3, 4, 8, 9): cr.append((i * n2 + k, i * n2 + k + n2, .75))
    if nom == 'comete':
        for j, q in enumerate(f):
            i = j // (n2 - 1); kk = min(j % (n2 - 1), n2 - 2 - j % (n2 - 1))
            if kk > 3 and i in (1, 2, 3): mi[j] = 2 # toit en carbone
    hab = maille('cabine', v, f, ['verre', 'peinture', 'carbone'], mi, sub, cr)
    # ── passages de roue
    dg = bpy.context.evaluated_depsgraph_get
    for F in (rar, rav):
        for s in (-1, 1):
            t = Tas(); t.tour('noir', [(0, .60), (RA + .035, .60), (RA + .035, 1.2), (0, 1.2)], (0, 0, 0), 40, ax='x'); o = t.objets('cut', col)[0]; o.scale = (s, 1, 1); o.location = V(0, F, R + .01); bpy.context.view_layer.update()
            bm = coque.modifiers.new('b', 'BOOLEAN'); bm.object = o; bm.operation = 'DIFFERENCE'; bm.solver = 'EXACT'; bm.material_mode = 'TRANSFER' if hasattr(bm, 'material_mode') else 'INDEX'
    bpy.context.view_layer.update()
    def fige(o): me = bpy.data.meshes.new_from_object(o.evaluated_get(dg())); o.modifiers.clear(); o.data = me; return me
    me = fige(coque); fige(hab)
    for q in (me, hab.data): [q.color_attributes.remove(a) for a in list(q.color_attributes)]; ca_ = q.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca_.data.foreach_set('color', np.ones(len(q.loops) * 4, np.float32))
    for o in [o for o in col.objects if o.name.startswith('cut')]: bpy.data.objects.remove(o)
    bv = BVHTree.FromPolygons([x.co for x in me.vertices], [list(q.vertices) for q in me.polygons]); bc = BVHTree.FromPolygons([x.co for x in hab.data.vertices], [list(q.vertices) for q in hab.data.polygons])
    t = Tas()
    def pose(ma, coins, d, nu=10, nv=4, dec=.005, bvh=bv, c=(1, 1, 1), sym=True, bombe=0):
        """Pièce posée sur la tôle : 4 coins (x,f,h) projetés suivant d."""
        D = Vector(V(*d)); A = [Vector(V(*q)) for q in coins]; rate = []; P_ = []
        for j in range(nv + 1):
            for i in range(nu + 1):
                a, b = i / nu, j / nv; q = (A[0] * (1 - a) + A[1] * a) * (1 - b) + (A[3] * (1 - a) + A[2] * a) * b; h = bvh.ray_cast(q - D * 1.5, D)
                pt = (h[0] - D * (dec + bombe * (1 - (2 * a - 1) ** 2) * (1 - (2 * b - 1) ** 2))) if h[0] is not None else q; P_.append(tuple(pt)); rate.append(h[0] is None)
        F_ = [[j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i] for j in range(nv) for i in range(nu)]; F_ = [q for q in F_ if not any(rate[k] for k in q)]
        if not F_: return
        a, b, cc = (Vector(P_[k]) for k in F_[0][:3]); inv = (b - a).cross(cc - b).dot(D) > 0
        t.ajoute(ma, P_, [q[::-1] if inv else q for q in F_], c, True)
        if sym: t.ajoute(ma, [(-x, y, z) for x, y, z in P_], [q if inv else q[::-1] for q in F_], c, True)
    AR = st[0][0]; AV = st[-1][0]; e0, w0, ea = st[0][3], st[0][1], st[-1][3]; ar = (0, 1, 0); av = (0, -1, 0)
    # arrière : bandeau noir, feux, plaque, diffuseur, échappements
    haut = e0 - .03
    if nom in ('comete', 'boreal'):
        pose('noir', [(0, AR, haut - .235), (w0 * .93, AR, haut - .215), (w0 * .90, AR, haut - .02), (0, AR, haut - .01)], ar, 14, 5, .004)
        for q in range(9): pose('grille', [(0, AR, haut - .22 + q * .023), (w0 * .60, AR, haut - .22 + q * .023), (w0 * .60, AR, haut - .211 + q * .023), (0, AR, haut - .211 + q * .023)], ar, 8, 1, .010)
        if nom == 'comete':
            for k, (x, r) in enumerate(((w0 * .76, .082), (w0 * .56, .062))):
                for s in (-1, 1): y = bv.ray_cast(Vector((s * x, 4, haut - .115)), Vector((0, -1, 0)))[0]; yy = (y.y if y else -AR); t.tour('feu', [(r, .03), (r, -.026), (r * .70, -.030), (r * .62, -.018)], (s * x, yy, haut - .115), 24, ax='y') ; t.tour('chrome', [(r + .012, .03), (r + .012, -.036), (r, -.036), (r, .03)], (s * x, yy, haut - .115), 24, ax='y'); t.tour('feu2', [(r * .62, -.018), (r * .45, -.030), (0, -.034)], (s * x, yy, haut - .115), 20, ax='y')
        else:
            pose('feu', [(w0 * .30, AR, haut - .10), (w0 * .92, AR, haut - .085), (w0 * .93, AR, haut - .03), (w0 * .30, AR, haut - .065)], ar, 12, 2, .014); pose('feu', [(0, AR, haut - .093), (w0 * .3, AR, haut - .093), (w0 * .3, AR, haut - .078), (0, AR, haut - .078)], ar, 6, 1, .014)
    else:
        hh = e0; 
        for s in (0,): pose('feu', [(w0 * .70, AR, hh - .30), (w0 * .97, AR, hh - .28), (w0 * .97, AR, hh + .0), (w0 * .72, AR, hh - .02)], ar, 6, 6, .014); pose('feu2', [(w0 * .74, AR, hh - .19), (w0 * .92, AR, hh - .18), (w0 * .92, AR, hh - .11), (w0 * .75, AR, hh - .12)], ar, 5, 2, .02); pose('chrome', [(0, AR, hh - .09), (w0 * .6, AR, hh - .09), (w0 * .6, AR, hh - .065), (0, AR, hh - .065)], ar, 6, 1, .012)
    zb = st[0][2]; y = -AR
    t.boite('noir', -w0 * .86, w0 * .86, y - .40, y - .02, zb - .15, zb + .06, b=.03)
    for k in range(-3, 4): t.boite('carbone', k * .17 - .016, k * .17 + .016, y - .40, y + .03, zb - .145, zb + .02, b=.006)
    if nom == 'comete':
        for x in (-.135, 0, .135): t.tour('chrome', [(.055, .1), (.055, -.055), (.038, -.055), (.038, .1)], (x, y - .015, zb + .10), 20, ax='y'); t.tour('noir', [(.038, -.04), (0, -.04)], (x, y - .015, zb + .10), 16, ax='y')
    else:
        for x in ([-.52, -.40, .40, .52] if nom == 'boreal' else [-.42, .42]): t.tour('chrome', [(.05, .1), (.05, -.045), (.036, -.045), (.036, .1)], (x, y - .03, zb + .02), 20, ax='y'); t.tour('noir', [(.036, -.032), (0, -.032)], (x, y - .03, zb + .02), 16, ax='y')
    pz = (zb + .22) if nom in ('comete', 'boreal') else zb + .16; h = bv.ray_cast(Vector((0, 4, pz)), Vector((0, -1, 0)))[0]; py = (h.y if h else y) + .012
    t.boite('noir', -.275, .275, py - .03, py, pz - .072, pz + .072, b=.01); t.ajoute('plaque', [(.26, py + .003, pz - .06), (-.26, py + .003, pz - .06), (-.26, py + .003, pz + .06), (.26, py + .003, pz + .06)], [[0, 1, 2, 3]], uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    # avant : optiques, prises d'air, lame
    fr = len(st) - 1; ez = st[-3][3]
    if nom == 'comete': pose('optique', [(.50, 1.98, .9), (.80, 1.66, .9), (.86, 1.36, .9), (.66, 1.72, .9)], (0, 0, -1), 10, 5, .006); pose('led', [(.535, 1.95, .9), (.80, 1.67, .9), (.815, 1.645, .9), (.55, 1.925, .9)], (0, 0, -1), 10, 1, .012)
    elif nom == 'boreal': pose('optique', [(.46, 2.10, .9), (.80, 1.90, .9), (.86, 1.55, .9), (.62, 1.80, .9)], (0, 0, -1), 10, 5, .006); pose('led', [(.49, 2.08, .9), (.80, 1.89, .9), (.815, 1.86, .9), (.505, 2.05, .9)], (0, 0, -1), 10, 1, .012)
    else:
        z = ea + (.14 if nom == 'pepite' else .10); 
        if nom == 'pepite': pose('optique', [(.44, AV, z - .13), (.70, AV, z - .13), (.72, AV, z + .06), (.46, AV, z + .06)], av, 8, 6, .01); pose('led', [(.47, AV, z - .11), (.68, AV, z - .11), (.68, AV, z - .085), (.47, AV, z - .085)], av, 8, 1, .018)
        else: pose('optique', [(.40, AV, z - .06), (.74, AV, z - .04), (.78, AV, z + .06), (.42, AV, z + .05)], av, 8, 4, .01); pose('led', [(.42, AV, z - .05), (.74, AV, z - .03), (.74, AV, z - .015), (.42, AV, z - .035)], av, 8, 1, .018)
    zg = st[-1][2]; gh = .16 if nom in ('comete', 'boreal') else .2
    pose('noir', [(0, AV, zg + .02), (.50, AV, zg + .02), (.58, AV, zg + gh), (0, AV, zg + gh)], av, 10, 3, .006); [pose('grille', [(0, AV, zg + .035 + q * .03), (.52, AV, zg + .035 + q * .03), (.52, AV, zg + .043 + q * .03), (0, AV, zg + .043 + q * .03)], av, 8, 1, .012) for q in range(int(gh / .03) - 1)]
    t.boite('carbone', -.60, .60, -AV + .03, -AV + .40, zg - .075, zg - .05, b=.01)
    # flancs : joints de porte, poignée, prise d'air, bas de caisse, rétroviseurs
    sd = (-1, 0, 0); f0, f1 = (-.62, .72) if nom in ('comete', 'boreal') else (-.75, .62)
    ep = lambda F: interp(st, F, 3) - .05
    pose('joint', [(1.2, f0, .22), (1.2, f0 + .009, .22), (1.2, f0 + .10, ep(f0)), (1.2, f0 + .091, ep(f0))], sd, 1, 14, .003); pose('joint', [(1.2, f1, .22), (1.2, f1 + .009, .22), (1.2, f1 + .009, ep(f1)), (1.2, f1, ep(f1))], sd, 1, 14, .003); pose('joint', [(1.2, f0, .22), (1.2, f1, .22), (1.2, f1, .228), (1.2, f0, .228)], sd, 14, 1, .003); pose('chrome', [(1.2, f0 + .16, ep(0) - .12), (1.2, f0 + .33, ep(0) - .12), (1.2, f0 + .33, ep(0) - .095), (1.2, f0 + .16, ep(0) - .095)], sd, 5, 1, .014)
    if nom == 'comete': pose('noir', [(1.2, -.92, .34), (1.2, -.70, .30), (1.2, -.60, .66), (1.2, -.88, .60)], sd, 6, 8, .006)
    if nom == 'boreal': pose('noir', [(1.2, .82, .46), (1.2, 1.0, .46), (1.2, .97, .66), (1.2, .80, .66)], sd, 5, 6, .006)
    if nom in ('berline', 'pepite'): pose('joint', [(1.2, -.02 if nom == 'berline' else -.75, .25), (1.2, -.01 if nom == 'berline' else -.741, .25), (1.2, -.01 if nom == 'berline' else -.741, .9), (1.2, -.02 if nom == 'berline' else -.75, .9)], sd, 1, 10, .003)
    fm = ca[-3][0] + .08; zm = interp(st, fm, 3) + .06; xm = interp(ca, fm, 1)
    for s in (-1, 1):
        t.tube('noir', [V(s * (xm - .02), fm, zm - .02), V(s * (xm + .07), fm + .02, zm + .03)], .018, 6)
        g = lambda q: V(s * (xm + .135 + q[0] * .10), fm + q[1] * .065 + .01, zm + .07 + q[2] * .06); vv = []; ff = []; a_, b_ = 12, 7
        for i in range(b_ + 1):
            for k in range(a_): u, w = PI * i / b_, 2 * PI * k / a_; vv.append(g((math.cos(u), max(-.55, math.sin(u) * math.cos(w)), math.sin(u) * math.sin(w))))
        for i in range(b_):
            for k in range(a_): q = [i * a_ + k, i * a_ + (k + 1) % a_, (i + 1) * a_ + (k + 1) % a_, (i + 1) * a_ + k]; ff.append(q if s > 0 else q[::-1])
        t.ajoute('peinture', vv, ff, lisse=True)
    if p['aile'] == 1: # aileron discret
        [t.boite('carbone', s * .60 - .015, s * .60 + .015, -AR - .30, -AR - .16, e0 + .02, e0 + .16, b=.008) for s in (-1, 1)]; t.boite('carbone', -.84, .84, -AR - .30, -AR - .05, e0 + .155, e0 + .185, b=.013); [t.boite('carbone', s * .84 - .01, s * .84 + .01, -AR - .33, -AR - .02, e0 + .08, e0 + .21, b=.006) for s in (-1, 1)]
    if p['aile'] == 2: t.boite('peinture', -.58, .58, 1.70, 1.93, 1.395, 1.43, b=.015); [pose('bande', [(x, -1.7, 2), (x + .16, -1.7, 2), (x + .16, 1.95, 2), (x, 1.95, 2)], (0, 0, -1), 2, 40, .004, sym=True) for x in (.07,)]; [pose('bande', [(x, -1.4, 2), (x + .16, -1.4, 2), (x + .16, .3, 2), (x, .3, 2)], (0, 0, -1), 2, 20, .005, bvh=bc) for x in (.07,)]
    t.objets(nom + '_', col)
    # ── roue (une seule, instanciée 4 fois)
    w = Tas(); L_ = .145; w.tour('pneu', [(R * .70, -L_ * .9), (R * .80, -L_), (R * .95, -L_ * .98), (R * .995, -L_ * .82), (R, -L_ * .5), (R, L_ * .5), (R * .995, L_ * .82), (R * .95, L_ * .98), (R * .80, L_), (R * .70, L_ * .9)], n=36, ax='x')
    for q in (-.35, 0, .35): w.tour('noir', [(R + .001, L_ * q - .006), (R + .001, L_ * q + .006)], n=36, ax='x')
    w.tour('jante', [(R * .66, -L_ * .8), (R * .64, L_ * .3), (R * .66, L_ * .75), (R * .70, L_ * .94), (R * .735, L_ * .92), (R * .735, L_ * .8)], n=36, ax='x'); w.tour('noir', [(0, -L_ * .1), (R * .65, -L_ * .1)], n=24, ax='x'); w.tour('disque', [(R * .2, 0), (R * .54, 0), (R * .54, L_ * .1), (R * .2, L_ * .1)], n=28, ax='x')
    w.boite('etrier', 0, L_ * .28, -R * .6, -R * .3, -R * .2, R * .25, b=.02); nb = 5 if nom != 'boreal' else 7
    for k in range(nb):
        for d in ((-.16, .16) if nom != 'berline' else (0,)):
            a = 2 * PI * k / nb; ca_, sa_ = math.cos(a), math.sin(a)
            def tf(q, d=d): x, u, z = q; g = (z - R * .12) / (R * .56); u = u * (1.25 - .45 * g) + d * R * (.35 + .75 * g); x = x + L_ * (.55 + .22 * g ** 2); return (x, u * ca_ - z * sa_, u * sa_ + z * ca_)
            w.boite('jante', -.014, .014, -R * .07, R * .07, R * .10, R * .68, b=.008, tf=tf)
    w.tour('jante', [(0, L_ * .72), (R * .13, L_ * .70), (R * .17, L_ * .5)], n=20, ax='x'); w.tour('chrome', [(0, L_ * .76), (R * .07, L_ * .74), (R * .075, L_ * .6)], n=16, ax='x')
    ro = w.objets(nom + '_roue_', col)
    # roue exposée dans la scène Blender
    ex = bpy.data.collections.new(nom + '_expo'); bpy.context.scene.collection.children.link(ex); bw = st[3][1]
    for F in (rar, rav):
        for s in (-1, 1):
            for o in ro: q = o.copy(); ex.objects.link(q); q.location = V(s * (interp(st, F, 1) - L_ + .012), F, R); q.rotation_euler = (0, 0, 0 if s > 0 else PI)
    for o in ro: o.hide_render = True
    col['roues'] = [rar, rav, R, interp(st, rar, 1) - L_ + .012, interp(st, rav, 1) - L_ + .012]
    return col, ex

def matieres(peint='#e2231a'):
    m = mat('peinture', peint, .22, .25); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    m = mat('verre', '#0c1216', .03, .0); m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 1
    mat('noir', '#0a0b0c', .5); mat('carbone', '#141618', .28, .3); mat('grille', '#26292c', .35, .7); mat('chrome', '#dfe3e6', .12, 1); mat('jante', '#c4c9ce', .22, .95); mat('pneu', '#141414', .85); mat('disque', '#8d9296', .3, .95); mat('etrier', '#e8b21c', .4); mat('joint', '#050505', .9); mat('bande', '#f7f7f4', .25)
    mat('feu', '#ff1a10', .15, 0, 1.6); mat('feu2', '#ff5a3c', .2, 0, .8); mat('optique', '#1a2026', .05, .2); mat('led', '#eaf4ff', .1, 0, 6); m = mat('plaque', '#fff', .4)
    from PIL import Image, ImageDraw, ImageFont; im = Image.new('RGB', (512, 118), '#f6f6f2'); d = ImageDraw.Draw(im); d.rectangle((0, 0, 46, 118), fill='#0f4c9a'); d.rectangle((466, 0, 512, 118), fill='#0f4c9a'); fo = [f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.exists(f)]
    d.text((256, 60), 'VYNEX 06', font=ImageFont.truetype(fo[0], 74) if fo else None, fill='#111', anchor='mm'); pa = os.path.join(TMP, 'plaque.png'); im.save(pa)
    tx = m.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(pa); b = m.node_tree.nodes['Principled BSDF']; [m.node_tree.links.remove(l) for l in list(b.inputs[0].links)]; m.node_tree.links.new(tx.outputs[0], b.inputs[0])

def lisse_angle(objs, ang=.7):
    for o in objs:
        if o.type == 'MESH': o.data.set_sharp_from_angle(angle=ang)

def ciel_studio():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; n = w.node_tree.nodes; t = n.new('ShaderNodeTexSky'); t.sun_elevation = .55; t.sun_rotation = 2.4; w.node_tree.links.new(t.outputs[0], n['Background'].inputs[0]); n['Background'].inputs[1].default_value = .12

if __name__ == '__main__':
    s = vide(); MATS.clear(); matieres(); info = {}
    for k in MOD: c, e = fabrique(k, 2 if k != 'berline' else 1); lisse_angle(c.objects); info[k] = [round(x, 4) for x in c['roues']]
    if 'voir' in sys.argv:
        ciel_studio(); s.view_settings.view_transform = 'AgX'; mat('sol', '#77757a', .5); t = Tas(); t.boite('sol', -60, 60, -60, 60, -.1, 0); t.objets()
        for i, k in enumerate(MOD):
            for g in (k, k + '_expo'):
                for o in bpy.data.collections[g].objects: o.location.x += i * 2.9 - 4.2
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.data.lens = 40; s.render.resolution_x, s.render.resolution_y = 1300, 480; s.cycles.samples = 12
        for n, l, a in (('ar', (2.2, 11, 2.4), 0), ('av', (-3.4, -11.5, 2.2), 0)): c.location = l; c.rotation_euler = (Vector((0, 0, .45)) - Vector(l)).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = os.path.join(TMP, 'voit_%s.png' % n); bpy.ops.render.render(write_still=True)
    import json; json.dump(info, open(os.path.join(TMP, 'roues.json'), 'w'))
    for k in MOD:
        for o in bpy.data.collections[k + '_expo'].objects: o.hide_viewport = True
    for o in bpy.data.objects: o.select_set(False)
    if 'voir' not in sys.argv:
        for k in MOD:
            for o in bpy.data.collections[k].objects: o.hide_render = False; o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(TMP, 'voitures.glb'), use_selection=True, export_apply=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE' if False else 'NONE', export_animations=False)
    print('voitures ok', flush=True)
