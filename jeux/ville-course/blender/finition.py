"""Finition Blender : textures, végétation, voitures, mer, ciel et caméra ajoutés à la ville brute.
  python finition.py                 → enregistre $VILLE_TMP/baie_vive.blend (textures incluses)
  python finition.py rendu 25        → rend l'image à 25 % de 3840×2160 ; « rendu 100 » pour la 4K
  VUE=don python finition.py …       → l'Orvane et le Don, à l'arrêt devant les hôtels (sinon : la course)
Lancer d'abord ville.py. L'image du ciel, ciel_jour.jpg, est dans ce dossier."""
import sys, pickle, time
import commun
from commun import *
T0 = time.time(); dit = lambda *a: print('%5.0fs' % (time.time() - T0), *a, flush=True)
bpy.ops.wm.open_mainfile(filepath=os.path.join(TMP, 'ville_brute.blend')); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene
for m in bpy.data.materials: MATS[m.name] = m
# l'Orvane et le Don (orvane.py)
with bpy.data.libraries.load(os.path.join(TMP, 'orvane.blend')) as (a, b): b.collections = ['orvane', 'orvane_roue', 'don_debout', 'don_assis']
for c in ('orvane', 'orvane_roue', 'don_debout', 'don_assis'):
    for o in bpy.data.collections[c].objects:
        for i, m in enumerate(o.data.materials): n = m.name.split('.')[0]; MATS.setdefault(n, m); o.data.materials[i] = MATS[n]
import props
from plan import *
for n in ('palme', 'feuillage', 'eauf', 'ecume', 'nitro', 'or'): MATS.get(n) or mat(n)
inst = pickle.load(open(os.path.join(TMP, 'inst.pkl'), 'rb')); B = lambda x, y, z: (x, -z, y)

# ── matières
IM = {}
def image(n, coul=True):
    k = (n, coul)
    if k not in IM: IM[k] = bpy.data.images.load(os.path.join(SORTIE, n + '.webp')); IM[k].colorspace_settings.name = 'sRGB' if coul else 'Non-Color'
    return IM[k]
class Noeuds:
    def __init__(q, m): m.use_nodes = True; q.t = m.node_tree; q.t.nodes.clear(); q.b = q.n('BsdfPrincipled'); q.s = q.n('OutputMaterial'); q.l(q.b.outputs[0], q.s.inputs[0]); q.uv = None
    def n(q, k): return q.t.nodes.new('ShaderNode' + k)
    def l(q, a, b): q.t.links.new(a, b)
    def tex(q, n, coul=True, vec=None, box=0, clamp=0):
        t = q.n('TexImage'); t.image = image(n, coul)
        if box: t.projection = 'BOX'; t.projection_blend = .35
        if clamp: t.extension = 'EXTEND'
        if vec: q.l(vec, t.inputs[0])
        return t
    def mix(q, a, b, f=1, mode='MULTIPLY'):
        m = q.n('Mix'); m.data_type = 'RGBA'; m.blend_type = mode
        for v, i in ((f, 0), (a, 6), (b, 7)):
            if hasattr(v, 'links'): q.l(v, m.inputs[i])
            else: m.inputs[i].default_value = v
        return m.outputs[2]
    def col(q): a = q.n('VertexColor'); a.layer_name = 'Col'; return a.outputs[0]
    def relief(q, n, f, vec=None): t = q.tex(n, False, vec); m = q.n('NormalMap'); m.inputs[0].default_value = f; q.l(t.outputs[0], m.inputs[1]); q.l(m.outputs[0], q.b.inputs['Normal'])
    def p(q, **k):
        for a, v in k.items(): q.b.inputs[a.replace('_', ' ')].default_value = v
        return q
for n in 'HOPGMS':
    q = Noeuds(MATS[n]); t = q.tex(n); o = q.tex(n + '_r', False); sp = q.n('SeparateColor'); q.l(o.outputs[0], sp.inputs[0]); c = q.mix(t.outputs[0], q.mix((1, 1, 1, 1), q.col(), sp.outputs[0], 'MIX') if n != 'S' else (1.05, 1.05, 1.05, 1)); q.l(c, q.b.inputs['Base Color']); q.l(sp.outputs[1], q.b.inputs['Roughness']); q.l(sp.outputs[2], q.b.inputs['Metallic']); q.relief(n + '_n', 1)
    if n == 'S': e = q.tex('S_l'); q.l(e.outputs[0], q.b.inputs['Emission Color']); q.b.inputs['Emission Strength'].default_value = .8
for n, f, ru, r in (('bitume', 'bitume', .74, .8), ('pave', 'pave', .5, 1.3), ('trottoir', 'trottoir', .75, 1), ('pierre', 'pierre', .88, 1.2), ('haie', 'haie', .7, 1.2), ('tuile', 'tuile', .8, 1.3), ('roche', 'roche', .95, 1)):
    q = Noeuds(MATS[n]); t = q.tex(f); q.l(q.mix(t.outputs[0], q.col()), q.b.inputs['Base Color']); q.relief(f + '_n', r); q.p(Roughness=ru)
q = Noeuds(MATS['terre']); t = q.tex('terre'); g = q.n('NewGeometry'); mp = q.n('Mapping'); mp.inputs[3].default_value = (.021,) * 3; q.l(g.outputs['Position'], mp.inputs[0]); r = q.tex('roche', vec=mp.outputs[0], box=1); sp = q.n('SeparateXYZ'); q.l(g.outputs['Normal'], sp.inputs[0]); mr = q.n('MapRange'); mr.inputs[1].default_value = .86; mr.inputs[2].default_value = .66; q.l(sp.outputs[2], mr.inputs[0]); q.l(q.mix(q.mix(t.outputs[0], q.col()), r.outputs[0], mr.outputs[0], 'MIX'), q.b.inputs['Base Color']); q.p(Roughness=1)
for n, ru, me in (('zinc', .5, .25), ('rail', .42, .1), ('saut', .5, 0), ('panneaux', .45, 0)): q = Noeuds(MATS[n]); t = q.tex(n); q.l(q.mix(t.outputs[0], q.col()), q.b.inputs['Base Color']); q.p(Roughness=ru, Metallic=me)
for n in ('palme', 'feuillage', 'lointains', 'garde'):
    q = Noeuds(MATS[n]); t = q.tex(n); c = q.mix(q.mix(t.outputs[0], q.col()), (1.7, 1.6, 1.35, 1) if n in ('palme', 'feuillage') else (1, 1, 1, 1)); q.l(c, q.b.inputs['Base Color']); q.p(Roughness=.6 if n != 'lointains' else 1); tr = q.n('BsdfTransparent'); mx = q.n('MixShader'); f = q.b.outputs[0]
    if n in ('palme', 'feuillage'): tl = q.n('BsdfTranslucent'); q.l(q.mix(c, (1.0, 1.05, .45, 1)), tl.inputs[0]); m2 = q.n('MixShader'); m2.inputs[0].default_value = .32; q.l(f, m2.inputs[1]); q.l(tl.outputs[0], m2.inputs[2]); f = m2.outputs[0]
    mr = q.n('Math'); mr.operation = 'GREATER_THAN'; mr.inputs[1].default_value = .4; q.l(t.outputs[1], mr.inputs[0]); q.l(mr.outputs[0], mx.inputs[0]); q.l(tr.outputs[0], mx.inputs[1]); q.l(f, mx.inputs[2]); q.l(mx.outputs[0], q.s.inputs[0])
for n, ru, me in (('uni', .72, 0), ('crepi', .92, 0), ('toile', .9, 0), ('marque', .62, 0), ('noirr', .08, .5), ('lumf', .08, .4), ('lampe', .4, 0), ('eauf', .05, .2), ('or', .25, .9), ('nitro', .2, .3), ('ecume', .4, 0)): q = Noeuds(MATS[n]); q.l(q.col(), q.b.inputs['Base Color']); q.p(Roughness=ru, Metallic=me)
q = Noeuds(MATS['neon']); q.p(Emission_Strength=9); q.b.inputs['Emission Color'].default_value = (1, .8, .55, 1)
q = Noeuds(MATS['tunnel']); q.l(q.col(), q.b.inputs['Base Color']); q.p(Roughness=.35)
def peinture(n, c): m = bpy.data.materials.new(n); q = Noeuds(m); q.p(Metallic=.5, Roughness=.2, Coat_Weight=1, Coat_Roughness=.02); q.b.inputs['Base Color'].default_value = (*hexa(c), 1); return m
for n, c, ru, me in (('verre', '#0c1216', .03, .3), ('optique', '#222b33', .03, .3), ('noir', '#0b0c0d', .4, 0), ('carbone', '#15171a', .35, .2), ('grille', '#24282b', .4, .5), ('joint', '#050505', .6, 0), ('pneu', '#141414', .75, 0), ('etrier', '#d8a012', .3, 0), ('chrome', '#e6e9eb', .06, 1), ('jante', '#c9ced2', .18, 1), ('disque', '#7f8589', .35, 1), ('bande', '#f4f4f0', .2, 0)): Noeuds(MATS[n]).p(Roughness=ru, Metallic=me).b.inputs['Base Color'].default_value = (*hexa(c), 1)
for n, f in (('feu', 2.2), ('feu2', 1.4)): q = Noeuds(MATS[n]); q.p(Roughness=.15, Emission_Strength=f); q.b.inputs['Base Color'].default_value = (.5, .01, .008, 1); q.b.inputs['Emission Color'].default_value = (1, .03, .015, 1)
for n, c, ru, me in (('laiton', '#c2a35b', .28, 1), ('cuir', '#5c3320', .5, 0), ('garniture', '#151419', .6, 0), ('cadran', '#f2ead2', .4, 0), ('bois', '#3a1d0e', .3, 0), ('don_laiton', '#c2a35b', .3, 1)): Noeuds(MATS[n]).p(Roughness=ru, Metallic=me).b.inputs['Base Color'].default_value = (*hexa(c), 1)
q = Noeuds(MATS['led']); q.p(Emission_Strength=5); q.b.inputs['Emission Color'].default_value = (.82, .9, 1, 1)
q = Noeuds(MATS['vitre']); q.b.inputs['Base Color'].default_value = (.01, .013, .02, 1); q.p(Roughness=.02, Metallic=.2); tr = q.n('BsdfTransparent'); tr.inputs[0].default_value = (.95, .97, 1, 1); fr = q.n('LayerWeight'); pu = q.n('Math'); pu.operation = 'POWER'; pu.inputs[1].default_value = 4; q.l(fr.outputs['Facing'], pu.inputs[0]); ad = q.n('Math'); ad.inputs[1].default_value = .06; q.l(pu.outputs[0], ad.inputs[0]); mx = q.n('MixShader'); q.l(ad.outputs[0], mx.inputs[0]); q.l(tr.outputs[0], mx.inputs[1]); q.l(q.b.outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.s.inputs[0])
for n, ru in (('don_peau', .5), ('don_divers', .55)): q = Noeuds(MATS[n]); q.l(q.col(), q.b.inputs['Base Color']); q.p(Roughness=ru)
MATS['don_peau'].node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = .12; MATS['don_peau'].node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = .008
# costume : rayures tennis tracées sur le patron (uv = largeur et profondeur du corps au repos)
q = Noeuds(MATS['don_costume']); q.p(Roughness=.75, Sheen_Weight=.3)
def calc(op, a, b=0): m = q.n('Math'); m.operation = op; [q.l(v, m.inputs[i]) if hasattr(v, 'links') else setattr(m.inputs[i], 'default_value', v) for i, v in ((0, a), (1, b))]; return m.outputs[0]
uv = q.n('UVMap'); uv.uv_map = 'UVMap'; sp = q.n('SeparateXYZ'); q.l(uv.outputs[0], sp.inputs[0]); tc = q.n('TexCoord'); sn = q.n('SeparateXYZ'); q.l(tc.outputs['Normal'], sn.inputs[0]); ch = calc('GREATER_THAN', calc('ABSOLUTE', sn.outputs[0]), calc('MULTIPLY', calc('ABSOLUTE', sn.outputs[1]), .8)); c_ = calc('ADD', calc('MULTIPLY', sp.outputs[0], ch), calc('MULTIPLY', sp.outputs[1], calc('SUBTRACT', 1, ch))); tr = calc('LESS_THAN', calc('ABSOLUTE', calc('SUBTRACT', calc('FRACT', calc('ADD', calc('DIVIDE', c_, .019), 100.25)), .5)), .034); q.l(q.mix(q.col(), (.2, .2, .23, 1), calc('MULTIPLY', tr, .75), 'MIX'), q.b.inputs['Base Color'])
# plaque ORVANE
im = bpy.data.images.new('plaque_orvane', 512, 128); from PIL import Image, ImageDraw, ImageFont
z = Image.new('RGB', (512, 128), '#10141f'); fo = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf') if os.path.exists(f)), None); ImageDraw.Draw(z).text((256, 64), 'O R V A N E', fill='#d8c58c', anchor='mm', font=ImageFont.truetype(fo, 58) if fo else ImageFont.load_default(58)); im.pixels.foreach_set((np.concatenate([np.asarray(z)[::-1], np.full((128, 512, 1), 255)], -1) / 255).astype(np.float32).ravel()); im.pack(); q = Noeuds(MATS['plaqueO']); t = q.n('TexImage'); t.image = im; q.l(t.outputs[0], q.b.inputs['Base Color'])
dit('matières')

# ── objets répétés : un maillage par modèle, partagé par toutes ses copies
col = bpy.data.collections.new('Décor'); s.collection.children.link(col); K = props.kit()
def joint(obs, nom):
    c = bpy.context; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    c.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = obs[0]; me = o.data; me.name = nom; bpy.data.objects.remove(o); return me
ME = {k: joint(t.objets(k + '_'), k) for k, t in K.items()}
def pose(me, p, rot=0, e=1, c=col): o = bpy.data.objects.new(me.name, me); o.location = p; o.rotation_euler = (0, 0, rot); o.scale = (e,) * 3; c.objects.link(o); return o
VM = {}
def modele(nom):
    """Voiture entière (caisse et roues posées) en un seul maillage."""
    if nom not in VM:
        obs = []
        if nom == 'orvane':
            def prend(o, M_): q = o.copy(); q.data = o.data.copy(); q.data.transform(M_); s.collection.objects.link(q); q.matrix_world = Matrix.Identity(4); obs.append(q)
            for o in bpy.data.collections['orvane'].objects: prend(o, Matrix.Identity(4))
            for y in (-1.52, 1.52):
                for x in (1, -1):
                    for o in bpy.data.collections['orvane_roue'].objects: prend(o, Matrix.Translation((x * .83, y, .40)) @ Matrix.Rotation(0 if x > 0 else PI, 4, 'Z'))
        elif nom.startswith('don_'):
            for o in bpy.data.collections[nom].objects: q = o.copy(); q.data = o.data.copy(); s.collection.objects.link(q); obs.append(q)
        else:
         for g in (nom, nom + '_expo'):
            for o in bpy.data.collections[g].objects:
                if '_roue_' in o.name and g == nom: continue
                q = o.copy(); q.data = o.data.copy(); q.hide_render = q.hide_viewport = False; s.collection.objects.link(q); q.data.transform(o.matrix_basis); q.matrix_world = Matrix.Identity(4); obs.append(q)
        VM[nom] = joint(obs, 'voiture_' + nom)
    return VM[nom]
def copie(nom, th, p, coul, c=col):
    o = pose(modele(nom), p, th, 1, c)
    for sl in o.material_slots:
        if sl.material and sl.material.name.split('.')[0] == 'peinture': sl.link = 'OBJECT'; sl.material = coul
from mathutils import Matrix
TE = [peinture('peinture_' + str(i), c) for i, c in enumerate(('#c9cdd0', '#1d2226', '#7d1a16', '#16365f', '#e9e7df', '#3d5a50', '#b9812a', '#5d6469'))]
for k, l in inst.items():
    for i, (x, y, z, a, e) in enumerate(l):
        if k.startswith('gare_'): copie(k[5:], a, B(x, y, z), TE[i % 8])
        elif k == 'roue':
            o = pose(ME['roue_p'], B(x, y, z), a); d = pose(ME['roue_d'], B(x, y, z), a)
            for j in range(20): b = j * 2 * PI / 20; q = np.array((0, 20 * math.sin(b), 20 * math.cos(b + PI / 2) * -1)); r = Matrix.Rotation(a, 3, 'Z') @ __import__('mathutils').Vector((0, -20 * math.sin(b + PI / 2), -20 * math.cos(b + PI / 2))); X = B(x, y, z); pose(ME['nacelle'], (X[0] + r[0], X[1] + r[1], X[2] + r[2]), a)
        elif k in ME: pose(ME[k], B(x, y, z), a, e)
dit('décor', len(col.objects))
for o in bpy.data.collections['Ville'].objects: o.hide_render = False
for q in ('comete', 'boreal', 'pepite', 'berline'):
    for g in (q, q + '_expo'):
        c = bpy.data.collections[g]
        for lc in bpy.context.view_layer.layer_collection.children:
            if lc.name == g: lc.exclude = True

# ── mer : turquoise près du bord (profondeur lue dans le relief)
n = 220; C = 2950; h = np.full((n + 1, n + 1), 60.); x0, z0 = -60 - C / 2, -160 - C / 2
for o in bpy.data.collections['Ville'].objects:
    if o.name.startswith('terrain'):
        v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); a = np.rint((v[:, 0] - x0) / C * n).astype(int); b = np.rint((-v[:, 1] - z0) / C * n).astype(int); k = (a >= 0) & (b >= 0) & (a <= n) & (b <= n); h[b[k], a[k]] = np.minimum(h[b[k], a[k]], v[k, 2])
h[h > 59] = -30
V = [(x0 + C * i / n, -(z0 + C * j / n), 0) for j in range(n + 1) for i in range(n + 1)]; F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(n) for i in range(n)]
g = 6000; bx = (x0, x0 + C); by = (-(z0 + C), -z0); k = len(V)
for a, b, c, d in ((-g, bx[0], -g, g), (bx[1], g, -g, g), (bx[0], bx[1], -g, by[0]), (bx[0], bx[1], by[1], g)): V += [(a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0)]; F.append((k, k + 1, k + 2, k + 3)); k += 4
me = bpy.data.meshes.new('mer'); me.from_pydata(V, [], F); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); p = np.concatenate([-h.ravel(), np.full(16, 30.)]); t = np.clip((6.6 - p) / 6.4, 0, 1); t = (t * t * (3 - 2 * t))[:, None] * .85; cc = np.array(hexa('#04707f')) * .75 * (1 - t) + np.array((.10, .60, .58)) * t; ca.data.foreach_set('color', np.concatenate([cc, np.ones((len(cc), 1))], 1).astype(np.float32).ravel())
m = bpy.data.materials.new('mer'); q = Noeuds(m); q.l(q.col(), q.b.inputs['Base Color']); q.p(Roughness=.06); g = q.n('NewGeometry'); a = None
for e, f, de in ((.16, .5, 6), (.7, .22, 4)):
    t = q.n('TexNoise'); t.inputs['Scale'].default_value = e; t.inputs['Detail'].default_value = de; q.l(g.outputs['Position'], t.inputs['Vector']); b = q.n('Bump'); b.inputs['Strength'].default_value = f; b.inputs['Distance'].default_value = 1.2; q.l(t.outputs[0], b.inputs['Height'])
    if a: q.l(a, b.inputs['Normal'])
    a = b.outputs[0]
q.l(a, q.b.inputs['Normal']); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('Mer', me))

# ── ciel, soleil
w = bpy.data.worlds.new('Ciel'); s.world = w; w.use_nodes = True; N_, L_ = w.node_tree.nodes, w.node_tree.links; N_.clear(); t = N_.new('ShaderNodeTexEnvironment'); im = bpy.data.images.load(os.path.join(ICI, 'ciel_jour.jpg')); im.colorspace_settings.name = 'Non-Color'; t.image = im; g = N_.new('ShaderNodeGamma'); g.inputs[1].default_value = 2; b = N_.new('ShaderNodeBackground'); b.inputs[1].default_value = 2.2; o = N_.new('ShaderNodeOutputWorld'); L_.new(t.outputs[0], g.inputs[0]); L_.new(g.outputs[0], b.inputs[0]); L_.new(b.outputs[0], o.inputs[0])
from mathutils import Vector
so = bpy.data.objects.new('Soleil', bpy.data.lights.new('Soleil', 'SUN')); s.collection.objects.link(so); d = Vector(B(.66, .60, .52)).normalized(); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); so.data.energy = 5.2; so.data.color = hexa('#ffeccc'); so.data.angle = .012

# ── voitures en course et caméra derrière la première
course = bpy.data.collections.new('Course'); s.collection.children.link(course)
def sur(s_, d): f = (s_ % L) / DS; i = int(f) % N; t = f - int(f); th = TH[i] + (TH[(i + 1) % (N + 1)] - TH[i]) * t; a, b = np.array(P[i]), np.array(P[(i + 1) % N]); q = a + (b - a) * t; return th, B(q[0] - math.cos(th) * d, q[1], q[2] + math.sin(th) * d)
LIGNE = 90.; DEP = LIGNE + 168
VUE = os.environ.get('VUE', 'course'); DON = VUE == 'don'
for nom, ds, d, da, c in (('orvane', 0, 1.4, .05 if not DON else 0, '#0f1f45'), ('boreal', 9.5, -2.6, .03, '#1450ad'), ('pepite', 21, 3.6, -.02, '#e3ae05'), ('comete', 46, -1.6, 0, '#e9ebec'), ('boreal', 70, 3., 0, '#128a54')): th, p = sur(DEP + ds, d); copie(nom, th + da, p, peinture('course_%s_%d' % (nom, ds), c), course); nom == 'orvane' and pose(modele('don_debout' if DON else 'don_assis'), p, th + da, 1, course)
th, p = sur(DEP, 1.4); av = Vector((math.sin(th), -math.cos(th), 0)); dr = Vector((-math.cos(th), -math.sin(th), 0)); p = Vector(p)
cam = bpy.data.objects.new('Caméra', bpy.data.cameras.new('Caméra')); s.collection.objects.link(cam); s.camera = cam; cam.data.sensor_width = 36; cam.data.lens = 26; cam.data.clip_end = 8000; cam.data.clip_start = .1; oe = p - av * 6.0 - dr * .2 + Vector((0, 0, 1.35)); ci = p + av * 6 - dr * 2.1 + Vector((0, 0, 2.15)); 
if DON:
    oe = p + av * 4.6 + dr * 5.4 + Vector((0, 0, 1.15)); ci = p + av * .45 + dr * .2 + Vector((0, 0, 1.05)); cam.data.lens = 40
    # grand réflecteur doux, comme sur une vraie prise de vue : le visage sort de l'ombre du chapeau
    re = bpy.data.objects.new('Réflecteur', bpy.data.lights.new('Réflecteur', 'AREA')); s.collection.objects.link(re); re.data.shape = 'RECTANGLE'; re.data.size = 5; re.data.size_y = 2.2; re.data.energy = 420; re.data.color = (1, .93, .84); re.location = p + av * 2.6 + dr * 6.5 + Vector((0, 0, 1.5)); re.rotation_euler = (re.location - (p - av * .5 + dr * 1.1 + Vector((0, 0, 1.3)))).to_track_quat('Z', 'Y').to_euler(); re.visible_glossy = False
cam.location = oe; cam.rotation_euler = (oe - ci).to_track_quat('Z', 'Y').to_euler()
cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (oe - p).length - .6; cam.data.dof.aperture_fstop = 9
s.render.engine = 'CYCLES'; s.render.resolution_x = 3840; s.render.resolution_y = 2160; s.cycles.samples = 40; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 2; s.cycles.glossy_bounces = 3; s.cycles.transparent_max_bounces = 12; s.cycles.sample_clamp_indirect = 4; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = -.3
dit('scène', len(bpy.data.objects), 'objets')
if len(sys.argv) > 1 and sys.argv[1] == 'rendu':
    s.render.resolution_percentage = int(sys.argv[2]); s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = os.path.join(TMP, 'image_%s_%s.exr' % (VUE, sys.argv[2]))
    if len(sys.argv) > 3: s.cycles.samples = int(sys.argv[3])
    bpy.ops.render.render(write_still=True); dit('image rendue')
else:
    s.render.filepath = '//baie_vive.png'
    for k in list(bpy.data.materials):
        if k.users == 0: bpy.data.materials.remove(k)
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'baie_vive.blend'), compress=True); dit('enregistré')
