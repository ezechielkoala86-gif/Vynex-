# ORVANE 1er

Une voiture de sport rouge entièrement codée en 3D dans Blender, avec un vrai V8 et le son de ce V8.
Rien n'est repris d'un modèle existant : la carrosserie, le moteur, les roues, les lettres et le son sont calculés par les scripts de ce dossier.

## Ce qu'il y a dedans

| Fichier | Contenu |
|---|---|
| `orvane-1er.blend` | La voiture complète, à ouvrir dans Blender 5 (caméras, lumières et hangar compris) |
| `web/photos/` | Les images 4K (3840 × 2160) |
| `son/orvane-v8.mp3`, `.wav` | Le V8 : démarrage, ralenti, coups d'accélérateur, 0 à 200 km/h, arrêt (39 s) |
| `web/` | La page 3D : tourner autour, démarrer, accélérer, ouvrir le capot, voir les pistons |
| `web/orvane-1er.glb` | Version légère de la voiture, pour un site ou un jeu |
| `fiche-technique.json` | Taille, poids pièce par pièce, moteur |
| `blender/`, `son/son.py` | Le code |

## La voiture

| | |
|---|---|
| Longueur, largeur, hauteur | 4,664 m, 1,837 m (sans les rétroviseurs), 1,459 m |
| Empattement | 2,703 m |
| Poids | 1 569 kg avec 55 litres d'essence, 56,9 % à l'avant |
| Moteur | V8 à 90°, vilebrequin à plan croisé, 16 soupapes culbutées, 221 kg |
| Cylindrée | 6 145 cm³ (alésage 102 mm, course 94 mm) |
| Ordre d'allumage | 1-8-4-3-6-5-7-2 |
| Puissance, couple | 431 ch, 575 Nm, rupteur à 6 500 tr/min |
| 0 à 100, 0 à 200 km/h | 5,3 s et 14,8 s |
| Pneus | 245/40 R18 |

Le nom ORVANE ou ORVANE 1er est écrit 225 fois, sur 77 pièces : pneus, jantes, freins, vitres, phares, sièges, bloc, pistons, bielles… `blender/fiche.py` vérifie qu'aucune pièce de la liste n'est oubliée et arrête la construction sinon.

### Ce qui est calculé, ce qui est estimé

- Les dimensions sont mesurées sur le modèle terminé.
- Les masses du bloc, des culasses, du vilebrequin, des bielles, des pistons, du volant moteur et du carter viennent du volume des pièces 3D et de la densité du métal. Les autres masses sont des estimations, pièce par pièce, pour une berline de cette taille.
- La puissance et les temps viennent d'une simulation, pas d'un essai.
- Le mouvement du moteur est exact : bielles, pistons, arbre à cames et soupapes suivent l'angle du vilebrequin. Le script vérifie que l'ordre d'allumage est possible avec ce vilebrequin.
- Le son est une synthèse : une explosion par cylindre, au bon moment, qui voyage dans les tuyaux d'échappement. Ce n'est pas un enregistrement.

## Tout refaire

```bash
pip install bpy==5.3.1 numpy scipy scikit-image pillow shapely
cd blender
python construire.py                    # orvane-1er.blend
python rendre.py                        # les huit images 4K en PNG dans rendus/ (rendre.py avant : une seule)
python photos_web.py                    # les mêmes en JPEG 4K dans web/photos/
python rendre.py --essai avant          # petite image de contrôle
python construire.py --leger            # web/orvane-1er.glb
python decor_web.py                     # décor de la page 3D
python ../son/son.py                    # le son (ffmpeg nécessaire)
```

Pour voir la page sur un ordinateur : `python -m http.server` dans `web/`, puis http://localhost:8000.

## Changer la voiture

- Forme et dimensions : `blender/forme.py`
- Découpe des portes, du capot, des vitres : `blender/panneaux.py`
- Moteur : `blender/moteur.py` (alésage, course, bielle, ordre d'allumage en haut du fichier)
- Couleurs et matières : `MATIERES` dans `blender/outils.py`
- Angles des photos : `VUES` dans `blender/studio.py`

La police des inscriptions est Michroma (licence libre OFL, dans `polices/`).
