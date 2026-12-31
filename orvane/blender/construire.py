"""Construit l'Orvane 1er complète dans Blender.

    python construire.py                 -> orvane-1er.blend
    python construire.py --leger         -> web/orvane-1er.glb (version légère)
"""
import multiprocessing as mp
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np

_etat = {}


def _une(k):
    f, mat, o = _etat['P'][k]
    return k, mat, _etat['T'].piece(f, crans=_etat['crans'], **o)


def panneaux(pas, crans=3):
    """Découpe toutes les pièces en parallèle, avant de charger Blender."""
    import panneaux as pn
    from decoupe import Tole
    _etat.update(P=pn.pieces(), T=Tole(pas), crans=crans)
    with ProcessPoolExecutor(min(4, mp.cpu_count()), mp_context=mp.get_context('fork')) as ex:
        r = list(ex.map(_une, _etat['P']))
    return _etat['T'], {k: (m, d) for k, m, d in r if len(d['f'])}


def voiture(fin=True, pas=None):
    t = time.time()
    tol, P = panneaux(pas or (.0085 if fin else .026), 3 if fin else 1)
    print(f'{len(P)} panneaux découpés en {time.time() - t:.0f} s')
    import outils
    outils.FIN = fin
    s = outils.vider()
    for k, (mat, d) in P.items():
        outils.objet('Panneau.' + k, (d['p'], d['f']), mat, 'Carrosserie', normales=d['n'])
    import chassis
    import details
    import interieur
    import moteur
    import roues
    details.construire(tol)
    rac, masses = moteur.construire()
    if fin:
        moteur.ecorche(rac)
    chassis.construire(tol)
    interieur.construire()
    roues.monter()
    import fiche
    fiche.annoter(s, masses, ecrire=fin)
    print(f'voiture construite en {time.time() - t:.0f} s')
    return s, masses


if __name__ == '__main__':
    import os
    ici = os.path.dirname(os.path.abspath(__file__))
    if '--leger' in sys.argv:
        import web
        voiture(False)
        web.exporter(os.path.join(ici, '..', 'web'))
    else:
        import bpy
        import studio
        s, _ = voiture(True)
        studio.decor(s)
        f = os.path.abspath(os.path.join(ici, '..', 'orvane-1er.blend'))
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=f, compress=True)
        print('enregistré :', f, f'{os.path.getsize(f) / 1e6:.1f} Mo')
