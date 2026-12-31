"""L'Orvane Nocturne et le Don, repris du modèle « voiture et mafieux » : soudés, allégés et lissés dans Blender.
  python orvane.py orvane.json   → app/assets/orvane.bin et $VILLE_TMP/orvane.blend
Le fichier d'entrée vient de extraire_orvane.js, qui lit la page d'origine dans un navigateur."""
import sys, json, base64
from commun import *
import ville
s = vide(); lots = json.load(open(sys.argv[1])); lire = lambda t, d: np.frombuffer(base64.b64decode(t), d)
# part de triangles gardée, par matière
GARDE = dict(peinture=.42, vitre=.4, chrome=.24, noir=.34, cuir=.3, garniture=.6, laiton=.45, bois=.4, led=.5)
GAME = {'caisse': lambda a: np.stack([-a[:, 2], a[:, 1], a[:, 0]], 1), 'roue': lambda a: np.stack([a[:, 2], a[:, 1], -a[:, 0]], 1)}
def objet(nom, m, parts, part, col, angle):
    p = np.concatenate([q[0] for q in parts]); d = np.cumsum([0] + [len(q[0]) for q in parts]); f = np.concatenate([q[3] + k for q, k in zip(parts, d)]).reshape(-1, 3); u = np.concatenate([q[1] for q in parts]); c = np.concatenate([q[2] for q in parts])
    me = bpy.data.meshes.new(nom); me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], f.tolist()); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', u[f.ravel()].astype(np.float32).ravel()); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([c[f.ravel()], np.ones((f.size, 1))], 1).astype(np.float32).ravel())
    me.materials.append(MATS.get(m) or mat(m)); o = bpy.data.objects.new(nom, me); col.objects.link(o); w = o.modifiers.new('s', 'WELD'); w.merge_threshold = 2e-4
    if part < 1: x = o.modifiers.new('d', 'DECIMATE'); x.ratio = part
    bpy.context.view_layer.update(); n = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()); o.modifiers.clear(); o.data = n; bpy.data.meshes.remove(me); n.name = nom
    n.polygons.foreach_set('use_smooth', [True] * len(n.polygons)); n.set_sharp_from_angle(angle=angle); return o
sortie = []
for lot, g, col in (('caisse', 'orvane', 'orvane'), ('roue', 'orvane_roue', 'orvane_roue'), ('debout', 'don_debout', 'don_debout'), ('assis', 'don_assis', 'don_assis')):
    C = bpy.data.collections.new(col); s.collection.children.link(C); par = {}
    for k, q in enumerate(l for l in lots if l['lot'] == lot):
        T = GAME['roue' if lot == 'roue' else 'caisse']; a = (T(lire(q['p'], np.float32).reshape(-1, 3)), lire(q['u'], np.float32).reshape(-1, 2), lire(q['c'], np.float32).reshape(-1, 3), lire(q['i'], np.uint32).astype(int)); par.setdefault((q['m'], k if lot in ('debout', 'assis') else 0), []).append(a)
    tot = 0
    for (m, k), l in par.items():
        t = sum(len(q[3]) for q in l) // 3; leger = lot == 'assis'
        if lot == 'caisse': r = GARDE.get(m, 1)
        elif lot == 'roue': r = 1
        else: r = 1 if t < 60 else (700 if leger else 3000) / t if t > 50000 else min(1, max((.09 if leger else .30) if m != 'peau' else (.14 if leger else .5), 40 / t))
        o = objet('%s_%s_%d' % (g, m, k), 'don_' + m if lot in ('debout', 'assis') else m, l, r, C, .9 if lot in ('debout', 'assis') else .62); me = o.data; me.calc_loop_triangles(); tot += len(me.loop_triangles)
        v = np.array([me.vertices[x.vertex_index].co for x in me.loops]); nn = np.array([x.vector for x in me.corner_normals]); tri = np.array([list(x.loops) for x in me.loop_triangles]).ravel(); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); u = np.empty(len(v) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); c = np.empty(len(v) * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', c); c = c.reshape(-1, 4)
        c[:, 3] = np.clip(.35 + v[:, 2] * 1.3, .35, 1) if lot == 'caisse' else 1
        if lot in ('caisse', 'roue'): c[:, :3] = 1
        else: c[:, :3] = np.sqrt(c[:, :3]) # racine : garde les nuances sombres sur 8 bits
        sortie.append(dict(m=me.materials[0].name, g=g, p=sw(v), n=sw(nn), u=u.reshape(-1, 2), c=c, i=tri))
    print(lot, 'triangles', tot, 'objets', len(par))
# une seule entrée par matière et par modèle
f = {}
for q in sortie: f.setdefault((q['g'], q['m']), []).append(q)
fin = []
for (g, m), l in f.items(): d = np.cumsum([0] + [len(q['p']) for q in l]); fin.append(dict(m=m, g=g, **{k: np.concatenate([q[k] for q in l]) for k in 'pnuc'}, i=np.concatenate([q['i'] + k for q, k in zip(l, d)])))
ville.exporte(fin, dict(roues=dict(orvane=[-1.52, 1.52, .40, .83, .83])), 'orvane.bin'); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'orvane.blend'), compress=True)
