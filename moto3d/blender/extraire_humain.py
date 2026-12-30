"""Extrait du projet MakeHuman / MPFB (données libres CC0) le nécessaire pour le pilote.

    git clone --depth 1 https://github.com/makehumancommunity/mpfb2
    python extraire_humain.py mpfb2

Écrit donnees/humain_cc0.npz. À ne relancer que pour ajouter des morphologies.
"""

import gzip
import io
import json
import os
import sys

import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))

GROUPES = {"body": "peau", "helper-l-eye": "oeil_g", "helper-r-eye": "oeil_d"}

MACRO = []
for sexe in ("male", "female"):
    MACRO += [f"macrodetails/{r}-{sexe}-young" for r in ("african", "asian", "caucasian")]
    MACRO += [f"macrodetails/universal-{sexe}-young-{m}muscle-averageweight" for m in ("average", "max")]
DETAILS = [
    "nose/nose-hump-incr", "nose/nose-scale-horiz-incr", "nose/nose-point-up", "nose/nose-scale-depth-incr",
    "chin/chin-width-incr", "chin/chin-prominent-incr", "chin/chin-height-incr",
    "head/head-square", "head/head-oval",
]


def lire_cible(base, nom):
    with gzip.open(os.path.join(base, "targets", nom + ".target.gz"), "rt") as f:
        lignes = [l.split() for l in f if l.strip() and not l.startswith("#")]
    a = np.array(lignes, dtype=np.float64).reshape(-1, 4)       # une cible peut être vide
    return a[:, 0].astype(np.int32), a[:, 1:4].astype(np.float32)


def lire_obj(chemin):
    sommets, uv, faces, uvf, groupes = [], [], [], [], []
    g = None
    for l in open(chemin):
        t = l.split()
        if not t:
            continue
        if t[0] == "v":
            sommets.append(t[1:4])
        elif t[0] == "vt":
            uv.append(t[1:3])
        elif t[0] == "g":
            g = t[1]
        elif t[0] == "f" and g in GROUPES:
            coins = [c.split("/") for c in t[1:]]
            faces.append([int(c[0]) - 1 for c in coins])
            uvf.append([int(c[1]) - 1 for c in coins])
            groupes.append(GROUPES[g])
    return np.array(sommets, np.float32), np.array(uv, np.float32), faces, uvf, groupes


def masque(base, nom, taille=1024):
    im = Image.open(os.path.join(base, "textures", nom)).convert("L").resize((taille, taille))
    return np.asarray(im, np.uint8)


def main(depot):
    base = os.path.join(depot, "src", "mpfb", "data")
    sommets, uv, faces, uvf, groupes = lire_obj(os.path.join(base, "3dobjs", "base.obj"))
    assert all(len(f) == 4 for f in faces)

    rig = json.load(open(os.path.join(base, "rigs", "standard", "rig.game_engine.json")))
    rig = rig.get("bones", rig)
    poids = json.load(open(os.path.join(base, "rigs", "standard", "weights.game_engine.json")))["weights"]
    meta = json.load(open(os.path.join(base, "mesh_metadata", "basemesh_vertex_groups.json")))

    def cube(point):
        ids = []
        for a, b in meta[point["cube_name"]]:
            ids += range(a, b + 1)
        return ids

    os_, tableaux = [], {}
    for nom, b in rig.items():
        if nom == "Root":
            continue
        os_.append([nom, b["parent"] if b["parent"] != "Root" else ""])
        tableaux[f"tete_{nom}"] = np.array(cube(b["head"]), np.int32)
        tableaux[f"queue_{nom}"] = np.array(cube(b["tail"]), np.int32)
        p = np.array(poids.get(nom, []), np.float64).reshape(-1, 2)
        tableaux[f"poids_i_{nom}"] = p[:, 0].astype(np.int32)
        tableaux[f"poids_v_{nom}"] = p[:, 1].astype(np.float32)

    for nom in MACRO + DETAILS:
        i, d = lire_cible(base, nom)
        cle = nom.split("/")[-1]
        tableaux[f"cible_i_{cle}"], tableaux[f"cible_d_{cle}"] = i, d

    sortie = os.path.join(ICI, "donnees", "humain_cc0.npz")
    tampon = io.BytesIO()
    np.savez_compressed(
        tampon, sommets=sommets, uv=uv, faces=np.array(faces, np.int32), uv_faces=np.array(uvf, np.int32),
        groupes=np.array(groupes), os=np.array(os_), masque_levres=masque(base, "mpfb_lips.jpg"),
        masque_paupieres=masque(base, "mpfb_eyelids.jpg"), **tableaux)
    open(sortie, "wb").write(tampon.getvalue())
    print(f"{sortie} : {len(faces)} faces, {len(os_)} os, {tampon.tell() / 1e6:.1f} Mo")


if __name__ == "__main__":
    main(sys.argv[1])
