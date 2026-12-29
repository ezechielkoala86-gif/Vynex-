"""Construit la FAUVE V4 et enregistre le .blend, le .glb et la fiche technique.

    python construire.py [dossier_de_sortie]
"""

import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
from mathutils import Vector

import chassis
import cinematique as cin
import habillage
import materiaux
import moteur
import outils
import roues

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def construire():
    outils.vider()
    materiaux.creer()
    moteur.construire()
    chaine = roues.construire()
    chassis.construire()
    habillage.construire()
    bpy.context.view_layer.update()
    return chaine


def fiche(chaine):
    return {
        "nom": "FAUVE V4",
        "centre": list(cin.CENTRE),
        "manivelle": cin.RAYON_MANIVELLE,
        "bielle": cin.LONGUEUR_BIELLE,
        "levee": cin.LEVEE_MAX,
        "duree": cin.DUREE_SOUPAPE,
        "cylindres": [dict(zip(("nom", "banc", "calage", "y", "ym", "allumage"), c))
                      for c in cin.CYLINDRES],
        "chaine": chaine,
        "rayon_pignon_sortie": roues.R_PIG_AV,
        "rayon_couronne": roues.R_PIG_AR,
    }


def exporter_glb(chemin, donnees):
    bpy.context.scene["fiche"] = json.dumps(donnees)
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format="GLB", export_extras=True, export_apply=True,
        export_yup=True, export_cameras=False, export_lights=False, export_animations=False,
        export_image_format="AUTO", export_texcoords=True, export_normals=True,
        export_draco_mesh_compression_enable=False)


def statistiques():
    dg = bpy.context.evaluated_depsgraph_get()
    tris, n = 0, 0
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        n += 1
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        ev.to_mesh_clear()
    return n, tris


if __name__ == "__main__":
    t0 = time.time()
    sortie = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, "sortie")
    os.makedirs(sortie, exist_ok=True)
    chaine = construire()
    n, tris = statistiques()
    print(f"{n} pièces, {tris} triangles, construit en {time.time() - t0:.1f} s")
    bpy.context.scene["fiche"] = json.dumps(fiche(chaine))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(sortie, "fauve_v4.blend"), compress=True)
    exporter_glb(os.path.join(sortie, "fauve_v4.glb"), fiche(chaine))
    print(f"terminé en {time.time() - t0:.1f} s")
