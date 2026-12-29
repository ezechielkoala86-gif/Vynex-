"""Moteur V4 à 90° : carter, cylindres, culasses, équipage mobile, distribution."""

import math

from mathutils import Matrix, Vector

import cinematique as cin
from outils import (TAU, V, anneau, arrondi, boite, boulon, cercle, couronne_boulons, cylindre,
                    deplace, fusion, helice, objet, prisme, revolution, rot_y, sphere, tore,
                    transforme, tube)

C = V(cin.CENTRE[0], 0.0, cin.CENTRE[1])
MOT = "moteur"
INT = "equipage_mobile"
DIS = "distribution"


def axe_banc(beta):
    x, z = cin.direction(beta)
    return V(x, 0, z)


def lat_banc(beta):
    b = math.radians(beta)
    return V(math.cos(b), 0, -math.sin(b))


def repere_banc(beta):
    """Repère local d'un banc : z = axe cylindre, x = perpendiculaire, origine = vilebrequin."""
    return Matrix.Translation(C) @ rot_y(math.radians(beta))


def bloc(beta, contour, s0, s1, trous=()):
    """Prisme le long de l'axe d'un banc, contour dans le plan (x local, y)."""
    d, u = axe_banc(beta), lat_banc(beta)
    return prisme(contour, s1 - s0, C + d * s0, u, V(0, 1, 0), trous=trous, centre=False)


def dentee(r_ext, r_int, dents, epaisseur, origine, u=(1, 0, 0), v=(0, 0, 1), trous=(), jeu=0.0):
    pts = []
    for i in range(dents):
        a = TAU * i / dents
        for f, r in ((0.00, r_int), (0.18, r_ext), (0.46, r_ext), (0.66, r_int)):
            t = a + TAU * f / dents + jeu
            pts.append((r * math.cos(t), r * math.sin(t)))
    return prisme(pts, epaisseur, origine, u, v, trous=trous)


# ---------------------------------------------------------------- carters

def carter():
    contour = [(0.165, 0.455), (0.198, 0.385), (0.172, 0.300), (0.095, 0.258), (-0.060, 0.262),
               (-0.150, 0.295), (-0.196, 0.362), (-0.198, 0.440), (-0.150, 0.497), (-0.072, 0.502),
               (0.000, 0.458), (0.038, 0.470), (0.110, 0.508)]
    objet("carter_principal", (prisme(contour, 0.214, (0, 0.0, 0), (1, 0, 0), (0, 0, 1)), "carter"),
          MOT, "Carter moteur", biseau=0.012, eclate=(0, 0, -0.10), carter=True)
    # plan de joint et vis du carter
    joint = [(x * 1.0, z) for x, z in contour]
    for y in (0.108, -0.108):
        for x, z in joint[::2]:
            px = C.x + (x - C.x) * 0.86
            pz = C.z + (z - C.z) * 0.86
            boulon((px, y, pz), (0, 1 if y > 0 else -1, 0), MOT, 0.0055, "acier",
                   eclate=(0, math.copysign(0.10, y), -0.10))

    # carter d'huile nervuré
    geo = [prisme([(-0.11, 0.262), (0.105, 0.258), (0.082, 0.203), (-0.085, 0.203)], 0.165,
                  (0, 0, 0), (1, 0, 0), (0, 0, 1))]
    for k in range(7):
        geo.append(boite((-0.002, -0.066 + 0.022 * k, 0.206), (0.165, 0.007, 0.018)))
    objet("carter_huile", (fusion(*geo), "carter"), MOT, "Carter d'huile", biseau=0.004,
          eclate=(0, 0, -0.24), carter=True)
    boulon((0.02, 0.083, 0.225), (0, 1, 0), MOT, 0.008, "titane_or", eclate=(0, 0.1, -0.24))

    # filtre à huile
    geo = [cylindre((0.175, -0.03, 0.335), (0.245, -0.03, 0.320), 0.033, 40, chanfrein=0.006)]
    stries = []
    for k in range(20):
        a = TAU * k / 20
        base = V(0.222, -0.03, 0.325)
        stries.append(cylindre(base + V(0, math.cos(a) * 0.033, math.sin(a) * 0.033),
                               base + V(0.020, math.cos(a) * 0.033, math.sin(a) * 0.033 - 0.004),
                               0.0028, 8))
    objet("filtre_huile", [(geo[0], "noir_brillant"), (fusion(*stries), "noir_mat")], MOT,
          "Filtre à huile", eclate=(0.22, 0, -0.12))


def couvercle_alternateur():
    c = V(C.x, 0, C.z)
    prof = [(0.0, 0.0), (0.084, 0.0), (0.084, 0.020), (0.074, 0.030), (0.064, 0.034), (0.050, 0.047),
            (0.0, 0.052)]
    objet("couvercle_alternateur",
          (revolution(prof, c + V(0, 0.106, 0), (0, 1, 0), 56), "bronze_magnesium"), MOT,
          "Couvercle d'alternateur", eclate=(0, 0.30, 0), carter=True, angle_vif=28)
    objet("medaillon_alternateur", [
        (anneau(c + V(0, 0.159, 0), (0, 1, 0), 0.032, 0.022, 0.005, 48), "alu_poli"),
        (cylindre(c + V(0, 0.150, 0), c + V(0, 0.162, 0), 0.010, 6), "acier_noir")],
        MOT, "Médaillon", eclate=(0, 0.34, 0))
    couronne_boulons(c + V(0, 0.127, 0), (0, 1, 0), 0.077, 8, MOT, 0.0052, "titane",
                     eclate=(0, 0.36, 0), phase=0.2)


def couvercle_sortie_boite():
    c = V(-0.14, 0.0, 0.40)
    contour = arrondi(0.0, 0.0, 0.085, 0.10, 0.035)
    geo = prisme(contour, 0.012, c + V(0, 0.109, 0), (1, 0, 0), (0, 0, 1))
    objet("platine_pignon", (geo, "carter"), MOT, "Platine de sortie de boîte", biseau=0.003,
          eclate=(-0.08, 0.18, 0), carter=True)
    objet("arbre_sortie", (cylindre(c + V(0, 0.10, 0), c + V(0, 0.150, 0), 0.013, 24), "acier"),
          "transmission", "Arbre de sortie de boîte", eclate=(-0.12, 0.30, 0))


def embrayage():
    c = V(-0.072, 0.0, 0.385)
    # cloche (tourne avec la boîte)
    geo = [anneau(c + V(0, -0.112, 0), (0, 1, 0), 0.086, 0.015, 0.010, 56)]
    for k in range(12):
        a = TAU * k / 12
        u, w = V(1, 0, 0), V(0, 0, 1)
        arc = [(0.078 * math.cos(a + t), 0.078 * math.sin(a + t)) for t in (-0.15, 0.0, 0.15)]
        arc += [(0.088 * math.cos(a + t), 0.088 * math.sin(a + t)) for t in (0.15, 0.0, -0.15)]
        geo.append(prisme(arc, 0.040, c + V(0, -0.135, 0), u, w))
    objet("cloche_embrayage", (fusion(*geo), "alu_brosse"), "embrayage", "Cloche d'embrayage",
          origine=c, eclate=(0, -0.30, 0), biseau=0.0015, anim="embrayage")
    acier, friction = [], []
    for k in range(10):
        y = -0.121 - k * 0.0038
        g = dentee(0.076, 0.071, 36, 0.0030, c + V(0, y, 0),
                   trous=[cercle(0, 0, 0.048, 40)])
        (acier if k % 2 == 0 else friction).append(g)
    objet("disques_embrayage", [(fusion(*acier), "acier"), (fusion(*friction), "titane_or")],
          "embrayage", "Disques d'embrayage", origine=c, eclate=(0, -0.40, 0), anim="embrayage")
    plateau = [anneau(c + V(0, -0.160, 0), (0, 1, 0), 0.060, 0.012, 0.007, 48),
               cylindre(c + V(0, -0.156, 0), c + V(0, -0.176, 0), 0.016, 24, chanfrein=0.003)]
    vis, ressorts = [], []
    for k in range(6):
        a = TAU * k / 6
        p = c + V(0.040 * math.cos(a), -0.160, 0.040 * math.sin(a))
        ressorts.append(helice(p, p + V(0, -0.016, 0), 0.0075, 3.5, 0.0018, 6, 14))
        vis.append(cylindre(p + V(0, -0.016, 0), p + V(0, -0.022, 0), 0.0095, 6))
    objet("plateau_pression", [(fusion(*plateau), "alu_poli"), (fusion(*ressorts), "ressort"),
                               (fusion(*vis), "titane")],
          "embrayage", "Plateau de pression et ressorts", origine=c, eclate=(0, -0.50, 0),
          anim="embrayage")
    # couronne de carter ouverte (embrayage à sec visible)
    geo = [anneau(c + V(0, -0.135, 0), (0, 1, 0), 0.108, 0.093, 0.058, 64, chanfrein=0.006)]
    objet("couvercle_embrayage", (fusion(*geo), "bronze_magnesium"), MOT,
          "Couvercle d'embrayage ajouré", eclate=(0, -0.62, 0), carter=True)
    bras = []
    for k in range(3):
        a = TAU * k / 3 + 0.5
        p0 = c + V(0.1 * math.cos(a), -0.172, 0.1 * math.sin(a))
        bras.append(tube([p0, c + V(0.062 * math.cos(a), -0.190, 0.062 * math.sin(a)),
                          c + V(0.020 * math.cos(a), -0.193, 0.020 * math.sin(a))], 0.0065, 10,
                         ecrase=(1.0, 1.6)))
    bras.append(anneau(c + V(0, -0.193, 0), (0, 1, 0), 0.026, 0.012, 0.008, 32))
    objet("etoile_embrayage", (fusion(*bras), "bronze_magnesium"), MOT, "Étoile de couvercle",
          eclate=(0, -0.72, 0))
    couronne_boulons(c + V(0, -0.165, 0), (0, -1, 0), 0.1005, 10, MOT, 0.0048, "titane",
                     eclate=(0, -0.62, 0))


# ----------------------------------------------------------- bancs de cylindres

def bancs():
    for nom, beta, ys, label in (("avant", 45.0, (0.068, -0.048), "avant"),
                                 ("arriere", -45.0, (0.048, -0.068), "arrière")):
        yc = sum(ys) / 2
        dy = [y - yc for y in ys]
        d = axe_banc(beta)
        ex = d * 1.0
        # bloc cylindres alésé + nervures
        trous = [cercle(0.0, y, 0.0415, 40) for y in ys]
        geo = [bloc(beta, arrondi(0.0, yc, 0.108, 0.232, 0.030), 0.078, 0.170, trous)]
        for s in (0.098, 0.118, 0.138):
            geo.append(bloc(beta, arrondi(0.0, yc, 0.120, 0.244, 0.036), s, s + 0.006, trous))
        objet(f"bloc_cylindres_{nom}", (fusion(*geo), "carter"), MOT, f"Bloc-cylindres {label}",
              biseau=0.0018, eclate=ex * 0.16, carter=True)
        objet(f"joint_culasse_{nom}",
              (bloc(beta, arrondi(0.0, yc, 0.114, 0.238, 0.033), 0.170, 0.174, trous), "alu_brosse"),
              MOT, f"Joint de culasse {label}", eclate=ex * 0.24, carter=True)
        # culasse : deux joues ouvertes pour laisser voir soupapes et cames
        trous_c = [cercle(0.0, y, 0.0405, 32) for y in ys]
        geo = [bloc(beta, arrondi(0.0, yc, 0.122, 0.244, 0.028), 0.174, 0.196, trous_c)]
        geo.append(bloc(beta, arrondi(0.0, yc, 0.128, 0.250, 0.026), 0.196, 0.262,
                        [arrondi(0.0, yc, 0.108, 0.224, 0.016)]))
        objet(f"culasse_{nom}", (fusion(*geo), "carter"), MOT, f"Culasse {label}", biseau=0.0022,
              eclate=ex * 0.34, carter=True)
        # cache-culbuteurs en magnésium
        geo = [bloc(beta, arrondi(0.0, yc, 0.130, 0.252, 0.032), 0.262, 0.286),
               bloc(beta, arrondi(0.0, yc, 0.108, 0.232, 0.040), 0.286, 0.304)]
        for x in (-0.030, 0.030):
            geo.append(tube([C + lat_banc(beta) * x + d * 0.304 + V(0, yc + y, 0)
                             for y in (-0.095, 0.095)], 0.0065, 10, lisse=0))
        objet(f"cache_culbuteurs_{nom}", (fusion(*geo), "bronze_magnesium"), MOT,
              f"Couvre-culasse {label}", biseau=0.006, eclate=ex * 0.58, carter=True)
        for x in (-0.048, 0.048):
            for y in (yc - 0.108, yc, yc + 0.108):
                boulon(C + lat_banc(beta) * x + d * 0.287 + V(0, y, 0), d, MOT, 0.0045, "titane",
                       eclate=ex * 0.58)
        # bobines d'allumage
        for y, q in zip(ys, dy):
            base = C + d * 0.303 + V(0, y, 0)
            objet(f"bobine_{nom}_{'g' if y > yc else 'd'}", [
                (cylindre(base, base + d * 0.030, 0.015, 24, chanfrein=0.003), "noir_brillant"),
                (cylindre(base + d * 0.030, base + d * 0.042, 0.009, 16, chanfrein=0.002), "noir_mat"),
                (cylindre(base + d * 0.014, base + d * 0.019, 0.0158, 24), "raccord_rouge")],
                "electrique", "Bobine-crayon d'allumage", eclate=ex * 0.74)


# -------------------------------------------------------------- équipage mobile

def vilebrequin():
    geo = [cylindre((C.x, -0.118, C.z), (C.x, 0.112, C.z), 0.017, 32)]
    pins, contrepoids = [], []
    for _, beta, calage, _, ym, _ in cin.CYLINDRES[::2]:
        bp = math.radians(45.0 - calage)
        d = V(math.sin(bp), 0, math.cos(bp))
        p = C + d * cin.RAYON_MANIVELLE
        pins.append(cylindre(p + V(0, ym - 0.022, 0), p + V(0, ym + 0.022, 0), 0.0145, 32))
        # flasques à contrepoids (côté opposé au maneton)
        forme = [(-0.053, 0.0), (-0.046, -0.028), (-0.028, -0.046), (0.0, -0.053), (0.028, -0.046),
                 (0.046, -0.028), (0.053, 0.0), (0.024, 0.016), (0.018, 0.038), (0.0, 0.048),
                 (-0.018, 0.038), (-0.024, 0.016)]
        u = V(math.cos(bp), 0, -math.sin(bp))
        for dy in (-0.0235, 0.0235):
            contrepoids.append(prisme(forme, 0.010, C + V(0, ym + dy, 0), u, d))
    objet("vilebrequin", [(fusion(*geo), "acier"), (fusion(*pins), "chrome"),
                          (fusion(*contrepoids), "acier_noir")], INT, "Vilebrequin",
          origine=C, eclate=(0, 0, 0), biseau=0.0015, anim="vilebrequin")
    objet("pignon_primaire", [(dentee(0.046, 0.041, 34, 0.010, C + V(0, -0.104, 0),
                                      trous=[cercle(0, 0, 0.017, 24)]), "acier")],
          INT, "Pignon primaire", origine=C, eclate=(0, -0.20, 0), anim="vilebrequin")
    geo = [anneau(C + V(0, 0.100, 0), (0, 1, 0), 0.062, 0.050, 0.020, 48),
           anneau(C + V(0, 0.092, 0), (0, 1, 0), 0.052, 0.016, 0.004, 48)]
    aimants = [boite(C + V(0.043 * math.cos(TAU * k / 10), 0.103, 0.043 * math.sin(TAU * k / 10)),
                     (0.012, 0.012, 0.018), rot_y(math.pi / 2 - TAU * k / 10)) for k in range(10)]
    objet("rotor_alternateur", [(fusion(*geo), "acier_noir"), (fusion(*aimants), "raccord_rouge")],
          INT, "Rotor d'alternateur", origine=C, eclate=(0, 0.18, 0), anim="vilebrequin")


def bielle_geo():
    l = cin.LONGUEUR_BIELLE
    y = (0, 1, 0)
    corps = [anneau((0, 0, 0), y, 0.0235, 0.0148, 0.016, 40),
             anneau((0, 0, l), y, 0.0135, 0.0082, 0.015, 32),
             prisme([(-0.011, 0.019), (0.011, 0.019), (0.0065, l - 0.011), (-0.0065, l - 0.011)],
                    0.006)]
    for s in (-1, 1):
        corps.append(prisme([(s * 0.012, 0.018), (s * 0.0075, 0.018), (s * 0.0042, l - 0.011),
                             (s * 0.0075, l - 0.011)], 0.012))
    vis = [cylindre((s * 0.019, 0, -0.020), (s * 0.019, 0, 0.016), 0.0042, 10) for s in (-1, 1)]
    return fusion(*corps), fusion(*vis)


def piston_geo():
    prof = [(0.0, 0.016), (0.030, 0.016), (0.033, -0.022), (0.0405, -0.022), (0.0405, 0.0035),
            (0.0372, 0.0045), (0.0372, 0.0075), (0.0405, 0.0085), (0.0405, 0.0110),
            (0.0372, 0.0120), (0.0372, 0.0150), (0.0405, 0.0160), (0.0405, 0.0185),
            (0.0378, 0.0192), (0.0378, 0.0215), (0.0405, 0.0222), (0.0405, 0.0262),
            (0.0392, 0.0275), (0.020, 0.0250), (0.0, 0.0245)]
    corps = revolution(prof, (0, 0, 0), (0, 0, 1), 48)
    axe = cylindre((0, -0.030, 0), (0, 0.030, 0), 0.0080, 20, chanfrein=0.0015)
    segments = [tore((0, 0, z), (0, 0, 1), 0.0396, 0.0013, 48, 6) for z in (0.006, 0.0135, 0.0203)]
    return corps, axe, fusion(*segments)


def pistons_et_bielles():
    bielle_c, bielle_v = bielle_geo()
    p_corps, p_axe, p_seg = piston_geo()
    for nom, beta, calage, y, ym, allumage in cin.CYLINDRES:
        (mx, mz), (px, pz), incl = cin.piston(0.0, beta, calage)
        m = Matrix.Translation(V(mx, y, mz)) @ rot_y(incl)
        o = objet(f"bielle_{nom}", [(bielle_c, "titane"), (bielle_v, "acier_noir")], INT,
                  "Bielle en titane", eclate=axe_banc(beta) * 0.10 + V(0, y * 1.3, 0),
                  anim="bielle", cylindre=nom)
        o.location = V(mx, y, mz)
        o.rotation_euler.y = incl
        m = rot_y(math.radians(beta))
        o = objet(f"piston_{nom}", [(p_corps, "alu_poli"), (p_axe, "chrome"), (p_seg, "acier_noir")],
                  INT, "Piston forgé", eclate=axe_banc(beta) * 0.34 + V(0, y * 1.6, 0),
                  anim="piston", cylindre=nom, angle_vif=30)
        o.location = V(px, y, pz)
        o.rotation_euler.y = math.radians(beta)
        d = axe_banc(beta)
        e = objet(f"eclair_{nom}", (sphere((0, 0, 0), 0.030, 20, 10, (1, 1, 0.34)), "explosion"),
                  "combustion", "Combustion", eclate=d * 0.34 + V(0, y * 1.6, 0),
                  anim="eclair", cylindre=nom)
        e.location = C + d * 0.176 + V(0, y, 0)
        e.rotation_euler.y = math.radians(beta)


# ------------------------------------------------------------------ distribution

def distribution():
    for banc, beta, ys in (("avant", 45.0, (0.068, -0.048)), ("arriere", -45.0, (0.048, -0.068))):
        noms = ("AvG", "AvD") if beta > 0 else ("ArG", "ArD")
        ech = 1.0 if beta > 0 else -1.0           # côté échappement en x local
        d, u = axe_banc(beta), lat_banc(beta)
        for adm in (True, False):
            cote = -ech if adm else ech
            centre_came = C + u * (cote * 0.034) + d * 0.252
            arbre = [cylindre(centre_came + V(0, -0.108, 0), centre_came + V(0, 0.118, 0), 0.0072, 20)]
            for y in (-0.105, -0.010, 0.095):
                arbre.append(anneau(centre_came + V(0, y, 0), (0, 1, 0), 0.0115, 0.006, 0.009, 24))
            lobes = []
            for nom, y in zip(noms, ys):
                allumage = next(c[5] for c in cin.CYLINDRES if c[0] == nom)
                repos = math.radians(180.0 - cin.centre_soupape(adm, allumage) / 2 + beta)
                forme = []
                for i in range(40):
                    a = TAU * i / 40
                    ecart = math.atan2(math.sin(a), math.cos(a))
                    r = 0.0100 + (0.0085 * math.cos(ecart * 1.5) ** 2 if abs(ecart) < math.pi / 3 else 0)
                    forme.append((r * math.sin(a + repos), r * math.cos(a + repos)))
                for q in (-0.019, 0.019):
                    lobes.append(prisme(forme, 0.011, centre_came + V(0, y + q, 0)))
            genre = "admission" if adm else "echappement"
            objet(f"arbre_cames_{banc}_{genre}", [(fusion(*arbre), "acier"), (fusion(*lobes), "chrome")],
                  DIS, f"Arbre à cames d'{genre.replace('echappement', 'échappement')}",
                  origine=centre_came, eclate=d * 0.48 + u * cote * 0.05, anim="came",
                  base=beta, biseau=0.0008)
            roue = dentee(0.030, 0.026, 30, 0.007, centre_came + V(0, 0.121, 0),
                          trous=[cercle(0.0150 * math.cos(TAU * k / 5), 0.0150 * math.sin(TAU * k / 5),
                                        0.0062, 12) for k in range(5)])
            objet(f"pignon_came_{banc}_{genre}", (roue, "titane_or"), DIS, "Pignon de distribution",
                  origine=centre_came, eclate=d * 0.48 + u * cote * 0.05 + V(0, 0.12, 0),
                  anim="came", base=beta)
        # soupapes et ressorts
        for nom, y in zip(noms, ys):
            allumage = next(c[5] for c in cin.CYLINDRES if c[0] == nom)
            for adm in (True, False):
                cote = -ech if adm else ech
                for q, lettre in ((-0.019, "a"), (0.019, "b")):
                    tige = (d + u * cote * math.tan(math.radians(15))).normalized()
                    pied = C + u * (cote * 0.017) + d * 0.175 + V(0, y + q, 0)
                    long = 0.0690
                    prof = [(0.0, 0.0), (0.0150, 0.0), (0.0152, 0.0016), (0.0050, 0.0095),
                            (0.0030, 0.020), (0.0030, long - 0.012), (0.0085, long - 0.010),
                            (0.0085, long), (0.0, long)]
                    matiere = "titane_or" if adm else "titane"
                    o = objet(f"soupape_{nom}_{'adm' if adm else 'ech'}_{lettre}",
                              (revolution(prof, pied, tige, 20), matiere), DIS,
                              "Soupape d'admission" if adm else "Soupape d'échappement",
                              origine=pied, eclate=d * 0.41 + u * cote * 0.09, anim="soupape",
                              cylindre=nom, admission=adm, tige=[tige.x, tige.y, tige.z])
                    bas = pied + tige * 0.030
                    haut = pied + tige * 0.059
                    r = helice((0, 0, 0), (0, 0, 0.029), 0.0068, 5.0, 0.0012, 6, 12)
                    o = objet(f"ressort_{nom}_{'adm' if adm else 'ech'}_{lettre}", (r, "ressort"),
                              DIS, "Ressort de soupape", eclate=d * 0.41 + u * cote * 0.09,
                              anim="ressort", cylindre=nom, admission=adm,
                              tige=[tige.x, tige.y, tige.z], longueur=0.029)
                    o.location = bas
                    o.rotation_euler.y = math.atan2(tige.x, tige.z)


# ----------------------------------------------------------------- admission

def admission():
    for nom, beta, _, y, _, _ in cin.CYLINDRES:
        d, u = axe_banc(beta), lat_banc(beta)
        sens = -1.0 if beta > 0 else 1.0       # vers l'intérieur du V
        x_bas = C.x + (0.036 if beta > 0 else -0.036)
        y2 = y * 0.92
        port = C + u * (sens * 0.062) + d * 0.215 + V(0, y, 0)
        corps = [tube([port, V(x_bas * 1.0 + (port.x - x_bas) * 0.25, y2, 0.612),
                       V(x_bas, y2, 0.640)], 0.0215, 24, lisse=10, bouts=False)]
        papillon = [cylindre((x_bas, y2, 0.628), (x_bas, y2, 0.668), 0.0255, 32, chanfrein=0.003)]
        prof = [(0.0215, 0.0), (0.0225, 0.022), (0.0265, 0.040), (0.0330, 0.050), (0.0345, 0.054),
                (0.0315, 0.056), (0.0250, 0.046), (0.0190, 0.020), (0.0185, 0.0)]
        trompette = revolution(prof, (x_bas, y2, 0.668), (0, 0, 1), 32)
        inj = cylindre((x_bas + sens * 0.0, y2, 0.652), (x_bas - sens * 0.040, y2, 0.694), 0.0075, 12)
        objet(f"admission_{nom}", [(fusion(*corps), "noir_mat"), (fusion(*papillon), "alu_brosse"),
                                   (trompette, "alu_poli"), (inj, "raccord_bleu")],
              "admission", "Cornet d'admission, papillon et injecteur",
              eclate=(x_bas * 0.6, y * 2.0, 0.52))


def pompe_et_demarreur():
    c = V(0.125, 0.108, 0.335)
    objet("pompe_eau", [(cylindre(c, c + V(0, 0.030, 0), 0.040, 36, chanfrein=0.007), "alu_brosse"),
                        (cylindre(c + V(0, 0.030, 0), c + V(0, 0.040, 0), 0.016, 24, chanfrein=0.003),
                         "carter")], MOT, "Pompe à eau", eclate=(0.14, 0.28, -0.06))
    couronne_boulons(c + V(0, 0.030, 0), (0, 1, 0), 0.030, 4, MOT, 0.004, "titane",
                     eclate=(0.14, 0.30, -0.06), phase=0.78)
    objet("demarreur", [
        (cylindre((-0.130, -0.075, 0.520), (-0.130, 0.035, 0.520), 0.031, 32, chanfrein=0.004), "acier_noir"),
        (cylindre((-0.130, 0.035, 0.520), (-0.130, 0.062, 0.520), 0.026, 32, chanfrein=0.004), "alu_brosse"),
        (cylindre((-0.130, -0.097, 0.520), (-0.130, -0.075, 0.520), 0.027, 32, chanfrein=0.004), "alu_brosse")],
        "electrique", "Démarreur", eclate=(-0.26, 0, 0.22))


def construire():
    carter()
    couvercle_alternateur()
    couvercle_sortie_boite()
    embrayage()
    bancs()
    vilebrequin()
    pistons_et_bielles()
    distribution()
    admission()
    pompe_et_demarreur()
