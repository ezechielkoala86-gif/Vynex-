"""Découpe de la tôle en pièces : chaque pièce est une zone de la surface, bornée par des champs signés (négatif = dedans)."""
import numpy as np
import shapely
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import forme


class Contour:
    """Distance signée à un contour fermé du plan, coins arrondis."""

    def __init__(self, points, r=.012, lisse=False, pas=.004, marge=.15):
        pts = np.array(points, float)
        if lisse:
            n = len(pts)
            t = np.linspace(0, 1, 24, endpoint=False)[:, None]
            a, b, c, d = (pts[(np.arange(n) + k) % n][:, None] for k in (-1, 0, 1, 2))
            pts = (.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2
                         + (3 * b - a - 3 * c + d) * t ** 3)).reshape(-1, 2)
        P = shapely.Polygon(pts)
        if r:
            P = P.buffer(-r, 32).buffer(2 * r, 32).buffer(-r, 32)
        self.poly = P
        x0, y0, x1, y1 = P.bounds
        self.o, self.pas = np.array([x0 - marge, y0 - marge]), pas
        gx = np.arange(x0 - marge, x1 + marge, pas)
        gy = np.arange(y0 - marge, y1 + marge, pas)
        X, Y = np.meshgrid(gx, gy, indexing='ij')
        bord = np.array(P.segmentize(.0008).exterior.coords)
        d, _ = cKDTree(bord).query(np.stack([X.ravel(), Y.ravel()], -1))
        self.d = np.where(shapely.contains_xy(P, X.ravel(), Y.ravel()), -d, d).reshape(X.shape)

    def __call__(self, u, v):
        c = np.stack([(u - self.o[0]) / self.pas, (v - self.o[1]) / self.pas])
        return map_coordinates(self.d, c, order=1, mode='nearest')


def normalise(f, p, n):
    """Champ ramené à une distance mesurée le long de la tôle."""
    g = forme.gradient(f, p, .002)
    g = g - (g * n).sum(-1, keepdims=True) * n
    return f(p) / np.maximum(np.linalg.norm(g, axis=-1), .15)


def sauf(g):
    """Complément d'un champ déjà normalisé."""
    h = lambda p, n: -g(p, n)
    h.norme = True
    return h


def inter(*champs, r=0.):
    def f(p, n):
        v = [c(p, n) if getattr(c, 'norme', False) else normalise(c, p, n) for c in champs]
        m = v[0]
        for w in v[1:]:
            m = forme.smax(m, w, r) if r else np.maximum(m, w)
        return m
    return f


def couper(p, faces, g):
    """Garde la partie g <= 0. Renvoie sommets, faces (triangles et quads), et le masque des sommets du bord."""
    dedans = g <= 0
    nb = dedans[faces].sum(1)
    pleins = faces[nb == 4]
    q = faces[(nb > 0) & (nb < 4)]
    # la diagonale la plus courte coupe chaque quad traversé
    d1 = np.linalg.norm(p[q[:, 0]] - p[q[:, 2]], axis=1)
    d2 = np.linalg.norm(p[q[:, 1]] - p[q[:, 3]], axis=1)
    c = (d1 <= d2)[:, None]
    tri = np.concatenate([np.where(c, q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(c, q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
    k = dedans[tri].sum(1)
    out_t, out_q, coupe = [tri[k == 3]], [], {}
    aretes = []

    def point(a, b):
        aretes.append(np.sort(np.stack([a, b], -1), 1))
        return len(aretes) - 1

    morceaux = []
    for r in range(3):
        a, b, c3 = tri[:, r], tri[:, (r + 1) % 3], tri[:, (r + 2) % 3]
        m = (k == 1) & dedans[a]
        if m.any():
            morceaux.append(('t', a[m], point(a[m], b[m]), point(a[m], c3[m])))
        m = (k == 2) & ~dedans[a]
        if m.any():
            morceaux.append(('q', b[m], c3[m], point(c3[m], a[m]), point(b[m], a[m])))
    if aretes:
        tout = np.concatenate(aretes)
        U, inv = np.unique(tout, axis=0, return_inverse=True)
        inv = inv.ravel()
        t = g[U[:, 0]] / (g[U[:, 0]] - g[U[:, 1]])
        neufs = p[U[:, 0]] + t[:, None] * (p[U[:, 1]] - p[U[:, 0]])
        deb = np.cumsum([0] + [len(a) for a in aretes])
        ref = [inv[deb[i]:deb[i + 1]] + len(p) for i in range(len(aretes))]
        for m in morceaux:
            if m[0] == 't':
                out_t.append(np.stack([m[1], ref[m[2]], ref[m[3]]], -1))
            else:
                out_q.append(np.stack([m[1], m[2], ref[m[3]], ref[m[4]]], -1))
        p = np.concatenate([p, neufs])
    F = [pleins] + out_q
    F = np.concatenate([np.concatenate(F), np.pad(np.concatenate(out_t), ((0, 0), (0, 1)), constant_values=-1)])
    return p, F


def nettoyer(p, F, *autres):
    u = np.unique(F[F >= 0])
    r = -np.ones(len(p) + 1, np.int64)
    r[u] = np.arange(len(u))
    return (p[u], np.where(F >= 0, r[F], -1)) + tuple(a[u] for a in autres)


def bords(F):
    """Arêtes orientées qui n'ont qu'une face."""
    tri = F[:, 3] < 0
    E = np.concatenate([np.stack([F[~tri][:, i], F[~tri][:, (i + 1) % 4]], -1) for i in range(4)]
                       + [np.stack([F[tri][:, i], F[tri][:, (i + 1) % 3]], -1) for i in range(3)])
    cle = E.min(1) * (F.max() + 1) + E.max(1)
    _, i, n = np.unique(cle, return_index=True, return_counts=True)
    return E[i[n == 1]]


def subdiviser(p, f):
    """Coupe chaque quad en quatre."""
    E = np.sort(np.concatenate([f[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
    U, inv = np.unique(E, axis=0, return_inverse=True)
    m = inv.reshape(4, -1).T + len(p)
    c = np.arange(len(f)) + len(p) + len(U)
    q = np.concatenate([np.stack([f[:, i], m[:, i], c, m[:, i - 1]], -1) for i in range(4)])
    return np.concatenate([p, p[U].mean(1), p[f].mean(1)]), q


class Tole:
    """La tôle maillée une fois, dans laquelle on découpe toutes les pièces."""

    def __init__(self, pas, surf=forme, grille=None):
        self.pas, self.s = pas, surf
        self.p, self.f = grille or surf.maillage(pas)
        self.n = surf.normale(self.p)

    def piece(self, champ, jeu=.0022, r=.0022, fond=.012, enfonce=0., cote=None, crans=3, filtre=None,
              bord_seul=False, fin=1):
        """champ : fonction (p, n). jeu : demi-espace entre pièces. r : arrondi du bord. fond : retour de tôle.
        enfonce : retrait de la pièce vers l'intérieur. cote : 'G', 'D' ou None. bord_seul : seulement le retour de tôle.
        fin : maille localement plus serrée, pour les pièces étroites."""
        p, n = self.p, self.n
        m = np.ones(len(p), bool)
        if cote:
            m &= (p[:, 1] > -3 * self.pas) if cote == 'G' else (p[:, 1] < 3 * self.pas)
        if filtre is not None:
            m &= filtre(p)
        faces = self.f[m[self.f].all(1)]
        p, faces, n = nettoyer(p, faces, n)
        marge = jeu + r

        def G(q, nq):
            return champ(q, nq) + marge

        g = G(p, n)
        # on ne garde que le voisinage utile
        util = (g[faces] < 4 * self.pas).any(1)
        p, faces, n, g = nettoyer(p, faces[util], n, g)
        pas = self.pas
        for _ in range(int(np.log2(fin))):
            pas /= 2
            p, faces = subdiviser(p, faces)
            p = self.s.coller(p, 1)
            n = self.s.normale(p)
            g = G(p, n)
            p, faces, n, g = nettoyer(p, faces[(g[faces] < 3 * pas).any(1)], n, g)

        def vers_bord(q, tours=3):
            for _ in range(tours):
                nq = self.s.normale(q)
                v = G(q, nq)
                h = .0015
                gr = np.stack([(G(q + h * e, nq) - G(q - h * e, nq)) / (2 * h) for e in np.eye(3)], -1)
                gr -= (gr * nq).sum(-1, keepdims=True) * nq
                q = q - np.clip(v / np.maximum((gr * gr).sum(-1), .2), -pas, pas)[:, None] * gr
                q = self.s.coller(q, 1)
            return q
        # les sommets tout près du bord sont posés dessus : pas d'éclats de triangles
        pres = np.abs(g) < .30 * pas
        p = p.copy()
        p[pres] = vers_bord(p[pres], 2)
        g[pres] = 0
        n0 = len(p)
        p, F = couper(p, faces, g)
        if len(p) > n0:
            p[n0:] = vers_bord(p[n0:], 2)
        p, F = nettoyer(p, F)
        if cote:   # on retire ce qui déborde de l'autre côté
            c = p[np.where(F >= 0, F, F[:, :1])].mean(1)[:, 1]
            F = F[(c > 0) if cote == 'G' else (c < 0)]
            p, F = nettoyer(p, F)
        n = self.s.normale(p)
        if enfonce:
            p = p - enfonce * n
        # bord roulé puis retour vers l'intérieur
        E = bords(F)
        if len(E) and fond:
            b = np.unique(E)
            rang = -np.ones(len(p), np.int64)
            rang[b] = np.arange(len(b))
            nb, q = n[b], p[b] + (enfonce * n[b] if enfonce else 0)
            h = .0015
            t = np.stack([(G(q + h * e, nb) - G(q - h * e, nb)) for e in np.eye(3)], -1)
            t -= (t * nb).sum(-1, keepdims=True) * nb
            t /= np.maximum(np.linalg.norm(t, axis=-1, keepdims=True), 1e-9)
            anneaux, norms = [], []
            for i in range(1, crans + 1):
                a = np.pi / 2 * i / crans
                anneaux.append(p[b] + r * (np.sin(a) * t - (1 - np.cos(a)) * nb))
                norms.append(np.cos(a) * nb + np.sin(a) * t)
            anneaux.append(anneaux[-1] - fond * nb)
            norms.append(t)
            base = len(p)
            idx = [b] + [base + i * len(b) + np.arange(len(b)) for i in range(len(anneaux))]
            p, n = np.concatenate([p] + anneaux), np.concatenate([n] + norms)
            e0, e1 = rang[E[:, 0]], rang[E[:, 1]]
            F = np.concatenate([F[:0] if bord_seul else F] + [np.stack([idx[i][e1], idx[i][e0], idx[i + 1][e0], idx[i + 1][e1]], -1)
                                      for i in range(len(anneaux))])
            if bord_seul:
                p, F, n = nettoyer(p, F, n)
        return dict(p=p, f=F, n=n)
