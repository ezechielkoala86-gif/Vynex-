"""Anime la moto selon le scénario puis rend le film image par image.

    python film.py preparer fauve_v4.blend animation.blend
    python film.py rendre animation.blend dossier [debut fin] [--pas=N]
    python film.py monter dossier son.wav film.mp4
"""

import math
import os
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from scipy.interpolate import PchipInterpolator

import scenario as sc

N = int(round(sc.DUREE * sc.IPS))
COUPE = 14.5          # changement de plan (le flou de mouvement commence ici)
CACHES = {"carrosserie", "refroidissement", "echappement", "cadre", "electrique"}

# temps, azimut (0 = face, 90 = profil droit), élévation, distance, cible, focale
CAMERA = [
    [(0.0, 24, 2, 2.35, (0.45, 0.00, 0.78), 72), (1.6, 30, 4, 2.60, (0.38, 0.00, 0.74), 72),
     (3.0, 36, 8, 3.55, (0.08, 0.00, 0.60), 68), (4.6, 55, 11, 4.05, (0.00, 0.00, 0.55), 68),
     (6.4, 82, 7, 4.60, (-0.01, 0.00, 0.55), 70), (8.0, 70, 14, 1.95, (-0.02, 0.00, 0.47), 66),
     (9.3, 62, 16, 1.72, (-0.01, 0.00, 0.49), 66), (10.3, 50, 15, 1.95, (0.00, 0.00, 0.50), 66),
     (11.0, 46, 14, 3.90, (0.00, 0.00, 0.58), 68), (12.2, 50, 15, 7.45, (-0.02, 0.00, 0.76), 68),
     (13.4, 70, 12, 7.20, (-0.02, 0.00, 0.74), 68), (14.49, 86, 6, 4.75, (-0.01, 0.00, 0.55), 70)],
    [(14.5, 118, 3, 3.10, (-0.40, 0.00, 0.38), 58), (15.7, 100, 4, 3.90, (-0.20, 0.00, 0.46), 66),
     (16.9, 70, 7, 4.45, (0.00, 0.00, 0.55), 70), (18.5, 42, 9, 4.30, (0.02, 0.00, 0.54), 70)],
]


def camera_a(t):
    seq = CAMERA[0] if t < COUPE else CAMERA[1]
    ts = [k[0] for k in seq]
    t = min(max(t, ts[0]), ts[-1])
    val = lambda i: float(PchipInterpolator(ts, [k[i] for k in seq])(t))
    az, el, d, focale = math.radians(val(1)), math.radians(val(2)), val(3), val(5)
    cible = np.array([float(PchipInterpolator(ts, [k[4][j] for k in seq])(t)) for j in range(3)])
    pos = cible + d * np.array([math.cos(el) * math.cos(az), -math.cos(el) * math.sin(az), math.sin(el)])
    return pos, cible, focale


def etats():
    """Angle moteur visuel (ralenti) et angle de roue, image par image."""
    t = np.arange(N) / sc.IPS
    fin = np.linspace(0, sc.DUREE, int(sc.DUREE * 2400), endpoint=False)
    rpm = sc.regime(fin)
    theta_fin = np.cumsum(rpm * 6.0 / 2400) / 30.0                 # moteur au 1/30
    theta = np.interp(t, fin, theta_fin)
    vitesse = 820.0 * sc.lisse(14.35, 15.9, fin) * (1 - 0.45 * sc.lisse(17.9, 18.5, fin))
    for r in sc.RAPPORTS:                                          # à-coup des rapports
        vitesse *= 1 - 0.18 * np.exp(-((fin - r) / 0.05) ** 2)
    roue = np.interp(t, fin, np.radians(np.cumsum(vitesse / 2400)))
    return t, theta, roue


def facteur_eclate(t, o):
    """Position d'éclatement d'une pièce à l'instant t."""
    d = float(np.linalg.norm(o["eclate"]))
    retard = min(d, 1.2) / 1.2
    if o.get("systeme") in CACHES or o.name.startswith(("vis_", "boulon")):
        # la moto se déshabille puis se rhabille autour des plans moteur
        k = 1.7 * float(sc.lisse(6.45 + 0.25 * retard, 7.35 + 0.25 * retard, t))
        if t > 10.3:
            k = 1.7 * (1 - float(sc.lisse(10.35, 10.95, t)))
    else:
        k = 0.0
    k += float(sc.lisse(11.0, 11.75 + 0.45 * retard, t))
    k *= 1 - float(sc.lisse(13.35 + 0.35 * (1 - retard), 13.95 + 0.33 * (1 - retard), t))
    return k


# ------------------------------------------------------------------- Blender

def materiaux_fantomes():
    """Variante des matériaux des carters qui peut se changer en verre lumineux."""
    import bpy

    g = bpy.data.node_groups.new("rayons_x", "ShaderNodeTree")
    g.interface.new_socket("Shader", in_out="INPUT", socket_type="NodeSocketShader")
    g.interface.new_socket("Shader", in_out="OUTPUT", socket_type="NodeSocketShader")
    n = g.nodes
    entree, sortie = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    transp = n.new("ShaderNodeBsdfTransparent")
    lueur = n.new("ShaderNodeEmission")
    lueur.inputs["Color"].default_value = (0.05, 0.35, 1.0, 1)
    lueur.inputs["Strength"].default_value = 0.55
    poids = n.new("ShaderNodeLayerWeight")
    poids.inputs["Blend"].default_value = 0.16
    puiss = n.new("ShaderNodeMath")
    puiss.operation = "POWER"
    puiss.inputs[1].default_value = 2.4
    fantome = n.new("ShaderNodeMixShader")
    final = n.new("ShaderNodeMixShader")
    dose = n.new("ShaderNodeValue")
    dose.name = "dose"
    dose.outputs[0].default_value = 0.0
    l = g.links
    l.new(poids.outputs["Facing"], puiss.inputs[0])
    l.new(puiss.outputs[0], fantome.inputs["Fac"])
    l.new(transp.outputs[0], fantome.inputs[1])
    l.new(lueur.outputs[0], fantome.inputs[2])
    l.new(dose.outputs[0], final.inputs["Fac"])
    l.new(entree.outputs[0], final.inputs[1])
    l.new(fantome.outputs[0], final.inputs[2])
    l.new(final.outputs[0], sortie.inputs[0])

    copies = {}
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or not (o.get("carter") or o.name.startswith("marquage")):
            continue
        for slot in o.material_slots:
            src = slot.material
            if src.name not in copies:
                m = src.copy()
                m.name = src.name + "_rx"
                nt = m.node_tree
                sortie_m = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL")
                source = sortie_m.inputs["Surface"].links[0].from_socket
                gn = nt.nodes.new("ShaderNodeGroup")
                gn.node_tree = g
                nt.links.new(source, gn.inputs[0])
                nt.links.new(gn.outputs[0], sortie_m.inputs["Surface"])
                copies[src.name] = m
            slot.material = copies[src.name]
    return g


def preparer(source, destination):
    import bpy
    from mathutils import Vector

    import anime
    import studio

    bpy.ops.wm.open_mainfile(filepath=source)
    studio.decor()
    groupe_rx = materiaux_fantomes()
    anime.preparer()
    scene = bpy.context.scene
    scene.render.fps = sc.IPS
    scene.frame_start, scene.frame_end = 1, N
    t, theta, roue = etats()

    led = bpy.data.materials["led_blanche"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    dose = groupe_rx.nodes["dose"].outputs[0]
    cam = studio.camera((3, -3, 1), (0, 0, 0.5))

    histoire = {}
    objets = anime.objets()
    for i in range(N):
        ti = float(t[i])
        rx = float(sc.lisse(7.15, 8.0, ti) - sc.lisse(10.25, 10.85, ti))
        anime.poser(theta[i], roue[i], eclate=lambda o: facteur_eclate(ti, o),
                    combustion=1.0 if rx > 0.3 else 0.0)
        for o in objets:
            cache = o.hide_render
            if o.get("anim") != "eclair":
                cache = (o.get("systeme") in CACHES or o.name.startswith(("vis_", "boulon"))) \
                    and 7.7 < ti < 10.3
            histoire.setdefault(o.name, []).append(
                (tuple(o.location), tuple(o.rotation_euler), tuple(o.scale), bool(cache)))
        dose.default_value = rx
        dose.keyframe_insert("default_value", frame=i + 1)
        led.default_value = 14.0 * float(sc.lisse(0.12, 0.2, ti) - 0.7 * sc.lisse(0.64, 0.72, ti)
                                         + 0.7 * sc.lisse(1.55, 1.7, ti))
        led.keyframe_insert("default_value", frame=i + 1)

        pos, cible, focale = camera_a(ti)
        # légère vibration quand le moteur rugit
        secousse = 0.0025 * max(0.0, float(sc.regime(ti)) - 5000) / 8000
        g = np.random.default_rng(i)
        pos = pos + g.normal(0, secousse, 3)
        cam.location = Vector(pos)
        cam.rotation_euler = (Vector(cible) - Vector(pos)).to_track_quat("-Z", "Y").to_euler(
            "XYZ", cam.rotation_euler)
        cam.data.lens = focale
        cam.keyframe_insert("location", frame=i + 1)
        cam.keyframe_insert("rotation_euler", frame=i + 1)
        cam.data.keyframe_insert("lens", frame=i + 1)

    # images-clés seulement pour ce qui bouge
    bouge = 0
    for o in objets:
        h = histoire[o.name]
        if o.rotation_mode != "XYZ":
            voies = ((0, "location"), (2, "scale"))
        else:
            voies = ((0, "location"), (1, "rotation_euler"), (2, "scale"))
        o.hide_render = False
        for k, chemin in voies:
            valeurs = np.array([e[k] for e in h])
            if np.ptp(valeurs, axis=0).max() < 1e-7:
                setattr(o, chemin, h[0][k])
                continue
            bouge += 1
            for i, e in enumerate(h):
                setattr(o, chemin, e[k])
                o.keyframe_insert(chemin, frame=i + 1)
        caches = [e[3] for e in h]
        if any(caches):
            precedent = None
            for i, c in enumerate(caches):
                if c != precedent:
                    o.hide_render = c
                    o.hide_viewport = c
                    o.keyframe_insert("hide_render", frame=i + 1)
                    o.keyframe_insert("hide_viewport", frame=i + 1)
                    precedent = c
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=destination, compress=True)
    print(f"{N} images, {bouge} courbes animées -> {destination}")


def rendre(source, dossier, debut, fin, pas):
    import bpy

    import studio

    bpy.ops.wm.open_mainfile(filepath=source)
    scene = bpy.context.scene
    studio.reglages(960, 540, 14, 0.06)
    scene.cycles.max_bounces = 5
    scene.cycles.transmission_bounces = 4
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 95
    scene.render.motion_blur_shutter = 0.55
    os.makedirs(dossier, exist_ok=True)
    for f in range(debut, fin + 1, pas):
        chemin = os.path.join(dossier, f"{f:04d}.jpg")
        if os.path.exists(chemin):
            continue
        t0 = time.time()
        scene.render.use_motion_blur = (f - 1) / sc.IPS >= COUPE
        scene.frame_set(f)
        studio.rendre(chemin)
        print(f"IMAGE {f} {time.time() - t0:.1f}s", flush=True)


def _police(taille, gras=True):
    from PIL import ImageFont

    noms = ["InterDisplay-BlackItalic", "InterDisplay-SemiBold"] if gras else ["InterDisplay-Medium"]
    import glob

    for nom in noms:
        for chemin in glob.glob(f"/usr/share/fonts/**/{nom}.*", recursive=True):
            return ImageFont.truetype(chemin, taille)
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", taille)


# début, fin, titre, sous-titre
LEGENDES = [
    (7.9, 10.3, "V4 À 90°", "Ordre d'allumage 0° · 90° · 290° · 380°  —  ralenti 30×"),
    (11.6, 13.4, "PIÈCE PAR PIÈCE", "Plus de 450 pièces modélisées"),
]


def monter(dossier, son, sortie):
    from PIL import Image, ImageDraw, ImageEnhance

    tmp = os.path.join(dossier, "montage")
    os.makedirs(tmp, exist_ok=True)
    presentes = sorted(int(f[:4]) for f in os.listdir(dossier) if f.endswith(".jpg"))
    if not presentes:
        raise SystemExit("aucune image")
    for f in range(1, N + 1):
        t = (f - 1) / sc.IPS
        src = max((p for p in presentes if p <= f), default=presentes[0])
        im = Image.open(os.path.join(dossier, f"{src:04d}.jpg")).convert("RGB")
        ouverture = 0.0 + float(sc.lisse(0.05, 0.9, t))
        if t < 1.0:
            im = ImageEnhance.Brightness(im).enhance(ouverture)
        calque = Image.new("RGBA", im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(calque)
        w, h = im.size
        for a, b, titre, sous in LEGENDES:
            alpha = float(sc.lisse(a, a + 0.35, t) - sc.lisse(b - 0.35, b, t))
            if alpha > 0:
                d.rectangle((34, h - 88, 38, h - 32), fill=(230, 40, 30, int(255 * alpha)))
                d.text((50, h - 92), titre, font=_police(30), fill=(255, 255, 255, int(255 * alpha)))
                d.text((50, h - 52), sous, font=_police(15, False), fill=(190, 205, 230, int(255 * alpha)))
        alpha = float(sc.lisse(17.2, 17.8, t))
        if alpha > 0:
            for y in range(150):                       # voile sombre sous le titre
                d.line((0, h - 150 + y, w, h - 150 + y), fill=(3, 4, 7, int(225 * alpha * min(1.0, y / 85))))
            d.text((w / 2, h - 78), "FAUVE V4", font=_police(52), anchor="mm",
                   fill=(255, 255, 255, int(255 * alpha)))
            d.text((w / 2, h - 34), "1103 cm³  ·  MODÉLISÉE, ANIMÉE ET SONORISÉE PAR ORDINATEUR",
                   font=_police(14, False), anchor="mm", fill=(228, 232, 240, int(255 * alpha)))
        im = Image.alpha_composite(im.convert("RGBA"), calque).convert("RGB")
        im.save(os.path.join(tmp, f"{f:04d}.jpg"), quality=94)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(sc.IPS), "-i",
                    os.path.join(tmp, "%04d.jpg"), "-i", son, "-c:v", "libx264", "-preset", "slow",
                    "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", "-shortest", sortie], check=True)
    print(f"{sortie} : {len(presentes)} images rendues sur {N}")


if __name__ == "__main__":
    action = sys.argv[1]
    args = [a for a in sys.argv[2:] if not a.startswith("--")]
    pas = next((int(a.split("=")[1]) for a in sys.argv if a.startswith("--pas=")), 1)
    if action == "preparer":
        preparer(args[0], args[1])
    elif action == "rendre":
        debut = int(args[2]) if len(args) > 2 else 1
        fin = int(args[3]) if len(args) > 3 else N
        rendre(args[0], args[1], debut, fin, pas)
    elif action == "monter":
        monter(args[0], args[1], args[2])
