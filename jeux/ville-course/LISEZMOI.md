# Baie Vive, la course

Jeu de course arcade en 3D dans une ville côtière imaginaire : front de mer, corniche, tunnel, quartier d'affaires, grand boulevard et vieille ville pavée. Circuit de 3,8 km, cinq rivaux, circulation, tremplins, dérapages, nitro, trois voitures, trois heures (jour, coucher, nuit).

- `app/` : le jeu (HTML, JavaScript, Three.js). Il tourne sans Internet. Pour l'essayer : `python3 -m http.server -d app 8000`, puis http://localhost:8000
- `blender/` : les scripts qui fabriquent tout dans Blender (ville, façades, voitures, végétation, textures).
- `android/` : l'enveloppe Android et `construire.sh`, qui produit l'APK.

## Refaire la ville

`pip install bpy==5.3.1 numpy pillow`, puis dans `blender/` (indiquer un dossier de travail avec `VILLE_TMP`) :

1. `python facades.py` et `python matieres.py` : textures cuites depuis des modèles détaillés (plusieurs minutes chacune, on peut nommer un seul élément).
2. `python ville.py` : assemble la ville, calcule l'ombrage et écrit `app/assets/*.bin` (40 s).
3. `python finition.py` : enregistre `baie_vive.blend`, ville complète avec textures ; `python finition.py rendu 100` calcule l'image 4K.

## Image du jeu

Le « filtre cinéma » est la dernière étape de `app/jeu.js` (`mFin`) : halo lumineux, rayons du soleil, flou de vitesse, contraste et couleurs de film, vignettage, netteté, grain. Réglages dans le menu : Auto (s'adapte à la vitesse de l'appareil), Léger, Beau, 4K.

## Signature Android

La clé n'est pas dans le dépôt. Une mise à jour ne s'installe par-dessus l'ancienne version que si elle est signée avec la même clé.
