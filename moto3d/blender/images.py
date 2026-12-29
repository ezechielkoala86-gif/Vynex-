"""Images fixes haute qualité.

    python images.py fauve_v4.blend dossier [--apercu] [--vues=profil,avant]
"""

import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
from mathutils import Vector

import anime
import studio

VUES = {
    # nom : (position, cible, focale)
    "trois_quarts": ((2.55, -2.80, 1.22), (0.00, 0.0, 0.53), 70),
    "profil_droit": ((0.05, -4.65, 0.78), (-0.01, 0.0, 0.57), 78),
    "profil_gauche": ((-0.05, 4.65, 0.80), (-0.01, 0.0, 0.57), 78),
    "arriere": ((-2.55, 1.95, 1.30), (-0.10, 0.0, 0.55), 70),
    "moteur": ((0.62, -1.32, 0.80), (-0.01, 0.0, 0.47), 68),
    "cockpit": ((-0.62, -0.42, 1.55), (0.42, 0.0, 1.00), 48),
    "avant_bas": ((2.35, 1.05, 0.42), (0.25, 0.0, 0.66), 72),
    "eclatee": ((4.75, -5.55, 2.55), (-0.02, 0.0, 0.76), 68),
}


def rayons_x():
    """Carters en verre holographique : on voit l'équipage mobile."""
    m = bpy.data.materials.new("fantome")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    lueur = nt.nodes.new("ShaderNodeEmission")
    lueur.inputs["Color"].default_value = (0.05, 0.35, 1.0, 1)
    lueur.inputs["Strength"].default_value = 0.55
    poids = nt.nodes.new("ShaderNodeLayerWeight")
    poids.inputs["Blend"].default_value = 0.16
    puiss = nt.nodes.new("ShaderNodeMath")
    puiss.operation = "POWER"
    puiss.inputs[1].default_value = 2.4
    melange = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(poids.outputs["Facing"], puiss.inputs[0])
    nt.links.new(puiss.outputs[0], melange.inputs["Fac"])
    nt.links.new(transp.outputs[0], melange.inputs[1])
    nt.links.new(lueur.outputs[0], melange.inputs[2])
    nt.links.new(melange.outputs[0], out.inputs[0])
    caches = {"carrosserie", "refroidissement", "echappement", "cadre", "electrique"}
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or o.name == "sol":
            continue
        if o.get("carter"):
            o.data.materials.clear()
            o.data.materials.append(m)
        elif o.get("systeme") in caches or o.name.startswith(("vis_", "boulon", "marquage")):
            o.hide_render = True
    return m


def main():
    blend, dossier = sys.argv[1], sys.argv[2]
    apercu = "--apercu" in sys.argv
    vues = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--vues=")), list(VUES))
    bpy.ops.wm.open_mainfile(filepath=blend)
    studio.decor()
    if apercu:
        studio.reglages(960, 600, 24, 0.05)
    else:
        studio.reglages(1600, 1000, 80, 0.02)
    os.makedirs(dossier, exist_ok=True)
    anime.preparer()
    anime.poser(theta=14.0)
    # les rayons X modifient les matériaux : toujours en dernier
    for nom in sorted(vues, key=lambda v: v in ("rayons_x", "eclatee")):
        t0 = time.time()
        if nom == "rayons_x":
            anime.poser(theta=14.0)
            rayons_x()
            pos, cible, f = VUES["moteur"]
        elif nom == "eclatee":
            anime.poser(theta=14.0, eclate=1.0)
            pos, cible, f = VUES["eclatee"]
        else:
            pos, cible, f = VUES[nom]
        studio.camera(pos, cible, f)
        studio.rendre(os.path.join(dossier, f"{nom}.png"))
        print(f"VUE {nom} : {time.time() - t0:.1f} s", flush=True)


if __name__ == "__main__":
    main()
