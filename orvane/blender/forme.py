"""Forme extérieure de l'Orvane 1er : une fonction F(x, y, z), négative dans la caisse, nulle sur la tôle.

Repère en mètres : X vers l'avant, Y vers la gauche, Z vers le haut, origine au sol au milieu de l'empattement.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d

# Cotes de la voiture (mètres)
LONGUEUR, LARGEUR, HAUTEUR = 4.671, 1.830, 1.460
EMPATTEMENT = 2.703
X_AV, X_AR = EMPATTEMENT / 2, -EMPATTEMENT / 2
VOIE = 0.780            # demi-voie, au milieu du pneu
R_PNEU, L_PNEU = 0.3266, 0.245   # 245/40 R18
R_JANTE = 0.2286
R_PASSAGE = 0.366       # rayon du passage de roue


class Courbe:
    """Courbe lisse passant près des points donnés."""

    def __init__(self, points, flou=0.05, pas=0.002):
        x, y = np.array(sorted(points), float).T
        marge = 5 * flou + 0.05
        self.g = np.arange(x[0] - marge, x[-1] + marge, pas)
        p = PchipInterpolator(x, y)
        d0, d1 = p(x[0], 1), p(x[-1], 1)
        v = np.where(self.g < x[0], y[0] + d0 * (self.g - x[0]),
                     np.where(self.g > x[-1], y[-1] + d1 * (self.g - x[-1]), p(np.clip(self.g, x[0], x[-1]))))
        self.v = gaussian_filter1d(v, flou / pas, mode='nearest') if flou else v

    def __call__(self, t):
        return np.interp(t, self.g, self.v)


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h ** 3 * k / 6


def smin(a, b, k):
    return -smax(-a, -b, k)


def rampe(t, r):
    """0 avant, t après, avec un coude arrondi de rayon r."""
    return 0.5 * (t + np.sqrt(t * t + r * r))


def marche(t, a, b):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * u * (u * (6 * u - 15) + 10)


# --- Bas de caisse -------------------------------------------------------------------------------------------------
demi_largeur = Courbe([(-2.4, .846), (-2.0, .868), (-1.35, .886), (-.6, .884), (0, .884), (.7, .884), (1.35, .884),
                       (1.8, .868), (2.3, .835)], .12)
galbe = Courbe([(.10, -.100), (.18, -.072), (.26, -.044), (.36, -.020), (.48, -.006), (.62, 0), (.74, .001),
                (.84, -.003), (.94, -.014), (1.04, -.036), (1.16, -.075)], .035)
pli_haut = Courbe([(2.2, .735), (1.7, .795), (1.2, .828), (.5, .848), (-.5, .872), (-1.4, .902), (-2.4, .930)], .15)
pli_bas = Courbe([(1.2, .29), (.8, .305), (0, .335), (-.8, .395), (-1.1, .43)], .12)

dessus_axe = Courbe([(2.36, .640), (2.26, .690), (2.15, .733), (2.0, .782), (1.8, .834), (1.55, .882), (1.3, .922),
                     (1.05, .950), (.85, .964), (.4, .967), (-.6, .985), (-1.3, 1.033), (-1.7, 1.083), (-2.0, 1.102),
                     (-2.2, 1.106), (-2.4, 1.112)], .05)
nez = Courbe([(.08, 2.13), (.17, 2.205), (.26, 2.258), (.36, 2.284), (.48, 2.295), (.57, 2.292), (.64, 2.276),
              (.71, 2.238), (.78, 2.16), (.86, 2.05)], .022)
poupe = Courbe([(.10, -2.18), (.20, -2.268), (.30, -2.325), (.42, -2.357), (.56, -2.372), (.665, -2.374), (.73, -2.352),
                (.80, -2.326), (.90, -2.314), (1.0, -2.312), (1.06, -2.322), (1.12, -2.338)], .014)

ligne_capot = Courbe([(2.3, .37), (2.1, .43), (1.8, .505), (1.4, .575), (.9, .63)], .12)
rayon_epaule = Courbe([(2.3, .10), (1.6, .13), (.9, .10), (0, .08), (-1.0, .10), (-1.8, .12), (-2.4, .10)], .15)


def bas(x, ay, z):
    d_av = np.hypot(x - X_AV, z - R_PNEU)
    d_ar = np.hypot(x - X_AR, z - R_PNEU)
    w = demi_largeur(x) + galbe(z)
    # ailes gonflées autour des roues
    w = w + .029 * np.exp(-((d_av - .385) / .085) ** 2) + .031 * np.exp(-((d_ar - .385) / .10) ** 2)
    # hanche arrière
    w = w + .012 * np.exp(-((x + 1.45) / .55) ** 2 - ((z - .86) / .10) ** 2)
    # pli d'épaule : la tôle rentre au-dessus, léger creux dessous
    s = z - pli_haut(x)
    force = 1 - marche(x, 1.75, 2.1)
    w = w - force * .17 * rampe(s, .022) * np.exp(-np.clip(s, 0, None) / .25)
    w = w - force * .007 * np.exp(-((s + .060) / .050) ** 2)
    # pli bas des portes
    b = z - pli_bas(x)
    fen = marche(x, -1.05, -.55) * (1 - marche(x, .65, 1.0))
    w = w + fen * (.013 * np.exp(-((b + .012) / .030) ** 2) - .010 * np.exp(-((b - .055) / .045) ** 2))
    cote = ay - w

    avant = x - (nez(z) - .080 * (ay / .75) ** 2.6 - .030 * (ay / .75) ** 2)
    arriere = (poupe(z) + .050 * (ay / .75) ** 2.6 + .020 * (ay / .75) ** 2) - x
    plan = smax(smax(cote, avant, .34), arriere, .22)

    # capot : bosse centrale du V8, puis nervures qui filent vers la calandre
    yc = ligne_capot(x)
    capot = marche(x, .70, 1.0)
    haut = dessus_axe(x) - .040 * (ay / .80) ** 2.4
    haut = haut + capot * (.018 * (1 - marche(ay, yc - .21, yc - .10)) * (1 - marche(x, 1.75, 2.15))
                           - .010 * marche(ay, yc - .02, yc + .045) + .014 * marche(ay, yc + .05, yc + .20))
    # becquet moulé dans la malle
    haut = haut + .014 * np.exp(-((x + 2.33) / .07) ** 2) * (1 - marche(ay, .55, .80))
    dessus = z - haut
    f = smax(plan, dessus, rayon_epaule(x))
    return smax(f, .165 - z + .05 * marche(-x, 1.9, 2.35) , .05)


# --- Habitacle vitré -----------------------------------------------------------------------------------------------
toit = Courbe([(.9, 1.33), (.5, 1.398), (.15, 1.437), (-.15, 1.454), (-.45, 1.460), (-.75, 1.450), (-1.05, 1.420),
               (-1.35, 1.365), (-1.7, 1.26)], .12)
base_vitre = Courbe([(1.1, .755), (.8, .785), (.3, .806), (-.4, .812), (-1.0, .795), (-1.5, .748), (-1.9, .665),
                     (-2.2, .58)], .15)


def haut_caisse(x, ay, z):
    y2 = (ay / .7) ** 2
    dz = z - 1.0
    cote = ay - (base_vitre(x) - .30 * dz - .42 * dz * np.abs(dz))
    t = z - (toit(x) - .034 * y2 - .012 * y2 * y2)
    pare_brise = (x - (.935 - .105 * y2 - 1.86 * (z - .965) - .28 * (z - .965) ** 2)) / 2.1
    lunette = ((-1.905 + .085 * y2 + 2.02 * (z - 1.085) + .55 * (z - 1.085) ** 2) - x) / 2.3
    f = smax(t, pare_brise, .10)
    f = smax(f, lunette, .16)
    f = smax(f, cote, .115)
    return smax(f, .87 - z, .05)      # le vitrage s'arrête dans la caisse


raccord = Courbe([(1.1, .030), (.6, .030), (-.6, .035), (-1.1, .07), (-1.5, .16), (-1.9, .16), (-2.3, .10)], .12)


def F(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    ay = np.sqrt(y * y + 1e-6)
    return smin(bas(x, ay, z), haut_caisse(x, ay, z), raccord(x))


def gradient(f, p, h=.0015):
    g = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = h
        g[..., i] = (f(p + d) - f(p - d)) / (2 * h)
    return g


def normale(p):
    g = gradient(F, p)
    return g / np.linalg.norm(g, axis=-1, keepdims=True)


def coller(p, n=6):
    """Ramène des points sur la tôle."""
    for _ in range(n):
        g = gradient(F, p)
        p = p - (F(p) / np.maximum((g * g).sum(-1), 1e-6))[..., None] * g
    return p


def lancer(o, d, t0=0., t1=1.5, n=300):
    """Premier point de la tôle rencontré en partant de o dans la direction d (de l'extérieur vers l'intérieur)."""
    o, d = np.broadcast_arrays(np.asarray(o, float), np.asarray(d, float))
    t = np.linspace(t0, t1, n)
    v = np.stack([F(o + d * k) for k in t], -1)
    i = np.argmax(v < 0, -1)
    a, b = t[np.maximum(i - 1, 0)], t[i]
    for _ in range(30):
        m = (a + b) / 2
        dedans = F(o + d * m[..., None]) < 0
        a, b = np.where(dedans, a, m), np.where(dedans, m, b)
    return o + d * b[..., None]


def maillage(pas=.010):
    """Maillage de toute la tôle en quadrilatères réguliers (surface nets)."""
    ny = int(np.ceil(1.0 / pas))
    xs = np.arange(-2.45, 2.40, pas)
    ys = (np.arange(-ny, ny + 1)) * pas + pas / 2
    zs = np.arange(.10, 1.52, pas)
    V = np.empty((len(xs), len(ys), len(zs)), np.float32)
    Y, Z = np.meshgrid(ys, zs, indexing='ij')
    for i, x in enumerate(xs):
        V[i] = F(np.stack([np.full_like(Y, x), Y, Z], -1))
    s = V < 0
    c = np.zeros(tuple(n - 1 for n in V.shape), np.int8)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1):
                c += s[a:a + c.shape[0], b:b + c.shape[1], d:d + c.shape[2]]
    actif = (c > 0) & (c < 8)
    idx = -np.ones(c.shape, np.int64)
    I = np.argwhere(actif)
    idx[actif] = np.arange(len(I))
    p = np.stack([xs[I[:, 0]], ys[I[:, 1]], zs[I[:, 2]]], -1) + pas / 2
    faces = []
    for axe in range(3):
        a1, a2 = (axe + 1) % 3, (axe + 2) % 3
        s0 = np.take(s, range(0, s.shape[axe] - 1), axe)
        s1 = np.take(s, range(1, s.shape[axe]), axe)
        for sens in (0, 1):
            E = np.argwhere((s0 & ~s1) if sens == 0 else (~s0 & s1))
            ok = (E[:, a1] > 0) & (E[:, a2] > 0) & (E[:, a1] < c.shape[a1]) & (E[:, a2] < c.shape[a2])
            E = E[ok]
            q = []
            for d1, d2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
                e = E.copy()
                e[:, a1] -= 1 - d1
                e[:, a2] -= 1 - d2
                q.append(idx[e[:, 0], e[:, 1], e[:, 2]])
            q = np.stack(q, -1)
            faces.append(q if sens == 0 else q[:, ::-1])
    faces = np.concatenate(faces)
    # on lisse un peu la grille puis on recolle sur la surface exacte
    p = coller(p, 4)
    for _ in range(3):
        m, k = np.zeros_like(p), np.zeros(len(p))
        for i in range(4):
            for j in (1, 3):
                np.add.at(m, faces[:, i], p[faces[:, (i + j) % 4]])
                np.add.at(k, faces[:, i], 1)
        p = coller(p + .5 * (m / np.maximum(k, 1)[:, None] - p), 2)
    return p, faces
