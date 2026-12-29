# Turbo Ville

Jeu de voiture en 3D dans une ville, sur ordinateur et sur téléphone. Il est indépendant de l'application Vynex.

## Jouer

Ouvre `index.html` dans un navigateur récent. Il faut Internet : le moteur 3D (three.js r128) et la police sont chargés en ligne.

| Action | Clavier | Téléphone |
| --- | --- | --- |
| Accélérer, freiner, reculer | Z / S ou flèches haut et bas | Boutons vert et rouge |
| Tourner | Q / D ou flèches gauche et droite | Boutons à gauche |
| Frein à main | Espace | « Frein à main » |
| Klaxon | H | « Klaxon » |
| Caméra, nuit, replacer, menu | C, N, R, P | Boutons sous la mission |

## Contenu

- Une île de 36 pâtés de maisons : tours, immeubles, pavillons, parcs, place, parking, station-service et zone de cascades avec tremplins et plots.
- Circulation avec bus et voitures qui respectent les feux.
- Trois modes : balade libre, taxi, contre-la-montre.
- Quatre voitures à acheter avec les pièces gagnées, neuf couleurs. La progression reste sur l'appareil.
- Jour et nuit.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `js/base.js` | Dimensions de la ville, sauvegarde |
| `js/formes.js` | Fabrique des formes 3D |
| `js/voiture.js` | Modèles de voitures et conduite |
| `js/ville.js` | Quartiers, obstacles, feux, jour et nuit |
| `js/trafic.js` | Circulation |
| `js/jeu.js` | Pièces et modes de jeu |
| `js/son.js` | Bruitages (sans fichier audio) |
| `js/main.js` | Commandes, caméra, mini-carte, menu |
