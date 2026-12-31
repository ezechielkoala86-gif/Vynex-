"""Convertit les rendus PNG 4K en JPEG 4K pour la page web, et tient la liste des photos.

    python photos_web.py        -> web/photos/*.jpg et web/photos/liste.json
"""
import json
import os

from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
PHOTOS = [('avant', 'Avant'), ('arriere', 'Arrière'), ('profil', 'Profil'), ('face', 'Face'), ('capot', 'V8 sous le capot'),
          ('moteur', 'Moteur V8'), ('moteur-coupe', 'Moteur coupé'), ('pneu', 'Roue et pneu')]

if __name__ == '__main__':
    d = os.path.join(ICI, '..', 'web', 'photos')
    os.makedirs(d, exist_ok=True)
    liste = []
    for f, nom in PHOTOS:
        s, j = os.path.join(ICI, '..', 'rendus', f'orvane-1er-{f}.png'), os.path.join(d, f'orvane-1er-{f}.jpg')
        if os.path.exists(s) and (not os.path.exists(j) or os.path.getmtime(j) < os.path.getmtime(s)):
            Image.open(s).convert('RGB').save(j, quality=93, subsampling=0, optimize=True)
        if os.path.exists(j):
            liste.append([f, nom])
            print(nom, f'{os.path.getsize(j) / 1e6:.1f} Mo')
    json.dump(liste, open(os.path.join(d, 'liste.json'), 'w'), ensure_ascii=False)
