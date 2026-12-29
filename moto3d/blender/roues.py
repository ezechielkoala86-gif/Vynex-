"""Roues forgées, pneus sculptés, freins à disques percés, chaîne et pignons."""

import math

from mathutils import Matrix, Vector

from outils import (TAU, V, anneau, arrondi, boite, boulon, cercle, couronne_boulons, cylindre,
                    fusion, objet, prisme, revolution, rot_y, sphere, tore, transforme, tube)

AVANT = V(0.74, 0.0, 0.300)
ARRIERE = V(-0.72, 0.0, 0.318)
SORTIE = V(-0.13, 0.0, 0.400)          # pignon de sortie de boîte
PAS = 0.015875                          # chaîne 525
DENTS_AV, DENTS_AR = 16, 41
R_PIG_AV = PAS / (2 * math.sin(math.pi / DENTS_AV))
R_PIG_AR = PAS / (2 * math.sin(math.pi / DENTS_AR))
Y_CHAINE = 0.112


def dentee(r_prim, dents, epaisseur, origine, trous=()):
    pts = []
    for i in range(dents):
        a = TAU * i / dents
        for f, r in ((0.00, r_prim - 0.0052), (0.16, r_prim - 0.001), (0.30, r_prim + 0.0048),
                     (0.48, r_prim + 0.0048), (0.62, r_prim - 0.001), (0.78, r_prim - 0.0052)):
            t = a + TAU * f / dents
            pts.append((r * math.cos(t), r * math.sin(t)))
    return prisme(pts, epaisseur, origine, (1, 0, 0), (0, 0, 1), trous=trous)


# --------------------------------------------------------------------- pneus

def pneu(centre, r_ext, largeur, rainures=20):
    """Profil de pneu sport avec sculptures en biais, à arêtes nettes."""
    sous = 14
    seg = rainures * sous
    r_jante = 0.2165
    h = largeur / 2
    flanc = [(r_jante, h * 0.70), (r_jante + 0.012, h * 0.84), (r_jante + 0.026, h * 0.96)]
    n_bande = 30
    bande = []
    for i in range(n_bande + 1):
        u = 1.0 - 2.0 * i / n_bande
        a = abs(u)
        r = r_ext - (r_ext - (r_jante + 0.040)) * (a ** 2.3)
        bande.append((r, h * (u * (1.0 - 0.012 * a))))
    profil = flanc + bande + [(r, -y) for r, y in reversed(flanc)]
    profil += [(r_jante - 0.004, -h * 0.62), (r_jante - 0.004, h * 0.62)]
    vs, fs = [], []
    n_p = len(profil)
    for i in range(seg):
        for r, y in profil:
            u = y / h
            a = abs(u)
            sur_bande = r > r_jante + 0.038
            biais = (a ** 1.25) * 1.9 * TAU / rainures
            t = TAU * i / seg + (biais if sur_bande else 0.0)
            k = i % sous
            creux = sur_bande and k in (0, 1) and 0.16 < a < 0.90
            creux2 = sur_bande and (i % (sous * 2)) in (7, 8) and 0.50 < a < 0.94
            rr = r - 0.0042 if (creux or creux2) else r
            vs.append(centre + V(math.cos(t) * rr, y, math.sin(t) * rr))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n_p):
            m = (k + 1) % n_p
            fs.append((i * n_p + k, j * n_p + k, j * n_p + m, i * n_p + m))
    return vs, fs


# --------------------------------------------------------------------- jantes

def jante(centre, largeur):
    w = largeur / 2
    profil = [(0.2290, w), (0.2290, w - 0.006), (0.2175, w - 0.008), (0.2150, w - 0.022),
              (0.1960, w * 0.30), (0.1925, -w * 0.30), (0.2150, -w + 0.022), (0.2175, -w + 0.008),
              (0.2290, -w + 0.006), (0.2290, -w), (0.2080, -w), (0.1880, -w + 0.016),
              (0.1800, -w * 0.30), (0.1800, w * 0.30), (0.1880, w - 0.016), (0.2080, w)]
    return revolution(profil, centre, (0, 1, 0), 112, ferme=True)


def rayons(centre, y, epaisseur, n=5):
    """Branches en Y taillées dans la masse."""
    geos = []
    for k in range(n):
        a = TAU * k / n + 0.3

        def p(r, da):
            return (r * math.cos(a + da), r * math.sin(a + da))

        contour = [p(0.042, -0.42), p(0.095, -0.115), p(0.122, -0.150), p(0.190, -0.285),
                   p(0.192, -0.190), p(0.126, -0.030), p(0.114, 0.000), p(0.126, 0.030),
                   p(0.192, 0.190), p(0.190, 0.285), p(0.122, 0.150), p(0.095, 0.115),
                   p(0.042, 0.42)]
        geos.append(prisme(contour, epaisseur, centre + V(0, y, 0)))
    return fusion(*geos)


def moyeu(centre, demi):
    profil = [(0.0, -demi), (0.040, -demi), (0.046, -demi + 0.010), (0.040, -demi + 0.022),
              (0.052, -0.016), (0.052, 0.016), (0.040, demi - 0.022), (0.046, demi - 0.010),
              (0.040, demi), (0.0, demi)]
    return revolution(profil, centre, (0, 1, 0), 56)


def disque(centre, y, r_ext, r_int, n_trous):
    contour = cercle(0, 0, r_ext, 96)
    trous = [cercle(0, 0, r_int, 72)]
    for k in range(n_trous):
        a = TAU * k / n_trous
        for r, da in ((r_ext - 0.0095, 0.0), (r_int + 0.011, 0.5), ((r_ext + r_int) / 2 + 0.001, 0.25)):
            t = a + da * TAU / n_trous
            trous.append(cercle(r * math.cos(t), r * math.sin(t), 0.0034, 8))
    return prisme(contour, 0.0055, centre + V(0, y, 0), trous=trous)


def porte_disque(centre, y, r_int, n=8):
    contour = []
    for k in range(n):
        a = TAU * k / n
        for f, r in ((0.00, r_int + 0.004), (0.10, r_int + 0.004), (0.34, r_int * 0.66),
                     (0.66, r_int * 0.66), (0.90, r_int + 0.004)):
            t = a + TAU * f / n
            contour.append((r * math.cos(t), r * math.sin(t)))
    return prisme(contour, 0.008, centre + V(0, y, 0), trous=[cercle(0, 0, 0.040, 40)])


def frein(nom, groupe_nom, centre, y, r_ext, r_int, anim, trous, label, signe):
    objet(f"disque_{nom}", (disque(centre, y, r_ext, r_int, trous), "acier"), groupe_nom,
          f"Disque de frein {label} percé", origine=centre, eclate=(0, signe * 0.20, 0), anim=anim)
    objet(f"porte_disque_{nom}", (porte_disque(centre, y, r_int), "acier_noir"), groupe_nom,
          "Porte-disque", origine=centre, eclate=(0, signe * 0.14, 0), anim=anim, biseau=0.0012)
    for k in range(8):
        a = TAU * k / 8 + 0.05
        p = centre + V((r_int + 0.002) * math.cos(a), y, (r_int + 0.002) * math.sin(a))
        o = objet(f"pion_{nom}_{k}", (cylindre(p - V(0, 0.007, 0), p + V(0, 0.007, 0), 0.0068, 14,
                                              chanfrein=0.0015), "or_anodise"), groupe_nom,
                  "Pion de disque flottant", origine=centre, eclate=(0, signe * 0.20, 0), anim=anim)


def etrier(nom, centre, y, r_disque, angle_deg, signe, label):
    a0 = math.radians(angle_deg)
    ouv = math.radians(25)

    def arc(r0, r1, demi, n=10):
        pts = [(r1 * math.cos(a0 - demi + 2 * demi * i / n), r1 * math.sin(a0 - demi + 2 * demi * i / n))
               for i in range(n + 1)]
        pts += [(r0 * math.cos(a0 + demi - 2 * demi * i / n), r0 * math.sin(a0 + demi - 2 * demi * i / n))
                for i in range(n + 1)]
        return pts

    geo = [prisme(arc(r_disque - 0.040, r_disque + 0.026, ouv), 0.021, centre + V(0, y + s * 0.016, 0))
           for s in (-1, 1)]
    geo.append(prisme(arc(r_disque + 0.008, r_disque + 0.027, ouv * 0.96), 0.014, centre + V(0, y, 0)))
    pistons = []
    for da in (-0.55, 0.0, 0.55):
        a = a0 + da * ouv
        p = centre + V((r_disque - 0.016) * math.cos(a), y + signe * 0.026,
                       (r_disque - 0.016) * math.sin(a))
        pistons.append(cylindre(p, p + V(0, signe * 0.008, 0), 0.0105, 20, chanfrein=0.002))
    objet(f"etrier_{nom}", [(fusion(*geo), "etrier"), (fusion(*pistons), "noir_brillant")], "freins",
          f"Étrier radial {label}", eclate=(-0.16, signe * 0.30, 0.08), biseau=0.004)
    for da in (-0.8, 0.8):
        a = a0 + da * ouv
        boulon(centre + V((r_disque + 0.016) * math.cos(a), y + signe * 0.027,
                          (r_disque + 0.016) * math.sin(a)), (0, signe, 0), "freins", 0.0055,
               "titane_or", eclate=(-0.16, signe * 0.33, 0.08))


# ---------------------------------------------------------------------- roues

def roue(nom, centre, r_ext, l_pneu, l_jante, demi_moyeu, label):
    g = f"roue_{nom}"
    anim = f"roue_{nom}"
    objet(f"pneu_{nom}", (pneu(centre, r_ext, l_pneu, 19 if nom == "avant" else 21), "gomme"), g,
          f"Pneu {label} {'120/70' if nom == 'avant' else '190/55'} ZR17", origine=centre,
          eclate=(0, -0.02, 0), anim=anim, angle_vif=45)
    objet(f"jante_{nom}", (jante(centre, l_jante), "jante"), g, f"Jante forgée {label}",
          origine=centre, anim=anim, eclate=(0, 0, 0), angle_vif=30)
    for s in (-1, 1):
        objet(f"lisere_{nom}_{'g' if s > 0 else 'd'}",
              (anneau(centre + V(0, s * (l_jante / 2 + 0.0004), 0), (0, 1, 0), 0.2225, 0.2185,
                      0.0016, 112), "peinture_rouge"), g, "Liseré de jante", origine=centre, anim=anim,
              eclate=(0, s * 0.03, 0))
    objet(f"rayons_{nom}", (rayons(centre, 0.0, 0.026), "jante"), g, "Branches forgées en Y",
          origine=centre, anim=anim, biseau=0.0045, eclate=(0, 0, 0))
    objet(f"moyeu_{nom}", (moyeu(centre, demi_moyeu), "jante"), g, "Moyeu", origine=centre,
          anim=anim, eclate=(0, 0, 0))
    objet(f"valve_{nom}", (tube([centre + V(0, 0.014, -0.180), centre + V(0, 0.030, -0.172),
                                 centre + V(0, 0.040, -0.172)], 0.0042, 10), "alu_brosse"), g,
          "Valve de gonflage", origine=centre, anim=anim)


def roues_completes():
    roue("avant", AVANT, 0.300, 0.122, 0.089, 0.063, "avant")
    roue("arriere", ARRIERE, 0.318, 0.192, 0.152, 0.090, "arrière")

    # axes
    for nom, c, demi, e in (("avant", AVANT, 0.122, 1), ("arriere", ARRIERE, 0.180, -1)):
        y0 = -demi if nom == "avant" else -0.130
        geo = [cylindre(c + V(0, y0, 0), c + V(0, demi, 0), 0.0135, 24)]
        ecrous = [cylindre(c + V(0, y0 - 0.014, 0), c + V(0, y0 + 0.004, 0), 0.0235, 6, chanfrein=0.003),
                  cylindre(c + V(0, demi - 0.004, 0), c + V(0, demi + 0.014, 0), 0.0215, 6,
                           chanfrein=0.003)]
        objet(f"axe_{nom}", [(fusion(*geo), "chrome"), (fusion(*ecrous), "titane_or" if nom == "avant"
                                                        else "raccord_rouge")],
              "roue_" + nom, "Axe de roue et écrous", eclate=(0, -0.42 if nom == "arriere" else 0.34, 0))

    for s in (-1, 1):
        frein(f"av_{'g' if s > 0 else 'd'}", "freins", AVANT, s * 0.071, 0.165, 0.118, "roue_avant",
              24, "avant", s)
        etrier(f"av_{'g' if s > 0 else 'd'}", AVANT, s * 0.071, 0.165, 148, s, "avant")
    frein("ar", "freins", ARRIERE, -0.100, 0.123, 0.084, "roue_arriere", 18, "arrière", -1)
    etrier("ar", ARRIERE, -0.100, 0.123, 62, -1, "arrière")


# --------------------------------------------------------------------- chaîne

def trajet_chaine():
    """Brins tangents + arcs : renvoie (longueur, fonction s -> (x, z))."""
    c1 = (SORTIE.x, SORTIE.z)
    c2 = (ARRIERE.x, ARRIERE.z)
    dx, dz = c1[0] - c2[0], c1[1] - c2[1]
    d = math.hypot(dx, dz)
    phi = math.atan2(dz, dx)
    alpha = math.acos((R_PIG_AR - R_PIG_AV) / d)
    haut, bas = phi + alpha, phi - alpha

    def pt(c, r, a):
        return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))

    brin = d * math.sin(alpha)
    arc_av = (haut - bas) % TAU
    arc_ar = TAU - arc_av
    longueurs = [brin, R_PIG_AV * arc_av, brin, R_PIG_AR * arc_ar]
    total = sum(longueurs)

    def f(s):
        s %= total
        if s < longueurs[0]:
            a, b = pt(c2, R_PIG_AR, haut), pt(c1, R_PIG_AV, haut)
            t = s / longueurs[0]
        elif s < longueurs[0] + longueurs[1]:
            return pt(c1, R_PIG_AV, haut - (s - longueurs[0]) / R_PIG_AV)
        elif s < longueurs[0] + longueurs[1] + longueurs[2]:
            a, b = pt(c1, R_PIG_AV, bas), pt(c2, R_PIG_AR, bas)
            t = (s - longueurs[0] - longueurs[1]) / longueurs[2]
        else:
            return pt(c2, R_PIG_AR, bas - (s - total + longueurs[3]) / R_PIG_AR)
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    return total, f


def maillon_geo(exterieur, pas):
    """Maillon centré, axe le long de +X, axes des rouleaux selon Y."""
    demi = pas / 2
    r, r_col = 0.0062, 0.0042
    contour = []
    for i in range(9):
        a = -math.pi / 2 + math.pi * i / 8
        contour.append((demi + r * math.cos(a), r * math.sin(a)))
    contour.append((0.0, r_col))
    for i in range(9):
        a = math.pi / 2 + math.pi * i / 8
        contour.append((-demi + r * math.cos(a), r * math.sin(a)))
    contour.append((0.0, -r_col))
    ecart = 0.0078 if exterieur else 0.0055
    plaques = [prisme(contour, 0.0020, (0, s * ecart, 0)) for s in (-1, 1)]
    ronds = []
    for x in (-demi, demi):
        if exterieur:
            ronds.append(cylindre((x, -0.0100, 0), (x, 0.0100, 0), 0.0026, 8))
        else:
            ronds.append(cylindre((x, -0.0046, 0), (x, 0.0046, 0), 0.0051, 12))
    return fusion(*plaques), fusion(*ronds)


def chaine_et_pignons():
    total, f = trajet_chaine()
    n = int(round(total / PAS))
    if n % 2:
        n += 1
    pas = total / n
    modeles = {}
    for ext in (True, False):
        plaques, ronds = maillon_geo(ext, pas)
        me = None
        for i in range(n):
            if (i % 2 == 0) != ext:
                continue
            a, b = f(i * pas), f((i + 1) * pas)
            milieu = V((a[0] + b[0]) / 2, Y_CHAINE, (a[1] + b[1]) / 2)
            angle = math.atan2(b[1] - a[1], b[0] - a[0])
            if me is None:
                o = objet(f"maillon_{i:03d}", [(plaques, "titane_or" if ext else "acier_noir"),
                                              (ronds, "chrome" if ext else "acier")],
                          "transmission", "Chaîne 525 à joints toriques", eclate=(0, 0.46, 0),
                          anim="maillon", indice=i)
                me = o.data
            else:
                o = objet_copie(f"maillon_{i:03d}", me, "transmission", "Chaîne 525 à joints toriques",
                                (0, 0.46, 0), indice=i)
            o.location = milieu
            o.rotation_euler.y = -angle
    modeles["chaine"] = {"n": n, "pas": pas, "y": Y_CHAINE,
                         "points": [list(f(total * k / 600)) for k in range(600)], "longueur": total}

    objet("pignon_sortie", [(dentee(R_PIG_AV, DENTS_AV, 0.0085, SORTIE + V(0, Y_CHAINE, 0),
                                    trous=[cercle(0, 0, 0.014, 20)]), "acier")],
          "transmission", "Pignon de sortie 16 dents", origine=SORTIE + V(0, Y_CHAINE, 0),
          eclate=(0, 0.38, 0), anim="pignon", biseau=0.001)
    trous = [cercle(0.064 * math.cos(TAU * k / 7), 0.064 * math.sin(TAU * k / 7), 0.022, 20)
             for k in range(7)] + [cercle(0, 0, 0.030, 32)]
    centre_ar = ARRIERE + V(0, Y_CHAINE, 0)
    objet("couronne", [(dentee(R_PIG_AR, DENTS_AR, 0.0075, centre_ar, trous=trous), "or_anodise")],
          "transmission", "Couronne arrière 41 dents", origine=centre_ar, eclate=(0, 0.34, 0),
          anim="roue_arriere", biseau=0.001)
    objet("porte_couronne", (cylindre(ARRIERE + V(0, 0.088, 0), ARRIERE + V(0, 0.108, 0), 0.052, 48,
                                      chanfrein=0.005), "acier_noir"), "transmission", "Porte-couronne",
          origine=centre_ar, eclate=(0, 0.24, 0), anim="roue_arriere")
    for k in range(6):
        a = TAU * k / 6
        p = ARRIERE + V(0.043 * math.cos(a), Y_CHAINE + 0.004, 0.043 * math.sin(a))
        o = objet(f"ecrou_couronne_{k}", (cylindre(p, p + V(0, 0.010, 0), 0.008, 6, chanfrein=0.0015),
                                          "chrome"), "transmission", "Écrou de couronne",
                  origine=centre_ar, eclate=(0, 0.40, 0), anim="roue_arriere")
    return modeles["chaine"]


def objet_copie(nom, me, groupe_nom, piece, eclate, **props):
    import bpy
    from outils import groupe
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = groupe(groupe_nom)
    o["piece"] = piece
    o["systeme"] = groupe_nom
    o["eclate"] = [float(x) for x in eclate]
    o["anim"] = "maillon"
    for k, val in props.items():
        o[k] = val
    return o


def construire():
    roues_completes()
    return chaine_et_pignons()
