# Baie Vive, la course

Jeu de course arcade en 3D dans une ville côtière imaginaire : front de mer, corniche, tunnel, quartier d'affaires, grand boulevard et vieille ville pavée. Circuit de 3,8 km, cinq rivaux, circulation, tremplins, dérapages, nitro, quatre voitures (dont l'Orvane Nocturne, avec le Don au volant), trois heures (jour, coucher, nuit).

- `app/` : le jeu (HTML, JavaScript, Three.js). Il tourne sans Internet. Pour l'essayer : `python3 -m http.server -d app 8000`, puis http://localhost:8000
- `blender/` : les scripts qui fabriquent tout dans Blender (ville, façades, voitures, végétation, textures).
- `un_seul_fichier.py` : réunit tout le jeu dans un seul fichier HTML, jouable sans serveur (`python3 un_seul_fichier.py BaieVive.html`).
- `android/` : l'enveloppe Android et `construire.sh`, qui produit l'APK.

## Jouer

La voiture accélère seule.

- Clavier : flèches gauche et droite pour tourner, flèche bas ou Espace pour freiner, flèche haut ou Maj pour la nitro, C pour la caméra, Échap ou P pour la pause.
- Téléphone : boutons à l'écran.
- Freiner en tournant lance un dérapage, qui remplit la nitro. Rappuyer sur la nitro quand le bouton devient blanc donne une nitro parfaite.

## Refaire la ville

`pip install bpy==5.3.1 numpy pillow`, puis dans `blender/` (indiquer un dossier de travail avec `VILLE_TMP`) :

1. `python facades.py` et `python matieres.py` : textures cuites depuis des modèles détaillés (plusieurs minutes chacune, on peut nommer un seul élément).
2. `python ville.py` : assemble la ville, calcule l'ombrage et écrit `app/assets/*.bin` (40 s).
3. `node extraire_orvane.js page.html dossier_three_0.160 orvane.json`, puis `python orvane.py orvane.json` : reprend l'Orvane et le Don de la page « voiture et mafieux », les allège et écrit `app/assets/orvane.bin`. À faire avant l'étape 4.
4. `python finition.py` : enregistre `baie_vive.blend`, ville complète avec textures ; `python finition.py rendu 100` calcule l'image 4K. Avec `VUE=don`, l'image montre l'Orvane à l'arrêt et le Don adossé.

## Image du jeu

Le « filtre cinéma » est la dernière étape de `app/jeu.js` (`mFin`) : halo lumineux, rayons du soleil, flou de vitesse, contraste et couleurs de film, vignettage, netteté, grain. Réglages dans le menu : Auto (s'adapte à la vitesse de l'appareil), Léger, Beau, 4K.

## Signature Android

La clé n'est pas dans le dépôt. Une mise à jour ne s'installe par-dessus l'ancienne version que si elle est signée avec la même clé.
