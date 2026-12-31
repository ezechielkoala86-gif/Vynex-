"""Toutes les pièces de carrosserie de l'Orvane 1er, découpées dans la tôle."""
import numpy as np
import shapely
from forme import (Courbe, X_AV, X_AR, R_PNEU, R_PASSAGE, smax, smin)
from decoupe import Contour, inter, sauf

DEG = 180 / np.pi


def ay(p):
    return np.sqrt(p[..., 1] ** 2 + 1e-8)


def X(p):
    return p[..., 0]


def Z(p):
    return p[..., 2]


def phi(p):   # angle autour du nez, ramené en mètres (1 degré ~ 15,7 mm)
    return np.arctan2(ay(p), np.maximum(X(p) - 1.30, 1e-3)) * DEG * .0157


def psi(p):   # angle autour de la poupe (1 degré ~ 17 mm)
    return np.arctan2(ay(p), np.maximum(-X(p) - 1.35, 1e-3)) * DEG * .0170


def av(pts):
    return [(a * .0157, z) for a, z in pts]


def ar(pts):
    return [(a * .0170, z) for a, z in pts]


def sym(pts):
    """Contour donné pour y >= 0, fermé par symétrie."""
    return pts + [(-u, z) for u, z in pts[::-1] if u > 0]


def non(f):
    return lambda p: -f(p)


# --- Lignes de coupe -----------------------------------------------------------------------------------------------
bord_capot = Courbe([(.7, .712), (1.0, .722), (1.35, .728), (1.65, .718), (1.85, .704), (2.0, .676), (2.1, .640), (2.2, .575)], .08)
nez_capot = Courbe(av([(0, .702), (12, .702), (22, .704), (30, .714), (36, .730), (42, .738), (50, .738), (70, .72)]), .02)
milieu_phare = Courbe(av([(0, .80), (24, .80), (31, .78), (33.5, .690), (40, .690), (50, .735), (60, .785), (66, .806), (75, .83)]), .012)
coupe_pc_av = Courbe([(.40, 1.665), (.54, 1.672), (.65, 1.700), (.78, 1.735), (.9, 1.76)], .03)     # x selon z
porte_av = Courbe([(.10, .82), (.17, .845), (.25, .872), (.35, .897), (.5, .915), (.7, .912), (.85, .880), (.95, .832), (1.05, .75)], .03)
milieu = Courbe([(.1, -.095), (.6, -.090), (.97, -.100), (1.15, -.128), (1.4, -.175)], .05)
porte_ar = Courbe([(1.25, -1.20), (1.1, -1.175), (1.0, -1.150), (.85, -1.095), (.7, -1.015), (.55, -.925), (.4, -.825), (.3, -.750), (.2, -.665), (.1, -.58)], .025)
ceinture = Courbe([(1.1, .965), (.8, .980), (.4, .990), (0, 1.002), (-.5, 1.018), (-1.0, 1.048), (-1.3, 1.074), (-1.46, 1.092), (-1.7, 1.12)], .05)
bas_porte = Courbe([(1.0, .243), (0, .250), (-.8, .262)], .1)
bord_toit = Courbe([(.4, .535), (.1, .556), (-.4, .570), (-.9, .556), (-1.3, .515), (-1.6, .48)], .08)
bord_malle = Courbe([(-1.7, .622), (-1.9, .612), (-2.1, .592), (-2.3, .562), (-2.4, .556)], .05)
coupe_pc_ar = Courbe([(.35, -1.70), (.48, -1.705), (.6, -1.755), (.72, -1.865), (.82, -2.02), (.9, -2.12)], .02)
milieu_feu = Courbe(ar([(0, .81), (28, .81), (33, .822), (38, .855), (45, .885), (54, .930), (60, .955), (70, .98)]), .012)

phare = Contour(av([(29.0, .632), (29.6, .7115), (36, .7285), (42, .744), (50, .783), (58, .804), (66.5, .818), (65, .785), (60, .742), (53, .690), (45, .652), (37, .628)]), .010)
calandre = Contour(sym([(0, .674), (.30, .676), (.485, .684), (.500, .667), (.458, .604), (.41, .588), (.20, .580), (0, .578)]), .012)
bandeau = Contour(sym([(0, .548), (.20, .550), (.42, .557), (.50, .568), (.585, .545), (.640, .505), (.615, .462), (.50, .447), (.2, .434), (0, .432)]), .012)
prise = Contour(sym([(0, .418), (.20, .420), (.50, .433), (.595, .446), (.545, .325), (.480, .268), (.40, .252), (0, .248)]), .014)
bouche = Contour(list(shapely.unary_union([bandeau.poly, prise.poly]).buffer(.02).buffer(-.02).exterior.coords)[:-1], .010)
antibrouillard = Contour(av([(33.0, .285), (35.5, .345), (44, .392), (52, .425), (55, .405), (52, .335), (45, .298), (38, .280)]), .014)

vitres = Contour([(.715, .972), (.655, 1.010), (.48, 1.098), (.31, 1.186), (.145, 1.262), (-.05, 1.314), (-.28, 1.341), (-.52, 1.342),
                  (-.77, 1.322), (-1.0, 1.278), (-1.22, 1.208), (-1.40, 1.135), (-1.475, 1.093), (-1.46, 1.074),
                  (-1.30, 1.056), (-1.0, 1.028), (-.5, .998), (0, .982), (.4, .970), (.62, .964)], .010, lisse=True)
pare_brise = Contour(sym([(0, .984), (.40, .986), (.62, .992), (.700, 1.000), (.690, 1.035), (.640, 1.170), (.590, 1.290), (.562, 1.350),
                          (.525, 1.378), (.3, 1.390), (0, 1.394)]), .035)
lunette = Contour(sym([(0, 1.122), (.35, 1.126), (.52, 1.134), (.585, 1.152), (.578, 1.200), (.535, 1.305), (.505, 1.345), (.46, 1.362), (.25, 1.372), (0, 1.375)]), .035)

feux = Contour(sym(ar([(0, .990), (22, .990), (40, .988), (50, .984), (58, .976), (62.5, .962), (58, .934), (51, .894), (44, .858), (37, .832), (29, .828), (22, .862), (15, .896), (0, .900)])), .008)
diffuseur = Contour(sym(ar([(0, .400), (20, .398), (27, .372), (33, .335), (39.5, .325), (42.5, .270), (43, .05), (0, .05)])), .015)
niche = Contour(sym([(0, .672), (.185, .672), (.215, .655), (.235, .475), (.220, .462), (0, .462)]), .014)


# --- Champs --------------------------------------------------------------------------------------------------------
def c_capot(p):
    return smax(nez_capot(phi(p)) - Z(p), ay(p) - bord_capot(X(p)), .06)


def arriere_capot(p):
    return (1.005 - .105 * (ay(p) / .7) ** 2) - X(p)


def c_roue_av(p):
    return R_PASSAGE - np.hypot(X(p) - X_AV, Z(p) - R_PNEU)


def c_roue_ar(p):
    return R_PASSAGE - np.hypot(X(p) - X_AR, Z(p) - R_PNEU)


def devant(f, x0):   # contour vu de face, valable seulement à l'avant
    return lambda p: f(p) + 2 * np.clip(x0 - X(p), 0, .5)


def derriere(f, x0):
    return lambda p: f(p) + 2 * np.clip(X(p) - x0, 0, .5)


c_phare = devant(lambda p: phare(phi(p), Z(p)), 1.45)
c_calandre = devant(lambda p: calandre(p[..., 1], Z(p)), 1.6)
c_bouche = devant(lambda p: bouche(p[..., 1], Z(p)), 1.6)
c_prise = devant(lambda p: prise(p[..., 1], Z(p)), 1.6)
c_brouillard = devant(lambda p: antibrouillard(phi(p), Z(p)), 1.6)
c_feux = derriere(lambda p: feux(np.sign(p[..., 1]) * psi(p), Z(p)), -1.7)
c_diffuseur = derriere(lambda p: diffuseur(np.sign(p[..., 1]) * psi(p), Z(p)), -1.8)
c_niche = derriere(lambda p: niche(p[..., 1], Z(p)), -1.8)


def c_vitres(p):
    return vitres(X(p), Z(p)) + 2 * np.clip(.45 - ay(p), 0, .5)


c_pare_brise = devant(lambda p: pare_brise(p[..., 1], Z(p)), .05)
c_lunette = derriere(lambda p: lunette(p[..., 1], Z(p)), -1.0)


def c_toit(p):
    return smax(ay(p) - bord_toit(X(p)), 1.25 - Z(p), .03)      # entre les deux gouttières


def c_malle(p):
    v = smax(smax(ay(p) - bord_malle(X(p)), .742 - Z(p), .05), X(p) + 1.845 - .06 * (ay(p) / .6) ** 2, .05)
    return v


def c_pc_av(p):   # zone du pare-chocs avant
    return smax(coupe_pc_av(Z(p)) - X(p), Z(p) - milieu_phare(phi(p)), .02)


def c_pc_ar(p):
    return smax(X(p) - coupe_pc_ar(Z(p)), Z(p) - milieu_feu(psi(p)), .02)


def bas_av(p):
    return .212 + .02 * np.clip((ay(p) - .6) / .3, 0, 1) - Z(p)


def trappe(p):
    return np.hypot(X(p) + 1.43, Z(p) - .905) - .086


def sous(c):   # sous la courbe (fonction de x)
    return lambda p: Z(p) - c(X(p))


def sur(c):
    return lambda p: c(X(p)) - Z(p)


def avant_de(c):   # x plus grand que la courbe (fonction de z)
    return lambda p: c(Z(p)) - X(p)


def arriere_de(c):
    return lambda p: X(p) - c(Z(p))


def plancher(p):
    return .176 - Z(p)


def coque_haute(p):
    """Côté de caisse : aile arrière sous la ceinture, montants et brancards au-dessus."""
    return smin(X(p) - porte_ar(Z(p)), ceinture(X(p)) - Z(p), .02)


def zone_vitree(p):   # tout ce qui est au-dessus de la ceinture, dans la largeur de l'habitacle
    return ceinture(X(p)) - Z(p)


def c_auvent(p):
    return smax(smax(ay(p) - .725, Z(p) - 1.03, .02), .80 - X(p), .02)


def pieces():
    """nom -> (champ, matière, réglages)"""
    P = {}
    P['capot'] = (inter(c_capot, arriere_capot, r=.03), 'peinture', dict(fond=.022, filtre=lambda p: p[:, 0] > .8))
    P['toit'] = (inter(c_toit, non(c_pare_brise), non(c_lunette)), 'peinture', dict(filtre=lambda p: p[:, 2] > 1.2, jeu=.004))
    P['malle'] = (inter(c_malle, non(c_feux), non(c_lunette)), 'peinture', dict(filtre=lambda p: p[:, 0] < -1.7, fond=.02))
    P['pare_chocs_av'] = (inter(c_pc_av, non(c_capot), non(c_phare), non(c_calandre), non(c_bouche), non(c_brouillard),
                                c_roue_av, bas_av), 'peinture', dict(filtre=lambda p: p[:, 0] > 1.5, fond=.03))
    P['lame_av'] = (inter(non(bas_av), lambda p: coupe_pc_av(Z(p)) - X(p) - .02, c_roue_av, plancher), 'noir_satin',
                    dict(filtre=lambda p: p[:, 0] > 1.5))
    P['pare_chocs_ar'] = (inter(c_pc_ar, non(c_malle), non(c_feux), non(c_diffuseur), non(c_niche), c_roue_ar, plancher), 'peinture',
                          dict(filtre=lambda p: p[:, 0] < -1.5, fond=.03))
    P['diffuseur'] = (inter(c_diffuseur, plancher), 'noir_satin', dict(filtre=lambda p: p[:, 0] < -1.6))
    P['fond_plaque'] = (inter(c_niche), 'noir_satin', dict(filtre=lambda p: p[:, 0] < -1.8, enfonce=.016, fond=0))
    vt = lambda p: c_vitres(p) + .013
    divise = lambda z: -1.085 + (z - 1.04) * .42
    V = dict(vitre_av=inter(vt, avant_de(lambda z: milieu(z) + .028)),
             vitre_ar=inter(vt, arriere_de(lambda z: milieu(z) - .028), avant_de(lambda z: divise(z) + .011)),
             vitre_custode=inter(vt, arriere_de(lambda z: divise(z) - .011)))
    for c in 'GD':
        P['aile_av_' + c] = (inter(non(c_capot), non(c_phare), non(c_auvent),
                                   lambda p: smin(X(p) - coupe_pc_av(Z(p)), milieu_phare(phi(p)) - Z(p), .02),
                                   avant_de(porte_av), c_roue_av, sur(bas_porte), sous(ceinture)), 'peinture',
                             dict(cote=c, filtre=lambda p: p[:, 0] > .6))
        P['porte_av_' + c] = (inter(arriere_de(porte_av), avant_de(milieu), sur(bas_porte), sous(ceinture), non(c_vitres), r=.012), 'peinture',
                              dict(cote=c, filtre=lambda p: (np.abs(p[:, 0] - .4) < .7) & (p[:, 2] < 1.1)))
        P['porte_ar_' + c] = (inter(arriere_de(milieu), avant_de(porte_ar), sur(bas_porte), sous(ceinture), non(c_vitres), c_roue_ar, r=.012), 'peinture',
                              dict(cote=c, filtre=lambda p: (np.abs(p[:, 0] + .6) < .8) & (p[:, 2] < 1.2)))
        ch = [coque_haute, non(c_vitres), c_roue_ar, non(c_toit), non(c_pare_brise), non(c_lunette), non(c_malle), non(c_pc_ar), non(c_feux),
              non(c_auvent), plancher, lambda p: X(p) - 1.02, lambda p: .30 - ay(p)]
        if c == 'D':
            ch.append(non(trappe))
        P['cote_caisse_' + c] = (inter(*ch), 'peinture', dict(cote=c, filtre=lambda p: p[:, 0] < 1.1))
        P['bas_caisse_' + c] = (inter(non(sur(bas_porte)), plancher, c_roue_av, c_roue_ar), 'peinture',
                                dict(cote=c, filtre=lambda p: (np.abs(p[:, 0]) < 1.2) & (p[:, 2] < .4) & (np.abs(p[:, 1]) > .5)))
        P['phare_verre_' + c] = (inter(c_phare), 'verre_phare', dict(cote=c, jeu=.001, r=.001, fond=.006, filtre=lambda p: p[:, 0] > 1.4))
        P['feu_aile_' + c] = (inter(c_feux, non(c_malle)), 'verre_feu', dict(cote=c, jeu=.001, r=.001, fond=.006, filtre=lambda p: p[:, 0] < -1.6))
        for k, f in V.items():
            P[k + '_' + c] = (f, 'vitre', dict(cote=c, jeu=0, r=.0008, enfonce=.0035, fond=.004, filtre=lambda p: (p[:, 2] > .9) & (np.abs(p[:, 1]) > .4)))
        P['joint_vitres_' + c] = (inter(c_vitres, *[sauf(f) for f in V.values()]), 'noir_brillant',
                                  dict(cote=c, jeu=.0005, r=.0015, enfonce=.0015, filtre=lambda p: (p[:, 2] > .9) & (np.abs(p[:, 1]) > .4)))
    P['trappe_essence'] = (inter(trappe), 'peinture', dict(cote='D', filtre=lambda p: (p[:, 0] < -1.2) & (p[:, 0] > -1.7)))
    P['feu_malle'] = (inter(c_feux, c_malle), 'verre_feu', dict(jeu=.001, r=.001, fond=.006, filtre=lambda p: p[:, 0] < -1.7))
    P['pare_brise'] = (inter(c_pare_brise), 'vitre', dict(jeu=.003, r=.001, enfonce=.002, fond=.005, filtre=lambda p: p[:, 0] > -.1))
    P['lunette'] = (inter(c_lunette), 'vitre', dict(jeu=.003, r=.001, enfonce=.002, fond=.005, filtre=lambda p: p[:, 0] < -.9))
    P['auvent'] = (inter(non(arriere_capot), non(c_pare_brise), c_auvent), 'noir_mat',
                   dict(enfonce=.006, filtre=lambda p: (p[:, 0] > .6) & (p[:, 2] < 1.1)))
    P['bandeau_av'] = (inter(c_bouche, non(c_prise)), 'noir_satin', dict(enfonce=.004, fond=.03, filtre=lambda p: p[:, 0] > 1.7))
    return P
