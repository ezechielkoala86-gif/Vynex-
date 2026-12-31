"""Sols, roche, toits, haies et feuillages : modélisés ou sculptés puis cuits en textures."""
import sys
from commun import *
rr = random.uniform
def scene(so=1.0, inc=.6):
    s = vide(); MATS.clear(); monde((1, 1.01, 1.04), (.6, .55, .5)); o = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); o.data.energy = so; o.data.angle = .6; o.rotation_euler = (inc * .7, -inc, 0); s.collection.objects.link(o); random.seed(5); return Tas()

def pave():
    """Pavés anciens : 4 m × 4 m, 20 rangs."""
    t = scene(.9); mat('joint', '#6d6254', .95, bruit=.3, echelle=20); mat('pav', '#c4b299', .55, bruit=.35, echelle=14); n = 20; p = 4 / n
    t.boite('joint', -1, 5, -1, 5, -.1, 0)
    R = {}
    for j in range(-2, n + 2):
        for i in range(-2, n + 2):
            k = (i % n, j % n)
            if k not in R: v = rr(.62, 1.05); R[k] = (v * rr(.96, 1.05), v, v * rr(.92, 1.03), rr(-.008, .008), rr(-.008, .008), rr(.014, .034), rr(-.06, .06), rr(-.05, .05))
            a, b, c, dx, dy, h, tx, ty = R[k]; cx = (i + .5 + (.5 if j % 2 else 0)) * p + dx; cy = (j + .5) * p + dy; m = 6; w = p * .455; v = []; f = []
            for u in range(m + 1):
                for q in range(m + 1):
                    x = -1 + 2 * u / m; y = -1 + 2 * q / m; e = max(0, 1 - (abs(x) ** 5 + abs(y) ** 5)) ** .5; r = (1 - .12 * (x * x * y * y)); v.append((cx + x * w * r, cy + y * w * r, h * e + (x * tx + y * ty) * .12 - .004))
            for u in range(m):
                for q in range(m): g = u * (m + 1) + q; f.append([g, g + m + 1, g + m + 2, g + 1])
            t.ajoute('pav', v, f, (a, b, c), True)
    t.objets(); camera(2, 2, 4, 'sol'); quatre('pave', 1024, 1024, 'sol', 24, (1024, 1024))

def trottoir():
    t = scene(.8); mat('joint', '#857b6b', .95); mat('dal', '#ddd2bf', .75, bruit=.22, echelle=5); t.boite('joint', -1, 4, -1, 4, -.1, 0); R = {}
    for j in range(-1, 7):
        for i in range(-1, 4):
            k = (i % 3, j % 6)
            if k not in R: v = rr(.85, 1.03); R[k] = (v, v * rr(.97, 1), v * rr(.94, 1)), rr(-.004, .004)
            c, h = R[k]; o = .5 if j % 2 else 0; t.boite('dal', i + o + .006, i + 1 + o - .006, j * .5 + .006, j * .5 + .494, -.05, .02 + h, c, b=.012)
    t.objets(); camera(1.5, 1.5, 3, 'sol'); quatre('trottoir', 512, 512, 'sol', 24, (512, 512))

def muret():
    """Appareil de pierre sèche, 4 m × 1 m répété 2 fois en hauteur."""
    t = scene(1, .8); mat('mort', '#a3937a', .95, bruit=.3, echelle=12); mat('pi', '#e6d5b4', .85, bruit=.35, echelle=9)
    t.boite('mort', -1, 5, .05, .5, -1, 5)
    y = 0; rang = 0; rgs = []
    while y < 4 - .05: h = rr(.17, .3); h = 4 - y if 4 - y - h < .14 else h; rgs.append((y, h)); y += h
    for (y, h) in rgs:
        x = 0; lg = []
        while x < 4 - .05: w = rr(.22, .62); w = 4 - x if 4 - x - w < .2 else w; lg.append((x, w)); x += w
        for (x, w) in lg:
            v = rr(.72, 1.05); c = (v, v * rr(.95, 1.02), v * rr(.86, 1)); d = rr(-.05, .02)
            for ox in (-4, 0, 4):
                for oy in (-4, 0, 4):
                    X, Y = x + ox, y + oy
                    if X > 4.6 or X + w < -.6 or Y > 4.6 or Y + h < -.6: continue
                    t.boite('pi', X + .012, X + w - .012, d, .3, Y + .012, Y + h - .012, c, b=.03)
    t.objets(); camera(2, 2, 4); quatre('pierre', 1024, 1024, 'mur', 24, (1024, 1024))

def tuiles():
    """Tuiles canal, 3 m × 3 m."""
    t = scene(1.1, .9); mat('t', '#d9764a', .8, bruit=.3, echelle=7); n, m = 14, 9; R = {}; t.boite('t', -1, 4, -1, 4, -.2, -.1, (.35, .3, .3))
    for j in range(-1, m + 1):
        for i in range(-1, n + 1):
            k = (i % n, j % m)
            if k not in R: v = rr(.7, 1.12); R[k] = (v, v * rr(.88, 1.04), v * rr(.8, 1.05)), rr(-.012, .012)
            c, d = R[k]; w = 3 / n; h = 3 / m; x = (i + .5) * w + d; y = j * h
            for s, r, z in ((1, w * .36, .0), (-1, w * .3, -.02)):
                X = x if s > 0 else x + w / 2; v = []; f = []
                for q in range(9): a = PI * q / 8; [v.append((X - r * (1 + .12 * (e == 0)) * math.cos(a), y - .05 + e * (h + .06), z + s * r * .8 * math.sin(a) + (.045 - .04 * e))) for e in (0, 1)]
                for q in range(8): f.append([q * 2, q * 2 + 2, q * 2 + 3, q * 2 + 1])
                t.ajoute('t', v, f, c, True)
    t.objets(); camera(1.5, 1.5, 3, 'sol'); quatre('tuile', 1024, 1024, 'sol', 20, (512, 512))

def champ(nom, H, amp, col, rug, taille, so=1.4, inc=.95, face='sol', T=4.0, ech=24):
    """Relief sculpté à partir d'une carte de hauteur qui se raccorde."""
    t = scene(so, inc); n = H.shape[0]; mm = mat('r', '#fff', rug); I = np.arange(-n // 8, n + n // 8); X, Y = np.meshgrid(I, I, indexing='ij'); Z = H[X % n, Y % n] * amp
    v = np.stack([X * T / n, Y * T / n, Z], -1).reshape(-1, 3); k = len(I); g = (np.arange(k - 1)[:, None] * k + np.arange(k - 1)[None]).ravel(); f = np.stack([g, g + k, g + k + 1, g + 1], 1)
    me = bpy.data.meshes.new('r'); me.from_pydata(v.tolist(), [], f.tolist()); me.materials.append(mm); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((k * k, 4), np.float32); c[:, :3] = col[X % n, Y % n].reshape(-1, 3); ca.data.foreach_set('color', c.ravel()); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.update()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('r', me)); camera(T / 2, T / 2, T, 'sol'); quatre(nom, taille, taille, 'sol', ech, (taille, taille))
lin = lambda c: np.array(hexa(c))
def melange(a, b, t): return a + (b - a) * t[..., None]

def roche():
    n = 768; a = bruitfft(n, 3.2, 1); b = 1 - 2 * np.abs(bruitfft(n, 2.9, 2) - .5); c = bruitfft(n, 2.2, 3); y = np.arange(n)[None] / n
    st = ((a * 1.6 + b * .5 + y * 6) * 1.0) % 1; st = np.minimum(st * 3.2, 1) * (1 - st) ** .35
    f1 = 1 - np.clip(np.abs(bruitfft(n, 2.6, 7) - .5) * 26, 0, 1); f2 = 1 - np.clip(np.abs(bruitfft(n, 2.4, 9) - .5) * 40, 0, 1)
    H = a * .9 + b * .7 + st * .32 + c * .28 - f1 * .16 - f2 * .07
    col = melange(lin('#b9a78c'), lin('#efe2c8'), np.clip(b * 1.2 + c * .5 - .4, 0, 1)); col = melange(col, lin('#c58f5c'), np.clip(bruitfft(n, 2.8, 11) * 3 - 1.75, 0, .6)); col = melange(col, lin('#7f9457'), np.clip(bruitfft(n, 2.1, 13) * 5 - 3.15, 0, .8)); col *= (1 - .45 * f1 - .2 * f2)[..., None]
    champ('roche', H, 1.0, col, .92, 1024, 1.6, 1.0)

def bitume():
    n = 1024; g = np.random.default_rng(3); a = bruitfft(n, 2.6, 21); gr = bruitfft(n, .6, 22); gr = np.clip((gr - .5) * 4 + .5, 0, 1); f = 1 - np.clip(np.abs(bruitfft(n, 3.1, 23) - .5) * 90, 0, 1); f *= np.clip(bruitfft(n, 2.5, 24) * 5 - 2.6, 0, 1)
    col = melange(lin('#5b5c60'), lin('#86868a'), np.clip(gr * .8 + a * .4 - .1, 0, 1)); col = melange(col, lin('#3b3c40'), np.clip(a * 3 - 1.7, 0, .55)); col = melange(col, lin('#1d1d20'), f * .85)
    champ('bitume', gr * .012 + a * .02 - f * .02, 1.0, col, .82, 1024, .8, .7, ech=16)

def terre():
    n = 512; a = bruitfft(n, 2.2, 31); b = bruitfft(n, 1.2, 32); v = np.clip(.62 + a * .4 + (b - .5) * .8, .4, 1.05); champ('terre', b * .05 + a * .08, 1.0, np.repeat(v[..., None], 3, -1), .95, 512, .9, .7, ech=16)

def feuilles(t, m, n, cx, cy, R, taille, dens=None, zz=.8, wrap=0):
    for _ in range(n):
        a = rr(0, 2 * PI); r = R * math.sqrt(random.random()); x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        if wrap: x, y = rr(0, wrap), rr(0, wrap)
        z = rr(0, zz); L = rr(*taille); b = rr(0, 2 * PI); i, k = rr(-.7, .7), rr(-.7, .7); g = .55 + .6 * z / zz * rr(.7, 1.15); c = (g * rr(.8, 1.35), g, g * rr(.6, 1)); w = L * .27
        P = [(0, 0, 0), (L * .3, w, .02), (L * .3, -w, .02), (L * .72, w * .8, 0), (L * .72, -w * .8, 0), (L, 0, -.05 * L), (L * .3, 0, -.02), (L * .72, 0, -.03)]
        ca, sa = math.cos(b), math.sin(b); V = [(p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2] + p[0] * i + p[1] * k) for p in P]
        for ox in ((-wrap, 0, wrap) if wrap else (0,)):
            for oy in ((-wrap, 0, wrap) if wrap else (0,)):
                if wrap and not (-.3 < x + ox < wrap + .3 and -.3 < y + oy < wrap + .3): continue
                t.ajoute(m, [(x + ox + p[0], y + oy + p[1], z + p[2]) for p in V], [[0, 2, 6], [0, 6, 1], [1, 6, 7, 3], [6, 2, 4, 7], [3, 7, 5], [7, 4, 5]], c)

def haie():
    t = scene(1.6, .8); mat('f', '#4d7f2e', .55, bruit=.2); mat('n', '#0f1a0a', 1); t.boite('n', -1, 3, -1, 3, -.1, 0); feuilles(t, 'f', 9500, 0, 0, 1, (.055, .1), wrap=2, zz=.3); t.objets(); camera(1, 1, 2, 'sol'); quatre('haie', 1024, 1024, 'sol', 24, (512, 512))

def carte(nom, w, h, larg, cx, cy, q=86):
    from PIL import Image; camera(cx, cy, larg, 'sol'); p = rendu(nom, w, h, 32, alpha=True); im = Image.open(p); a = np.array(im).astype(np.float32); al = a[..., 3:] / 255
    # couleur étalée sous les bords transparents : pas de liseré noir
    from PIL import ImageFilter
    rgb = a[..., :3]; m = al[..., 0]; acc = rgb * al; pas = [2, 4, 8, 16, 32]; out = np.where(al > .5, rgb, 0); w_ = (al > .5).astype(np.float32)
    for r in pas:
        def bl(z):
            for ax in (0, 1): c = np.cumsum(np.pad(z, [(r + 1, r) if k == ax else (0, 0) for k in (0, 1)], mode='edge').astype(np.float64), ax); z = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
            return z
        W_ = bl(w_[..., 0]); C = np.stack([bl(out[..., i]) for i in range(3)], -1); d = (w_[..., 0] < .5) & (W_ > 1e-3); out[d] = C[d] / W_[d][:, None]; w_[d] = 1
    out[w_[..., 0] < .5] = (60, 80, 35); Image.fromarray(np.concatenate([out, a[..., 3:]], -1).clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(SORTIE, nom + '.webp'), quality=q, method=6, exact=True)

def feuillage():
    t = scene(2.0, .6); mat('f', '#5f8f35', .5, bruit=.15); mat('br', '#5d4a35', .9)
    for k in range(34):
        a = k * 2.39996 + rr(-.2, .2); lo = rr(.5, .93); t.tube('br', [(1, 1, .1), (1 + .5 * lo * math.cos(a), 1 + .5 * lo * math.sin(a), .2), (1 + lo * math.cos(a + .25), 1 + lo * math.sin(a + .25), .15)], .014, 5, r1=.003)
        for q in range(7): u = lo * (.25 + .75 * (q + rr(0, 1)) / 7); feuilles(t, 'f', 26, 1 + u * math.cos(a + .25 * u / lo), 1 + u * math.sin(a + .25 * u / lo), .105, (.055, .115), zz=.5)
    t.objets(); carte('feuillage', 1024, 1024, 2.05, 1, 1)

def palme():
    """Palme vue à plat, 1 m × 4 m."""
    t = scene(1.8, .5); mat('f', '#6f9440', .42, bruit=.15); mat('r', '#a9a35c', .6); t.tube('r', [(.5, 0, 0), (.5, 2, .02), (.5, 3.9, 0)], .025, 6, r1=.005); n = 88
    for k in range(n):
        y = .3 + 3.55 * k / n; e = min(1, (y + .1) / 1.1) * (1 if y < 2.4 else max(.12, 1 - ((y - 2.4) / 1.7) ** 1.6)); L = .5 * e
        for s in (-1, 1):
            d = rr(.28, .5) * L + (.12 if y > 3 else .02); g = rr(.65, 1.2); w = .017; dz = rr(-.02, .03); ax, ay = .5, y; bx, by = .5 + s * L * .55, y + d * .7; cx_, cy_ = .5 + s * L * .97, y + d * rr(.75, 1.25)
            t.ajoute('f', [(ax, ay - w * .5, 0), (ax, ay + w * .5, 0), (bx, by - w, .04 + dz), (bx, by + w, .05 + dz), (cx_, cy_, dz)], [[0, 2, 3, 1], [2, 4, 3]] if s > 0 else [[0, 1, 3, 2], [2, 3, 4]], (g * rr(.9, 1.25), g, g * .8))
    t.objets(); carte('palme', 512, 2048, 4, .5, 2)

def lointains():
    """Quatre silhouettes d'arbres pour les collines : pin parasol, cyprès, pin d'Alep, chêne vert."""
    from PIL import Image; at = Image.new('RGBA', (1024, 1024))
    for k in range(4):
        t = scene(2.2, .8); mat('f', ['#4f7034', '#3a5a30', '#5f7c3c', '#54702f'][k], .7, bruit=.2); mat('b', '#6b513a', .9)
        def touffe(x, y, z, r, n):
            for _ in range(n):
                a, b = rr(0, 2 * PI), math.acos(rr(-1, 1)); q = r * rr(.5, 1.05); p = (x + q * math.sin(b) * math.cos(a), y + q * math.sin(b) * math.sin(a) * .8, z + q * math.cos(b)); L = r * rr(.18, .34); g = (.55 + .55 * (math.cos(b) * .5 + .5)) * rr(.75, 1.2); an = [rr(-1, 1) for _ in range(6)]
                t.ajoute('f', [p, (p[0] + an[0] * L, p[1] + an[1] * L, p[2] + an[2] * L), (p[0] + an[3] * L, p[1] + an[4] * L, p[2] + an[5] * L)], [[0, 1, 2]], (g * rr(.9, 1.2), g, g * .8))
        if k == 0:
            t.tube('b', [(0, 0, 0), (.15, 0, 3), (-.05, 0, 6)], .24, 8, r1=.14); [t.tube('b', [(-.05, 0, 5.3), (x, 0, 7.3)], .1, 5, r1=.04) for x in (-2.2, -1, 1, 2.3)]; [touffe(rr(-3.6, 3.6), rr(-1, 1), 7.5 + rr(-.3, .9), rr(.8, 1.2), 420) for _ in range(20)]
        elif k == 1: t.tube('b', [(0, 0, 0), (0, 0, 2)], .18, 8); [touffe(rr(-.3, .3), 0, .9 + 8.6 * q / 30, .95 * math.sin(min(1, (q + 3) / 14) * PI / 2) * (1 - max(0, (q - 12) / 18) ** 1.4 * .93), 260) for q in range(30)]
        elif k == 2:
            t.tube('b', [(0, 0, 0), (-.3, 0, 4), (.2, 0, 8)], .22, 8, r1=.05)
            for q in range(26): z = rr(2.6, 9); w = (9.6 - z) * .42; s = rr(-w, w); t.tube('b', [(0, 0, z - .5), (s, 0, z)], .05, 5, r1=.02); touffe(s, rr(-.5, .5), z, rr(.6, 1.0), 330)
        else: t.tube('b', [(0, 0, 0), (.1, 0, 3)], .3, 8, r1=.2); [touffe(rr(-2.7, 2.7), rr(-1, 1), rr(3, 7.8), rr(1, 1.5), 480) for _ in range(20)]
        t.objets(); camera(0, 5, 10); nom = 'loin%d' % k; from PIL import Image
        bpy.context.scene.camera.rotation_euler = (PI / 2, 0, 0); bpy.context.scene.camera.location = (0, -40, 5); p = rendu(nom, 512, 512, 24, alpha=True); at.paste(Image.open(p), ((k % 2) * 512, (k // 2) * 512))
    a = np.array(at); m = a[..., 3] < 128; a[m, :3] = (70, 88, 45); Image.fromarray(a).save(os.path.join(SORTIE, 'lointains.webp'), quality=84, method=6, exact=True)

def garde():
    """Garde-corps en fer forgé, 2 m × 1 m, qui se répète."""
    t = scene(1.6, .8); mat('fer', '#2a3033', .4, .6)
    for z, r in ((.03, .018), (.16, .012), (.80, .012), (.97, .026)): t.tube('fer', [(-1, z, 0), (3, z, 0)], r, 8)
    for i in range(-4, 21): t.tube('fer', [((i + .5) * .125, .03, 0), ((i + .5) * .125, .97, 0)], .0085, 6)
    for i in range(-4, 21):
        for z, r in ((.885, .05), (.095, .04)): t.tour('fer', [(r - .008, -.008), (r - .008, .008), (r + .006, .008), (r + .006, -.008), (r - .008, -.008)], (i * .125, z, 0), 16)
    for i in range(-1, 6): [t.tour('fer', [(r - .009, -.009), (r - .009, .009), (r + .006, .009), (r + .006, -.009), (r - .009, -.009)], (i * .5 + .25 + dx, .48 + dz, 0), 20) for r, dx, dz in ((.1, 0, .1), (.1, 0, -.1), (.045, 0, 0))]
    for i in range(-1, 4): t.tube('fer', [(i * 1., 0, 0), (i * 1., 1, 0)], .024, 8)
    t.objets(); carte('garde', 1024, 512, 2, 1, .5)

def panneaux():
    """Enseignes et marquages dessinés à plat."""
    from PIL import Image, ImageDraw, ImageFont
    fo = lambda n: ImageFont.truetype(os.path.join(TMP, 'saira-extra-condensed-800.ttf'), n)
    W, H = 2048, 1024; im = Image.new('RGB', (W, H), '#888'); d = ImageDraw.Draw(im)
    def bloc(x, y, w, h, txt, f, e, cadre=True, k=.72):
        d.rectangle((x, y, x + w - 1, y + h - 1), fill=f); n = int(h * k)
        while d.textlength(txt, font=fo(n)) > w * .9: n -= 2
        if cadre: d.rectangle((x + 6, y + 6, x + w - 7, y + h - 7), outline=e, width=4)
        d.text((x + w / 2, y + h * .5), txt, font=fo(n), fill=e, anchor='mm')
    for i, (t, f, e) in enumerate([('VYNEX', '#0f3b46', '#19d3da'), ('CAFÉ SOLEIL', '#ffc93a', '#5a2413'), ('RADIO AZUR 98.4', '#e8432a', '#ffffff'), ('BAIE VIVE GP', '#f6f4ee', '#0f3b46')]): bloc(i * 512, 0, 512, 128, t, f, e, False)
    bloc(0, 128, 1024, 128, 'BAIE VIVE GP', '#e8432a', '#ffffff'); bloc(1024, 128, 1024, 128, 'TUNNEL DU CAP', '#0f3b46', '#ffffff')
    for i, t in enumerate(['LES TOURS', 'GRAND BOULEVARD', 'VIEILLE VILLE', 'LES JARDINS']): bloc(i * 512, 256, 512, 128, t, '#0f5c49', '#ffffff')
    for i, (t, f, e) in enumerate([('CORNICHE DU CAP', '#0f5c49', '#ffffff'), ('GRAND HÔTEL', '#12324a', '#f3d27a'), ('CASINO', '#7a1628', '#ffe08a'), ('VYNEX', '#0f3b46', '#19d3da')]): bloc(i * 512, 384, 512, 128, t, f, e)
    for i, (t, u, f, e) in enumerate([('MARÉE', 'poissons du jour', '#0d6f86', '#ffffff'), ('SOLEIL', 'le café du matin', '#ffb52e', '#54200f'), ('VYNEX', 'parlez-vous', '#0b2f3a', '#19d3da'), ('AZUR', 'la radio de la baie', '#e8432a', '#fff3d8')]):
        x = i * 512; d.rectangle((x, 512, x + 511, 767), fill=f); d.ellipse((x + 322, 540, x + 500, 718), fill=tuple(int(255 * min(1, q ** (1 / 2.2) * 1.25)) for q in hexa(f))); d.text((x + 34, 610), t, font=fo(150), fill=e, anchor='lm'); d.text((x + 38, 712), u, font=fo(50), fill=e, anchor='lm')
    # panneaux routiers
    for i in range(4): d.rectangle((i * 256, 768, i * 256 + 255, 1023), fill='#8d9499')
    d.ellipse((4, 772, 251, 1019), fill='#ffffff'); d.ellipse((14, 782, 241, 1009), fill='#1747b5'); d.text((128, 900), '50', font=fo(170), fill='#fff', anchor='mm')
    d.polygon([(384, 770), (510, 896), (384, 1022), (258, 896)], fill='#fff'); d.polygon([(384, 800), (480, 896), (384, 992), (288, 896)], fill='#ffcb1f')
    for i, m in ((2, -1), (3, 1)):
        x = i * 256; d.rectangle((x, 768, x + 255, 1023), fill='#17191c'); [d.polygon([(x + 128 - m * 60, 790 + q * 74), (x + 128 + m * 60, 827 + q * 74), (x + 128 - m * 60, 864 + q * 74), (x + 128 - m * 14, 827 + q * 74)], fill='#fff') for q in range(3)]
    im.save(os.path.join(SORTIE, 'panneaux.webp'), quality=90, method=6)
    r = Image.new('RGB', (256, 64), '#f3efe6'); d = ImageDraw.Draw(r); d.rectangle((0, 0, 127, 63), fill='#c8301f'); a = np.array(r).astype(float); y = np.arange(64) / 64; a *= (.78 + .3 * np.abs(np.sin(y * PI * 2)))[:, None, None]; a *= .9 + .1 * bruitfft(256, 1.6, 4)[:64, :, None]; Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(os.path.join(SORTIE, 'rail.webp'), quality=88)
    r = Image.new('RGB', (512, 512), '#0f7f8c'); d = ImageDraw.Draw(r); [d.polygon([(0, y + 256), (256, y + 80), (512, y + 256), (512, y + 350), (256, y + 174), (0, y + 350)], fill='#fff0bd') for y in (-256, 0, 256)]; a = np.array(r).astype(float); a *= (.86 + .14 * bruitfft(512, 1.5, 6))[..., None]; a[::64] *= .6; a[1::64] *= .8; Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(os.path.join(SORTIE, 'saut.webp'), quality=86)
    a = 222 + 26 * bruitfft(256, 1.8, 8); a = np.repeat(a[..., None], 3, -1); a[:, ::64] *= .55; a[:, 1::64] *= 1.12; Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(os.path.join(SORTIE, 'zinc.webp'), quality=88)

if __name__ == '__main__':
    F_ = dict(pave=pave, trottoir=trottoir, muret=muret, tuiles=tuiles, roche=roche, bitume=bitume, terre=terre, haie=haie, feuillage=feuillage, palme=palme, lointains=lointains, garde=garde, panneaux=panneaux)
    for k in (sys.argv[1:] or F_): F_[k](); print('matière', k, flush=True)
