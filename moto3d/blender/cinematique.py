"""Cinématique du V4 à 90° (sans dépendance Blender : sert aussi au son).

θ = angle moteur en degrés (720° = un cycle à quatre temps complet).
Allumage « twin pulse » : 0°, 90°, 290°, 380°.
"""

import math

CENTRE = (0.04, 0.42)          # axe du vilebrequin (x, z)
RAYON_MANIVELLE = 0.02675    # course 53,5 mm, alésage 81 mm : 1103 cm³
LONGUEUR_BIELLE = 0.110
LEVEE_MAX = 0.0085
DUREE_SOUPAPE = 260.0          # degrés moteur

# nom, inclinaison du banc (deg), calage du maneton (deg), y du cylindre, y maneton, allumage (deg)
CYLINDRES = [
    ("AvG", 45.0, 0.0, 0.068, 0.058, 0.0),
    ("ArG", -45.0, 0.0, 0.048, 0.058, 90.0),
    ("AvD", 45.0, 70.0, -0.048, -0.058, 290.0),
    ("ArD", -45.0, 70.0, -0.068, -0.058, 380.0),
]
ORDRE_ALLUMAGE = [c[5] for c in CYLINDRES]


def direction(beta_deg):
    """Vecteur (x, z) à beta degrés de la verticale, vers l'avant."""
    b = math.radians(beta_deg)
    return math.sin(b), math.cos(b)


def maneton(theta, calage):
    return 45.0 - theta - calage


def piston(theta, banc, calage):
    """Position (x, z) du maneton, de l'axe de piston et inclinaison de la bielle."""
    bp = maneton(theta, calage)
    px, pz = direction(bp)
    mx, mz = CENTRE[0] + RAYON_MANIVELLE * px, CENTRE[1] + RAYON_MANIVELLE * pz
    d = math.radians(bp - banc)
    s = RAYON_MANIVELLE * math.cos(d) + math.sqrt(
        LONGUEUR_BIELLE ** 2 - (RAYON_MANIVELLE * math.sin(d)) ** 2)
    dx, dz = direction(banc)
    x, z = CENTRE[0] + s * dx, CENTRE[1] + s * dz
    return (mx, mz), (x, z), math.atan2(x - mx, z - mz)


def centre_soupape(admission, allumage):
    return (allumage + (470.0 if admission else 255.0)) % 720.0


def levee(theta, admission, allumage):
    d = (theta - centre_soupape(admission, allumage) + 360.0) % 720.0 - 360.0
    if abs(d) >= DUREE_SOUPAPE / 2:
        return 0.0
    return LEVEE_MAX * math.cos(math.pi * d / DUREE_SOUPAPE) ** 2


def eclair(theta, allumage):
    """Intensité 0..1 de la combustion visible dans le cylindre."""
    d = (theta - allumage) % 720.0
    return math.exp(-d / 34.0) if d < 150.0 else 0.0
