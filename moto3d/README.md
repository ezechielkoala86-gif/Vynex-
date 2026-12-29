# FAUVE V4

Une moto entièrement construite en 3D avec Blender : superbike sans carénage à moteur V4 à 90° de 1103 cm³. Dessin original, sans marque existante. Ce dossier est indépendant de l'application Vynex.

## Contenu

| Fichier | Ce que c'est |
| --- | --- |
| `fauve_v4.blend` | La moto dans Blender (458 pièces, environ 400 000 triangles), chaque pièce nommée en français |
| `fauve_v4_animation.blend` | La même, animée : appuyer sur Lecture dans Blender |
| `web/` | Garage 3D interactif : gaz, rapports, rayons X, vue éclatée, nom des pièces, son calculé en direct |
| `web/moto.glb` | Le modèle au format glTF, lisible par la plupart des logiciels 3D |
| `web/film.mp4` | Le film avec le son |
| `moteur_v4.mp3` | La bande son seule |
| `rendus/` | Images haute résolution |
| `blender/` | Les scripts qui construisent tout |

## Ce qui est mécaniquement juste

- Vilebrequin à deux manetons calés à 70°, bielles et pistons suivent la loi bielle-manivelle (alésage 81 mm, course 53,5 mm).
- Allumage à 0°, 90°, 290° et 380°. Le son part de ce même ordre.
- 16 soupapes, 4 arbres à cames tournant à demi-vitesse, ressorts qui se compriment.
- Chaîne de 525 qui court sur un pignon de 16 dents et une couronne de 41.

La forme, les épaisseurs et la résistance des pièces ne sont pas calculées : c'est un modèle pour voir et animer, pas pour fabriquer.

## Tout reconstruire

Python 3.13 et ffmpeg. Le son et l'image sont calculés par le processeur, sans carte graphique ; le film prend environ une heure et demie sur 4 cœurs.

```
cd moto3d
pip install -r blender/requirements.txt
python blender/construire.py sortie                 # fauve_v4.blend et fauve_v4.glb
python blender/son.py sortie/moteur.wav
python blender/images.py sortie/fauve_v4.blend sortie/rendus
python blender/film.py preparer sortie/fauve_v4.blend sortie/fauve_v4_animation.blend
python blender/film.py rendre sortie/fauve_v4_animation.blend sortie/images
python blender/film.py monter sortie/images sortie/moteur.wav sortie/film.mp4
```

Pour voir le garage sur son ordinateur : `python -m http.server -d moto3d/web` puis ouvrir http://localhost:8000 (three.js est chargé depuis jsDelivr).
