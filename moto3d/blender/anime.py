"""Met la moto dans un état donné : angle moteur, roues, chaîne, vue éclatée."""

import math

import bpy
from mathutils import Vector

import cinematique as cin
import roues

R_AV, R_AR = 0.300, 0.318
_trajet = None


def objets():
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and "eclate" in o]


def preparer():
    for o in objets():
        if "repos" not in o:
            o["repos"] = list(o.location)


def poser(theta=0.0, angle_roue=0.0, eclate=0.0, combustion=1.0):
    """theta en degrés ; angle_roue = rotation de la roue arrière en radians ;
    eclate : 0..1 (ou fonction objet -> 0..1 pour un éclatement échelonné)."""
    global _trajet
    if _trajet is None:
        _trajet = roues.trajet_chaine()
    total, f = _trajet
    n = sum(1 for o in bpy.context.scene.objects if o.get("anim") == "maillon")
    pas = total / n
    s_chaine = angle_roue * roues.R_PIG_AR
    cyl = {c[0]: c for c in cin.CYLINDRES}
    for o in objets():
        k = eclate(o) if callable(eclate) else eclate
        repos = Vector(o["repos"])
        pos = repos
        genre = o.get("anim")
        if genre:
            if genre == "vilebrequin":
                o.rotation_euler.y = -math.radians(theta)
            elif genre in ("bielle", "piston"):
                _, beta, calage, y, _, _ = cyl[o["cylindre"]]
                (mx, mz), (px, pz), incl = cin.piston(theta, beta, calage)
                if genre == "bielle":
                    pos = Vector((mx, y, mz))
                    o.rotation_euler.y = incl
                else:
                    pos = Vector((px, y, pz))
            elif genre == "eclair":
                e = cin.eclair(theta, cyl[o["cylindre"]][5]) * combustion
                s = 1.15 * e ** 0.5 if e > 0.02 else 0.0
                o.scale = (s, s, s)
                o.hide_render = s == 0.0
            elif genre == "came":
                o.rotation_euler.y = math.radians(theta / 2)
            elif genre in ("soupape", "ressort"):
                levee = cin.levee(theta, bool(o["admission"]), cyl[o["cylindre"]][5])
                if genre == "soupape":
                    pos = repos - Vector(o["tige"]) * levee
                else:
                    o.scale.z = 1.0 - levee / o["longueur"]
            elif genre == "embrayage":
                o.rotation_euler.y = math.radians(theta * 0.55)
            elif genre == "roue_arriere":
                o.rotation_euler.y = angle_roue
            elif genre == "roue_avant":
                o.rotation_euler.y = angle_roue * R_AR / R_AV
            elif genre == "pignon":
                o.rotation_euler.y = s_chaine / roues.R_PIG_AV
            elif genre == "maillon":
                i = o["indice"]
                a, b = f(i * pas + s_chaine), f((i + 1) * pas + s_chaine)
                pos = Vector(((a[0] + b[0]) / 2, roues.Y_CHAINE, (a[1] + b[1]) / 2))
                o.rotation_euler.y = -math.atan2(b[1] - a[1], b[0] - a[0])
        o.location = pos + Vector(o["eclate"]) * k
