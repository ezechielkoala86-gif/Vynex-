"""Habitacle : sièges, planche de bord, volant, console. Le nom ORVANE est brodé ou gravé sur chaque élément."""
import numpy as np
from outils import (R, T, appliquer, boite, cyl, fusion, n_seg, objet, prisme, repere, rond, texte, tourner, tube)

C = 'Interieur'


def O(nom, vf, mat, **k):
    return objet(nom, vf, mat, C, lisse=50, **k)


def nom(n, s, h, m, mat='alu', relief=.0012, **k):
    return texte('Nom.' + n, s, h, m, relief, mat, C, **k)


def siege(n, x, y):
    a = T(x, y, 0)
    ass = a @ T(0, 0, .335) @ R('Y', -8)
    dos = a @ T(-.235, 0, .390) @ R('Y', -20)
    O(f'Siege.{n}.assise', fusion(appliquer(boite(.47, .30, .13, .045, 4), ass)), 'cuir_rouge')
    O(f'Siege.{n}.bords', fusion(*[appliquer(boite(.49, .115, .165, .050, 4, (0, s * .195, .018)), ass) for s in (1, -1)]), 'cuir')
    O(f'Siege.{n}.dossier', appliquer(boite(.125, .30, .60, .050, 4, (0, 0, .300)), dos), 'cuir_rouge')
    O(f'Siege.{n}.maintien', fusion(*[appliquer(boite(.185, .110, .52, .050, 4, (.022, s * .195, .265)), dos) for s in (1, -1)],
                                    appliquer(boite(.115, .44, .16, .050, 4, (0, 0, .570)), dos), appliquer(boite(.05, .46, .60, .02, 3, (-.055, 0, .30)), dos)), 'cuir')
    O(f'Siege.{n}.tete', fusion(appliquer(boite(.105, .27, .175, .045, 4, (.010, 0, .745)), dos), *[appliquer(cyl(.007, .62, .72, 12, 'Z'), dos @ T(0, s * .07, 0)) for s in (1, -1)]), 'cuir')
    nom(f'siege.{n}.tete', 'ORVANE', .024, dos @ repere((.0628, 0, .750), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'rouge_etrier')
    nom(f'siege.{n}.dossier', 'ORVANE 1er', .024, dos @ repere((.0632, 0, .455), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'blanc')
    nom(f'siege.{n}.arriere', 'ORVANE', .030, dos @ repere((-.0805, 0, .47), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'blanc')


def banquette():
    ass = T(-.93, 0, .385) @ R('Y', -6)
    dos = T(-1.17, 0, .430) @ R('Y', -26)
    O('Banquette.assise', fusion(*[appliquer(boite(.47, .40, .15, .045, 4, (0, y, 0)), ass) for y in (-.415, 0, .415)]), 'cuir')
    O('Banquette.dossier', fusion(*[appliquer(boite(.13, .40, .56, .045, 4, (0, y, .28)), dos) for y in (-.415, 0, .415)]), 'cuir')
    O('Banquette.tetes', fusion(*[appliquer(boite(.09, .24, .14, .040, 4, (.0, y, .615)), dos) for y in (-.415, .415)]), 'cuir')
    for y in (-.415, .415):
        nom(f'banquette.tete.{y}', 'ORVANE', .020, dos @ repere((.0452, y, .615), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'rouge_etrier')
    nom('banquette', 'ORVANE 1er', .026, dos @ repere((.0652, 0, .40), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'blanc')


def volant(x, y, z):
    m = T(x, y, z) @ R('Y', -24)
    a = np.arange(n_seg(72, 28)) * 2 * np.pi / n_seg(72, 28)
    # jante du volant légèrement méplate en bas
    pts = np.stack([0 * a, .182 * np.sin(a), np.maximum(.182 * np.cos(a), -.158)], -1)
    O('Volant.jante', appliquer(tube(pts, .0155, 16, lisse=False, ferme=True), m), 'cuir')
    O('Volant.branches', appliquer(fusion(*[tube([(.018, 0, 0), (.010, .09 * np.sin(b), .09 * np.cos(b)), (0, .172 * np.sin(b), .172 * np.cos(b))], [.018, .013, .011], 12, 10) for b in (np.pi / 2, -np.pi / 2, np.pi)]), m), 'alu')
    O('Volant.moyeu', appliquer(tourner([(-.022, 0), (-.022, .040), (-.016, .056), (.010, .060), (.040, .045), (.200, .035)], 40, 'X'), m), 'cuir')
    nom('volant', 'ORVANE', .0125, m @ repere((-.0222, 0, .006), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'chrome')
    nom('volant.1er', '1er', .0095, m @ repere((-.0222, 0, -.018), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'rouge_etrier')


def construire():
    for n, y in (('conducteur', .365), ('passager', -.365)):
        siege(n, -.02, y)
    banquette()
    pl = rond([(.56, .60), (.60, .80), (.535, .875), (.56, .915), (.70, .940), (.84, .925), (.84, .55), (.62, .55)], .012)
    O('Planche.corps', appliquer(prisme(pl, -.70, .70, .010, 'Z', 3), repere((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))), 'cuir')
    O('Planche.filet', boite(.006, 1.36, .008, .002, centre=(.566, 0, .795)), 'alu')
    O('Planche.compteurs', appliquer(boite(.020, .30, .105, .008), T(.548, .365, .905) @ R('Y', -18)), 'noir_brillant')
    O('Planche.ecran', appliquer(boite(.014, .25, .145, .008), T(.548, 0, .885) @ R('Y', -14)), 'noir_brillant')
    ec = T(.548, 0, .885) @ R('Y', -14)
    nom('planche.ecran', 'ORVANE 1er', .0145, ec @ repere((-.0072, 0, .022), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'trace_blanche', .0004)
    nom('planche.ecran.v8', 'V8  6.1 L', .0095, ec @ repere((-.0072, 0, -.018), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'led_rouge', .0004)
    co = T(.548, .365, .905) @ R('Y', -18)
    for y in (-.085, .085):
        O(f'Planche.cadran.{y}', appliquer(tourner([(-.0105, .040), (-.0135, .042), (-.0135, .038), (-.0105, .037)], 48, 'X', ferme=True), co @ T(0, y, 0)), 'led_rouge')
        O(f'Planche.aiguille.{y}', appliquer(boite(.001, .003, .032, 0, centre=(-.0118, 0, .014)), co @ T(0, y, 0) @ R('X', 130)), 'trace_blanche')
    nom('planche.compteurs', 'ORVANE', .0085, co @ repere((-.0102, 0, .006), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'trace_blanche', .0004)
    nom('planche.passager', 'ORVANE 1er', .024, repere((.575, -.365, .735), (0, -1, 0), (.196, 0, .98), (-.98, 0, .196)), 'alu', .0025)
    volant(.335, .365, .815)
    O('Console', fusion(boite(.95, .23, .30, .035, 4, (.10, 0, .335)), boite(.32, .21, .10, .035, 4, (-.17, 0, .515))), 'cuir')
    O('Levier.pommeau', appliquer(tourner([(-.022, .010), (-.016, .022), (.008, .026), (.024, .018), (.030, 0)], 32, 'Z'), T(.385, 0, .690)), 'cuir')
    nom('console', 'ORVANE', .018, repere((-.17, 0, .5652), (0, -1, 0), (1, 0, 0), (0, 0, 1)), 'alu')
    O('Retroviseur_interieur', appliquer(boite(.028, .235, .062, .014, 3), T(.395, 0, 1.225) @ R('Y', -8)), 'noir_satin')
    for s, c in ((1, 'G'), (-1, 'D')):
        O(f'Seuil.{c}', boite(.80, .075, .012, .004, centre=(.36, s * .745, .262)), 'alu')
        nom(f'seuil.{c}', 'ORVANE 1er', .028, repere((.36, s * .745, .2682), (-s, 0, 0), (0, -s, 0), (0, 0, 1)), 'rouge_etrier')
        O(f'Panneau_porte.{c}', fusion(boite(.86, .030, .52, .014, 3, (.40, s * .775, .600)), boite(.36, .055, .045, .018, 3, (.30, s * .745, .690))), 'cuir')
        nom(f'panneau_porte.{c}', 'ORVANE', .028, repere((.40, s * .7598, .800), (s, 0, 0), (0, 0, 1), (0, -s, 0)), 'alu')
