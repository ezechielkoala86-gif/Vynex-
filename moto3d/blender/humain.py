"""Un être humain en 3D : morphologie, squelette, poses et déformation de la peau (numpy pur).

Repère de la moto : +X vers l'avant, +Y vers la gauche, +Z vers le haut, en mètres.
"""

import math
import os

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))


def norme(v):
    return v / (np.linalg.norm(v) + 1e-12)


def rot(axe, angle):
    """Matrice de rotation autour d'un axe (radians)."""
    x, y, z = norme(np.asarray(axe, float))
    c, s = math.cos(angle), math.sin(angle)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def repere(d, pole):
    """Repère orthonormé : première colonne le long de l'os, deuxième vers le « pôle » (coude, genou)."""
    x = norme(d)
    y = norme(pole - np.dot(pole, x) * x)
    return np.column_stack([x, y, np.cross(x, y)])


def deux_os(racine, cible, l1, l2, pole):
    """Cinématique inverse à deux os. Renvoie (articulation du milieu, extrémité atteinte)."""
    d = cible - racine
    dist = float(np.clip(np.linalg.norm(d), abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995))
    x = norme(d)
    y = norme(pole - np.dot(pole, x) * x)
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(l1 * l1 - a * a, 0.0))
    return racine + x * a + y * h, racine + x * dist


class Humain:
    def __init__(self, sexe="homme", taille=1.77, muscle=0.35, origine=(1.0, 1.0, 1.0), details=None):
        """origine : parts (africaine, asiatique, européenne) de la morphologie, dans n'importe quelle unité."""
        z = np.load(os.path.join(ICI, "donnees", "humain_cc0.npz"))
        g = "male" if sexe == "homme" else "female"
        # MakeHuman : Y en haut, visage vers +Z, côté gauche vers +X, en décimètres
        v = z["sommets"].astype(np.float64).copy()

        def ajouter(nom, poids):
            if poids:
                v[z[f"cible_i_{nom}"]] += poids * z[f"cible_d_{nom}"]

        parts = np.array(origine, float) / sum(origine)
        for race, p in zip(("african", "asian", "caucasian"), parts):
            ajouter(f"{race}-{g}-young", p)
        ajouter(f"universal-{g}-young-averagemuscle-averageweight", 1 - muscle)
        ajouter(f"universal-{g}-young-maxmuscle-averageweight", muscle)
        for nom, p in (details or {}).items():
            ajouter(nom, p)

        v = np.column_stack([v[:, 2], v[:, 0], v[:, 1]]) * 0.1
        self.faces = z["faces"]
        self.uv = z["uv"].astype(np.float64)
        self.uv_faces = z["uv_faces"]
        self.groupes = z["groupes"]
        self.masque_levres = z["masque_levres"] / 255.0
        self.masque_paupieres = z["masque_paupieres"] / 255.0

        corps = np.unique(self.faces[self.groupes == "peau"])
        sol = v[corps, 2].min()
        echelle = taille / (v[corps, 2].max() - sol)
        v = (v - [0, 0, sol]) * echelle
        self.sommets = v

        self.os = [str(n) for n, _ in z["os"]]
        self.parent = {str(n): str(p) for n, p in z["os"]}
        self.tete = {n: v[z[f"tete_{n}"]].mean(0) for n in self.os}
        self.queue = {n: v[z[f"queue_{n}"]].mean(0) for n in self.os}
        ordre, restants = [], list(self.os)
        while restants:
            for n in list(restants):
                if not self.parent[n] or self.parent[n] in ordre:
                    ordre.append(n)
                    restants.remove(n)
        self.ordre = ordre

        w = np.zeros((len(v), len(self.os)), np.float32)
        for j, n in enumerate(self.os):
            w[z[f"poids_i_{n}"], j] = z[f"poids_v_{n}"]
        total = w.sum(1, keepdims=True)
        self.poids = w / np.where(total > 0, total, 1)

    def colonne(self, nom):
        return self.os.index(nom)

    def poids_de(self, *noms):
        return sum(self.poids[:, self.colonne(n)] for n in noms)


class Pose:
    """Rotation globale et position de chaque os, calculées des parents vers les enfants."""

    def __init__(self, h, bassin, rotations=None):
        self.h = h
        self.bassin = np.asarray(bassin, float)
        self.R = {}
        self.P = {}
        self.impose = dict(rotations or {})

    def os(self, nom, R=None):
        """Calcule un os. R : rotation globale imposée (sinon l'os suit son parent)."""
        h = self.h
        p = h.parent[nom]
        if not p:
            self.P[nom] = self.bassin
            self.R[nom] = R if R is not None else self.impose.get(nom, np.eye(3))
        else:
            self.P[nom] = self.P[p] + self.R[p] @ (h.tete[nom] - h.tete[p])
            self.R[nom] = R if R is not None else self.impose.get(nom, self.R[p])
        return self.R[nom]

    def bout(self, nom):
        return self.P[nom] + self.R[nom] @ (self.h.queue[nom] - self.h.tete[nom])

    def deformer(self, points, poids):
        """Déformation de la peau (mélange linéaire des os), identique à celle de Blender."""
        sortie = np.zeros((len(points), 3))
        for j, n in enumerate(self.h.os):
            w = poids[:, j]
            qui = w > 0
            if qui.any():
                sortie[qui] += w[qui, None] * ((points[qui] - self.h.tete[n]) @ self.R[n].T + self.P[n])
        return sortie

    def normales(self, normales, poids):
        sortie = np.zeros((len(normales), 3))
        for j, n in enumerate(self.h.os):
            w = poids[:, j]
            qui = w > 0
            if qui.any():
                sortie[qui] += w[qui, None] * (normales[qui] @ self.R[n].T)
        return sortie / (np.linalg.norm(sortie, axis=1, keepdims=True) + 1e-12)
