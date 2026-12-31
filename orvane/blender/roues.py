"""Roues : pneu 245/40 R18 sculpté et marqué ORVANE 1er, jante à 5 branches doubles, frein à disque."""
import numpy as np
import shapely
from decoupe import Contour, Tole, inter
import forme
from forme import R_PNEU, L_PNEU, R_JANTE
from outils import (appliquer, biseauter, boite, cyl, fusion, n_seg, objet, prisme, R, repere, rond, T, texte, tourner, vide)
import outils

# Repère de la roue : axe Y, face visible vers +Y
_prof = np.array([(.1010, .2330), (.1075, .2385), (.1130, .2460), (.1185, .2580), (.1218, .2720), (.1225, .2850), (.1205, .2975),
                  (.1150, .3085), (.1070, .3160), (.0960, .3208), (.0800, .3232), (.0550, .3250), (.0, R_PNEU)])


def _profil(n_flanc, n_bande):
    from scipy.interpolate import CubicSpline
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_prof, axis=0), axis=1))])
    s = CubicSpline(d, _prof)
    e = d[9]
    t = np.concatenate([np.linspace(0, e, n_flanc, endpoint=False), np.linspace(e, d[-1], n_bande)])
    return s(t)


def flanc(r):
    """Position axiale du flanc au rayon r."""
    p = _profil(80, 10)
    k = p[:, 1] < .318
    return np.interp(r, p[k, 1], p[k, 0])


PAVES = 64


def vrille(y):
    """Décalage en angle qui donne aux rainures leur forme de V."""
    return np.interp(np.abs(y), [0, .034, .070, .110], [0, .050, .082, .105])


def creux(y, a):
    """Profondeur des sculptures à la position y et à l'angle a."""
    p = np.zeros(np.broadcast(y, a).shape)
    for y0, l in ((.0, .0045), (.034, .0055), (.070, .0055)):
        d = np.abs(np.abs(y) - y0) - l
        p = np.maximum(p, .0065 * np.clip(-d / .0012, 0, 1))
    y1 = np.abs(y)
    u = (a * PAVES / (2 * np.pi)) % 1
    for deb, fin_, dec, larg in ((.0045, .034, .25, .125), (.040, .070, .75, .125), (.0755, .108, .25, .1875)):
        d = np.abs((u - dec + .5) % 1 - .5) - larg / 2
        zone = np.clip((y1 - deb - .008 * (deb < .07)) / .002, 0, 1) * np.clip((fin_ - y1) / .002, 0, 1)
        p = np.maximum(p, .0052 * zone * np.clip(-d / .02, 0, 1))
    return p


def pneu():
    fin = outils.FIN
    P = _profil(26 if fin else 9, 76 if fin else 14)
    P = np.concatenate([P, (P * [-1, 1])[::-1][1:]])
    na = PAVES * 16 if fin else 72
    a = np.arange(na) * 2 * np.pi / na
    y, r = P[:, 0][:, None], P[:, 1][:, None]
    c = creux(y, a[None]) if fin else np.where(np.isin(np.arange(len(P)), [15, 19, 22, 25, 29])[:, None], .005, 0) + 0 * a[None]
    c = c * (r > .312)
    rr = r - c
    # filets du flanc
    if fin:
        yy = y + np.sign(y) * .0006 * (np.exp(-((r - .2505) / .0012) ** 2) + np.exp(-((r - .3035) / .0012) ** 2))
    else:
        yy = y
    aa = a[None] + vrille(y) * np.clip((r - .285) / .03, 0, 1)
    v = np.stack([rr * np.sin(aa), np.broadcast_to(yy, rr.shape), rr * np.cos(aa)], -1).reshape(-1, 3)
    k = len(P)
    i, j = np.meshgrid(np.arange(k - 1), np.arange(na), indexing='ij')
    j2 = (j + 1) % na
    f = np.stack([i * na + j, i * na + j2, (i + 1) * na + j2, (i + 1) * na + j], -1).reshape(-1, 4)
    return v, f[:, ::-1]


class Face:
    """Face avant de la jante : légèrement creusée vers le moyeu."""
    h = forme.Courbe([(0, .052), (.05, .054), (.09, .064), (.14, .075), (.19, .083), (.24, .088)], .012, .0005)

    @classmethod
    def F(c, p):
        return p[..., 1] - c.h(np.hypot(p[..., 0], p[..., 2]))

    @classmethod
    def normale(c, p):
        g = forme.gradient(c.F, p, .0006)
        return g / np.linalg.norm(g, axis=-1, keepdims=True)

    @classmethod
    def coller(c, p, n=1):
        p = p.copy()
        p[..., 1] = c.h(np.hypot(p[..., 0], p[..., 2]))
        return p


def _grille(pas):
    g = np.arange(-.244, .2441, pas)
    n = len(g)
    X, Z = np.meshgrid(g, g, indexing='ij')
    p = np.stack([X.ravel(), 0 * X.ravel(), Z.ravel()], -1)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij')
    f = np.stack([i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j], -1).reshape(-1, 4)
    return Face.coller(p), f


def _branche(k, r0, l0, r1, l1, courbe=0.):
    a = k * 2 * np.pi / 5
    t = np.linspace(0, 1, 9)
    r = r0 + (r1 - r0) * t
    l = l0 + (l1 - l0) * t + courbe * np.sin(np.pi * t)
    pts = np.concatenate([np.stack([l, r], -1), np.stack([-l, r], -1)[::-1]])
    c, s = np.cos(a), np.sin(a)
    return pts @ np.array([[c, -s], [s, c]])


def jante():
    """Renvoie les pièces de la jante : (nom, maillage, normales, matière)."""
    c0 = shapely.Point(0, 0)
    plein = [c0.buffer(.062, 64), c0.buffer(.232, 128).difference(c0.buffer(.2085, 128))]
    poches = []
    for k in range(5):
        plein.append(shapely.Polygon(_branche(k, .045, .034, .222, .0375, -.005)))
        poches.append(shapely.Polygon(_branche(k, .086, .0060, .199, .0135, .0)).buffer(-.002).buffer(.002))
    P = shapely.unary_union(plein).buffer(.012, 16).buffer(-.012, 16)
    trous = shapely.unary_union([shapely.Point(.0575 * np.sin(b), .0575 * np.cos(b)).buffer(.0115, 24)
                                 for b in np.arange(5) * 2 * np.pi / 5 + np.pi / 5])
    T_ = Tole(.0035 if outils.FIN else .0122, Face, _grille(.0035 if outils.FIN else .0122))
    ext, tr = ContourLibre(P), ContourLibre(shapely.unary_union(poches + [trous]))
    champ = lambda q: ext(q[..., 0], q[..., 2])
    ch_p = lambda q: tr(q[..., 0], q[..., 2])
    cr = 3 if outils.FIN else 1
    face = T_.piece(inter(champ, lambda q: -ch_p(q)), jeu=0, r=.0035, fond=.026, crans=cr)
    poche = T_.piece(inter(ch_p), jeu=-.002, r=.001, fond=0, enfonce=.011, crans=1)
    fut = tourner([(.1005, .2405), (.1035, .2385), (.1030, .2330), (.0960, .2300), (.0880, .2290), (.0700, .2210), (.0500, .2120),
                   (-.0600, .2140), (-.0880, .2230), (-.1000, .2330), (-.1030, .2400), (-.1050, .2385), (-.0980, .2280), (-.0650, .2080),
                   (.0450, .2060), (.0700, .2130), (.0880, .2270), (.0960, .2360)], 128, 'Y', ferme=True)
    return [('face', (face['p'], face['f']), face['n'], 'jante'), ('poches', (poche['p'], poche['f']), poche['n'], 'noir_brillant'),
            ('fut', fut, None, 'jante')]


class ContourLibre(Contour):
    """Distance signée à une forme shapely quelconque (trous, plusieurs morceaux)."""

    def __init__(self, P, pas=.001):
        from scipy.spatial import cKDTree
        self.poly, self.pas = P, pas
        x0, y0, x1, y1 = P.bounds
        self.o = np.array([x0 - .03, y0 - .03])
        gx, gy = np.arange(x0 - .03, x1 + .03, pas), np.arange(y0 - .03, y1 + .03, pas)
        X, Y = np.meshgrid(gx, gy, indexing='ij')
        b = shapely.get_coordinates(P.boundary.segmentize(.0004))
        d, _ = cKDTree(b).query(np.stack([X.ravel(), Y.ravel()], -1))
        self.d = np.where(shapely.contains_xy(P, X.ravel(), Y.ravel()), -d, d).reshape(X.shape)


def texte_flanc(nom, s, h, r0, angle, c, parent, mat='blanc_pneu', relief=.0009, espace=1.06):
    """Texte moulé dans le flanc du pneu, centré sur l'angle donné (0 = en haut, sens horaire vu de face)."""
    def f(u, v, w):
        r = r0 + v
        a = np.radians(angle) + u / r0
        return np.stack([-r * np.sin(a), flanc(r) + w, r * np.cos(a)], -1)
    return texte(nom, s, h, None, relief, mat, c, parent, espace, fonction=f, lmax=.006)


def modele_roue(c='Roues'):
    """Construit une roue complète (hors frein) attachée à un vide, face vers +Y."""
    r = vide('Roue.modele', c)
    objet('Pneu', pneu(), 'pneu', c, lisse=40 if outils.FIN else 60, parent=r)
    # vu de face (+Y), la droite du lecteur est -X
    for k, a in enumerate((0, 180)):
        texte_flanc(f'Nom.pneu.{k}', 'ORVANE 1er', .0265, .2735, a, c, r)
    for k, a in enumerate((90, 270)):
        texte_flanc(f'Nom.pneu.taille.{k}', '245/40 R18 97Y', .0115, .2800, a, c, r, 'blanc_pneu', .0006)
        texte_flanc(f'Nom.pneu.v8.{k}', 'ORVANE V8', .0115, .2640, a, c, r, 'blanc_pneu', .0006)
    for nom, vf, n, mat in jante():
        objet('Jante.' + nom, vf, mat, c, normales=n, parent=r)
    ecrous = []
    for b in np.arange(5) * 72 + 36:
        x, z = .0575 * np.sin(np.radians(b)), .0575 * np.cos(np.radians(b))
        hexa = [(.0085 * np.cos(t), .0085 * np.sin(t)) for t in np.arange(6) * np.pi / 3]
        ecrous.append(appliquer(prisme(hexa, .034, .055, .0012, 'Y'), T(x, 0, z)))
    objet('Ecrous', fusion(*ecrous), 'chrome', c, parent=r)
    objet('Cache.moyeu', tourner([(.050, .0315), (.0585, .0315), (.0600, .0300), (.0605, .0)], 64, 'Y'), 'noir_brillant', c, parent=r)
    m = repere((0, .0604, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0))
    texte('Nom.moyeu', 'ORVANE', .0068, m, .0006, 'chrome', c, r)
    texte('Nom.moyeu.1er', '1er', .0055, m @ T(0, -.0135), .0006, 'rouge_etrier', c, r)
    # nom sur une branche et sur le bord de la jante
    def bord(u, v, w, a0=np.radians(36), r0=.2205):
        rr, a = r0 + v, a0 + u / r0
        return np.stack([-rr * np.sin(a), Face.h(rr) + w, rr * np.cos(a)], -1)
    for k in range(5):
        texte(f'Nom.jante.{k}', 'ORVANE 1er', .0085, None, .0005, 'noir_brillant', c, r,
              fonction=lambda u, v, w, k=k: bord(u, v, w, np.radians(36 + 72 * k)), lmax=.008)
    valve = tourner([(.058, .0035), (.086, .0035), (.087, .0025), (.088, 0)], 16, 'Y')
    objet('Valve', appliquer(valve, T(.205 * np.sin(np.radians(36)), 0, .205 * np.cos(np.radians(36)))), 'caoutchouc', c, parent=r)
    return r


def frein(nom, c, avant=True):
    """Disque ventilé percé et étrier, dans le repère de la roue."""
    o = vide(nom, c)
    rd = .178 if avant else .165
    d = [tourner([(.012, .085), (.012, rd - .001), (.011, rd), (.004, rd), (.004, .085)], 128, 'Y', ferme=True),
         tourner([(-.012, .085), (-.012, rd - .001), (-.011, rd), (-.004, rd), (-.004, .085)][::-1], 128, 'Y', ferme=True)]
    for k in range(n_seg(48, 24)):
        d.append(appliquer(boite(.003, .010, rd - .092, 0, centre=(0, 0, (rd + .088) / 2)), R('Y', k * 360 / n_seg(48, 24))))
    objet(nom + '.disque', fusion(*d), 'disque', c, parent=o)
    tr = [appliquer(cyl(.0034, .0118, .0123, 12, 'Y', 0), T(rr * np.sin(a), 0, rr * np.cos(a)))
          for k in range(36) for rr, a in [((.105, .125, .145, .163)[k % 4] * rd / .178, k * 2 * np.pi / 36)]]
    objet(nom + '.percages', fusion(*tr), 'noir_mat', c, parent=o)
    objet(nom + '.bol', tourner([(.012, .086), (.034, .084), (.038, .080), (.038, .034), (.046, .034), (.046, 0)], 64, 'Y'), 'fonte', c, parent=o)
    texte('Nom.' + nom + '.disque', 'ORVANE', .010, repere((0, .0382, .064), (-1, 0, 0), (0, 0, 1), (0, 1, 0)), .0006, 'blanc', c, o)
    # étrier à cheval sur le disque, côté arrière de la roue à l'avant, côté avant à l'arrière
    a = np.linspace(-34, 34, 15) * np.pi / 180
    re, ri = rd + .020, rd - .068
    pts = [(re * np.sin(t), re * np.cos(t)) for t in a] + [(ri * np.sin(t), ri * np.cos(t)) for t in a[::-1] * .92]
    corps = prisme(rond(pts, .008), -.046, .046, .006, 'Z', 3)
    gorge = tourner([(-.017, 0), (-.017, rd + .006), (.017, rd + .006), (.017, 0)], 96, 'Z')
    corps = booleen_sur(corps, gorge)
    corps = appliquer(corps, repere((0, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0)))
    et = vide(nom + '.etrier', c, parent=o)
    objet(nom + '.etrier.corps', corps, 'rouge_etrier', c, parent=et)
    r0 = (re + ri) / 2
    texte('Nom.' + nom + '.etrier', 'ORVANE', .0165, None, .0010, 'blanc', c, et, 1.05,
          fonction=lambda u, v, w: np.stack([-(r0 + v) * np.sin(u / r0), .046 + w, (r0 + v) * np.cos(u / r0)], -1), lmax=.01)
    et.rotation_euler.y = np.radians(80 if avant else -80)
    return o


def booleen_sur(a, b):
    from outils import booleen
    return booleen(a, b)


def monter():
    """Pose les quatre roues (maillages partagés) et leurs freins."""
    import bpy
    from forme import VOIE, X_AR, X_AV
    mod = modele_roue()
    pieces = [o for o in mod.children]
    for x, ax in ((X_AV, 'AV'), (X_AR, 'AR')):
        for s, c in ((1, 'G'), (-1, 'D')):
            moyeu = vide(f'Moyeu.{ax}.{c}', 'Roues', (x, s * VOIE, R_PNEU))
            moyeu.rotation_euler.z = 0 if s > 0 else np.pi
            r = vide(f'Roue.{ax}.{c}', 'Roues', parent=moyeu)
            r.rotation_euler.y = np.radians({'AVG': 8, 'AVD': -14, 'ARG': 27, 'ARD': 5}[ax + c])
            for o in pieces:
                n = bpy.data.objects.new(f'{o.name}.{ax}.{c}', o.data)
                outils.coll('Roues').objects.link(n)
                n.parent = r
            f = frein(f'Frein.{ax}.{c}', 'Roues', ax == 'AV')
            f.parent = moyeu
            if s < 0:
                et = bpy.data.objects[f'Frein.{ax}.{c}.etrier']
                et.rotation_euler.y *= -1
    for o in pieces + [mod]:
        bpy.data.objects.remove(o)
