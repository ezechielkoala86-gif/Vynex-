"""Châssis : coque intérieure, plancher, passages de roue, transmission, suspension, échappement, refroidissement."""
import numpy as np
import bpy
import outils
import panneaux as pn
from decoupe import Tole, inter
from details import _piece
from forme import R_PASSAGE, R_PNEU, VOIE, X_AR, X_AV
from outils import (R, T, appliquer, boite, cyl, fusion, n_seg, objet, prisme, repere, rond, texte, tourner, tube, vide)

C = 'Chassis'
XM, ZM = 1.36, .345          # centre du moteur


def O(nom, vf, mat, **k):
    return objet(nom, vf, mat, k.pop('c', C), **k)


def nom_plat(nom, s, h, m, mat='alu', relief=.002, c=C, **k):
    return texte('Nom.' + nom, s, h, m, relief, mat, c, **k)


DESSUS = lambda x, y, z: repere((x, y, z), (0, 1, 0), (-1, 0, 0), (0, 0, 1))      # se lit depuis l'avant de la voiture


def passages():
    for x in (X_AV, X_AR):
        for s in (1, -1):
            a = np.radians(np.linspace(-12, 192, n_seg(48, 20)))
            r = R_PASSAGE + .006
            v, k = [], len(a)
            for y, rr in ((.888, r), (.52, r), (.50, r - .02), (.50, .10)):
                v.append(np.stack([x + rr * np.cos(a), 0 * a + s * y, R_PNEU + rr * np.sin(a)], -1))
            f = [[i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(3) for j in range(k - 1)]
            O(f'Passage_roue.{x:.2f}.{s}', (np.concatenate(v), f), 'noir_mat')


def ressort(x, y, z0, z1, r=.052, tours=6):
    t = np.linspace(0, tours * 2 * np.pi, n_seg(200, 70))
    return tube(np.stack([x + r * np.cos(t), y + r * np.sin(t), z0 + (z1 - z0) * t / t[-1]], -1), .0062, 10, lisse=False)


def suspension():
    for x, ax, z1 in ((X_AV, 'AV', .775), (X_AR, 'AR', .745)):
        for s, c in ((1, 'G'), (-1, 'D')):
            y = s * .575
            O(f'Suspension.ressort.{ax}{c}', ressort(x, y, .47, z1 - .03), 'rouge_etrier')
            O(f'Suspension.amortisseur.{ax}{c}', fusion(appliquer(cyl(.026, .22, .50, 24, 'Z', .003), T(x, y)), appliquer(cyl(.011, .50, z1, 16, 'Z'), T(x, y)),
                                                        appliquer(cyl(.062, .462, .470, 32, 'Z'), T(x, y)), appliquer(cyl(.066, z1 - .03, z1 - .012, 32, 'Z', .003), T(x, y))), 'jaune')
            nom_plat(f'suspension.{ax}{c}', 'ORVANE', .012, None, 'noir_mat', .0008, lmax=.006,
                     fonction=lambda u, v, w, x=x, y=y, s=s: np.stack([x - s * (.026 + w) * np.sin(v / .026), y + s * (.026 + w) * np.cos(v / .026), .36 + u], -1))
            for z, dz in ((.215, .0), (.42, .02)):
                for dx in (-.17, .13):
                    O(f'Suspension.bras.{ax}{c}{z}{dx}', tube([(x + dx, s * .36, z + .02 + dz), (x + dx * .5, s * .53, z + .008), (x, s * .66, z)], [.017, .015, .018], 14, 12), 'alu_brut')
            O(f'Suspension.porte_fusee.{ax}{c}', appliquer(boite(.070, .050, .27, .015), T(x, s * .672, .315)), 'alu_brut')
            O(f'Suspension.moyeu.{ax}{c}', appliquer(cyl(.048, .645, .79, 32, 'Y'), T(x, 0, R_PNEU) if s > 0 else T(x, 0, R_PNEU) @ R('Z', 180)), 'acier')
        O(f'Suspension.barre.{ax}', tube([(x - .20, -.60, .27), (x - .24, -.45, .235), (x - .24, .45, .235), (x - .20, .60, .27)], .012, 12, 40), 'acier')


def transmission():
    cl = [(XM - .284, .168), (XM - .300, .172), (XM - .335, .172), (XM - .345, .160), (XM - .440, .100), (XM - .450, .096), (XM - .700, .092), (XM - .710, .080),
          (XM - .900, .062), (XM - .930, .045), (XM - .960, .045)]
    O('Boite.carter', appliquer(tourner(cl[::-1], 64, 'X'), T(0, 0, ZM)), 'alu_brut')
    O('Boite.nervures', fusion(*[appliquer(boite(.36, .006, .012, .002), T(XM - .52, 0, ZM) @ R('X', a) @ T(0, 0, .096)) for a in range(0, 360, 30)]), 'alu_brut')
    O('Boite.carter_huile', boite(.30, .19, .05, .012, centre=(XM - .58, 0, ZM - .100)), 'noir_satin')
    for s in (1, -1):
        nom_plat(f'boite.{s}', 'ORVANE', .026, None, 'chrome', .0060, lmax=.02,
                 fonction=lambda u, v, w, s=s: np.stack([XM - .575 - s * u, s * (.093 + w) * np.cos(v / .093 + .14), ZM + (.093 + w) * np.sin(v / .093 + .14)], -1))
        nom_plat(f'boite.8r.{s}', '8 RAPPORTS', .010, None, 'chrome', .0040, lmax=.02,
                 fonction=lambda u, v, w, s=s: np.stack([XM - .575 - s * u, s * (.093 + w) * np.cos(v / .093 - .22), ZM + (.093 + w) * np.sin(v / .093 - .22)], -1))
    O('Levier', tube([(.42, 0, .44), (.40, 0, .56), (.39, 0, .66)], [.012, .009, .009], 14, 10), 'chrome', c='Interieur')
    x0, x1 = XM - .955, X_AR + .16
    O('Arbre.transmission', fusion(appliquer(cyl(.036, x1, x0, 40), T(0, 0, ZM - .010)), appliquer(cyl(.048, x1 - .01, x1 + .05, 32), T(0, 0, ZM - .010)),
                                   appliquer(cyl(.048, x0 - .05, x0 + .01, 32), T(0, 0, ZM - .010))), 'acier')
    nom_plat('arbre', 'ORVANE 1er', .018, None, 'blanc', .0006, lmax=.01,
             fonction=lambda u, v, w: np.stack([-.40 - u, (.036 + w) * np.cos(v / .036 + .3), ZM - .010 + (.036 + w) * np.sin(v / .036 + .3)], -1))
    O('Pont.arriere', fusion(appliquer(tourner([(-.13, .05), (-.12, .085), (-.05, .115), (.05, .115), (.10, .08), (.155, .045)], 48, 'X'), T(X_AR, 0, R_PNEU)),
                             appliquer(cyl(.055, -.19, .19, 40, 'Y', .006), T(X_AR, 0, R_PNEU))), 'alu_brut')
    nom_plat('pont', 'ORVANE', .022, repere((X_AR - .1302, 0, R_PNEU), (0, -1, 0), (0, 0, 1), (-1, 0, 0)) @ np.diag([.6, .8, 1, 1]), 'chrome', .002)
    for s in (1, -1):
        O(f'Arbre.roue.{s}', appliquer(cyl(.0175, .17, .66, 24, 'Y'), T(X_AR, 0, R_PNEU) if s > 0 else T(X_AR, 0, R_PNEU) @ R('Z', 180)), 'acier')
        for y in (.23, .60):
            O(f'Arbre.soufflet.{s}{y}', appliquer(tourner([(y - .045, .022), (y - .035, .040), (y - .022, .032), (y - .010, .045), (y + .004, .036), (y + .018, .050), (y + .030, .050)], 32, 'Y'),
                                                  T(X_AR, 0, R_PNEU) if s > 0 else T(X_AR, 0, R_PNEU) @ R('Z', 180)), 'caoutchouc')


def echappement():
    for s, c in ((1, 'G'), (-1, 'D')):
        x0 = XM - .255 - .13
        p = [(x0 + .02, s * .245, ZM - .105), (x0 - .10, s * .235, .235), (.55, s * .190, .222), (.10, s * .150, .222), (-.55, s * .185, .222), (-.98, s * .230, .235),
             (-1.35, s * .270, .225), (-1.62, s * .40, .245), (-1.74, s * .50, .270)]
        O(f'Echappement.ligne.{c}', tube(p, .0318, 24, 90), 'inox')
        O(f'Echappement.catalyseur.{c}', appliquer(tourner([(-.16, .034), (-.12, .055), (.10, .055), (.14, .034)], 40, 'X'), T(.72, s * .213, .228)), 'inox')
        sil = appliquer(prisme(rond([(-.125, -.070), (.125, -.070), (.125, .070), (-.125, .070)], .045), -.165, .165, .010, 'X', 3), T(-1.885, s * .515, .270))
        O(f'Echappement.silencieux.{c}', sil, 'inox')
        nom_plat(f'silencieux.{c}', 'ORVANE V8', .022, repere((-1.885, s * .515, .3402), (0, -1, 0), (1, 0, 0), (0, 0, 1)) @ np.diag([.85, 1, 1, 1]), 'noir_mat', .001)
        nom_plat(f'catalyseur.{c}', 'ORVANE', .014, None, 'noir_mat', .0008, lmax=.01,
                 fonction=lambda u, v, w, s=s: np.stack([.71 - s * u, s * .213 + s * (.055 + w) * np.cos(v / .055), .228 + (.055 + w) * np.sin(v / .055)], -1))
    O('Echappement.croisement', tube([(.12, -.150, .222), (.10, 0, .222), (.08, .150, .222)], .030, 20, 10), 'inox')


def compartiment():
    # refroidissement
    O('Radiateur.faisceau', boite(.040, .96, .36, .003, centre=(1.955, 0, .465)), 'alu_brut')
    n = n_seg(40, 12)
    O('Radiateur.ailettes', fusion(*[boite(.004, .95, .0035, 0, centre=(1.977, 0, .30 + .33 * k / n)) for k in range(n)]), 'noir_satin')
    O('Radiateur.boites', fusion(boite(.055, .060, .40, .012, centre=(1.955, .50, .465)), boite(.055, .060, .40, .012, centre=(1.955, -.50, .465))), 'noir_satin')
    O('Echangeur', boite(.045, .84, .135, .006, centre=(2.040, 0, .338)), 'alu')
    O('Echangeur.ailettes', fusion(*[boite(.003, .82, .0030, 0, centre=(2.064, 0, .280 + .0115 * k)) for k in range(11)]), 'noir_satin')
    nom_plat('echangeur', 'ORVANE', .070, repere((2.066, 0, .338), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'blanc', .003, espace=1.25)
    nom_plat('radiateur', 'ORVANE', .030, repere((1.978, 0, .600), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'blanc', .003, espace=1.3)
    for s in (1, -1):
        O(f'Ventilateur.{s}', appliquer(fusion(tourner([(-.02, .150), (-.02, .158), (.012, .158), (.012, .150)], 48, 'X', ferme=True), cyl(.045, -.030, .010, 32, 'X', .004),
                                                *[appliquer(boite(.004, .044, .108, .001), R('X', k * 360 / 9) @ T(-.004, 0, .096) @ R('Z', 28)) for k in range(9)]),
                                         T(1.905, s * .235, .465)), 'noir_satin')
        nom_plat(f'ventilateur.{s}', 'ORVANE', .0105, repere((1.8748, s * .235, .465), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'alu', .001)
    O('Durite.haute', tube([(XM + .300, -.105, ZM + .215), (1.72, -.16, .600), (1.80, -.34, .625), (1.94, -.48, .610)], .021, 20, 30), 'caoutchouc')
    O('Durite.basse', tube([(XM + .290, .05, ZM + .02), (1.75, .20, .33), (1.84, .40, .31), (1.94, .49, .32)], .021, 20, 30), 'caoutchouc')
    O('Traverse', prisme(rond([(1.90, -.60), (2.09, -.52), (2.135, 0), (2.09, .52), (1.90, .60), (1.875, 0)], .02), .690, .698, .002), 'noir_satin')
    nom_plat('traverse', 'ORVANE 1er', .034, DESSUS(2.015, 0, .698), 'lettre', .003, espace=1.2)
    # admission d'air
    O('Boite_air', boite(.27, .25, .15, .025, 4, (1.790, .405, .640)), 'noir_satin')
    O('Boite_air.couvercle', boite(.255, .235, .030, .012, 3, (1.790, .405, .725)), 'rouge_moteur')
    nom_plat('boite_air', 'ORVANE', .024, DESSUS(1.790, .405, .740), 'lettre', .003)
    nom_plat('boite_air.v8', 'V8', .020, DESSUS(1.835, .405, .740), 'lettre', .003)
    O('Conduit_air', tube([(1.80, .30, .690), (1.80, .17, .702), (1.755, .04, .702), (XM + .275, 0, ZM + .355)], [.050, .050, .049, .048], 28, 28), 'noir_satin')
    # batterie, liquides, freinage
    O('Batterie', boite(.175, .240, .175, .008, 3, (.985, -.520, .705)), 'noir_satin')
    O('Batterie.bornes', fusion(*[appliquer(cyl(.009, .790, .808, 20, 'Z'), T(1.05, y)) for y in (-.60, -.44)]), 'laiton')
    nom_plat('batterie', 'ORVANE', .022, DESSUS(.985, -.520, .7925), 'blanc', .001)
    nom_plat('batterie.v', '12 V  80 Ah', .0105, DESSUS(1.022, -.520, .7925), 'jaune', .001)
    O('Vase_expansion', boite(.15, .17, .13, .030, 4, (1.735, -.415, .665)), 'blanc')
    O('Vase_expansion.bouchon', appliquer(cyl(.024, .728, .752, 32, 'Z', .003), T(1.735, -.415)), 'bleu')
    nom_plat('vase', 'ORVANE', .0145, DESSUS(1.785, -.415, .7302), 'noir_mat', .0012)
    O('Servofrein', fusion(appliquer(tourner([(-.05, .10), (-.04, .118), (.02, .118), (.05, .085), (.06, .04), (.16, .026), (.165, .020)], 48, 'X'), T(.93, .385, .735)),
                           boite(.13, .045, .045, .010, 2, (1.045, .385, .790))), 'noir_satin')
    nom_plat('servofrein', 'ORVANE', .010, DESSUS(1.045, .385, .8125), 'jaune', .001)
    # barre anti-rapprochement
    x = X_AV - .035
    O('Barre', tube([(x, -.575, .800), (x, -.42, .822), (x, 0, .838), (x, .42, .822), (x, .575, .800)], 1., 0, 40, section=[(.030 * np.cos(t), .009 * np.sin(t)) for t in np.arange(20) * np.pi / 10]), 'rouge_etrier')
    nom_plat('barre', 'ORVANE 1er', .026, None, 'blanc', .0012, lmax=.02,
             fonction=lambda u, v, w: np.stack([x - v, u, .8466 + w - .016 * (u / .575) ** 2], -1))
    for s in (1, -1):
        O(f'Barre.platine.{s}', appliquer(cyl(.070, .782, .792, 40, 'Z', .002), T(x + .02, s * .575)), 'rouge_etrier')
        O(f'Barre.ecrous.{s}', fusion(*[appliquer(cyl(.008, .790, .803, 6, 'Z'), T(x + .02 + .052 * np.cos(a), s * .575 + .052 * np.sin(a))) for a in (.5, 2.6, 4.7)]), 'chrome')
    O('Tablier', prisme(rond([(-.70, .20), (.70, .20), (.70, .90), (.40, .930), (-.40, .930), (-.70, .90)], .03), .855, .870, .004, 'X'), 'noir_satin')
    nom_plat('tablier', 'ORVANE', .040, repere((.8702, 0, .850), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'alu', .004, espace=1.2)


def capot(tol):
    """Doublure du capot et charnière : tout ce qui se lève avec le capot."""
    f = dict(filtre=lambda p: p[:, 0] > .8)
    _piece(tol if outils.FIN else Tole(.045), 'Capot.doublure', inter(lambda p: pn.c_capot(p) + .035, lambda p: pn.arriere_capot(p) + .03, r=.04), 'noir_mat', jeu=0, r=.004, enfonce=.020, fond=.010, **f)
    from details import tole

    def dessous(u, v, w):
        q, n = tole(np.stack([1.52 + v, u, 0 * u + .92], -1), (0, 0, -1))
        return q - n * (.031 + w)[:, None]
    nom_plat('capot.doublure', 'ORVANE 1er', .085, None, 'lettre', .004, c='Carrosserie', fonction=dessous, lmax=.03, espace=1.12)
    ch = vide('Capot.charniere', 'Carrosserie', (.985, 0, .950))
    bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o.name.startswith(('Panneau.capot', 'Nom.capot', 'Capot.doublure')):
            o.parent = ch
            o.matrix_parent_inverse = ch.matrix_world.inverted()


def construire(tol):
    gros = Tole(.022 if outils.FIN else .055)       # tôles cachées : une maille large suffit
    _piece(gros, 'Plancher', inter(non_plancher, pn.c_roue_av, pn.c_roue_ar), 'noir_satin', jeu=0, r=.001, fond=.004, filtre=lambda p: p[:, 2] < .30)
    baie = lambda p: np.maximum(pn.c_capot(p) + .01, .93 - pn.X(p))
    _piece(gros, 'Coque.interieure', inter(pn.non(pn.c_vitres), pn.non(pn.c_pare_brise), pn.non(pn.c_lunette), pn.c_roue_av, pn.c_roue_ar, pn.non(baie), pn.non(pn.c_calandre),
                                         pn.non(pn.c_bouche), pn.non(pn.c_brouillard), pn.non(pn.c_phare), pn.non(pn.c_feux), pn.non(pn.c_niche), lambda p: .20 - pn.Z(p)), 'noir_mat', jeu=.006, r=.001, enfonce=.034, fond=0)
    passages()
    suspension()
    transmission()
    echappement()
    compartiment()
    capot(tol)
    O('Reservoir', boite(.42, .95, .19, .040, 4, (-.86, 0, .300)), 'plastique')
    nom_plat('reservoir', 'ORVANE', .040, repere((-.86, 0, .3952), (0, -1, 0), (1, 0, 0), (0, 0, 1)), 'blanc', .002)


def non_plancher(p):
    return pn.Z(p) - .178
