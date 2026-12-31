"""Outils communs : maçonnerie de maillages et matières pour Blender (module bpy)."""
import bpy, math, random, os
import numpy as np
PI = math.pi
ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, '..', 'app', 'assets')
TMP = os.environ.get('VILLE_TMP', os.path.join(ICI, 'tmp'))
os.makedirs(TMP, exist_ok=True)
os.makedirs(SORTIE, exist_ok=True)

def hexa(c):
    c = c.lstrip('#')
    if len(c) == 3: c = ''.join(x * 2 for x in c)
    v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

def vide():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'Standard'
    return s

MATS = {}
def mat(nom, coul='#fff', rug=.8, metal=0, emis=0, teinte=0, verre=0, bruit=0, **k):
    """teinte=1 : la couleur du bâtiment s'applique ici ; verre=1 : fenêtre qui peut s'allumer."""
    m = bpy.data.materials.new(nom); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']; c = hexa(coul) if isinstance(coul, str) else coul
    at = n.new('ShaderNodeVertexColor'); at.layer_name = 'Col'
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    mx.inputs[6].default_value = (*c, 1); l.new(at.outputs[0], mx.inputs[7]); src = mx.outputs[2]
    if bruit:
        tx = n.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = k.get('echelle', 3); tx.inputs['Detail'].default_value = 8
        g = n.new('ShaderNodeNewGeometry'); l.new(g.outputs['Position'], tx.inputs['Vector'])
        r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - bruit; r.inputs[4].default_value = 1
        l.new(tx.outputs[0], r.inputs[0]); m2 = n.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; m2.inputs[0].default_value = 1
        l.new(src, m2.inputs[6]); l.new(r.outputs[0], m2.inputs[7]); src = m2.outputs[2]
    if verre: b.inputs['Base Color'].default_value = (*c, 1)
    else: l.new(src, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = metal
    if emis: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emis
    m['rug'] = rug; m['metal'] = metal; m['teinte'] = teinte; m['verre'] = verre; m['src'] = 0
    m.diffuse_color = (*c, 1); MATS[nom] = m
    return m

class Tas:
    """Accumule des faces par matière, puis crée un objet par matière."""
    def __init__(s): s.d = {}
    def l(s, m): return s.d.setdefault(m, dict(v=[], f=[], c=[], uv=[], lisse=[]))
    def ajoute(s, m, v, f, c=(1, 1, 1), lisse=False, uv=None):
        o = s.l(m); b = len(o['v']); o['v'].extend(v)
        for k, q in enumerate(f):
            o['f'].append([b + i for i in q]); o['c'].append(c if not isinstance(c, list) else c[k]); o['lisse'].append(lisse)
            o['uv'].extend([uv[i] for i in q] if uv else [(0, 0)] * len(q))
    def boite(s, m, x0, x1, y0, y1, z0, z1, c=(1, 1, 1), b=0, tf=None):
        """Boîte ; b = chanfrein."""
        if b:
            b = min(b, abs(x1 - x0) / 2.01, abs(y1 - y0) / 2.01, abs(z1 - z0) / 2.01); v = []; f = []
            for X, Y, Z, sx, sy, sz in [(x, y, z, a, d, e) for x, a in ((x0, 1), (x1, -1)) for y, d in ((y0, 1), (y1, -1)) for z, e in ((z0, 1), (z1, -1))]:
                v += [(X, Y + sy * b, Z + sz * b), (X + sx * b, Y, Z + sz * b), (X + sx * b, Y + sy * b, Z)]
            q = lambda i, j, k: i * 4 + j * 2 + k
            A = lambda i, j, k, n: q(i, j, k) * 3 + n
            f += [[A(0, 0, 0, 0), A(0, 0, 1, 0), A(0, 1, 1, 0), A(0, 1, 0, 0)], [A(1, 0, 0, 0), A(1, 1, 0, 0), A(1, 1, 1, 0), A(1, 0, 1, 0)],
                  [A(0, 0, 0, 1), A(1, 0, 0, 1), A(1, 0, 1, 1), A(0, 0, 1, 1)], [A(0, 1, 0, 1), A(0, 1, 1, 1), A(1, 1, 1, 1), A(1, 1, 0, 1)],
                  [A(0, 0, 0, 2), A(0, 1, 0, 2), A(1, 1, 0, 2), A(1, 0, 0, 2)], [A(0, 0, 1, 2), A(1, 0, 1, 2), A(1, 1, 1, 2), A(0, 1, 1, 2)]]
            for a in (0, 1):
                for e in (0, 1):
                    f += [[A(a, e, 0, 0), A(a, e, 1, 0), A(a, e, 1, 1), A(a, e, 0, 1)], [A(a, 0, e, 0), A(a, 1, e, 0), A(a, 1, e, 2), A(a, 0, e, 2)], [A(0, a, e, 1), A(1, a, e, 1), A(1, a, e, 2), A(0, a, e, 2)]]
                    for g in (0, 1): f.append([A(a, e, g, 0), A(a, e, g, 1), A(a, e, g, 2)])
        else:
            v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
            f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
        if tf: v = [tf(p) for p in v]
        s.ajoute(m, v, f, c)
    def tour(s, m, prof, o=(0, 0, 0), n=12, c=(1, 1, 1), ax='z', lisse=True, a0=0, a1=2 * PI):
        """Solide de révolution : prof = [(rayon, hauteur)]."""
        v = []; f = []; clos = abs(a1 - a0 - 2 * PI) < 1e-6; nn = n if clos else n + 1
        for r, h in prof:
            for k in range(nn):
                a = a0 + (a1 - a0) * k / n; p = (r * math.cos(a), r * math.sin(a), h)
                p = p if ax == 'z' else (p[0], -p[2], p[1]) if ax == 'y' else (p[2], p[0], p[1])
                v.append((p[0] + o[0], p[1] + o[1], p[2] + o[2]))
        for i in range(len(prof) - 1):
            for k in range(n):
                a, b = i * nn + k, i * nn + (k + 1) % nn; f.append([a, b, b + nn, a + nn])
        s.ajoute(m, v, f, c, lisse)
    def tube(s, m, pts, r, n=6, c=(1, 1, 1), r1=None):
        v = []; f = []; P = [np.array(p, float) for p in pts]
        for i, p in enumerate(P):
            t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-9; a = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (1, 0, 0)); a /= np.linalg.norm(a); b = np.cross(t, a)
            q = r if r1 is None else r + (r1 - r) * i / (len(P) - 1)
            for k in range(n): v.append(tuple(p + q * (a * math.cos(k * 2 * PI / n) + b * math.sin(k * 2 * PI / n))))
        for i in range(len(P) - 1):
            for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; f.append([a, b, b + n, a + n])
        s.ajoute(m, v, f, c, True)
    def extr(s, m, pts, y0, y1, c=(1, 1, 1)):
        """Polygone (x,z) tiré en profondeur, face avant en y0."""
        n = len(pts); v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
        s.ajoute(m, v, [list(range(n)), list(range(n, 2 * n))[::-1]] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)], c)
    def objets(s, prefixe='', col=None):
        r = []
        for nom, o in s.d.items():
            me = bpy.data.meshes.new(prefixe + nom); me.from_pydata(o['v'], [], o['f']); me.materials.append(MATS.get(nom) or bpy.data.materials.get(nom))
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); lt = np.array([len(q) for q in o['f']]); cc = np.repeat(np.array([(*c, 1) for c in o['c']], np.float32), lt, axis=0); ca.data.foreach_set('color', cc.ravel())
            uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array(o['uv'], np.float32).ravel())
            me.polygons.foreach_set('use_smooth', o['lisse']); me.update()
            ob = bpy.data.objects.new(prefixe + nom, me); (col or bpy.context.scene.collection).objects.link(ob); r.append(ob)
        return r

def monde(haut=(1, 1, 1), bas=(.35, .33, .3), f=1):
    """Ciel doux : clair en haut, plus sombre en bas."""
    w = bpy.data.worlds.new('m'); bpy.context.scene.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links
    g = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = -.7; mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    l.new(g.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs[2], r.inputs[0]); l.new(r.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (*bas, 1); mx.inputs[7].default_value = (*haut, 1)
    l.new(mx.outputs[2], n['Background'].inputs[0]); n['Background'].inputs[1].default_value = f
    return g, sp

def passe(p, face='mur'):
    """Remplace chaque matière par une émission : normales, rugosité, fenêtres allumées."""
    for m in bpy.data.materials:
        if not m.use_nodes or 'rug' not in m: continue
        n, l = m.node_tree.nodes, m.node_tree.links; out = next(x for x in n if x.type == 'OUTPUT_MATERIAL')
        if p == 'couleur': l.new(n['Principled BSDF'].outputs[0], out.inputs[0]); continue
        e = n.get('EMI') or n.new('ShaderNodeEmission'); e.name = 'EMI'
        for k in list(e.inputs[0].links): l.remove(k)
        if p == 'orm': e.inputs[0].default_value = (m['teinte'], m['rug'], m['metal'], 1)
        elif p == 'lum':
            if m['verre']: l.new(next(x for x in n if x.type == 'VERTEX_COLOR').outputs[0], e.inputs[0])
            else: e.inputs[0].default_value = (0, 0, 0, 1)
        elif p == 'normale':
            g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); c = n.new('ShaderNodeCombineXYZ'); l.new(g.outputs['Normal'], s.inputs[0])
            for i, (src, sg) in enumerate([(0, 1), (2, 1), (1, -1)] if face == 'mur' else [(0, 1), (1, 1), (2, 1)]):
                q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = .5 * sg; q.inputs[2].default_value = .5; l.new(s.outputs[src], q.inputs[0]); l.new(q.outputs[0], c.inputs[i])
            l.new(c.outputs[0], e.inputs[0])
        l.new(e.outputs[0], out.inputs[0])

def camera(cx, cy, larg, face='mur'):
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.scene.collection.objects.link(c); bpy.context.scene.camera = c
    c.data.type = 'ORTHO'; c.data.ortho_scale = larg; c.data.clip_end = 200
    if face == 'mur': c.location = (cx, -40, cy); c.rotation_euler = (PI / 2, 0, 0)
    else: c.location = (cx, cy, 40)
    return c

def rendu(nom, w, h, ech=48, brut=False, alpha=False):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = h; s.cycles.samples = ech; s.render.film_transparent = alpha
    s.view_settings.view_transform = 'Raw' if brut else 'Standard'; s.cycles.use_denoising = not brut
    s.cycles.max_bounces = 0 if brut else 4; s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'
    s.render.filepath = os.path.join(TMP, nom + '.png'); bpy.ops.render.render(write_still=True); return s.render.filepath

def webp(src, nom, taille=None, q=84, norm=False):
    from PIL import Image
    im = Image.open(src)
    if taille: im = im.resize(taille, Image.LANCZOS)
    im.save(os.path.join(SORTIE, nom + '.webp'), quality=q, method=6)

def quatre(nom, w, h, face='mur', ech=20, tn=None, lum=False, q=84):
    """Couleur + normales + rugosité (+ fenêtres allumées)."""
    p = rendu(nom, w, h, ech); webp(p, nom, q=q)
    passe('normale', face); p = rendu(nom + '_n', w, h, 6, True); webp(p, nom + '_n', tn or (w // 2, h // 2), 88)
    passe('orm'); p = rendu(nom + '_r', w, h, 4, True); webp(p, nom + '_r', (w // 4, h // 4), 80)
    if lum: passe('lum'); p = rendu(nom + '_l', w, h, 4, True); webp(p, nom + '_l', (w // 4, h // 4), 82)
    passe('couleur')

def bruitfft(n, beta, graine=0, coupe=1e9):
    """Bruit naturel qui se raccorde sur les bords."""
    g = np.random.default_rng(graine); f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n; f[0, 0] = 1; a = f ** (-beta / 2); a[f > coupe] = 0; a[0, 0] = 0
    x = np.fft.ifft2(a * np.exp(2j * PI * g.random((n, n)))).real; return (x - x.min()) / (x.max() - x.min())
