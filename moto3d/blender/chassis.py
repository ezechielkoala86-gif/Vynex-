"""Partie cycle : fourche inversée, cadre treillis, monobras, amortisseur, commandes."""

import math

from mathutils import Matrix, Vector

from outils import (TAU, V, anneau, arrondi, boite, boulon, cercle, couronne_boulons, cylindre,
                    fusion, helice, loft, objet, prisme, raccords, revolution, rot_y, sphere,
                    tore, transforme, tube)
from roues import ARRIERE, AVANT, SORTIE

CHASSE = math.radians(24.5)
AXE = V(-math.sin(CHASSE), 0, math.cos(CHASSE))       # axe de direction (vers le haut)
TRAVERS = V(math.cos(CHASSE), 0, math.sin(CHASSE))    # perpendiculaire, vers l'avant
PIVOT = V(-0.21, 0.0, 0.40)


def x_fourche(z):
    return AVANT.x - math.tan(CHASSE) * (z - AVANT.z)


def x_direction(z):
    return 0.84 - math.tan(CHASSE) * z


def pf(z, y):
    return V(x_fourche(z), y, z)


def fourche():
    for s in (-1, 1):
        y = s * 0.102
        c = "gauche" if s > 0 else "droit"
        ecl = (0.30, s * 0.20, 0.04)
        objet(f"plongeur_{c}", (cylindre(pf(0.335, y), pf(0.66, y), 0.0215, 40), "chrome"),
              "suspension", "Tube plongeur chromé", eclate=ecl)
        prof = [(0.0240, 0.0), (0.0290, 0.012), (0.0292, 0.030), (0.0272, 0.040), (0.0272, 0.245),
                (0.0302, 0.255), (0.0302, 0.480), (0.0270, 0.492), (0.0, 0.492)]
        base = pf(0.545, y)
        objet(f"fourreau_{c}", (revolution(prof, base, AXE, 44), "or_anodise"), "suspension",
              "Fourreau de fourche inversée Ø48", eclate=ecl)
        haut = base + AXE * 0.492
        objet(f"bouchon_{c}", [(cylindre(haut, haut + AXE * 0.016, 0.0215, 6, chanfrein=0.003),
                                "titane"),
                               (cylindre(haut + AXE * 0.016, haut + AXE * 0.028, 0.0095, 24,
                                         chanfrein=0.002), "raccord_rouge")],
              "suspension", "Réglage de précharge et détente", eclate=(0.34, s * 0.20, 0.20))
        objet(f"cache_poussiere_{c}", (cylindre(pf(0.533, y), pf(0.548, y), 0.0262, 40,
                                                chanfrein=0.003), "caoutchouc"),
              "suspension", "Joint cache-poussière", eclate=ecl)
        # pied de fourche et pattes d'étrier radial
        pied = [tube([pf(0.265, y), pf(0.30, y), pf(0.375, y)], 0.031, 24, lisse=4),
                cylindre(AVANT + V(0, y - 0.024, 0), AVANT + V(0, y + 0.024, 0), 0.033, 32,
                         chanfrein=0.006),
                tube([pf(0.345, s * 0.103), V(0.655, s * 0.104, 0.355), V(0.628, s * 0.100, 0.372)],
                     0.013, 12),
                tube([pf(0.310, s * 0.103), V(0.662, s * 0.104, 0.318), V(0.622, s * 0.100, 0.358)],
                     0.011, 12)]
        objet(f"pied_fourche_{c}", (fusion(*pied), "acier_noir"), "suspension", "Pied de fourche",
              eclate=(0.36, s * 0.22, -0.02))
    # tés de fourche
    for nom, z, ep, label in (("superieur", 0.978, 0.028, "Té supérieur taillé masse"),
                              ("inferieur", 0.800, 0.038, "Té inférieur")):
        centre = pf(z, 0)
        ds = (V(x_direction(z), 0, z) - centre).dot(TRAVERS)
        def oreille(cote, a0):
            return [(0.040 * math.cos(math.radians(a0 + 195 * i / 8)),
                     cote * 0.102 + 0.040 * math.sin(math.radians(a0 + 195 * i / 8))) for i in range(9)]

        contour = (oreille(1, -60) + [(ds - 0.036, 0.062), (ds - 0.040, 0.0), (ds - 0.036, -0.062)]
                   + oreille(-1, -135) + [(0.028, -0.040), (0.028, 0.040)])
        geo = prisme(contour, ep, centre, TRAVERS, V(0, 1, 0))
        objet(f"te_{nom}", (geo, "alu_brosse" if nom == "superieur" else "acier_noir"), "direction",
              label, biseau=0.005, eclate=(0.16, 0, 0.34 if nom == "superieur" else 0.16))
        for s in (-1, 1):
            boulon(centre + TRAVERS * (-0.030) + V(0, s * 0.072, 0) + AXE * (ep / 2), AXE, "direction",
                   0.005, "titane", eclate=(0.16, 0, 0.34 if nom == "superieur" else 0.16))
    s0, s1 = V(x_direction(0.77), 0, 0.77), V(x_direction(1.000), 0, 1.000)
    objet("colonne_direction", [(cylindre(s0, s1, 0.0165, 24), "chrome"),
                                (cylindre(s1, s1 + AXE * 0.012, 0.024, 6, chanfrein=0.003),
                                 "titane_or")],
          "direction", "Colonne de direction", eclate=(0.06, 0, 0.26))
    # amortisseur de direction, couché devant le té
    p0, p1 = V(0.455, -0.085, 1.008), V(0.455, 0.060, 1.008)
    objet("amortisseur_direction", [
        (cylindre(p0, p1, 0.014, 24, chanfrein=0.003), "or_anodise"),
        (cylindre(p1, p1 + V(0, 0.050, 0), 0.0065, 16), "chrome"),
        (cylindre(p0 - V(0, 0.010, 0), p0, 0.016, 24, chanfrein=0.003), "acier_noir")],
        "direction", "Amortisseur de direction", eclate=(0.22, 0, 0.46))


def cadre():
    geos = []
    bas_tete = V(x_direction(0.815), 0, 0.815)
    haut_tete = V(x_direction(0.945), 0, 0.945)
    tete = [(0.031, -0.008), (0.038, 0.0), (0.031, 0.012), (0.031, 0.143), (0.038, 0.154),
            (0.031, 0.163)]
    objet("colonne_cadre", (revolution(tete, bas_tete, AXE, 36), "cadre"), "cadre",
          "Colonne de cadre", eclate=(0, 0, 0.14))
    for s in (-1, 1):
        h1 = haut_tete + V(-0.012, s * 0.030, -0.004)
        h2 = bas_tete + V(-0.006, s * 0.030, 0.008)
        a1 = V(0.225, s * 0.150, 0.842)
        a2 = V(0.000, s * 0.163, 0.752)
        a3 = V(-0.195, s * 0.140, 0.642)
        b1 = V(0.245, s * 0.150, 0.705)
        b2 = V(0.035, s * 0.165, 0.628)
        b3 = V(-0.215, s * 0.140, 0.480)
        geos.append(raccords([h1, a1, a2, a3], 0.0175, 18))
        geos.append(raccords([h2, b1, b2, b3], 0.0155, 18))
        for p, q in ((h1, b1), (b1, a1), (a1, b2), (b2, a2), (a2, b3), (b3, a3), (h1, h2)):
            geos.append(raccords([p, q], 0.0118, 14))
        # platine arrière (support du bras oscillant)
        contour = [(-0.180, 0.350), (-0.232, 0.348), (-0.250, 0.405), (-0.232, 0.500),
                   (-0.222, 0.668), (-0.172, 0.668), (-0.168, 0.500), (-0.162, 0.405)]
        objet(f"platine_cadre_{'g' if s > 0 else 'd'}",
              (prisme(contour, 0.020, (0, s * 0.138, 0), trous=[
                  cercle(-0.205, 0.555, 0.019, 20)]), "alu_brosse"),
              "cadre", "Platine arrière taillée masse", biseau=0.005, eclate=(-0.06, s * 0.30, 0.08))
        for x, z in ((-0.21, 0.40), (-0.197, 0.642), (-0.205, 0.485)):
            boulon((x, s * 0.150, z), (0, s, 0), "cadre", 0.009 if z < 0.41 else 0.007, "titane",
                   eclate=(-0.06, s * 0.30, 0.08))
    geos.append(raccords([V(-0.195, -0.138, 0.650), V(-0.195, 0.138, 0.650)], 0.016, 18))
    geos.append(raccords([V(0.225, -0.150, 0.842), V(0.225, 0.150, 0.842)], 0.010, 14))
    objet("cadre_treillis", (fusion(*geos), "cadre"), "cadre", "Cadre treillis en acier",
          eclate=(0, 0, 0.30))

    # boucle arrière
    geos = []
    for s in (-1, 1):
        a = V(-0.195, s * 0.138, 0.650)
        b = V(-0.205, s * 0.110, 0.775)
        c = V(-0.440, s * 0.085, 0.815)
        d = V(-0.660, s * 0.060, 0.885)
        geos.append(raccords([a, c, d], 0.0120, 12))
        geos.append(raccords([V(-0.175, s * 0.138, 0.668), b, c], 0.0105, 12))
    for x, z, w in ((-0.440, 0.815, 0.085), (-0.660, 0.885, 0.060), (-0.205, 0.775, 0.110)):
        geos.append(raccords([V(x, -w, z), V(x, w, z)], 0.009, 10))
    objet("boucle_arriere", (fusion(*geos), "cadre"), "cadre", "Boucle arrière",
          eclate=(-0.30, 0, 0.26))


def section_rect(centre, u, v, w, h, r):
    return [centre + u * a + v * b for a, b in arrondi(0, 0, w, h, min(r, w / 2.1, h / 2.1), 4)]


def monobras():
    y, z = V(0, 1, 0), V(0, 0, 1)
    jalons = [((-0.200, 0.100, 0.400), 0.040, 0.066), ((-0.265, 0.112, 0.398), 0.048, 0.085),
              ((-0.340, 0.154, 0.390), 0.046, 0.108), ((-0.460, 0.160, 0.368), 0.046, 0.104),
              ((-0.600, 0.163, 0.340), 0.044, 0.084), ((-0.700, 0.164, 0.320), 0.042, 0.092),
              ((-0.755, 0.164, 0.318), 0.040, 0.082)]
    bras = loft([section_rect(Vector(c), y, z, w, h, 0.016) for c, w, h in jalons])
    moyeu_bras = cylindre(ARRIERE + V(0, 0.130, 0), ARRIERE + V(0, 0.186, 0), 0.062, 48,
                          chanfrein=0.010)
    objet("monobras", [(fusion(bras, moyeu_bras), "alu_brosse")], "suspension",
          "Monobras oscillant en aluminium", biseau=0.004, eclate=(-0.10, 0.62, -0.06))
    traverse = [cylindre(PIVOT + V(0, -0.128, 0), PIVOT + V(0, 0.128, 0), 0.020, 32),
                loft([section_rect(V(-0.262, t, 0.388), V(1, 0, 0), z, 0.050, 0.062, 0.016)
                      for t in (-0.110, -0.04, 0.04, 0.118)]),
                tube([(-0.262, -0.095, 0.388), (-0.210, -0.108, 0.400)], 0.022, 14, lisse=0)]
    objet("traverse_bras", (fusion(*traverse), "alu_brosse"), "suspension", "Axe et traverse de bras",
          eclate=(-0.10, 0.44, -0.10), biseau=0.003)
    objet("tendeur_chaine", [(anneau(ARRIERE + V(0, 0.190, 0), (0, 1, 0), 0.050, 0.032, 0.008, 48),
                              "titane_or")], "suspension", "Excentrique de tension",
          eclate=(-0.10, 0.76, -0.06))
    couronne_boulons(ARRIERE + V(0, 0.194, 0), (0, 1, 0), 0.041, 6, "suspension", 0.0042, "titane",
                     eclate=(-0.10, 0.76, -0.06))

    # amortisseur arrière
    bas, haut = V(-0.305, 0.0, 0.372), V(-0.185, 0.0, 0.650)
    a = (haut - bas).normalized()
    long = (haut - bas).length
    ecl = (-0.42, -0.34, 0.20)
    objet("amortisseur_corps", [
        (cylindre(bas + a * 0.030, bas + a * 0.150, 0.0125, 24), "chrome"),
        (cylindre(bas + a * 0.135, haut - a * 0.028, 0.0285, 36, chanfrein=0.005), "or_anodise"),
        (cylindre(bas + a * 0.028, bas + a * 0.048, 0.044, 36, chanfrein=0.004), "titane"),
        (cylindre(haut - a * 0.062, haut - a * 0.045, 0.043, 12, chanfrein=0.003), "titane"),
        (cylindre(bas + V(0, -0.022, 0), bas + V(0, 0.022, 0), 0.017, 20, chanfrein=0.003),
         "acier_noir"),
        (cylindre(haut + V(0, -0.024, 0), haut + V(0, 0.024, 0), 0.017, 20, chanfrein=0.003),
         "acier_noir")],
        "suspension", "Amortisseur arrière", eclate=ecl)
    objet("ressort_arriere", (helice(bas + a * 0.052, haut - a * 0.064, 0.040, 7.5, 0.0066, 10, 24),
                              "ressort"), "suspension", "Ressort hélicoïdal", eclate=ecl)
    r0 = haut + V(-0.075, 0.045, -0.015)
    objet("bonbonne", [(cylindre(r0, r0 + a * 0.085, 0.022, 28, chanfrein=0.006), "or_anodise"),
                       (tube([r0 + a * 0.085, haut + V(-0.035, 0.030, 0.015), haut + V(0, 0.012, -0.01)],
                             0.0055, 10), "durite")],
          "suspension", "Bonbonne de compression", eclate=ecl)
    geo = [prisme([(-0.335, 0.350), (-0.292, 0.352), (-0.300, 0.392), (-0.318, 0.394)], 0.052,
                  (0, 0, 0), trous=[cercle(-0.315, 0.366, 0.008, 12)]),
           tube([(-0.318, 0.030, 0.362), (-0.212, 0.060, 0.335)], 0.010, 12, lisse=0),
           tube([(-0.318, -0.030, 0.362), (-0.212, -0.060, 0.335)], 0.010, 12, lisse=0)]
    objet("biellettes", (fusion(*geo), "alu_poli"), "suspension", "Biellettes de suspension",
          eclate=(-0.22, -0.20, -0.14), biseau=0.002)


def reposepieds():
    for s in (-1, 1):
        c = "gauche" if s > 0 else "droit"
        ecl = (-0.10, s * 0.52, -0.04)
        contour = [(-0.205, 0.560), (-0.172, 0.545), (-0.218, 0.470), (-0.262, 0.438),
                   (-0.305, 0.452), (-0.296, 0.492), (-0.250, 0.510)]
        objet(f"platine_repose_{c}", (prisme(contour, 0.012, (0, s * 0.160, 0), trous=[
            cercle(-0.232, 0.497, 0.012, 14)]), "acier_noir"), "commandes", "Platine de repose-pied",
              biseau=0.003, eclate=ecl)
        p0 = V(-0.272, s * 0.163, 0.466)
        stries = [anneau(p0 + V(0, s * (0.030 + 0.009 * k), 0), (0, 1, 0), 0.0145, 0.010, 0.0045, 20)
                  for k in range(8)]
        objet(f"repose_pied_{c}", [(cylindre(p0, p0 + V(0, s * 0.105, 0), 0.0112, 20,
                                             chanfrein=0.003), "alu_brosse"),
                                   (fusion(*stries), "alu_poli")],
              "commandes", "Repose-pied cranté", eclate=ecl)
        boulon((-0.200, s * 0.167, 0.540), (0, s, 0), "commandes", 0.007, "titane_or", eclate=ecl)
    # sélecteur (gauche) et frein arrière (droite)
    objet("selecteur", [(tube([(-0.268, 0.172, 0.458), (-0.190, 0.182, 0.428), (-0.118, 0.182, 0.415)],
                              0.0075, 12), "alu_poli"),
                        (cylindre((-0.118, 0.170, 0.415), (-0.118, 0.225, 0.415), 0.009, 16,
                                  chanfrein=0.002), "caoutchouc")],
          "commandes", "Sélecteur de vitesses", eclate=(0.04, 0.60, -0.10))
    objet("pedale_frein", [(tube([(-0.262, -0.170, 0.448), (-0.190, -0.200, 0.405),
                                  (-0.105, -0.205, 0.402)], 0.0080, 12), "alu_poli"),
                           (boite((-0.098, -0.208, 0.402), (0.030, 0.034, 0.012)), "acier_noir")],
          "commandes", "Pédale de frein arrière", eclate=(0.04, -0.60, -0.10), biseau=0.002)
    objet("bequille", [(tube([(-0.150, 0.150, 0.300), (-0.330, 0.190, 0.245), (-0.440, 0.200, 0.228)],
                             0.0135, 14), "cadre"),
                       (boite((-0.455, 0.203, 0.222), (0.065, 0.045, 0.010)), "cadre"),
                       (helice((-0.160, 0.163, 0.318), (-0.270, 0.180, 0.270), 0.006, 16, 0.0016, 6, 10),
                        "acier")],
          "cadre", "Béquille latérale (repliée)", eclate=(-0.04, 0.40, -0.26), biseau=0.002)


def guidon():
    z_te = 0.996
    for s in (-1, 1):
        c = "gauche" if s > 0 else "droit"
        ecl = (0.08, s * 0.30, 0.52)
        pied = pf(z_te, s * 0.048) + TRAVERS * (-0.020)
        objet(f"pontet_{c}", [(cylindre(pied, pied + AXE * 0.052, 0.019, 24, chanfrein=0.004),
                               "acier_noir"),
                              (boite(pied + AXE * 0.056, (0.040, 0.030, 0.026),
                                     rot_y(-CHASSE)), "acier_noir")],
              "direction", "Pontet de guidon", biseau=0.003, eclate=(0.10, s * 0.06, 0.48))
        milieu = pied + AXE * 0.058
        coude = V(0.392, s * 0.155, 1.072)
        bout = V(0.356, s * 0.372, 1.058)
        dirb = (bout - coude).normalized()
        objet(f"demi_guidon_{c}", (tube([V(milieu.x, 0.0, milieu.z), milieu, V(0.400, s * 0.100, 1.068),
                                         coude, bout], 0.0140, 18), "acier_noir"),
              "commandes", "Guidon conique", eclate=ecl)
        g0 = bout - dirb * 0.118
        stries = [anneau(g0 + dirb * (0.010 + 0.010 * k), dirb, 0.0188, 0.0140, 0.0035, 24)
                  for k in range(10)]
        objet(f"poignee_{c}", [(cylindre(g0, bout, 0.0178, 28, chanfrein=0.003), "caoutchouc"),
                               (fusion(*stries), "caoutchouc"),
                               (anneau(g0 - dirb * 0.004, dirb, 0.027, 0.014, 0.006, 32), "noir_mat")],
              "commandes", "Poignée " + ("d'accélérateur" if s < 0 else "gauche"),
              eclate=(0.08, s * 0.46, 0.52))
        objet(f"embout_{c}", (cylindre(bout, bout + dirb * 0.022, 0.0185, 28, chanfrein=0.006),
                              "or_anodise"), "commandes", "Embout de guidon",
              eclate=(0.08, s * 0.58, 0.52))
        # commodo, cocotte, levier
        cm = g0 - dirb * 0.030
        objet(f"commodo_{c}", [(boite(cm, (0.038, 0.038, 0.040)), "noir_mat"),
                               (cylindre(cm + V(-0.019, 0, 0.008), cm + V(-0.027, 0, 0.008), 0.0065, 14),
                                "raccord_rouge" if s < 0 else "raccord_bleu")],
              "commandes", "Commodo", biseau=0.007, eclate=ecl)
        pivot = g0 - dirb * 0.052 + V(0.026, 0, 0.004)
        objet(f"levier_{c}", [(tube([pivot, pivot + V(0.042, s * 0.028, 0.000),
                                     pivot + V(0.040, s * 0.090, -0.004),
                                     pivot + V(0.022, s * 0.168, -0.010)], 0.0075, 12,
                                    rayon=lambda t: 0.0085 - 0.0030 * t, ecrase=(1.3, 0.8)),
                               "alu_poli"),
                              (cylindre(pivot - V(0, 0, 0.012), pivot + V(0, 0, 0.012), 0.010, 16,
                                        chanfrein=0.002), "acier_noir")],
              "commandes", "Levier " + ("de frein avant" if s < 0 else "d'embrayage"),
              eclate=(0.30, s * 0.30, 0.52))
        res = g0 - dirb * 0.058 + V(0.004, 0, 0.038)
        objet(f"bocal_{c}", [(cylindre(res, res + V(0, 0, 0.034), 0.022, 28, chanfrein=0.004),
                              "verre_fume"),
                             (cylindre(res + V(0, 0, 0.034), res + V(0, 0, 0.045), 0.0245, 28,
                                       chanfrein=0.003), "acier_noir"),
                             (cylindre(res - V(0, 0, 0.022), res, 0.008, 12), "acier_noir")],
              "freins" if s < 0 else "commandes",
              "Bocal de liquide " + ("de frein" if s < 0 else "d'embrayage"), eclate=(0.08, s * 0.30, 0.68))
        # rétroviseur
        r0 = g0 - dirb * 0.075 + V(0, 0, 0.012)
        r1 = V(0.425, s * 0.335, 1.175)
        boitier = sphere((0, 0, 0), 0.050, 32, 16, (0.46, 1.35, 0.80))
        orient = Matrix.Translation(r1) @ Matrix.Rotation(s * math.radians(-8), 4, "Z")
        glace = prisme(arrondi(0, 0, 0.104, 0.058, 0.026, 6), 0.002, (-0.0222, 0, 0), (0, -1, 0),
                       (0, 0, 1))
        objet(f"retroviseur_{c}", [(transforme(boitier, orient), "noir_brillant"),
                                   (transforme(glace, orient), "reflecteur"),
                                   (tube([r0, (r0 + r1) / 2 + V(0.030, 0, 0.010), r1], 0.0062, 10),
                                    "acier_noir")],
              "commandes", "Rétroviseur", eclate=(0.14, s * 0.52, 0.74))

    # durites et câbles
    objet("durite_frein_avant", (fusion(
        tube([(0.405, -0.215, 1.085), (0.500, -0.150, 1.020), (0.520, -0.070, 0.900),
              (0.515, -0.020, 0.815), (0.515, -0.012, 0.770)], 0.0052, 10),
        *[tube([(0.515, s * 0.012, 0.770), (0.570, s * 0.060, 0.660), (0.600, s * 0.118, 0.545),
                (0.578, s * 0.134, 0.430), (0.602, s * 0.104, 0.392)], 0.0048, 10) for s in (-1, 1)]),
        "durite"), "freins", "Durites aviation de frein avant", eclate=(0.46, 0, 0.12))
    objet("raccords_durites", (fusion(*[cylindre(p, (p[0], p[1], p[2] - 0.020), 0.0082, 8) for p in (
        (0.515, -0.012, 0.780), (0.602, 0.104, 0.402), (0.602, -0.104, 0.402))]), "raccord_rouge"),
        "freins", "Raccords banjo", eclate=(0.46, 0, 0.12))
    objet("cable_embrayage", (tube([(0.405, 0.215, 1.075), (0.490, 0.140, 0.990), (0.420, 0.120, 0.840),
                                    (0.220, 0.130, 0.740), (0.000, 0.125, 0.600),
                                    (-0.110, 0.128, 0.470)], 0.0042, 8), "cable"),
          "commandes", "Câble d'embrayage", eclate=(0, 0.66, 0.12))
    objet("cables_gaz", (fusion(
        tube([(0.380, -0.230, 1.060), (0.455, -0.120, 0.960), (0.330, -0.040, 0.880),
              (0.150, -0.030, 0.760), (0.080, -0.040, 0.680)], 0.0034, 8),
        tube([(0.385, -0.230, 1.048), (0.470, -0.110, 0.945), (0.340, -0.020, 0.865),
              (0.160, -0.015, 0.745), (0.080, -0.020, 0.668)], 0.0034, 8)), "cable"),
        "commandes", "Câbles d'accélérateur", eclate=(0.08, -0.40, 0.62))


def construire():
    fourche()
    cadre()
    monobras()
    reposepieds()
    guidon()
