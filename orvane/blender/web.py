"""Écrit la version légère de la voiture en GLB (glTF 2.0), avec des sommets compacts : positions sur 16 bits, normales sur 8 bits.

L'ombrage des creux (occlusion) est calculé par lancer de rayons et rangé dans le 4e octet de chaque normale.
Les pièces qui bougent (vilebrequin, pistons, bielles, cames, soupapes, roues, capot) restent des nœuds séparés et nommés.
"""
import json
import multiprocessing as mp
import os
import struct
from concurrent.futures import ProcessPoolExecutor

import bpy
import numpy as np

import moteur
import outils

COQUE = ('Bloc', 'Nervures', 'Chemises', 'Culasse', 'Joint_culasse', 'Cache', 'Carter', 'Facade', 'Plenum', 'Conduit', 'Collecteur', 'Bride', 'Quatre', 'Antiparasite', 'Fil_',
         'Bobine', 'Rampe', 'Injecteur', 'Bouchon', 'Papillon', 'Volet', 'Filtre', 'Demarreur')
NOMS_COQUE = ('bloc', 'cache', 'culasse', 'carter', 'facade', 'plenum', 'collecteur', 'rampe', 'bouchon', 'papillon', 'filtre', 'demarreur', 'vallee')
OPACITE = dict(vitre=.42, verre_phare=.12, verre_feu=.50)


def groupe(o):
    p = o
    while p.parent:
        p = p.parent
        if p.name.startswith(('Moteur.Rotation', 'Moteur.Piston.', 'Moteur.Bielle.', 'Moteur.Cames', 'Moteur.Soupape.', 'Roue.', 'Moyeu.', 'Capot.charniere')):
            return p.name
    c = o.users_collection[0].name
    if c == 'Moteur':
        n = o.name.split('.')
        if n[1].startswith(COQUE) if n[0] == 'Moteur' else n[1] in NOMS_COQUE:
            return 'Moteur.Coque'
        return 'Moteur'
    return c


def triangles(o, m):
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n:
        return None
    L = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('loops', L)
    V = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', V)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    no = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get('vector', no)
    p = co.reshape(-1, 3)[V] @ m[:3, :3].T + m[:3, 3]
    q = no.reshape(-1, 3)[L] @ np.linalg.inv(m[:3, :3])
    if np.linalg.det(m[:3, :3]) < 0:
        p, q = p.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3), q.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)
    return p, q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)


INTERNE = ('Moteur.Rotation', 'Moteur.Piston', 'Moteur.Bielle', 'Moteur.Cames', 'Moteur.Soupape')
_ao = {}


def famille(nom):
    return 'interne' if nom.startswith(INTERNE) else 'moteur' if nom.startswith('Moteur') else 'voiture'


def _rayons(a):
    fam, P, N = a
    from mathutils import Vector
    arbre, portee, n = _ao[fam], dict(voiture=.45, moteur=.14, interne=.05)[fam], 28
    k = np.arange(n) + .5
    r, phi = np.sqrt(k / n), k * 2.399963
    D = np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)], -1)
    out = np.empty(len(P))
    for i, (p, q) in enumerate(zip(P, N)):
        t = np.cross(q, (1, 0, 0) if abs(q[0]) < .7 else (0, 1, 0))
        t /= np.linalg.norm(t)
        d = D @ np.stack([t, np.cross(q, t), q])
        o = Vector(p + q * portee * .004)
        s = 0.
        for v in d:
            x = arbre.ray_cast(o, Vector(v), portee)[3]
            if x is not None:
                s += (1 - x / portee) ** .6
        out[i] = 1 - s / n
    return out


def occlusion(fam, P, N):
    b = [(fam, P[i:i + 4000], N[i:i + 4000]) for i in range(0, len(P), 4000)]
    if len(b) == 1:
        return _rayons(b[0])
    with ProcessPoolExecutor(4, mp_context=mp.get_context('fork')) as ex:
        return np.concatenate(list(ex.map(_rayons, b)))


def yup(p):
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], -1)


class Glb:
    def __init__(self):
        self.bin, self.vues, self.acc, self.mailles, self.noeuds, self.mats, self.im = bytearray(), [], [], [], [], [], {}

    def bloc(self, a, cible, pas=0):
        while len(self.bin) % 4:
            self.bin.append(0)
        d = dict(buffer=0, byteOffset=len(self.bin), byteLength=a.nbytes, target=cible)
        if pas:
            d['byteStride'] = pas
        self.vues.append(d)
        self.bin += a.tobytes()
        return len(self.vues) - 1

    def matiere(self, nom):
        if nom not in self.im:
            c, metal, rug, plus = outils.MATIERES[nom]
            a = OPACITE.get(nom, 1.)
            d = dict(name=nom, pbrMetallicRoughness=dict(baseColorFactor=[*c, a], metallicFactor=metal, roughnessFactor=rug), doubleSided=nom in ('noir_mat', 'noir_satin'))
            e = {}
            if a < 1:
                d['alphaMode'] = 'BLEND'
            if 'Coat Weight' in plus:
                e['KHR_materials_clearcoat'] = dict(clearcoatFactor=plus['Coat Weight'], clearcoatRoughnessFactor=plus.get('Coat Roughness', 0))
            if 'Emission Strength' in plus:
                f = plus['Emission Strength']
                d['emissiveFactor'] = list(plus['Emission Color'][:3])
                e['KHR_materials_emissive_strength'] = dict(emissiveStrength=min(f, 5.))
            if e:
                d['extensions'] = e
            self.im[nom] = len(self.mats)
            self.mats.append(d)
        return self.im[nom]

    def maille(self, parts, fam, m):
        """parts : {matière: [(positions, normales), …]} -> (numéro du maillage, centre, échelle) ; m : repère de la pièce (Y en haut -> monde)"""
        tout = np.concatenate([p for l in parts.values() for p, _ in l])
        bas, haut = tout.min(0), tout.max(0)
        c, s = (bas + haut) / 2, max((haut - bas).max() / 2, 1e-6)
        prims, n = [], 0
        for mat, l in parts.items():
            p = np.concatenate([x for x, _ in l])
            q = np.concatenate([x for _, x in l])
            P = np.round((p - c) / s * 32767).astype(np.int16)
            Q = np.round(q * 127).astype(np.int8)
            cle = np.concatenate([P, Q.astype(np.int16)], 1)
            U, inv = np.unique(cle, axis=0, return_inverse=True)
            t = inv.reshape(-1, 3)
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            if not len(t):
                continue
            pos = np.zeros((len(U), 4), np.int16)
            pos[:, :3] = U[:, :3]
            nor = np.zeros((len(U), 4), np.int8)
            nor[:, :3] = U[:, 3:]
            q = U[:, 3:] @ m[:3, :3].T / 127.
            q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
            o = np.ones(len(U)) if mat.startswith('led') or mat == 'plaque' else occlusion(fam, (U[:, :3] / 32767 * s + c) @ m[:3, :3].T + m[:3, 3], q)
            nor[:, 3] = np.round(o * 127)
            v1, v2 = self.bloc(pos, 34962, 8), self.bloc(nor, 34962, 4)
            ty = (np.uint16, 5123) if len(U) < 65535 else (np.uint32, 5125)
            v3 = self.bloc(t.ravel().astype(ty[0]), 34963)
            a = len(self.acc)
            self.acc += [dict(bufferView=v1, componentType=5122, normalized=True, count=len(U), type='VEC3',
                              min=(U[:, :3].min(0) / 32767).tolist(), max=(U[:, :3].max(0) / 32767).tolist()),
                         dict(bufferView=v2, componentType=5120, normalized=True, count=len(U), type='VEC3'),
                         dict(bufferView=v3, componentType=ty[1], count=t.size, type='SCALAR')]
            prims.append(dict(attributes=dict(POSITION=a, NORMAL=a + 1), indices=a + 2, material=self.matiere(mat)))
            n += len(t)
        self.mailles.append(dict(primitives=prims))
        return len(self.mailles) - 1, c, s, n

    def ecrire(self, f):
        while len(self.bin) % 4:
            self.bin.append(0)
        ext = ['KHR_mesh_quantization', 'KHR_materials_clearcoat', 'KHR_materials_emissive_strength']
        racines = sorted(set(range(len(self.noeuds))) - {c for n in self.noeuds for c in n.get('children', [])})
        j = dict(asset=dict(version='2.0', generator='Orvane 1er'), extensionsUsed=ext, extensionsRequired=ext[:1], scene=0, scenes=[dict(nodes=racines)], nodes=self.noeuds,
                 meshes=self.mailles, materials=self.mats, accessors=self.acc, bufferViews=self.vues, buffers=[dict(byteLength=len(self.bin))])
        t = json.dumps(j, separators=(',', ':')).encode()
        t += b' ' * (-len(t) % 4)
        with open(f, 'wb') as h:
            h.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(t) + 8 + len(self.bin)))
            h.write(struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(self.bin), b'BIN\0') + bytes(self.bin))


def exporter(dossier):
    os.makedirs(dossier, exist_ok=True)
    bpy.context.view_layer.update()
    racine = {}
    G = {}
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.startswith('Roue.modele'):
            continue
        G.setdefault(groupe(o), []).append(o)
    g, total, cache = Glb(), 0, {}
    MOT = np.array(bpy.data.objects['Moteur'].matrix_world)
    detail = {}
    from mathutils.bvhtree import BVHTree
    lots = dict(voiture=[np.array([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, -9, 0), (9, 9, 0), (-9, 9, 0.)])], moteur=[], interne=[])
    for nom, obs in G.items():
        for o in obs:
            r = triangles(o, np.array(o.matrix_world))
            if r and o.data.materials[0].name.replace('Orvane ', '') not in ('verre_phare', 'vitre', 'verre_feu', 'lentille'):
                lots[famille(nom)].append(r[0])
                if famille(nom) == 'interne' and nom.startswith('Moteur.Rotation'):
                    lots['moteur'].append(r[0])
    for k, l in lots.items():
        p = np.concatenate(l)
        _ao[k] = BVHTree.FromPolygons(p.tolist(), np.arange(len(p)).reshape(-1, 3).tolist(), all_triangles=True)
    K = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    for nom, obs in sorted(G.items()):
        base = bpy.data.objects.get(nom)
        mb = np.array(base.matrix_world) if base and nom not in ('Moteur',) else (MOT if nom.startswith('Moteur') else np.eye(4))
        if nom == 'Moteur.Coque':
            mb = MOT
        inv = np.linalg.inv(mb)
        parts = {}
        cle = []
        for o in obs:
            m = inv @ np.array(o.matrix_world)
            cle.append((o.data.name, tuple(np.round(m, 4).ravel())))
        cle = tuple(sorted(cle))
        if cle not in cache:
            for o in obs:
                r = triangles(o, inv @ np.array(o.matrix_world))
                if r:
                    parts.setdefault(o.data.materials[0].name.replace('Orvane ', ''), []).append((yup(r[0]), yup(r[1])))
            cache[cle] = g.maille(parts, famille(nom), mb @ K.T)
        i, c, s, n = cache[cle]
        total += n
        detail[nom.split('.')[0]] = detail.get(nom.split('.')[0], 0) + n
        g.noeuds.append(dict(mesh=i, translation=c.tolist(), scale=[s] * 3))
        # nœud porteur : repère de la pièce, en Y vers le haut
        M4 = K @ mb @ K.T
        g.noeuds.append(dict(name=nom, children=[len(g.noeuds) - 1], matrix=[round(float(x), 7) for x in M4.T.ravel()]))
    f = os.path.join(dossier, 'orvane-1er.glb')
    g.ecrire(f)
    import shutil
    fic = os.path.join(dossier, '..', 'fiche-technique.json')
    if os.path.exists(fic):
        shutil.copy(fic, os.path.join(dossier, 'fiche.json'))
    cin = dict(octets=os.path.getsize(f), alesage=moteur.ALESAGE, course=moteur.COURSE, bielle=moteur.BIELLE, entraxe=moteur.ENTRAXE, decalage=moteur.DECALAGE, pont=moteur.PONT,
               manetons=[round(float(x), 6) for x in moteur.MANETONS], allumage=moteur.ALLUMAGE, moteur=[1.36, .345, 0], pmh1=float(moteur.pmh(1)))
    json.dump(cin, open(os.path.join(dossier, 'cinematique.json'), 'w'))
    print(f'{f} : {os.path.getsize(f) / 1e6:.2f} Mo, {total} triangles', dict(sorted(detail.items(), key=lambda q: -q[1])[:8]))
