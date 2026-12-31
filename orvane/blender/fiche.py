"""Fiche technique : cotes, masse pièce par pièce, centre de gravité, vérification du nom sur chaque pièce."""
import json
import os

import numpy as np

import forme
import moteur

# Masse estimée de chaque ensemble (kg) et position de son centre (x, z) en mètres.
# Les pièces mobiles du moteur ne sont pas ici : leur masse est calculée d'après leur volume 3D.
ENSEMBLES = [
    ('Coque et soubassement (acier)', 372, -.05, .52), ('Capot (aluminium)', 14, 1.60, .85), ('Portes avant', 58, .42, .68), ('Portes arrière', 50, -.55, .70),
    ('Malle', 15, -2.10, 1.00), ('Ailes et pare-chocs', 34, .15, .55), ('Vitrages', 36, -.25, 1.15), ('Optiques', 17, .40, .78),
    ('Sièges avant', 44, -.12, .55), ('Banquette', 24, -1.05, .60), ('Planche de bord, volant, console', 39, .52, .72), ('Garnitures et insonorisant', 48, -.20, .60),
    ('Accessoires moteur (alternateur, clim, démarreur…)', 31, 1.52, .45), ('Admission et injection', 11, 1.38, .68), ('Collecteurs et échappement', 38, -.55, .25),
    ('Refroidissement et eau (12 L)', 26, 1.88, .47), ('Huile moteur (6,6 L)', 6, 1.36, .20), ('Boîte 8 rapports', 82, .72, .34),
    ('Arbre et pont arrière autobloquant', 57, -1.02, .32), ('Roues et pneus (4)', 92, 0, .327), ('Freins', 58, .10, .327),
    ('Suspension avant et direction', 74, 1.38, .34), ('Suspension arrière et berceau', 66, -1.36, .33), ('Batterie', 19, .985, .70),
    ('Faisceau électrique et calculateurs', 27, .25, .60), ('Réservoir et essence (55 L)', 52, -.86, .30),
]
PLUS_MOTEUR = [('Arbre à cames, soupapes, distribution', 13), ('Visserie et joints du moteur', 9), ('Façade et pompe à eau', 9)]


def bilan(masses):
    lignes = [(k, float(m), x, z) for k, m, x, z in ENSEMBLES]
    bloc = [(k, float(v)) for k, v in masses.items()] + PLUS_MOTEUR
    lignes += [(k, v, 1.36, .43) for k, v in bloc]
    m = np.array([q[1] for q in lignes])
    x, z = (np.sum(m * [q[i] for q in lignes]) / m.sum() for i in (2, 3))
    av = (x - forme.X_AR) / forme.EMPATTEMENT
    return dict(masse=round(m.sum()), masse_moteur=round(sum(v for _, v in bloc) + 31 + 11), repartition_avant=round(av * 100, 1), centre_gravite=[round(x, 3), 0, round(z, 3)],
                detail=[[k, round(v, 1)] for k, v, _, _ in sorted(lignes, key=lambda q: -q[1])])


# Chaque pièce -> début du nom de l'objet texte qui la marque
MARQUES = {
    'Pneus': 'Nom.pneu', 'Jantes': 'Nom.jante', 'Moyeux': 'Nom.moyeu', 'Disques de frein': 'Nom.Frein.AV.G.disque', 'Étriers': 'Nom.Frein.AV.G.etrier',
    'Capot': 'Nom.capot', 'Doublure du capot': 'Nom.capot.doublure', 'Toit': 'Nom.toit', 'Malle': 'Nom.malle', 'Portes avant': 'Nom.porte_av', 'Portes arrière': 'Nom.porte_ar',
    'Ailes avant': 'Nom.aile_av', 'Ailes arrière': 'Nom.aile_ar', 'Bas de caisse': 'Nom.bas_caisse', 'Calandre': 'Nom.calandre', 'Lame avant': 'Nom.lame_av',
    'Pare-chocs arrière': 'Nom.pare_chocs_ar', 'Diffuseur': 'Nom.diffuseur', 'Phares': 'Nom.phare', 'Antibrouillards': 'Nom.antibrouillard', 'Feux': 'Nom.feu',
    'Rétroviseurs': 'Nom.retroviseur', 'Poignées': 'Nom.poignee', 'Trappe à essence': 'Nom.trappe', 'Pare-brise': 'Nom.pare_brise', 'Lunette': 'Nom.lunette',
    'Vitres avant': 'Nom.vitre_av', 'Vitres arrière': 'Nom.vitre_ar', 'Custodes': 'Nom.custode', 'Auvent': 'Nom.auvent', 'Essuie-glaces': 'Nom.essuie_glace', 'Antenne': 'Nom.antenne',
    'Plaque avant': 'Nom.plaque.av', 'Plaque arrière': 'Nom.plaque.ar', 'Sorties d’échappement': 'Nom.echappement', 'Silencieux': 'Nom.silencieux', 'Catalyseurs': 'Nom.catalyseur',
    'Bloc-cylindres': 'Nom.bloc', 'Culasses': 'Nom.culasse', 'Cache-culbuteurs': 'Nom.cache', 'Pistons': 'Nom.piston', 'Bielles': 'Nom.bielle', 'Damper': 'Nom.damper', 'Volant moteur': 'Nom.volant',
    'Carter d’huile': 'Nom.carter', 'Filtre à huile': 'Nom.filtre', 'Bouchon d’huile': 'Nom.bouchon', 'Façade': 'Nom.facade', 'Alternateur': 'Nom.alternateur', 'Compresseur de clim': 'Nom.clim',
    'Démarreur': 'Nom.demarreur', 'Plénum d’admission': 'Nom.plenum', 'Rampes d’injection': 'Nom.rampe', 'Papillon': 'Nom.papillon', 'Collecteurs': 'Nom.collecteur',
    'Boîte de vitesses': 'Nom.boite', 'Arbre de transmission': 'Nom.arbre', 'Pont arrière': 'Nom.pont', 'Amortisseurs': 'Nom.suspension', 'Radiateur': 'Nom.radiateur', 'Échangeur': 'Nom.echangeur',
    'Ventilateurs': 'Nom.ventilateur', 'Boîte à air': 'Nom.boite_air', 'Batterie': 'Nom.batterie', 'Vase d’expansion': 'Nom.vase', 'Servofrein': 'Nom.servofrein', 'Barre anti-rapprochement': 'Nom.barre',
    'Tablier': 'Nom.tablier', 'Traverse': 'Nom.traverse', 'Réservoir': 'Nom.reservoir', 'Sièges avant': 'Nom.siege', 'Banquette': 'Nom.banquette', 'Planche de bord': 'Nom.planche', 'Volant': 'Nom.volant.1er',
    'Console': 'Nom.console', 'Seuils de porte': 'Nom.seuil', 'Panneaux de porte': 'Nom.panneau_porte',
}


def verifier_noms():
    import bpy
    noms = [o.name for o in bpy.data.objects if o.name.startswith('Nom.')]
    manque = [k for k, v in MARQUES.items() if not any(n.startswith(v) for n in noms)]
    return noms, manque


def cotes():
    """Mesure la voiture construite (hors rétroviseurs pour la largeur)."""
    import bpy
    v = []
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith('Panneau.'):
            c = np.empty(len(o.data.vertices) * 3)
            o.data.vertices.foreach_get('co', c)
            v.append(c.reshape(-1, 3))
    v = np.concatenate(v)
    d = v.max(0) - v.min(0)
    return dict(longueur=round(d[0], 3), largeur=round(d[1], 3), hauteur=round(v[:, 2].max(), 3), empattement=forme.EMPATTEMENT)


def annoter(scene, masses, ecrire=True):
    noms, manque = verifier_noms()
    if manque:
        raise SystemExit('Pièces sans le nom ORVANE : ' + ', '.join(manque))
    b, c = bilan(masses), cotes()
    f = dict(nom='ORVANE 1er', **c, **b, moteur='V8 à 90°, plan croisé, 16 soupapes culbutées', cylindree_cm3=round(moteur.CYLINDREE * 1e6), alesage_mm=102., course_mm=94.,
             ordre_allumage='-'.join(map(str, moteur.ALLUMAGE)), pieces_marquees=len(MARQUES), inscriptions=len(noms), pneus='245/40 R18')
    for k, v in f.items():
        if k != 'detail':
            scene['orvane_' + k] = v if not isinstance(v, list) else [float(x) for x in v]
    if ecrire:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fiche-technique.json'), 'w') as h:
            json.dump(f, h, ensure_ascii=False, indent=1)
    print({k: v for k, v in f.items() if k != 'detail'})
