"""La position de conduite : assis sur la selle, mains sur les poignées, pieds sur les repose-pieds."""

import math

import numpy as np

from humain import Pose, deux_os, norme, repere, rot

Y = (0, 1, 0)
# repères relevés sur la moto (voir chassis.py et habillage.py)
CENTRE_POIGNEE = np.array([0.366, 0.315, 1.062])          # côté gauche ; le droit est symétrique
AXE_POIGNEE = norme(np.array([-0.164, 0.986, -0.064]))    # vers l'extérieur
REPOSE_PIED = np.array([-0.272, 0.228, 0.481])            # dessus du repose-pied
DESSUS_SELLE = 0.846

DROIT = {"nom": "droit", "buste": 35, "cou": 16, "tete": -3, "bassin_x": -0.300, "coude": (-0.35, 0.75, -0.70)}
COUCHE = {"nom": "couche", "buste": 64, "cou": 30, "tete": 6, "bassin_x": -0.325, "coude": (-0.10, 0.65, -0.95)}


def miroir(v, s):
    return np.array([v[0], v[1] * s, v[2]])


def _membre(pose, haut, bas, bout, cible, pole, pole_repos):
    """Place un bras ou une jambe : le bout (poignet, cheville) rejoint la cible."""
    h = pose.h
    pose.os(haut)
    racine = pose.P[haut]
    l1 = np.linalg.norm(h.tete[bas] - h.tete[haut])
    l2 = np.linalg.norm(h.tete[bout] - h.tete[bas])
    milieu, atteint = deux_os(racine, cible, l1, l2, pole)
    r_haut = repere(milieu - racine, pole) @ repere(h.tete[bas] - h.tete[haut], pole_repos).T
    r_bas = repere(atteint - milieu, pole) @ repere(h.tete[bout] - h.tete[bas], pole_repos).T
    pose.os(haut, r_haut)
    pose.os(bas, r_bas)
    return np.linalg.norm(atteint - cible)


def _torsion(R, axe, part):
    """La part demandée de la rotation R autour de l'axe (pour vriller l'avant-bras avec la main)."""
    angle = math.acos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if angle < 1e-5:
        return np.eye(3)
    v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (2 * math.sin(angle))
    projete = math.sin(angle / 2) * np.dot(v, axe)
    return rot(axe, part * 2 * math.atan2(projete, math.cos(angle / 2)))


def _main(pose, s, cote, etat):
    """Oriente la main autour de la poignée puis enroule les doigts."""
    h = pose.h
    main, avant_bras = f"hand_{cote}", f"lowerarm_{cote}"
    poignet = h.tete[main]
    doigts = norme(h.tete[f"middle_01_{cote}"] - poignet)
    travers = h.tete[f"index_01_{cote}"] - h.tete[f"pinky_01_{cote}"]
    travers = norme(travers - np.dot(travers, doigts) * doigts)
    paume = norme(np.cross(doigts, travers))
    pouce = h.tete[f"thumb_02_{cote}"] - poignet
    if np.dot(paume, pouce) < 0:
        paume = -paume

    axe = miroir(AXE_POIGNEE, s)
    devant = np.array([1.0, 0.0, -0.42])
    devant = norme(devant - np.dot(devant, axe) * axe)
    dessous = norme(np.cross(axe, devant))
    if dessous[2] > 0:
        dessous = -dessous
    F_repos = np.column_stack([doigts, paume, np.cross(doigts, paume)])
    F_pose = np.column_stack([devant, dessous, np.cross(devant, dessous)])
    R = F_pose @ F_repos.T
    assert np.dot(R @ travers, -axe) > 0.5, "main à l'envers"          # le petit doigt vers l'extérieur

    centre = miroir(CENTRE_POIGNEE, s)
    portee = np.linalg.norm(h.tete[f"middle_01_{cote}"] - poignet)
    cible = centre - devant * portee * 0.88 - dessous * 0.036
    erreur = _membre(pose, f"upperarm_{cote}", avant_bras, main, cible, miroir(etat["coude"], s),
                     np.array([-1.0, 0.0, 0.0]))
    # l'avant-bras prend la moitié de la rotation de la main
    d = norme(pose.bout(avant_bras) - pose.P[avant_bras])
    pose.os(avant_bras, _torsion(R @ pose.R[avant_bras].T, d, 0.55) @ pose.R[avant_bras])
    pose.os(main, R)

    plis = {"index": (48, 72, 50), "middle": (52, 76, 52), "ring": (56, 78, 52), "pinky": (60, 76, 50)}
    for doigt, angles in plis.items():
        parent = R
        for k, angle in enumerate(angles, 1):
            nom = f"{doigt}_0{k}_{cote}"
            d = parent @ norme(h.queue[nom] - h.tete[nom])
            n = R @ paume
            parent = rot(np.cross(d, n), math.radians(angle)) @ parent
            pose.os(nom, parent)
    parent = R
    for k, angle in enumerate((26, 30, 34), 1):
        nom = f"thumb_0{k}_{cote}"
        d = parent @ norme(h.queue[nom] - h.tete[nom])
        vers = R @ norme(paume - 0.55 * travers)
        parent = rot(np.cross(d, vers), math.radians(angle)) @ parent
        pose.os(nom, parent)
    return erreur


def _jambe(pose, s, cote):
    h = pose.h
    cuisse, mollet, pied, orteils = f"thigh_{cote}", f"calf_{cote}", f"foot_{cote}", f"ball_{cote}"
    cheville = h.tete[pied]
    avant_pied = h.tete[orteils] - cheville
    cap = norme(np.array([avant_pied[0], avant_pied[1], 0.0]))
    voulu = rot((0, 0, 1), math.radians(5 * s)) @ np.array([1.0, 0.0, 0.0])
    lacet = rot((0, 0, 1), math.atan2(voulu[1], voulu[0]) - math.atan2(cap[1], cap[0]))
    R_pied = rot(Y, math.radians(15)) @ lacet                   # pointe légèrement vers le bas
    appui = miroir(REPOSE_PIED, s) + np.array([0.030, 0.0, 0.040])       # le repose-pied sous la plante
    cible = appui - R_pied @ avant_pied
    pose.os(cuisse)
    erreur = _membre(pose, cuisse, mollet, pied, cible, miroir((1.0, 0.07, 0.30), s), np.array([1.0, 0.0, 0.0]))
    pose.os(pied, R_pied)
    pose.os(orteils, R_pied)
    return erreur


def conduire(h, etat, hauteur_bassin=None):
    """Construit la pose complète. Renvoie (pose, plus grande erreur de placement des mains et pieds)."""
    buste = math.radians(etat["buste"])
    if hauteur_bassin is None:
        hauteur_bassin = DESSUS_SELLE + 0.11
    base = np.array([etat["bassin_x"], 0.0, hauteur_bassin])
    pose = Pose(h, base)
    pose.os("pelvis", rot(Y, buste * 0.35))
    for nom, part in (("spine_01", 0.60), ("spine_02", 0.85), ("spine_03", 1.05)):
        pose.os(nom, rot(Y, buste * part))
    pose.os("neck_01", rot(Y, math.radians(etat["cou"])))
    pose.os("head", rot(Y, math.radians(etat["tete"])))
    erreurs = []
    for s, cote in ((1, "l"), (-1, "r")):
        pose.os(f"clavicle_{cote}", rot((0, 0, 1), math.radians(-14 * s)) @ pose.R["spine_03"])
        erreurs.append(_main(pose, s, cote, etat))
        erreurs.append(_jambe(pose, s, cote))
    for nom in h.ordre:                      # au cas où un os n'a pas été traité
        if nom not in pose.R:
            pose.os(nom)
    return pose, max(erreurs)


def asseoir(h, etat, sommets, poids):
    """Règle la hauteur du bassin pour que les fesses reposent exactement sur la selle."""
    z = DESSUS_SELLE + 0.11
    for _ in range(4):
        pose, erreur = conduire(h, etat, z)
        p = pose.deformer(sommets, poids)
        x0 = etat["bassin_x"]
        zone = (np.abs(p[:, 1]) < 0.085) & (p[:, 0] > x0 - 0.11) & (p[:, 0] < x0 + 0.05) & (p[:, 2] < z)
        z += DESSUS_SELLE - 0.004 - p[zone, 2].min()
    pose, erreur = conduire(h, etat, z)
    return pose, erreur
