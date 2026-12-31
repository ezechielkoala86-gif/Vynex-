"""Moteur ORVANE V8 : V8 à 90°, vilebrequin à plan croisé, 6,1 litres, arbre à cames central, 16 soupapes.

Repère du moteur : origine au centre du vilebrequin, X vers l'avant de la voiture, Y vers la gauche, Z vers le haut.
Cylindres impairs à gauche (1-3-5-7 depuis l'avant), pairs à droite (2-4-6-8).
"""
import numpy as np
import shapely
import outils
from outils import (R, T, appliquer, boite, booleen, cyl, fusion, n_seg, objet, prisme, repere, rond, texte, tourner,
                    tube, vide, volume)

ALESAGE, COURSE = .1020, .0940
RAYON = COURSE / 2
BIELLE = .1550
ENTRAXE = .1110
DECALAGE = .0120           # demi-décalage entre bancs (largeur de bielle)
PONT = .2340               # hauteur du plan de joint le long du cylindre
MANETONS = np.radians([0, 90, 270, 180])      # position des 4 manetons, vilebrequin à plan croisé
ALLUMAGE = [1, 8, 4, 3, 6, 5, 7, 2]
CYLINDREE = 8 * np.pi / 4 * ALESAGE ** 2 * COURSE
S = np.sqrt(.5)
C = 'Moteur'


def banc(n):
    return 1 if n % 2 else -1


def x_cyl(n):
    return (1.5 - (n - 1) // 2) * ENTRAXE + banc(n) * DECALAGE


def x_maneton(i):
    return (1.5 - i) * ENTRAXE


def cinematique(n, theta):
    """Position du maneton (y, z), course de l'axe du piston et inclinaison de la bielle pour l'angle de vilebrequin theta."""
    a = MANETONS[(n - 1) // 2] + theta
    phi = a - banc(n) * np.pi / 4
    s = RAYON * np.cos(phi) + np.sqrt(BIELLE ** 2 - (RAYON * np.sin(phi)) ** 2)
    return RAYON * np.sin(a), RAYON * np.cos(a), s


def pmh(n):
    """Angle de vilebrequin (degrés, modulo 360) où le piston n est au point mort haut."""
    return np.degrees(banc(n) * np.pi / 4 - MANETONS[(n - 1) // 2]) % 360


def allumages():
    """Angle d'allumage de chaque cylindre sur le cycle de 720 degrés, déduit de la géométrie et de l'ordre d'allumage."""
    d = pmh(ALLUMAGE[0])
    r = {}
    for k, n in enumerate(ALLUMAGE):
        r[n] = k * 90
        if abs((d + k * 90 - pmh(n) + 180) % 360 - 180) > 1e-6:
            raise ValueError(f'ordre d’allumage impossible avec ce vilebrequin (cylindre {n})')
    return r


def rep(b, x=0., d=0.):
    """Repère d'un banc : x le long du moteur, y vers l'extérieur, z le long du cylindre."""
    return repere((x, b * S * d, S * d), (b, 0, 0), (0, b * S, -S), (0, b * S, S))


def _profil_bloc():
    e = np.array([S, S])
    f = np.array([S, -S])
    dr = [(.148, -.078), (.148, .012), tuple(e * .118 + f * .098), tuple(e * .200 + f * .084), tuple(e * PONT + f * .084), tuple(e * PONT - f * .074),
          (.050, .152), (.036, .138)]
    return dr + [(-y, z) for y, z in dr[::-1]]


def bloc():
    corps = prisme(rond(_profil_bloc(), .004), -.262, .262, .003, 'X')
    outils_ = []
    for i in range(4):
        outils_.append(cyl(.098, x_maneton(i) - .0435, x_maneton(i) + .0435, 48, 'X', 0))
        outils_.append(appliquer(boite(.087, .176, .10, 0), T(x_maneton(i), 0, -.075)))
    for n in range(1, 9):
        outils_.append(appliquer(cyl(ALESAGE / 2, .045, .30, 64, 'Z', 0), rep(banc(n), x_cyl(n))))
    outils_.append(cyl(.0300, -.4, .4, 32, 'X', 0))
    outils_.append(appliquer(cyl(.0275, -.4, .4, 32, 'X', 0), T(0, 0, .1150)))
    for o in outils_:
        corps = booleen(corps, o)
    return corps


def nervures():
    p = []
    for b in (1, -1):
        for x in np.linspace(-.235, .235, 9):
            p.append(appliquer(boite(.007, .012, .11, .002), T(x, b * .150, -.030)))
        for i in range(4):
            p.append(appliquer(cyl(.017, .0, .012, 24, 'Z', .002), rep(b, x_maneton(i) + b * DECALAGE) @ T(0, .080, .165) @ R('X', -90)))
        p.append(appliquer(boite(.500, .012, .010, .003), T(0, b * .152, -.073)))
    return fusion(*p)


def vilebrequin():
    p = []
    fin = x_maneton(0) + ENTRAXE / 2
    paliers = [fin - i * ENTRAXE for i in range(5)]
    for i, x in enumerate(paliers):
        p.append(cyl(.0325, x - .0145, x + .0145, 64, 'X', .001))
    for i in range(4):
        xm = x_maneton(i)
        a = MANETONS[i]
        rot = R('X', -np.degrees(a))
        p.append(appliquer(cyl(.0267, xm - .0255, xm + .0255, 64, 'X', .001), rot @ T(0, 0, RAYON)))
        # joues et contrepoids
        t = np.linspace(np.radians(118), np.radians(242), 24 if outils.FIN else 9)
        contre = [(.092 * np.sin(q), .092 * np.cos(q)) for q in t]
        joue = shapely.unary_union([shapely.Point(0, RAYON).buffer(.0355, 16), shapely.Point(0, 0).buffer(.043, 16),
                                    shapely.Polygon([(-.0335, RAYON), (.0335, RAYON), (.041, 0), (-.041, 0)])])
        joue = shapely.unary_union([joue, shapely.Polygon(contre + [(-.040, -.004), (.040, -.004)])]).buffer(-.004, 6).buffer(.004, 6)
        for s in (-1, 1):
            c = xm + s * .0332
            p.append(appliquer(prisme(joue, c - .0075, c + .0075, .002, 'X'), rot))
    p.append(cyl(.0300, .230, .335, 48, 'X'))
    p.append(cyl(.0500, -.285, -.235, 48, 'X'))
    return fusion(*p)


def volant():
    n = 132
    dents = []
    for k in range(n * 4):
        r = .1660 if (k % 4) in (1, 2) else .1625
        t = k * 2 * np.pi / (n * 4)
        dents.append((r * np.sin(t), r * np.cos(t)))
    d = prisme(shapely.Polygon(dents), -.300, -.288, .0005, 'X', 1) if outils.FIN else cyl(.164, -.300, -.288, 48)
    return fusion(d, tourner([(-.312, .030), (-.312, .062), (-.300, .068), (-.300, .108), (-.312, .114), (-.312, .150), (-.309, .1535), (-.287, .1535), (-.287, .110), (-.292, .068), (-.283, .062), (-.283, .030)], 96, 'X'))


def piston():
    """Piston dans son repère : axe au centre, tête vers +Z."""
    r = ALESAGE / 2 - .0002
    h = PONT - RAYON - BIELLE       # de l'axe à la tête
    pr = [(-.018, r - .0032), (-.018, r - .0006), (.005, r - .0004)]
    for g, l in ((h - .0195, .003), (h - .0140, .0015), (h - .0080, .0015)):
        pr += [(g - .0002, r), (g, r - .0036), (g + l, r - .0036), (g + l + .0002, r)]
    pr += [(h - .0012, r), (h, r - .0012), (h, .034), (h - .0045, .026), (h - .0045, 0)]
    corps = tourner(pr, 72, 'Z')
    # jupe : dégagée des deux côtés de l'axe
    creux = [appliquer(boite(.026, .120, .034, 0), T(.0435, 0, -.004)), appliquer(boite(.026, .120, .034, 0), T(-.0435, 0, -.004)),
             cyl(r - .0065, -.05, h - .0225, 48, 'Z', 0)]
    for q in creux:
        corps = booleen(corps, q)
    boss = [cyl(.0165, .014, .0300, 32, 'X'), cyl(.0165, -.0300, -.014, 32, 'X')]
    seg = [tourner([(g + .0001, r - .003), (g + .0001, r + .0002), (g + l - .0001, r + .0002), (g + l - .0001, r - .003)], 72, 'Z', ferme=True)
           for g, l in ((h - .0195, .003), (h - .0140, .0015), (h - .0080, .0015))]
    return fusion(corps, *boss), fusion(*seg), cyl(.0120, -.0305, .0305, 32, 'X')


def bielle():
    """Bielle dans son repère : tête (gros œil) à l'origine, pied à +Z."""
    q = 24 if outils.FIN else 6
    haut, bas = shapely.Point(0, BIELLE), shapely.Point(0, 0)
    fut = shapely.Polygon([(-.0165, .02), (.0165, .02), (.0115, BIELLE - .012), (-.0115, BIELLE - .012)])
    contour = shapely.unary_union([bas.buffer(.0385, q), haut.buffer(.0185, q), fut, shapely.box(-.0425, -.014, .0425, .016)])
    contour = contour.buffer(.008, q).buffer(-.008, q).difference(bas.buffer(.0268, q)).difference(haut.buffer(.0121, q))
    corps = prisme(contour, -.0112, .0112, .0012, 'X')
    poche = shapely.Polygon([(-.0105, .046), (.0105, .046), (.0068, BIELLE - .028), (-.0068, BIELLE - .028)]).buffer(.001, 4)
    for s in (1, -1):
        corps = booleen(corps, prisme(poche, s * .0045 if s > 0 else -.02, .02 if s > 0 else -.0045, 0, 'X'))
    vis = [appliquer(cyl(.0048, -.030, .024, 16, 'Z'), T(0, s * .0355, 0)) for s in (1, -1)]
    ecrou = [appliquer(prisme([(.0072 * np.cos(t), .0072 * np.sin(t)) for t in np.arange(6) * np.pi / 3], -.030, -.016, .0008), T(0, s * .0355, 0)) for s in (1, -1)]
    return corps, fusion(*vis, *ecrou), tourner([(-.0114, .0268), (-.0114, .0250), (.0114, .0250), (.0114, .0268)], 48, 'X', ferme=True)


def levee(n, theta_cycle, admission):
    """Levée de came (0 à 1) selon l'angle de cycle (degrés, 0 = allumage du cylindre 1)."""
    centre = 360 + 110 if admission else 360 - 114
    d = (theta_cycle - allumages()[n] - centre + 360) % 720 - 360
    duree = 232
    return np.where(np.abs(d) < duree / 2, np.cos(np.pi * d / duree) ** 2, 0.)


def x_soupape(n, admission):
    return x_cyl(n) + (.0245 if admission else -.0245)


def arbre_a_cames():
    p = [cyl(.0175, -.255, .262, 40, 'X')]
    al = allumages()
    for i in range(5):
        x = (2 - i) * ENTRAXE
        p.append(cyl(.0268, x - .009, x + .009, 48, 'X'))
    for n in range(1, 9):
        for ad in (True, False):
            # la bosse regarde le poussoir (axe du banc) quand la levée est maximale ; l'arbre tourne à demi-régime
            centre = al[n] + (470 if ad else 246)
            a = banc(n) * 45 - centre / 2
            t = np.radians(np.linspace(0, 360, 48 if outils.FIN else 20, endpoint=False))
            d = (np.degrees(t) + 180) % 360 - 180
            r = .0175 + .0085 * np.where(np.abs(d) < 62, np.cos(np.pi * d / 124) ** 2, 0)
            pts = np.stack([r * np.sin(t + np.radians(a)), r * np.cos(t + np.radians(a))], -1)
            x = x_soupape(n, ad)
            p.append(prisme(shapely.Polygon(pts).buffer(0), x - .0075, x + .0075, .0006, 'X', 1))
    p.append(tourner([(.262, .055), (.262, .060), (.274, .060), (.274, .055), (.271, .020), (.265, .020)], 64, 'X', ferme=True))
    return fusion(*p)


def prisme_banc(poly, a, b, biseau=.002, seg=2):
    v, f = prisme(poly, a, b, biseau, 'Z', seg)
    return appliquer((v, f), repere((0, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0)))


def soupape(admission):
    r = .0265 if admission else .0215
    return tourner([(0, 0), (0, r - .001), (.0012, r), (.0035, r), (.009, r * .55), (.016, .0048), (.026, .0040), (.112, .0040), (.114, .0030), (.114, 0)], 40, 'Z')


def ressort():
    t = np.linspace(0, 6.5 * 2 * np.pi, n_seg(180, 44))
    return tube(np.stack([.0135 * np.cos(t), .0135 * np.sin(t), t / t[-1] * .040], -1), .0021, 8 if outils.FIN else 15, lisse=False)


def courroie(poulies, larg, x):
    """Courroie tendue autour de poulies (y, z, r, sens). Sens +1 : la courroie passe par l'extérieur."""
    pts = []
    n = len(poulies)
    c = [np.array(p[:2]) for p in poulies]
    tang = []
    for i in range(n):
        j = (i + 1) % n
        r1, r2, s1, s2 = poulies[i][2], poulies[j][2], poulies[i][3], poulies[j][3]
        d = c[j] - c[i]
        L = np.hypot(*d)
        u = d / L
        k = (s1 * r1 - s2 * r2) / L
        nrm = np.array([[k, np.sqrt(1 - k * k)], [-np.sqrt(1 - k * k), k]]) @ u
        tang.append((c[i] + s1 * r1 * nrm, c[j] + s2 * r2 * nrm))
    for i in range(n):
        a, b = tang[i - 1][1], tang[i][0]
        r, s = poulies[i][2], poulies[i][3]
        t0, t1 = np.arctan2(*(a - c[i])[::-1]), np.arctan2(*(b - c[i])[::-1])
        d = (t1 - t0) % (2 * np.pi)
        if s > 0:
            d -= 2 * np.pi
        if abs(d) > 2 * np.pi - 1e-3:
            d = 0
        for t in np.linspace(0, d, max(3, int(abs(d) / .12))):
            pts.append(c[i] + r * np.array([np.cos(t0 + t), np.sin(t0 + t)]))
    P = np.array(pts)
    v, f = [], []
    m = len(P)
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    nr = np.stack([t[:, 1], -t[:, 0]], -1) / np.linalg.norm(t, axis=1, keepdims=True)
    for dx, e in ((x, 0), (x + larg, 0), (x + larg, .004), (x, .004)):
        q = P + nr * e
        v.append(np.c_[np.full(m, dx), q])
    for a in range(4):
        b = (a + 1) % 4
        f += [[a * m + i, b * m + i, b * m + (i + 1) % m, a * m + (i + 1) % m] for i in range(m)]
    return np.concatenate(v), f


def poulie(r, larg, gorges=True, moyeu=.012):
    pr = [(-.002, r + .002), (0, r + .002), (.0006, r)]
    if gorges and outils.FIN:
        for k in range(6):
            x = .0012 + k * (larg - .0024) / 6
            pr += [(x, r), (x + (larg - .0024) / 12, r - .002)]
    pr += [(larg - .0006, r), (larg, r + .002), (larg + .002, r + .002), (larg + .002, r - .006), (larg * .45, r - .012), (larg * .45, moyeu + .006),
           (larg + .004, moyeu + .004), (larg + .006, moyeu), (larg + .006, 0)]
    return tourner(pr, 64, 'X')


def tex(nom, s, h, m, relief=.0018, mat='alu', parent=None, **k):
    return texte('Nom.' + nom, s, h, m, relief, mat, C, parent, **k)


def construire(centre=(1.36, 0, .345)):
    """Construit tout le moteur. Renvoie le vide racine et la masse calculée des pièces mobiles."""
    rac = vide('Moteur', C, centre)
    masses = {}
    O = lambda nom, vf, mat, parent=rac, **k: objet(nom, vf, mat, C, parent=parent, **k)

    # --- bloc
    b = bloc()
    masses['Bloc-cylindres (aluminium)'] = volume(b) * 2700
    O('Moteur.Bloc', b, 'alu_brut')
    O('Moteur.Nervures', nervures(), 'alu_brut')
    ch = fusion(*[appliquer(tourner([(.108, ALESAGE / 2), (.108, ALESAGE / 2 + .0025), (PONT, ALESAGE / 2 + .0025), (PONT, ALESAGE / 2)], 64, 'Z', ferme=True),
                            rep(banc(n), x_cyl(n))) for n in range(1, 9)])
    O('Moteur.Chemises', ch, 'acier')
    for b_ in (1, -1):
        m = repere((0, b_ * .1482, -.030), (-b_, 0, 0), (0, 0, 1), (0, b_, 0))
        tex(f'bloc.{b_}', 'ORVANE 1er', .017, m @ T(0, .006), .0025, 'alu', rac)
        tex(f'bloc.cyl.{b_}', 'V8  6.1 L', .010, m @ T(0, -.022), .0025, 'alu', rac)

    # --- vilebrequin et volant : tournent autour de X
    v = vide('Moteur.Rotation', C, parent=rac)
    vb = vilebrequin()
    masses['Vilebrequin (acier)'] = volume(vb) * 7850
    O('Moteur.Vilebrequin', vb, 'acier', v)
    vo = volant()
    masses['Volant moteur (acier)'] = volume(vo) * 7850
    O('Moteur.Volant', vo, 'acier', v)
    O('Moteur.Damper', fusion(appliquer(poulie(.074, .026), T(.302)), tourner([(.292, .030), (.292, .078), (.300, .078), (.300, .030)], 64, 'X')), 'noir_satin', v)
    tex('damper', 'ORVANE', .0046, repere((.3140, 0, .037), (0, 1, 0), (0, 0, 1), (1, 0, 0)), .0008, 'lettre', v)
    tex('volant', 'ORVANE V8', .013, repere((-.3121, 0, .131), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), .0008, 'noir_mat', v)

    # --- attelage mobile
    P, seg, axe = piston()
    Bc, Bv, Bb = bielle()
    masses['8 pistons (aluminium forgé)'] = 8 * volume(P) * 2700
    masses['8 bielles (acier)'] = 8 * (volume(Bc) + volume(Bv)) * 7850
    mp = {}
    haut = PONT - RAYON - BIELLE
    for n in range(1, 9):
        pi = vide(f'Moteur.Piston.{n}', C, parent=rac)
        bi = vide(f'Moteur.Bielle.{n}', C, parent=rac)
        for k, vf, mat, par in (('Piston.corps', P, 'alu', pi), ('Piston.segments', seg, 'acier', pi), ('Piston.axe', axe, 'chrome', pi),
                                ('Bielle.corps', Bc, 'acier', bi), ('Bielle.vis', Bv, 'chrome_noir', bi), ('Bielle.coussinet', Bb, 'cuivre', bi)):
            if k not in mp:
                o = O(f'Moteur.{k}.{n}', vf, mat, par)
                mp[k] = o.data
            else:
                O(f'Moteur.{k}.{n}', mp[k], mat, par)
        s = -1 if banc(n) > 0 else 1
        tex(f'piston.{n}', 'ORVANE', .0080, repere((0, 0, haut - .0045), (s * banc(n) * -1, 0, 0), (0, s * banc(n) * -1, 0), (0, 0, 1)), .0006, 'noir_mat', pi)
        tex(f'piston.no.{n}', f'1er · {n}', .0060, repere((0, -.013, haut - .0045), (1, 0, 0), (0, 1, 0), (0, 0, 1)), .0006, 'noir_mat', pi)
        tex(f'bielle.{n}', 'ORVANE', .0075, repere((.0045, 0, .085), (0, 0, 1), (0, -1, 0), (1, 0, 0)), .0008, 'noir_mat', bi)
    poser(rac, 0.)

    # --- distribution
    ac = vide('Moteur.Cames', C, (0, 0, .1150), rac)
    O('Moteur.Arbre_a_cames', arbre_a_cames(), 'acier', ac)
    res = ressort()
    for n in range(1, 9):
        b_ = banc(n)
        for ad in (True, False):
            nom = f'{n}.{"adm" if ad else "ech"}'
            m = rep(b_, x_soupape(n, ad))
            sp = vide(f'Moteur.Soupape.{nom}', C, parent=rac)
            sp.matrix_local = outils.Matrix((m @ T(0, .004, PONT + .004)).tolist())
            O(f'Moteur.Soupape.tige.{nom}', soupape(ad), 'acier' if ad else 'chrome_noir', sp)
            O(f'Moteur.Soupape.coupelle.{nom}', tourner([(.106, .006), (.106, .0165), (.110, .0165), (.112, .008), (.112, .006)], 32, 'Z', ferme=True), 'acier', sp)
            O(f'Moteur.Ressort.{nom}', appliquer(res, m @ T(0, .004, PONT + .068)), 'rouge_moteur' if ad else 'acier')
            # poussoir, tige de culbuteur, culbuteur
            p0 = np.array([x_soupape(n, ad), b_ * S * .034, .115 + S * .034])
            p1 = (m @ np.array([0, -.043, PONT + .108, 1]))[:3]
            d = p1 - p0
            u = d / np.linalg.norm(d)
            O(f'Moteur.Tige.{nom}', tube([p0 + u * .035, p1], .0040, 12, lisse=False), 'acier')
            O(f'Moteur.Poussoir.{nom}', tube([p0, p0 + u * .040], .0105, 20, lisse=False), 'acier')
            cu = prisme_banc(rond([(-.052, -.006), (-.036, -.010), (0, -.012), (.008, -.007), (.010, 0), (0, .008), (-.028, .012), (-.052, .004)], .003),
                             -.007, .007, .001)
            O(f'Moteur.Culbuteur.{nom}', appliquer(cu, m @ T(0, .004, PONT + .124)), 'alu')

    # --- culasses et caches
    z = PONT + .0012
    cp = prisme_banc(rond([(-.076, z), (.088, z), (.088, z + .060), (.070, z + .080), (-.058, z + .080), (-.076, z + .066)], .004), -.236, .236, .0025)
    for n_ in range(4):
        x = (1.5 - n_) * ENTRAXE
        cp = booleen(cp, appliquer(tourner([(PONT - .01, .049), (z + .004, .049), (z + .016, .034), (z + .019, 0)], 48, 'Z'), T(x)))
    masses['2 culasses (aluminium)'] = 2 * volume(cp) * 2700 * .55
    for b_ in (1, -1):
        m = rep(b_, b_ * DECALAGE)
        nom = 'G' if b_ > 0 else 'D'
        O(f'Moteur.Culasse.{nom}', appliquer(cp, m), 'alu_brut')
        O(f'Moteur.Joint_culasse.{nom}', appliquer(boite(.476, .162, .0012, 0, centre=(0, .005, PONT + .0006)), m), 'chrome_noir')
        # cache-culbuteurs rouge
        zc = z + .080
        cc = prisme_banc(rond([(-.060, zc), (.072, zc), (.070, zc + .034), (.050, zc + .060), (-.044, zc + .060), (-.058, zc + .046)], .008), -.232, .232, .007, 4)
        cc = fusion(cc, prisme_banc(rond([(-.067, zc), (.079, zc), (.079, zc + .008), (-.067, zc + .008)], .002), -.236, .236, .0015))
        O(f'Moteur.Cache_culbuteurs.{nom}', appliquer(cc, m), 'rouge_moteur')
        ner = [appliquer(boite(.420, .0035, .004, .001, centre=(0, y, zc + .0605)), m) for y in (-.036, -.030, .036, .042)]
        O(f'Moteur.Cache_nervures.{nom}', fusion(*ner), 'alu')
        vis = [appliquer(cyl(.0055, zc + .008, zc + .015, 16, 'Z'), m @ T(x, y)) for x in np.linspace(-.222, .222, 5) for y in (-.063, .075)]
        O(f'Moteur.Cache_vis.{nom}', fusion(*vis), 'chrome')
        # le lecteur est à l'extérieur du banc : lecture vers -X banc, haut vers l'intérieur
        mt = m @ repere((0, .003, zc + .0600), (-1, 0, 0), (0, -1, 0), (0, 0, 1))
        tex(f'cache.{nom}', 'ORVANE 1er', .0285, mt @ T(.032 if b_ > 0 else 0), .0035, 'lettre', rac, espace=1.08)
        tex(f'culasse.{nom}', 'ORVANE V8', .0095, m @ repere((0, .0885, z + .014), (-1, 0, 0), (0, 0, 1), (0, 1, 0)), .0014, 'alu', rac)
        if b_ > 0:
            bo = appliquer(tourner([(0, .022), (.012, .022), (.016, .024), (.026, .024), (.028, .022), (.028, 0)], 32, 'Z'), m @ T(.196, .002, zc + .058))
            O('Moteur.Bouchon_huile', bo, 'noir_satin')
            tex('bouchon', 'ORVANE', .0055, m @ repere((.196, .002, zc + .086), (-1, 0, 0), (0, -1, 0), (0, 0, 1)), .0006, 'jaune', rac)
        # bougies et faisceau
        for i in range(4):
            x = (1.5 - i) * ENTRAXE
            q = m @ repere((x, .083, z + .034), (1, 0, 0), (0, np.cos(.5), np.sin(.5)), (0, -np.sin(.5), np.cos(.5))) @ R('X', -90)
            O(f'Moteur.Bougie.{nom}{i}', appliquer(tourner([(-.018, .0060), (.002, .0060), (.002, .0105), (.012, .0105), (.012, .0055), (.032, .0045), (.034, .003), (.034, 0)], 20, 'Z'), q), 'ceramique')
            O(f'Moteur.Antiparasite.{nom}{i}', appliquer(tourner([(.018, .0085), (.055, .0085), (.060, .006), (.060, 0)], 20, 'Z'), q), 'noir_satin')
            a0 = (q @ [0, 0, .058, 1])[:3]
            a1 = (m @ [x + .01, .100, z + .110, 1])[:3]
            a2 = (m @ [x + .02, .074, zc + .058, 1])[:3]
            a3 = (m @ [x + .012, .055, zc + .066, 1])[:3]
            O(f'Moteur.Fil_bougie.{nom}{i}', tube([a0, a1, a2, a3], .0036, 10, 24), 'rouge_etrier')
            O(f'Moteur.Bobine.{nom}{i}', appliquer(boite(.034, .022, .020, .003, centre=(x + .010, .050, zc + .068)), m), 'noir_satin')

    # --- bas moteur
    carter = prisme(rond([(-.146, -.0785), (.146, -.0785), (.138, -.112), (.112, -.185), (-.112, -.185), (-.138, -.112)], .010), -.258, .262, .006, 'X', 3)
    O('Moteur.Carter', carter, 'alu')
    O('Moteur.Carter_nervures', fusion(*[appliquer(boite(.006, .190, .010, .002), T(x, 0, -.187)) for x in np.linspace(-.22, .22, 9)]), 'alu')
    for b_ in (1, -1):
        u = np.array([0, b_ * .026, -.073]) / np.hypot(.026, .073)
        nr = np.array([0, b_ * .073, -.026]) / np.hypot(.026, .073)
        tex(f'carter.{b_}', 'ORVANE', .024, repere((0, b_ * .1255, -.1475), (-b_, 0, 0), tuple(-u), tuple(nr)), .0020, 'noir_satin', rac)
    masses['Carter d’huile (aluminium)'] = volume(carter) * 2700 * .14
    O('Moteur.Filtre_huile', appliquer(tourner([(-.05, .036), (-.045, .038), (.045, .038), (.050, .034), (.052, 0)], 48, 'X'), T(.20, -.165, -.105)), 'blanc')
    tex('filtre', 'ORVANE', .013, None, .0006, 'rouge_etrier', rac,
        fonction=lambda u, v, w: np.stack([.20 + u, -.165 - (.038 + w) * np.cos(v / .038), -.105 + (.038 + w) * np.sin(v / .038)], -1))

    # --- façade et accessoires
    fac = prisme(rond([(-.140, -.075), (.140, -.075), (.145, .02), (.105, .115), (.070, .175), (-.070, .175), (-.105, .115), (-.145, .02)], .012), .262, .286, .005, 'X', 3)
    O('Moteur.Facade', fac, 'alu_brut')
    tex('facade', 'ORVANE', .014, repere((.2862, -.088, .018), (0, 0, 1), (0, -1, 0), (1, 0, 0)), .0015, 'alu', rac)
    pe = appliquer(tourner([(.286, .052), (.300, .050), (.306, .030), (.312, .018), (.312, 0)], 48, 'X'), T(0, 0, .135))
    O('Moteur.Pompe_eau', fusion(pe, tube([(.292, -.03, .150), (.296, -.075, .175), (.300, -.105, .215)], .019, 20, 16)), 'alu')
    pou = [('Vilebrequin', 0, 0, .074, 1), ('Direction', .175, .055, .044, 1), ('Tendeur', .098, .098, .030, -1), ('Alternateur', .185, .235, .030, 1),
           ('Pompe', 0, .135, .056, -1), ('Galet', -.110, .235, .034, 1), ('Clim', -.185, .035, .050, 1)]
    for nom, y, zz, r, s in pou:
        if nom == 'Vilebrequin':
            continue
        O(f'Moteur.Poulie.{nom}', appliquer(poulie(r, .024), T(.303, y, zz)), 'noir_satin' if s > 0 else 'acier')
    O('Moteur.Courroie', courroie([(y, zz, r + .0005, s) for _, y, zz, r, s in pou], .021, .3045), 'caoutchouc')
    alt = tourner([(.180, .030), (.186, .052), (.200, .058), (.262, .058), (.276, .052), (.286, .020), (.303, .012)], 48, 'X')
    O('Moteur.Alternateur', appliquer(alt, T(0, .185, .235)), 'alu')
    ail = [appliquer(boite(.040, .004, .007, .001), T(.231, .185, .235) @ R('X', a) @ T(0, 0, .0560)) for a in range(0, 360, n_seg(15, 30))]
    O('Moteur.Alternateur_ailettes', fusion(*ail), 'noir_mat')
    tex('alternateur', 'ORVANE', .012, None, .0010, 'noir_satin', rac,
        fonction=lambda u, v, w: np.stack([.192 - v * 0 - u * 0 + v * .6, .185 + (.0555 + w) * np.sin(u / .055 + .9), .235 + (.0555 + w) * np.cos(u / .055 + .9)], -1))
    cl = tourner([(.150, .040), (.156, .050), (.270, .050), (.280, .040), (.290, .016), (.303, .012)], 48, 'X')
    O('Moteur.Compresseur_clim', appliquer(cl, T(0, -.185, .035)), 'alu')
    tex('clim', 'ORVANE', .014, None, .0010, 'noir_satin', rac,
        fonction=lambda u, v, w: np.stack([.213 + u, -.185 - (.050 + w) * np.cos(v / .050), .035 + (.050 + w) * np.sin(v / .050)], -1))
    di = tourner([(.190, .034), (.194, .040), (.262, .040), (.272, .034), (.282, .014), (.303, .010)], 40, 'X')
    O('Moteur.Pompe_direction', appliquer(di, T(0, .175, .055)), 'alu_brut')
    dem = fusion(appliquer(cyl(.036, -.240, -.090, 40, 'X', .004), T(0, -.165, -.030)), appliquer(cyl(.020, -.225, -.120, 24, 'X', .003), T(0, -.190, .018)))
    O('Moteur.Demarreur', dem, 'noir_satin')
    tex('demarreur', 'ORVANE', .012, None, .0008, 'blanc', rac,
        fonction=lambda u, v, w: np.stack([-.165 + u, -.165 - (.036 + w) * np.cos(v / .036 - .55), -.030 + (.036 + w) * np.sin(v / .036 - .55)], -1))

    # --- admission : plénum, 8 conduits, papillon
    zp = .355
    ple = prisme(rond([(-.088, zp - .036), (.088, zp - .036), (.098, zp - .010), (.090, zp + .026), (.060, zp + .040), (-.060, zp + .040), (-.090, zp + .026), (-.098, zp - .010)], .012),
                 -.215, .215, .012, 'X', 4)
    O('Moteur.Plenum', ple, 'noir_satin')
    O('Moteur.Plenum_nervures', fusion(*[appliquer(boite(.36, .003, .004, .001), T(0, y, zp + .0408)) for y in (-.050, -.042, .042, .050)]), 'alu')
    mt2 = repere((0, 0, zp + .0400), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    tex('plenum', 'ORVANE', .030, mt2 @ T(0, .012), .0035, 'lettre', rac, espace=1.12)
    tex('plenum.1er', '1er   V8 6.1', .0145, mt2 @ T(0, -.022), .0030, 'rouge_etrier', rac)
    O('Moteur.Cache_vallee', prisme(rond([(-.114, .2215), (.114, .2215), (.108, .232), (-.108, .232)], .003), -.250, .262, .002, 'X'), 'alu_brut')
    tex('vallee', 'ORVANE V8', .016, repere((.2622, 0, .2268), (0, 1, 0), (0, 0, 1), (1, 0, 0)) @ np.diag([.6, .45, 1, 1]), .0012, 'noir_mat', rac)
    for b_ in (1, -1):
        tex(f'plenum.cote.{b_}', 'ORVANE 1er', .0215, repere((-.01, b_ * .0952, zp + .0075), (-b_, 0, 0), (0, -b_ * .217, .976), (0, b_ * .976, .217)), .0030, 'lettre', rac, espace=1.08)
    for n in range(1, 9):
        b_ = banc(n)
        x = x_cyl(n)
        a3 = (rep(b_, x) @ [0, -.070, PONT + .040, 1])[:3]
        a2 = (rep(b_, x) @ [0, -.105, PONT + .058, 1])[:3]
        a0 = np.array([x, b_ * .070, zp - .020])
        O(f'Moteur.Conduit.{n}', tube([a0, a0 + [0, b_ * .015, -.030], a2, a3], [.0235, .023, .022, .0205], 20, 24), 'alu')
        O(f'Moteur.Injecteur.{n}', appliquer(tourner([(0, .005), (.006, .007), (.030, .007), (.034, .005), (.040, .005), (.040, 0)], 16, 'Z'), rep(b_, x) @ T(0, -.082, PONT + .078)), 'bleu')
    for b_ in (1, -1):
        q = lambda x: (rep(b_, x) @ [0, -.082, PONT + .122, 1])[:3]
        O(f'Moteur.Rampe_injection.{b_}', tube([q(-.205 * 1), q(.205)], .0085, 16, lisse=False), 'rouge_etrier')
        mm = rep(b_, 0) @ repere((0, -.082, PONT + .1303), (-1, 0, 0), (0, -1, 0), (0, 0, 1))
        tex(f'rampe.{b_}', 'ORVANE', .0062, mm, .0006, 'blanc', rac)
    O('Moteur.Papillon', fusion(appliquer(tourner([(.210, .046), (.216, .050), (.222, .050), (.222, .043), (.262, .043), (.262, .047), (.272, .047), (.272, .039), (.210, .039)], 48, 'X', ferme=True), T(0, 0, zp)),
                                appliquer(cyl(.004, -.055, .055, 12, 'Y'), T(.244, 0, zp)), appliquer(boite(.034, .022, .046, .004), T(.244, .058, zp))), 'alu')
    O('Moteur.Volet', appliquer(cyl(.0385, -.001, .001, 48, 'X', 0), T(.244, 0, zp) @ R('Y', 12)), 'laiton')
    tex('papillon', 'ORVANE', .0036, repere((.244, .0692, zp), (-1, 0, 0), (0, 0, 1), (0, 1, 0)) @ R('Z', 0), .0008, 'noir_mat', rac)

    # --- échappement : collecteurs 4 en 1
    for b_ in (1, -1):
        nom = 'G' if b_ > 0 else 'D'
        col = np.array([-.255, b_ * .245, -.105])
        for i in range(4):
            x = (1.5 - i) * ENTRAXE + b_ * DECALAGE
            m = rep(b_, x)
            p0 = (m @ [-.0245 * 1, .086, PONT + .040, 1])[:3]
            p1 = (m @ [-.0245 * 1, .130, PONT + .030, 1])[:3]
            o = np.array([(1 if i in (0, 1) else -1) * .0205, (1 if i in (0, 2) else -1) * .0205])
            p4 = col + [0, o[0], o[1]]
            p2 = np.array([p1[0] - .02, b_ * (.318 + .010 * (i % 2)), p1[2] - .075])
            p3 = np.array([min(p1[0] - .06, -.10 - .02 * i) if i < 3 else -.175, b_ * (.290 + .5 * o[0] * b_), -.060 + .4 * o[1]])
            O(f'Moteur.Collecteur.{nom}{i}', tube([p0, p1, p2, p3, p4], .0205, 24, 56), 'inox')
            O(f'Moteur.Bride.{nom}{i}', appliquer(prisme(rond([(-.034, -.026), (.034, -.026), (.034, .026), (-.034, .026)], .012), 0, .009, .001), m @ T(-.0245, .087, PONT + .040) @ R('X', -90)), 'acier')
        O(f'Moteur.Quatre_en_un.{nom}', tube([col + [.012, 0, 0], col + [-.03, 0, 0], col + [-.09, 0, 0], col + [-.13, 0, 0]], [.043, .042, .033, .032], 32, 12, lisse=False), 'inox')
        r0 = .0425
        tex(f'collecteur.{nom}', 'ORVANE', .011, None, .0007, 'noir_mat', rac,
            fonction=lambda u, v, w, b_=b_, col=col: np.stack([col[0] - .012 - b_ * u * .55, col[1] + b_ * (r0 + w) * np.cos(v / r0 + .35), col[2] + (r0 + w) * np.sin(v / r0 + .35)], -1))
    return rac, masses


def poser(rac, theta):
    """Met vilebrequin, pistons, bielles, cames et soupapes à l'angle theta (radians, sur 4 pi)."""
    import bpy
    from mathutils import Matrix
    ob = bpy.data.objects
    ob['Moteur.Rotation'].rotation_euler = (-theta, 0, 0)
    for n in range(1, 9):
        y, z, s = cinematique(n, theta)
        b = banc(n)
        m = rep(b, x_cyl(n), s)
        ob[f'Moteur.Piston.{n}'].matrix_local = Matrix(m.tolist())
        d = np.array([0, b * S * s - y, S * s - z]) / BIELLE
        xx = np.array([b, 0, 0.])
        ob[f'Moteur.Bielle.{n}'].matrix_local = Matrix(repere((x_cyl(n), y, z), xx, np.cross(d, xx), d).tolist())
    if 'Moteur.Cames' in ob:
        ob['Moteur.Cames'].rotation_euler = (-theta / 2, 0, 0)
        deg = np.degrees(theta) - pmh(1)
        for n in range(1, 9):
            for ad in (True, False):
                l = float(levee(n, deg, ad)) * .0125
                m = rep(banc(n), x_soupape(n, ad)) @ T(0, .004, PONT + .004 - l)
                ob[f'Moteur.Soupape.{n}.{"adm" if ad else "ech"}'].matrix_local = Matrix(m.tolist())


# Pièces retirées ou remplacées quand on montre le moteur coupé (banc droit ouvert dans l'axe des cylindres)
CACHEES = ('Moteur.Bloc', 'Moteur.Nervures', 'Moteur.Chemises', 'Moteur.Culasse.D', 'Moteur.Joint_culasse.D', 'Moteur.Cache_culbuteurs.D', 'Moteur.Cache_nervures.D',
           'Moteur.Cache_vis.D', 'Moteur.Collecteur.D', 'Moteur.Bride.D', 'Moteur.Quatre_en_un.D', 'Moteur.Bougie.D', 'Moteur.Antiparasite.D', 'Moteur.Fil_bougie.D',
           'Moteur.Bobine.D', 'Moteur.Carter', 'Moteur.Filtre', 'Moteur.Demarreur', 'Moteur.Compresseur', 'Nom.bloc.-1', 'Nom.bloc.cyl.-1', 'Nom.cache.D', 'Nom.culasse.D', 'Nom.carter',
           'Nom.filtre', 'Nom.demarreur', 'Nom.collecteur.D', 'Nom.clim')


def ecorche(rac):
    """Vraie coupe du bloc, des chemises, de la culasse et du cache-culbuteurs du banc droit."""
    import bpy
    m = rep(-1, 0)
    boite_coupe = appliquer(boite(1.2, .60, 1.4, 0, centre=(0, .30, .12)), m)
    n = m[:3, 1]
    for nom in ('Moteur.Bloc', 'Moteur.Chemises', 'Moteur.Culasse.D', 'Moteur.Cache_culbuteurs.D'):
        o = bpy.data.objects[nom]
        vf = np.array([v.co[:] for v in o.data.vertices]), [list(p.vertices) for p in o.data.polygons]
        v, f = booleen(vf, boite_coupe)
        q = objet('Ecorche.' + nom[7:], (v, f), o.data.materials[0].name.replace('Orvane ', ''), 'Ecorche', parent=rac)
        q.data.materials.append(outils.M('coupe'))
        for p in q.data.polygons:
            if abs(abs(np.dot(p.normal, n)) - 1) < 1e-3 and abs(np.dot(v[f[p.index][0]], n)) < 1e-4:
                p.material_index = 1
