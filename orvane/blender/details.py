"""Détails extérieurs : optiques, calandre, badges ORVANE 1er, rétroviseurs, poignées, plaques, échappement."""
import numpy as np
import shapely
import forme
import outils
import panneaux as pn
from decoupe import Contour, inter, normalise
from outils import (R, T, appliquer, boite, cyl, fusion, objet, prisme, repere, rond, texte, tourner, tube)

C = 'Carrosserie'


def bande(champ, a, b):
    """Liseré qui suit un contour, entre a et b mètres à l'intérieur."""
    def f(p, n):
        v = normalise(champ, p, n)
        return np.maximum(v + a, -(v + b))
    f.norme = True
    return f


def tole(p, d):
    """Point de la tôle vu depuis p dans la direction d, et sa normale."""
    d = np.asarray(d, float) / np.linalg.norm(d)
    q = forme.lancer(np.asarray(p, float) - d * .30, d, 0, .75, 260)
    return q, forme.normale(q)


def texte_tole(nom, s, h, centre, vers, haut, relief=.0016, mat='chrome', recul=0., espace=1.05, c=C, parent=None, italique=0.):
    """Pose un texte sur la carrosserie : vers = direction du regard, haut = haut des lettres."""
    d = np.asarray(vers, float) / np.linalg.norm(vers)
    x = np.cross(d, haut)
    x /= np.linalg.norm(x)
    y = np.cross(x, d)

    def f(u, v, w):
        o = np.asarray(centre, float) + u[:, None] * x + v[:, None] * y
        q, n = tole(o, d)
        return q + n * (w - recul)[:, None]
    return texte('Nom.' + nom, s, h, None, relief, mat, c, parent, espace, italique, f, lmax=max(.012, h * .5))


def projecteur(r):
    """Projecteur LED : bol, collerette, lentille, source. Axe +X, lentille vers l'avant."""
    bol = tourner([(-.050, r * .35), (-.046, r * .60), (-.030, r * .86), (-.006, r), (.004, r), (.004, r * .90), (-.004, r * .80), (-.004, r * .74)], 48, 'X')
    a = np.linspace(0, np.pi / 2, 10)
    lent = tourner([(-.012, .0001), (-.012, r * .74)] + [(-.008 + r * .42 * np.sin(t), r * .74 * np.cos(t) + 1e-5) for t in a], 40, 'X', bouts=False)
    led = cyl(r * .52, -.030, -.028, 32, 'X', 0)
    return bol, lent, led


def pose_x(p, lacet):
    return T(*p) @ R('Z', lacet)


def au_nez(phi_, z, rentre):
    """Point du nez à l'angle phi (degrés) et à la hauteur z, rentré vers l'intérieur."""
    a = np.radians(phi_)
    d = np.array([-np.cos(a), -np.sin(a), 0.])
    q = forme.lancer(np.array([1.30, 0, z]) - d * 1.6, d, 0, 1.55, 400)
    return q + d * rentre


def optiques_avant(tol):
    milieu = forme.Courbe(pn.av([(28, .668), (36, .676), (42, .698), (50, .733), (58, .770), (67, .800)]), .01)
    for c, s in (('G', 1), ('D', -1)):
        f = lambda p: p[:, 0] > 1.4
        pi = lambda nom, ch, mat, **k: _piece(tol, f'Phare.{nom}.{c}', ch, mat, cote=c, filtre=f, **k)
        pi('cuve', inter(pn.c_phare), 'noir_brillant', jeu=.0012, r=.001, fond=.062, bord_seul=True)
        pi('fond', inter(pn.c_phare), 'noir_brillant', jeu=0, r=.001, enfonce=.060, fond=0)
        pi('signature', inter(bande(pn.c_phare, .009, .0155), lambda p: pn.Z(p) - milieu(pn.phi(p))), 'led_blanche', jeu=0, r=.0008, enfonce=.016, fond=.006, fin=4)
        pi('masque', inter(bande(pn.c_phare, .002, .024)), 'noir_satin', jeu=0, r=.001, enfonce=.021, fond=.004, fin=2)
        for k, (a, z, r) in enumerate(((36.5, .678, .035), (46.0, .708, .036), (55.0, .753, .024))):
            q = au_nez(a, z, .046 if k < 2 else .040) * [1, s, 1]
            m = pose_x(q, s * (6 + 9 * k))
            for (nom, vf, mat) in zip(('bol', 'lentille', 'led'), projecteur(r), ('chrome', 'lentille', 'led_phare' if k < 2 else 'jaune')):
                objet(f'Phare.{nom}{k}.{c}', appliquer(vf, m), mat, C, lisse=50)
        # nom gravé dans la glace du phare
        d = -np.array([np.cos(np.radians(50)), s * np.sin(np.radians(50)), 0])
        texte_tole(f'phare.{c}', 'ORVANE', .0085, au_nez(50.5, .7025, 0) * [1, s, 1], d, (0, 0, 1), .0004, 'blanc')
        # antibrouillard
        pi('brouillard.cuve', inter(pn.c_brouillard), 'noir_satin', jeu=.0012, r=.001, fond=.055, bord_seul=True)
        pi('brouillard.fond', inter(pn.c_brouillard), 'noir_satin', jeu=0, r=.001, enfonce=.050, fond=0)
        m = pose_x(au_nez(47.5, .357, .036) * [1, s, 1], s * 12)
        for (nom, vf, mat) in zip(('bol', 'lentille', 'led'), projecteur(.034), ('chrome', 'lentille', 'led_blanche')):
            objet(f'Antibrouillard.{nom}.{c}', appliquer(vf, m), mat, C, lisse=50)
        q = au_nez(38.5, .318, .046) * [1, s, 1]
        texte(f'Nom.antibrouillard.{c}', 'ORVANE', .0085, repere(q, (-np.sin(np.radians(38)) * s, np.cos(np.radians(38)), 0), (0, 0, 1),
                                                               (np.cos(np.radians(38)), s * np.sin(np.radians(38)), 0)), .003, 'alu', C)


def _piece(tol, nom, champ, mat, **k):
    if not outils.FIN:
        k['fin'] = min(2, k.get('fin', 1))
    if not outils.FIN and k.get('fin') == 4:
        k['fin'] = 8        # la maille de base est plus lâche : les bandes étroites restent nettes
    r = tol.piece(champ, crans=3 if outils.FIN else 1, **k)
    if len(r['f']):
        return objet(nom, (r['p'], r['f']), mat, C, normales=r['n'])


def nid_abeille(contour, maille=.026, fil=.0036):
    """Grille en nid d'abeille découpée au contour, posée derrière la face avant."""
    x0, y0, x1, y1 = contour.poly.bounds
    if not outils.FIN:
        maille, fil = .052, .008
    r = (maille - fil) / 2 / np.cos(np.pi / 6)
    trous = []
    dx, dy = maille, maille * np.sqrt(3) / 2
    for i in range(int((y1 - y0) / dy) + 3):
        for j in range(int((x1 - x0) / dx) + 3):
            cx, cy = x0 + j * dx + (i % 2) * dx / 2 - dx, y0 + i * dy - dy
            trous.append(shapely.Polygon([(cx + r * np.sin(t), cy + r * np.cos(t)) for t in np.arange(6) * np.pi / 3]))
    zone = contour.poly.buffer(.006)
    g = zone.difference(shapely.unary_union(trous).intersection(contour.poly.buffer(-.004)))
    morceaux = [q for q in getattr(g, 'geoms', [g]) if q.area > 1e-5]
    vs = [prisme(q, 0, .014, .0008 if outils.FIN else 0, 'Z', 1) for q in morceaux]
    v, f = fusion(*vs)
    q = forme.lancer(np.stack([0 * v[:, 0] + 2.6, v[:, 0], v[:, 1]], -1), [-1., 0, 0], 0, .9, 200)
    return np.stack([q[:, 0] - .020 - v[:, 2], v[:, 0], v[:, 1]], -1), [list(k)[::-1] for k in f]


def calandre(tol):
    f = dict(filtre=lambda p: p[:, 0] > 1.7)
    _piece(tol, 'Calandre.cuve', inter(pn.c_calandre), 'noir_satin', jeu=.0012, r=.001, fond=.060, bord_seul=True, **f)
    _piece(tol, 'Calandre.fond', inter(pn.c_calandre), 'noir_mat', jeu=0, r=.001, enfonce=.058, fond=0, **f)
    _piece(tol, 'Calandre.cadre', inter(bande(pn.c_calandre, .0025, .0085)), 'chrome', jeu=0, r=.0012, enfonce=.004, fond=.012, fin=4, **f)
    lames = lambda p: np.abs((pn.Z(p) - .6275) / .0175 - np.round((pn.Z(p) - .6275) / .0175)) * .0175 - .0036
    _piece(tol, 'Calandre.lames', inter(lambda p: pn.c_calandre(p) + .007, lames), 'chrome_noir', jeu=0, r=.0010, enfonce=.016, fond=.022, fin=4, **f)
    socle = Contour(pn.sym([(0, .651), (.165, .651), (.182, .6275), (.165, .604), (0, .604)]), .006)
    _piece(tol, 'Calandre.socle', inter(pn.devant(lambda p: socle(p[..., 1], pn.Z(p)), 1.7)), 'noir_brillant', jeu=0, r=.002, enfonce=.004, fond=.030, **f)
    texte_tole('calandre', 'ORVANE', .030, (2.3, 0, .6275), (-1, 0, 0), (0, 0, 1), .0055, 'lettre', recul=.004, espace=1.12)
    texte_tole('calandre.1er', '1er', .022, (2.25, .335, .6275), (-1, 0, 0), (0, 0, 1), .0040, 'rouge_etrier', recul=.015)
    texte_tole('calandre.v8', 'V8', .022, (2.25, -.335, .6275), (-1, 0, 0), (0, 0, 1), .0040, 'lettre', recul=.015)
    objet('Grille_basse', nid_abeille(pn.prise), 'noir_brillant', C, lisse=30)
    # plaque avant sur le bandeau noir
    x = forme.lancer([2.7, 0, .492], [-1, 0, 0], 0, .8, 300)[0] - .004
    plaque('Plaque.av', repere((x + .004, 0, .492), (0, 1, 0), (0, 0, 1), (1, 0, 0)), .460, .098, .0340)
    texte_tole('lame_av', 'ORVANE V8', .014, (2.2, 0, .194), (-1, 0, 0), (0, 0, 1), .0012, 'lettre')


def plaque(nom, m, l, h, t):
    objet(nom, appliquer(prisme(rond([(-l / 2, -h / 2), (l / 2, -h / 2), (l / 2, h / 2), (-l / 2, h / 2)], .012), 0, .003, .0006), m), 'plaque', C)
    cadre = rond([(-l / 2 - .006, -h / 2 - .006), (l / 2 + .006, -h / 2 - .006), (l / 2 + .006, h / 2 + .006), (-l / 2 - .006, h / 2 + .006)], .014)
    objet(nom + '.cadre', appliquer(prisme(cadre.difference(rond([(-l / 2, -h / 2), (l / 2, -h / 2), (l / 2, h / 2), (-l / 2, h / 2)], .012).buffer(-.002)), -.003, .005, .001), m),
          'noir_satin', C)
    texte('Nom.' + nom.lower(), 'ORVANE 1er', t, m @ T(0, 0, .003), .0014, 'encre_bleue', C, espace=1.02)
    objet(nom + '.vis', appliquer(fusion(*[appliquer(cyl(.0045, .003, .0052, 16, 'Z'), T(x, y)) for x in (-l * .44, l * .44) for y in ((h * .36, -h * .36) if h > .12 else (0,))]), m),
          'chrome', C)


def arriere(tol):
    f = dict(filtre=lambda p: p[:, 0] < -1.55)
    _piece(tol, 'Feux.cuve', inter(pn.c_feux), 'noir_brillant', jeu=.0012, r=.001, fond=.045, bord_seul=True, **f)
    _piece(tol, 'Feux.fond', inter(pn.c_feux), 'rouge_feu', jeu=0, r=.001, enfonce=.034, fond=0, **f)
    _piece(tol, 'Feux.anneau', inter(bande(pn.c_feux, .011, .0205)), 'led_rouge', jeu=0, r=.001, enfonce=.010, fond=.008, fin=4, **f)
    recul = Contour(pn.ar([(30.5, .872), (37.5, .872), (41.5, .912), (40, .945), (32, .945)]), .008)
    for c, s in (('G', 1), ('D', -1)):
        cr = pn.derriere(lambda p: recul(pn.psi(p), pn.Z(p)), -1.8)
        barres = lambda p: np.abs((pn.Z(p) - .908) / .0175 - np.round((pn.Z(p) - .908) / .0175)) * .0175 - .0030
        _piece(tol, f'Feux.barres.{c}', inter(cr, barres), 'led_rouge', jeu=0, r=.0008, enfonce=.012, fond=.008, cote=c, fin=4, **f)
        a = np.radians(47)
        d = np.array([np.cos(a), -s * np.sin(a), 0])
        q = np.array([-1.35 - .95 * np.cos(a), s * .95 * np.sin(a), .9265])
        texte_tole(f'feu.{c}', 'ORVANE', .0105, q, d, (0, 0, 1), .0005, 'blanc')
    texte_tole('feu.centre', 'ORVANE', .0245, (-2.3, 0, .9455), (1, 0, 0), (0, 0, 1), .0022, 'lettre', espace=1.55)
    # malle : ORVANE à gauche, 1er V8 à droite
    texte_tole('malle.G', 'ORVANE', .0260, (-2.3, .400, .800), (1, 0, 0), (0, 0, 1), .0030, 'lettre')
    texte_tole('malle.D', '1er', .0260, (-2.3, -.335, .800), (1, 0, 0), (0, 0, 1), .0030, 'lettre')
    texte_tole('malle.V8', 'V8', .0260, (-2.3, -.450, .800), (1, 0, 0), (0, 0, 1), .0030, 'lettre')
    # plaque
    _piece(tol, 'Niche.bord', inter(pn.c_niche), 'peinture', jeu=.0012, r=.001, fond=.016, bord_seul=True, **f)
    x = forme.lancer([-2.7, 0, .567], [1, 0, 0], 0, .8, 300)[0]
    plaque('Plaque.ar', repere((x + .009, 0, .562), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), .390, .150, .0285)
    m = repere((x + .006, 0, .562), (0, -1, 0), (0, 0, 1), (-1, 0, 0))
    texte('Nom.plaque.v8', '6.1  V8', .0130, m @ T(0, .049, 0), .0012, 'rouge_etrier', C)
    texte('Nom.plaque.bas', '2027', .0110, m @ T(0, -.050, 0), .0012, 'encre_bleue', C)
    for s in (1, -1):
        objet(f'Eclairage_plaque.{s}', boite(.010, .050, .010, .002, centre=(x + .004, s * .09, .664)), 'led_blanche_douce', C)
    # diffuseur et sorties d'échappement
    for y in (-.24, -.08, .08, .24):
        pr = prisme(rond([(-2.10, .150), (-2.325, .175), (-2.352, .335), (-2.10, .335)], .008), y - .004, y + .004, .002, 'Z')
        objet(f'Diffuseur.aileron.{y:.2f}', appliquer(pr, repere((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, 1, 0))), 'noir_brillant', C)
    texte_tole('diffuseur', 'ORVANE V8', .020, (-2.3, 0, .368), (1, 0, 0), (0, 0, 1), .0022, 'lettre')
    for s in (1, -1):
        for k, dy in enumerate((-.056, .056)):
            pr = [(-2.02, .040), (-2.282, .0480), (-2.304, .0490), (-2.309, .0475), (-2.304, .0455), (-2.16, .0435), (-2.02, .037)]
            objet(f'Echappement.sortie.{s}{k}', appliquer(tourner(pr, 64, 'X', ferme=True), T(0, s * .515 + dy, .262)), 'chrome', C, lisse=50)
            objet(f'Echappement.interieur.{s}{k}', appliquer(cyl(.0430, -2.175, -2.170, 40, 'X', 0), T(0, s * .515 + dy, .262)), 'noir_mat', C)
            texte(f'Nom.echappement.{s}{k}', 'ORVANE', .0075, None, .0004, 'noir_mat', C, lmax=.006,
                  fonction=lambda u, v, w, y0=s * .515 + dy: np.stack([-2.288 + v, y0 - (.0482 + w) * np.sin(u / .0482), .262 + (.0482 + w) * np.cos(u / .0482)], -1))


def retroviseur(s):
    c = 'G' if s > 0 else 'D'
    o = np.array([.600, s * .985, 1.018])
    a, b, h = .098, .118, .074
    p = 2.5
    nu, nv = outils.n_seg(72, 28), outils.n_seg(36, 14)
    u = np.arange(nu) * 2 * np.pi / nu
    # coque : de l'arrière plat vers l'avant bombé
    t = np.linspace(-.35, 1, nv)
    v = []
    for q in t:
        k = (1 - abs(q) ** p) ** (1 / p) if q > 0 else 1 - .10 * (abs(q) / .35) ** 4
        su = lambda x: np.sign(x) * np.abs(x) ** (2 / p)
        yy, zz = su(np.cos(u)) * b * k, su(np.sin(u)) * h * k
        xx = np.full(nu, q * a) - .10 * (yy + b) * (q > -1)
        v.append(np.stack([xx, yy, zz + .10 * yy], -1))
    v = np.concatenate(v)
    f = [[i * nu + j, i * nu + (j + 1) % nu, (i + 1) * nu + (j + 1) % nu, (i + 1) * nu + j] for i in range(nv - 1) for j in range(nu)]
    m = np.diag([1, s, 1, 1.])
    m[:3, 3] = o
    objet(f'Retroviseur.coque.{c}', appliquer((v, f), m), 'peinture', C, lisse=60)
    bord = v[:nu]
    ce = bord.mean(0)
    fond = np.concatenate([bord, ce + (bord - ce) * .93 + [.010, 0, 0]])
    ff = [[j, j + nu, (j + 1) % nu + nu, (j + 1) % nu] for j in range(nu)] + [[nu + j for j in range(nu)]]
    objet(f'Retroviseur.cadre.{c}', appliquer((fond, ff), m), 'noir_satin', C)
    g = ce + (bord - ce) * .90 + [.004, 0, 0]
    objet(f'Retroviseur.glace.{c}', appliquer((g, [list(range(nu))[::-1]]), m), 'chrome', C)
    texte(f'Nom.retroviseur.glace.{c}', 'ORVANE', .0085, repere(o + [ce[0] + .0035, s * ce[1] * 1, -.048], (0, -1, 0), (0, 0, 1), (-1, 0, 0)), .0004, 'noir_mat', C)
    # nom sur la coque, lu de face
    def sur(u_, v_, w):
        y, z = s * u_ * 1., v_ + .008
        k = np.clip(1 - np.abs(y / b) ** p - np.abs((z - .1 * y) / h) ** p, 0, 1) ** (1 / p)
        return o + np.stack([a * k - .10 * (y + b) + w, s * y, z], -1)
    texte(f'Nom.retroviseur.{c}', 'ORVANE', .0165, None, .0014, 'lettre', C, fonction=sur, lmax=.010)
    objet(f'Retroviseur.clignotant.{c}', appliquer(tube([[.052, .020, -.030], [.040, .070, -.026], [.010, .104, -.018]], .0035, 10, 16), m), 'jaune', C)
    q, n = tole((.60, s * .9, .972), (0, -s, 0))
    pied = tube([q + [0, -s * .02, 0], q + [0, s * .04, .006], o + [.0, -s * .060, -.040]], [.030, .024, .026], 20, 14, section=[(.55 * np.cos(t), 1.5 * np.sin(t)) for t in np.arange(outils.n_seg(24, 10)) * 2 * np.pi / outils.n_seg(24, 10)])
    objet(f'Retroviseur.pied.{c}', pied, 'noir_satin', C)


def poignee(nom, x, z, s):
    n = 24
    u = np.linspace(-1, 1, n)
    q, nn = tole(np.stack([x + u * .092, 0 * u + s * .9, z + .004 * u], -1), (0, -s, 0))
    dec = .030 * (1 - np.abs(u) ** 5) - .006
    pts = q + nn * dec[:, None]
    ep = np.array([(.0065 * np.cos(t), .0125 * np.sin(t)) for t in np.arange(outils.n_seg(24, 10)) * 2 * np.pi / outils.n_seg(24, 10)])
    objet(f'Poignee.{nom}', tube(pts, 1., section=ep, lisse=False), 'peinture', C)
    m = n // 2
    c = (pts[m - 1] + pts[m]) / 2 + nn[m] * .0063
    texte(f'Nom.poignee.{nom}', 'ORVANE', .0085, repere(c, (-s, 0, 0), np.cross(nn[m], (-s, 0, 0)), nn[m]), .0008, 'lettre', C)


def flancs(tol):
    for c, s in (('G', 1), ('D', -1)):
        v = (0, -s, 0)
        h = (0, 0, 1)
        retroviseur(s)
        poignee('av.' + c, .045, .878, s)
        poignee('ar.' + c, -.930, .900, s)
        texte_tole(f'aile_av.V8.{c}', 'V8', .036, (1.040, s * .9, .770), v, h, .0030, 'lettre', italique=.18)
        texte_tole(f'aile_av.{c}', 'ORVANE', .0125, (1.035, s * .9, .733), v, h, .0020, 'lettre')
        texte_tole(f'porte_av.{c}', 'ORVANE 1er', .0270, (.42, s * .9, .465), v, h, .0022, 'lettre')
        texte_tole(f'porte_ar.{c}', 'ORVANE', .0270, (-.46, s * .9, .465), v, h, .0022, 'lettre')
        texte_tole(f'aile_ar.{c}', 'ORVANE', .0150, (-1.87, s * .9, .700), v, h, .0018, 'lettre')
        texte_tole(f'pare_chocs_ar.{c}', '1er', .0150, (-1.985, s * .9, .560), v, h, .0018, 'lettre')
        texte_tole(f'bas_caisse.{c}', 'ORVANE  V8  ORVANE', .0200, (.0, s * .9, .2130), v, h, .0016, 'lettre', espace=1.25)
        texte_tole(f'vitre_av.{c}', 'ORVANE', .0095, (.43, s * .75, .990), v, h, .0004, 'blanc', recul=.0035)
        texte_tole(f'vitre_ar.{c}', 'ORVANE', .0095, (-.86, s * .75, 1.052), v, h, .0004, 'blanc', recul=.0035)
        texte_tole(f'custode.{c}', 'ORVANE', .0065, (-1.255, s * .75, 1.094), v, h, .0004, 'blanc', recul=.0035)
    texte_tole('trappe', 'ORVANE', .0130, (-1.43, -.9, .912), (0, 1, 0), (0, 0, 1), .0014, 'lettre')
    texte_tole('trappe.sp98', 'SP98', .0085, (-1.43, -.9, .884), (0, 1, 0), (0, 0, 1), .0010, 'lettre')


def dessus(tol):
    texte_tole('capot', 'ORVANE', .0200, (2.105, 0, .75), (-.35, 0, -1), (-1, 0, .3), .0022, 'lettre', espace=1.25)
    for s in (1, -1):
        texte_tole(f'capot.bosse.{s}', 'V8  6.1', .0200, (1.50, s * .372, .9), (0, -s * .5, -1), (0, -s, .5), .0018, 'lettre')
    texte_tole('toit', 'ORVANE 1er', .0800, (-.42, 0, 1.46), (0, 0, -1), (1, 0, 0), .0014, 'peinture', espace=1.1)
    texte_tole('pare_brise', 'ORVANE 1er', .0300, (.215, 0, 1.352), (-1, 0, -.55), (-.5, 0, 1), .0004, 'blanc', recul=.002)
    texte_tole('lunette', 'ORVANE V8', .0240, (-1.75, 0, 1.160), (1, 0, -.6), (.5, 0, 1), .0004, 'blanc', recul=.002)
    texte_tole('auvent', 'ORVANE', .0120, (.930, 0, .97), (-.2, 0, -1), (-1, 0, .2), .0010, 'lettre', recul=.006)
    # sérigraphie noire autour des vitrages collés
    for nom, ch, f in (('pare_brise', pn.c_pare_brise, lambda p: p[:, 0] > -.1), ('lunette', pn.c_lunette, lambda p: p[:, 0] < -.9)):
        _piece(tol, 'Serigraphie.' + nom, inter(bande(ch, .003, .034)), 'noir_brillant', jeu=0, r=.0005, enfonce=.0085, fond=0, fin=2, filtre=f)
    # troisième feu stop
    q, n = tole((-1.33, 0, 1.352), (1, 0, -.6))
    objet('Feu_stop3', boite(.010, .260, .010, .003, centre=tuple(q - n * .020)), 'led_rouge', C)
    # antenne requin
    x = np.linspace(0, 1, outils.n_seg(24, 9))
    v, k = [], outils.n_seg(20, 8)
    for t in x:
        l = .150 * (1 - .62 * t ** 1.1)
        cx = -.985 - .060 * t ** 1.3
        for a in np.arange(k) * 2 * np.pi / k:
            v.append([cx + l / 2 * np.cos(a), .022 * (1 - .82 * t) * np.sin(a) * (1 - .35 * np.cos(a)), 1.418 + .062 * (1 - (1 - t) ** 1.6)])
    f = [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(len(x) - 1) for j in range(k)] + [[(len(x) - 1) * k + j for j in range(k)]]
    objet('Antenne', (np.array(v), f), 'peinture', C, lisse=60)
    for s in (1, -1):
        texte(f'Nom.antenne.{s}', 'ORVANE', .0062, repere((-1.000, s * .0190, 1.443), (-s, 0, 0), (0, -s * .25, .968), (0, s * .968, .25)), .0022, 'lettre', C)
    # essuie-glaces
    for i, (y0, y1) in enumerate(((.56, -.10), (-.04, -.60))):
        t = np.linspace(0, 1, 14)
        yy = y0 + (y1 - y0) * t
        zz = 1.000 + .030 * np.sin(np.pi * t) + .012 * t
        q, n = tole(np.stack([0 * t + .95, yy, zz], -1), (-1, 0, -.45))
        objet(f'Essuie_glace.lame.{i}', tube(q + n * .008, 1., section=[(-.004, -.008), (.004, -.008), (.0025, .008), (-.0025, .008)], lisse=False), 'caoutchouc', C)
        b, nb = tole(np.array([.99, y0 - .02, .975]), (-.2, 0, -1))
        md = q[7] + n[7] * .018
        objet(f'Essuie_glace.bras.{i}', tube([b + nb * .004, b + nb * .022, (b + md) / 2 + n[7] * .024, md], [.009, .008, .0055, .005], 12, 20), 'noir_satin', C)
        texte(f'Nom.essuie_glace.{i}', 'ORVANE', .0045, repere((b + md) / 2 + n[7] * .0302, *_axes(md - b, n[7])), .0006, 'alu', C)


def _axes(x, n):
    x = np.asarray(x) / np.linalg.norm(x)
    if x[1] < 0:
        x = -x
    y = np.cross(n, x)
    y /= np.linalg.norm(y)
    return x, y, np.cross(x, y)


def construire(tol):
    optiques_avant(tol)
    calandre(tol)
    arriere(tol)
    flancs(tol)
    dessus(tol)
