"""Façades modélisées en relief puis cuites en textures (couleur, relief, reflets, lumières)."""
import sys
from commun import *
B = 3.2                         # une travée = un étage = 3,2 m
random.seed(4); rr = random.uniform
LUM = ['#ffcf8a', '#ffe2ad', '#ffb763', '#fff0d0', '#ffd9a0']

def base():
    s = vide(); MATS.clear(); monde((1.02, 1.03, 1.06), (.3, .27, .23)); 
    so = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); so.data.energy = .9; so.data.angle = .5; so.rotation_euler = (.75, -.35, 0); s.collection.objects.link(so)
    return Tas()
def noir(t, x, z, w, h, y=.35, p=.42):
    """Vitre : fond sombre, rideaux, lumière aléatoire la nuit."""
    c = tuple(k * rr(.5, 1.1) for k in hexa(random.choice(LUM))) if random.random() < p else (0, 0, 0)
    n = 6
    for k in range(n): # dégradé de reflet du ciel
        a = k / n; t.ajoute('verre%d' % k, [(x, y, z + h * a), (x + w, y, z + h * a), (x + w, y, z + h * (a + 1 / n)), (x, y, z + h * (a + 1 / n))], [[0, 1, 2, 3]], c)
def verres():
    for k in range(6): mat('verre%d' % k, tuple(v * (.55 + .16 * k) for v in (.07, .12, .155)), .07, .25, verre=1)
def rideaux(t, x, z, w, h, y):
    if random.random() < .75:
        o = rr(.1, .34) * w
        for a, b in ((x, x + o), (x + w - o, x + w)):
            n = 7
            for k in range(n): u = a + (b - a) * k / n; t.boite('rideau', u, u + (b - a) / n * .8, y - .02 - .01 * (k % 2), y, z, z + h, b=.004)
def pan(t, m, x0, x1, z0, z1, y1=.5, c=(1, 1, 1)): t.boite(m, x0, x1, 0, y1, z0, z1, c)
def blocs(t, m, x0, x1, z0, z1, hz=.4, lx=.95):
    """Pierres de taille chanfreinées."""
    k = round((z1 - z0) / hz); h = (z1 - z0) / k
    for j in range(k):
        x = x0 - (lx / 2 if j % 2 else 0)
        while x < x1 - .01:
            a, b = max(x, x0), min(x + lx, x1)
            if b - a > .03: v = rr(.86, 1); t.boite(m, a, b, 0, .4, z0 + j * h, z0 + (j + 1) * h, (v, v * rr(.97, 1), v * rr(.93, .99)), b=.014)
            x += lx
def garde(t, x0, x1, z, h, y, pas=.115):
    t.boite('fer', x0, x1, y - .02, y + .02, z + h - .05, z + h, b=.008); t.boite('fer', x0, x1, y - .012, y + .012, z + .05, z + .08); t.boite('fer', x0, x1, y - .012, y + .012, z + h - .2, z + h - .175)
    n = round((x1 - x0) / pas)
    for k in range(n + 1): u = x0 + (x1 - x0) * k / n; t.boite('fer', u - .009, u + .009, y - .009, y + .009, z, z + h)
    for k in range(n):
        u = x0 + (x1 - x0) * (k + .5) / n; r = .045
        for zz in (z + h - .115, z + h * .42): t.tour('fer', [(r - .009, -.01), (r - .009, .01), (r + .006, .01), (r + .006, -.01), (r - .009, -.01)], (u, y, zz), 12, ax='y')

def H():
    t = base(); verres(); mat('pierre', '#f0e4cb', .8, teinte=1, bruit=.2); mat('moulure', '#f7eedb', .7, teinte=1, bruit=.1); mat('bois', '#f4f1ea', .45); mat('fer', '#15191c', .4, .6); mat('rideau', '#cfc6b4', .9)
    for i in range(-1, 5):
        for j in range(-1, 5):
            x, z = i * B, j * B; a, b = x + .92, x + 2.28; c, d = z + .28, z + 2.62
            blocs(t, 'pierre', x, a - .16, z, z + B); blocs(t, 'pierre', b + .16, x + B, z, z + B); blocs(t, 'pierre', a - .16, b + .16, d + .12, z + B, .23); pan(t, 'pierre', a - .2, b + .2, z, c)
            for u, v in ((a - .18, a), (b, b + .18)): t.boite('moulure', u, v, -.07, .4, c, d, b=.02); t.boite('moulure', u + .05, v - .05, -.1, 0, c + .1, d - .05, b=.02)
            t.boite('moulure', a - .18, b + .18, -.07, .4, d, d + .16, b=.02)
            for k, (e, h) in enumerate(((.12, .05), (.18, .05), (.26, .06))): t.boite('moulure', a - .2 - k * .03, b + .2 + k * .03, -e, .1, d + .16 + k * .05, d + .16 + k * .05 + h, b=.012)
            t.extr('moulure', [(x + 1.5, d - .04), (x + 1.7, d - .04), (x + 1.76, d + .2), (x + 1.44, d + .2)], -.15, 0)
            for u in (a - .1, b + .1): t.boite('moulure', u - .06, u + .06, -.2, 0, d - .12, d + .16, b=.03)
            noir(t, a, c, b - a, d - c); rideaux(t, a, c, b - a, d - c, .345)
            for u, v in ((a, a + .08), (x + 1.55, x + 1.65), (b - .08, b)): t.boite('bois', u, v, .2, .36, c, d, b=.012)
            for w in (c, c + .5, c + 1.68, d - .09): t.boite('bois', a, b, .21, .36, w, w + (.09 if w in (c,) else .05), b=.01)
            t.boite('bois', a, b, .23, .36, c, c + .5); [t.boite('bois', u, u + .42, .2, .3, c + .12, c + .42, b=.03) for u in (a + .13, a + .8)]
            t.boite('moulure', a - .22, b + .22, -.34, .1, c - .12, c, b=.03); [t.boite('moulure', u - .07, u + .07, -.26, 0, c - .36, c - .12, b=.03) for u in (a, b)]
            garde(t, a - .17, b + .17, c, 1.0, -.29)
        for j in range(-1, 5): # bandeau filant
            for k, (e, h) in enumerate(((.05, .05), (.1, .05), (.15, .05))): t.boite('moulure', i * B, (i + 1) * B, -e, .1, j * B - .1 + k * .05, j * B - .05 + k * .05, b=.01)
    t.objets(); camera(2 * B, 2 * B, 4 * B); quatre('H', 2048, 2048, lum=True)

def O():
    t = base(); verres(); mat('crepi', '#fbf3e6', .92, teinte=1, bruit=.3, echelle=.9); mat('cadre', '#fbf6ea', .8, bruit=.12); mat('volet', '#2f6f66', .55, bruit=.25, echelle=6); mat('bois', '#f3efe4', .5); mat('rideau', '#e6dfd0', .9)
    mat('fer', '#22282a', .5, .4); mat('feuille', '#3f7430', .8); mat('fleur', '#fff', .7); mat('pot', '#b4603a', .85); mat('linge', '#fff', .95); mat('tuyau', '#a59d8c', .5, .3)
    for i in range(-1, 5):
        for j in range(-1, 5):
            x, z = i * B, j * B; w = 1.05; a, b = x + (B - w) / 2, x + (B + w) / 2; c, d = z + .78, z + 2.5; ii, jj = i % 4, j % 4; random.seed(ii * 9 + jj * 31)
            pan(t, 'crepi', x, a, z, z + B); pan(t, 'crepi', b, x + B, z, z + B); pan(t, 'crepi', a, b, z, c); pan(t, 'crepi', a, b, d, z + B)
            t.boite('cadre', a - .15, a, -.03, .3, c, d + .15, b=.01); t.boite('cadre', b, b + .15, -.03, .3, c, d + .15, b=.01); t.boite('cadre', a, b, -.03, .3, d, d + .15, b=.01); t.boite('cadre', a - .22, b + .22, -.16, .3, c - .1, c, b=.02)
            etat = random.choice('OOOFM')
            noir(t, a, c, w, d - c, .28); rideaux(t, a, c, w, d - c, .27)
            for u, v in ((a, a + .07), (x + B / 2 - .04, x + B / 2 + .04), (b - .07, b)): t.boite('bois', u, v, .15, .29, c, d, b=.01)
            for q in (c, c + .58, c + 1.15, d - .07): t.boite('bois', a, b, .16, .29, q, q + .06, b=.01)
            def volet(u, y, ang=0):
                L = w / 2 + .02
                def tf(p): q = (p[0] - u) ; return (u + q * math.cos(ang) - (p[1] - y) * math.sin(ang), y + q * math.sin(ang) + (p[1] - y) * math.cos(ang), p[2])
                v0 = rr(.88, 1.05); cc = (v0, v0, v0)
                for p, q in ((u, u + .07), (u + L - .07, u + L)): t.boite('volet', p, q, y - .045, y, c, d, cc, b=.008, tf=tf)
                for q in (c, c + .82, d - .09): t.boite('volet', u, u + L, y - .045, y, q, q + .09, cc, b=.008, tf=tf)
                k = 0; q = c + .1
                while q < d - .12:
                    if abs(q - c - .85) > .06: t.ajoute('volet', [tf(p) for p in ((u + .07, y - .04, q), (u + L - .07, y - .04, q), (u + L - .07, y - .006, q + .05), (u + .07, y - .006, q + .05))], [[0, 1, 2, 3]], cc); t.ajoute('volet', [tf(p) for p in ((u + .07, y - .04, q - .008), (u + L - .07, y - .04, q - .008), (u + L - .07, y - .04, q + .002), (u + .07, y - .04, q + .002))], [[0, 1, 2, 3]], cc)
                    q += .052
                for q in (c + .25, d - .3): t.boite('fer', u + .01, u + .2, y - .055, y - .04, q, q + .03, tf=tf)
            if etat in 'O': volet(a - w / 2 - .06, -.02); volet(b + .04, -.02)
            elif etat == 'M': volet(a - w / 2 - .06, -.02); volet(b - w / 2, .05)
            else: volet(a, .05); volet(b - w / 2 - .02, .05)
            if etat != 'F' and random.random() < .6:
                t.boite('pot', a + .06, b - .06, -.36, -.17, c - .02, c + .16, b=.015); garde(t, a - .02, b + .02, c - .05, .3, -.4, .14); col = random.choice(['#d92f4f', '#ef6f94', '#fff', '#e8472b', '#b04ad0'])
                for k in range(150):
                    p = (rr(a, b), rr(-.46, -.15), c + .12 + abs(random.gauss(0, .13)) - (.2 if random.random() < .3 else 0)); r = rr(.02, .045); f = random.random() < .38; g = rr(.6, 1.2)
                    t.tour('fleur' if f else 'feuille', [(0, -r), (r, 0), (0, r)], p, 5, tuple(v * g for v in hexa(col)) if f else (g, g, g))
        z = -B
        for j in range(-1, 5): t.boite('cadre', i * B, (i + 1) * B, -.045, .1, j * B - .06, j * B + .06, b=.015)
        if i % 4 == 1: t.tube('tuyau', [(i * B + .12, -.09, -B), (i * B + .12, -.09, 5 * B)], .055, 10); [t.boite('tuyau', i * B + .04, i * B + .2, -.12, 0, j * B / 2, j * B / 2 + .05) for j in range(-2, 10)]
    random.seed(2)
    for (i, j) in ((2, 1),):
        for ox in (0,):
            x, z = i * B - .5, j * B + .55; t.tube('fer', [(x, -.5, z), (x + 2, -.5, z - .06), (x + 4, -.5, z)], .008, 5); u = x + .15
            while u < x + 3.7: w = rr(.3, .6); h = rr(.4, .75); t.boite('linge', u, u + w, -.51, -.49, z - h - .03, z - .02, hexa(random.choice(['#fff', '#f2f2f2', '#8db7d8', '#e98b7a', '#f3d27a'])), b=.006); u += w + rr(.05, .2)
    t.objets(); camera(2 * B, 2 * B, 4 * B); quatre('O', 2048, 2048, lum=True)

def P_():
    t = base(); verres(); mat('stuc', '#fffaf0', .75, teinte=1, bruit=.1, echelle=1); mat('moul', '#fffdf6', .6, bruit=.05); mat('bois', '#fdfdfb', .4); mat('rideau', '#e9dfc9', .9); mat('toileb', '#1f7f9b', .85); mat('toilew', '#fdf9ee', .85); mat('fer', '#c9a45a', .35, .8)
    def bal(x, y, z, h): t.tour('moul', [(.055, 0), (.055, .06), (.03, .09), (.06, .28), (.065, .36), (.028, .6), (.05, .7), (.055, h)], (x, y, z), 10)
    for i in range(-1, 5):
        for j in range(-1, 5):
            x, z = i * B, j * B; w = 1.3; a, b = x + (B - w) / 2, x + (B + w) / 2; c, m = z + .25, z + 1.9; r = w / 2; X = x + B / 2; n = 14
            pan(t, 'stuc', x, a, z, z + B); pan(t, 'stuc', b, x + B, z, z + B); pan(t, 'stuc', a, b, z, c)
            ar = [(X - r * math.cos(PI * k / n), m + r * math.sin(PI * k / n)) for k in range(n + 1)]
            for k in range(n): (p, q), (u, v) = ar[k], ar[k + 1]; t.extr('stuc', [(p, q), (u, v), (u, z + B), (p, z + B)], 0, .4)
            for k in range(n):
                q = lambda R, k: (X - R * math.cos(PI * k / n), m + R * math.sin(PI * k / n))
                t.extr('moul', [q(r, k), q(r, k + 1), q(r + .17, k + 1), q(r + .17, k)], -.07, .1); t.extr('moul', [q(r + .17, k), q(r + .17, k + 1), q(r + .24, k + 1), q(r + .24, k)], -.12, .1)
            t.extr('moul', [(X - .1, m + r - .05), (X + .1, m + r - .05), (X + .16, m + r + .32), (X - .16, m + r + .32)], -.2, 0)
            for u, v in ((a - .17, a), (b, b + .17)): t.boite('moul', u, v, -.07, .4, c, m, b=.02); t.boite('moul', u - .04, v + .04, -.12, .1, m - .1, m, b=.02)
            noir(t, a, c, w, m - c + r, .32, .5); rideaux(t, a, c, w, m - c, .315)
            for u, v in ((a, a + .08), (X - .05, X + .05), (b - .08, b)): t.boite('bois', u, v, .18, .33, c, m + (.62 if u == X - .05 else .05), b=.01)
            for q in (c, c + .95, m - .03): t.boite('bois', a, b, .19, .33, q, q + .07, b=.01)
            for k in range(1, 4): an = PI * k / 4; t.tube('bois', [(X, .26, m), (X - r * math.cos(an), .26, m + r * math.sin(an))], .022, 6)
            # pilastre
            for u in (x,): t.boite('moul', u - .22, u + .22, -.12, .1, z, z + B, b=.02); t.boite('moul', u - .28, u + .28, -.19, .1, z + B - .42, z + B - .3, b=.03); t.boite('moul', u - .28, u + .28, -.17, .1, z + .12, z + .3, b=.03); t.tour('moul', [(0, 0), (.09, .02), (.1, .06), (.06, .08)], (u, -.13, z + B - .62), 12, ax='y')
            # balcon à balustres
            t.boite('moul', x + .38, x + B - .38, -.72, .1, c - .15, c, b=.03); t.boite('moul', x + .42, x + B - .42, -.7, -.5, c + .82, c + .95, b=.03)
            for u in (x + .5, X, x + B - .5): t.boite('moul', u - .09, u + .09, -.69, -.51, c, c + .82, b=.02)
            for k in range(13): u = x + .7 + k * .15; (abs(u - X) > .1) and bal(u, -.6, c, .82)
            for u in (x + .62, x + B - .62): t.extr('moul', [(u - .08, c - .55), (u + .08, c - .55), (u + .08, c - .15), (u - .08, c - .15)], -.45, 0)
            if i % 2 == 0: # store banne rayé
                k0 = 12
                for k in range(k0):
                    u = x + .55 + (B - 1.1) * k / k0; v = u + (B - 1.1) / k0; mm = 'toileb' if k % 2 else 'toilew'
                    t.ajoute(mm, [(u, -.72, m - .02), (v, -.72, m - .02), (v, -.02, m + .55), (u, -.02, m + .55)], [[0, 1, 2, 3]]); t.ajoute(mm, [(u, -.72, m - .2), ((u + v) / 2, -.72, m - .25), (v, -.72, m - .2), (v, -.72, m - .02), (u, -.72, m - .02)], [[0, 1, 2, 3, 4]])
        for j in range(-1, 5):
            for k, (e, h) in enumerate(((.08, .06), (.16, .06), (.26, .08))): t.boite('moul', i * B, (i + 1) * B, -e, .1, j * B - .14 + k * .06, j * B - .14 + k * .06 + h, b=.012)
            for k in range(16): u = i * B + (k + .25) * .2; t.boite('moul', u, u + .1, -.15, .1, j * B - .22, j * B - .13, b=.01)
    t.objets(); camera(2 * B, 2 * B, 4 * B); quatre('P', 2048, 2048, lum=True)

def G():
    t = base(); mat('alu', '#c3ccd2', .3, .85); mat('fonce', '#39464f', .4, .7); random.seed(8)
    for k in range(14): v = rr(.55, 1.15); mat('v%d' % k, (.16 * v, .30 * v, .37 * v), .05, .75, teinte=1, verre=1)
    for i in range(-1, 5):
        for j in range(-1, 5):
            random.seed((i % 4) * 7 + (j % 4) * 13)
            for q in range(2):
                x, z = i * B + q * B / 2, j * B; L = B / 2; c = tuple(k * rr(.4, 1) for k in hexa(random.choice(LUM + ['#dff0ff']))) if random.random() < .3 else (0, 0, 0); dx, dz = rr(-.018, .018), rr(-.018, .018)
                t.ajoute('v%d' % random.randrange(14), [(x + .05, .1 + dx + dz, z + .62), (x + L - .05, .1 - dx + dz, z + .62), (x + L - .05, .1 - dx - dz, z + B - .05), (x + .05, .1 + dx - dz, z + B - .05)], [[0, 1, 2, 3]], c)
                t.boite('fonce', x + .05, x + L - .05, .08, .3, z + .1, z + .56, b=.02); [t.boite('alu', x + .1, x + L - .1, .05, .1, z + .16 + k * .09, z + .19 + k * .09) for k in range(4)]
                t.boite('alu', x - .045, x + .045, -.16, .3, z, z + B, b=.012); t.boite('alu', x - .015, x + .015, -.24, 0, z, z + B, b=.006)
            t.boite('alu', i * B, (i + 1) * B, -.09, .3, j * B - .03, j * B + .1, b=.015); t.boite('alu', i * B, (i + 1) * B, -.05, .3, j * B + .56, j * B + .63, b=.01)
    t.objets(); camera(2 * B, 2 * B, 4 * B); quatre('G', 2048, 2048, lum=True)

def M():
    t = base(); verres(); mat('beton', '#f6f3ec', .8, teinte=1, bruit=.14, echelle=1); mat('dalle', '#fbf9f4', .7, bruit=.1); mat('lame', '#a8713f', .6, bruit=.35, echelle=8); mat('alu', '#3d4449', .4, .6); mat('gc', '#bfe0e2', .06, .3); mat('rideau', '#e2ddd2', .9); mat('feuille', '#4a7f38', .8); mat('pot', '#5d5a55', .8); mat('fond', '#cfc6b8', .85, bruit=.1); mat('mob', '#e2723f', .8)
    for i in range(-1, 5):
        for j in range(-1, 5):
            ii, jj = i % 4, j % 4; random.seed(ii * 5 + jj * 17 + 3); x, z = i * B, j * B; log = (ii + jj // 2) % 4 != 1
            if log:
                noir(t, x + .1, z + .14, B - .2, B - .5, 1.3, .5); rideaux(t, x + .1, z + .14, B - .2, B - .5, 1.29); t.boite('fond', x - .05, x + .1, .02, 1.35, z, z + B); t.boite('fond', x + B - .1, x + B + .05, .02, 1.35, z, z + B); t.boite('dalle', x, x + B, 0.03, 1.4, z + B - .34, z + B - .081)
                for u in (x + .1, x + 1.1, x + 2.1, x + B - .16): t.boite('alu', u, u + .06, 1.2, 1.3, z + .14, z + B - .34)
                t.boite('dalle', x, x + B, -.5, 1.4, z - .08, z + .14, b=.02)
                t.boite('gc', x + .04, x + B - .04, -.46, -.44, z + .18, z + 1.12); t.boite('alu', x, x + B, -.48, -.42, z + 1.12, z + 1.17, b=.01); [t.boite('alu', u, u + .04, -.47, -.43, z + .1, z + 1.12) for u in (x + .02, x + B / 2, x + B - .06)]
                if random.random() < .65:
                    u = x + rr(.4, 2.4); t.boite('pot', u, u + .45, .1, .5, z + .14, z + .6, b=.03)
                    for k in range(90): r = rr(.03, .07); g = rr(.6, 1.2); t.tour('feuille', [(0, -r), (r, 0), (0, r)], (u + .22 + random.gauss(0, .22), .3 + random.gauss(0, .2), z + 1 + random.gauss(0, .3)), 5, (g, g, g))
                else: u = x + rr(.4, 1.8); t.boite('mob', u, u + .6, .3, .9, z + .5, z + .6, b=.02); t.boite('mob', u, u + .6, .85, .95, z + .5, z + 1.1, b=.02)
            else:
                pan(t, 'beton', x, x + .5, z, z + B); pan(t, 'beton', x + .5, x + B, z, z + .5); pan(t, 'beton', x + .5, x + B, z + 2.6, z + B); pan(t, 'beton', x + 2.1, x + B, z + .5, z + 2.6); noir(t, x + .5, z + .5, 1.6, 2.1, .3); rideaux(t, x + .5, z + .5, 1.6, 2.1, .29)
                for u in (x + .5, x + 1.27, x + 2.04): t.boite('alu', u, u + .06, .15, .3, z + .5, z + 2.6)
                for k in range(11): t.boite('lame', x + 2.14 + k * .095, x + 2.2 + k * .095, -.08, 0, z + .1, z + B - .1, (rr(.75, 1.1),) * 3, b=.008)
                t.boite('dalle', x, x + B, -.06, .1, z - .06, z + .06, b=.01)
    t.objets(); camera(2 * B, 2 * B, 4 * B); quatre('M', 2048, 2048, lum=True)

NOMS = ['BOULANGERIE', 'CAFÉ DU PORT', 'LIBRAIRIE', 'FLEURS', 'GLACES', 'PHARMACIE', 'CHEZ LINA', 'PRIMEURS']
def S():
    t = base(); mat('mur', '#e2d3b6', .85, bruit=.2); mat('soub', '#8f8676', .9, bruit=.2); mat('or', '#f6d48a', .4, .3); mat('fer', '#1b1f21', .4, .6); mat('objet', '#fff', .7); mat('int', '#7a5a3a', .9, verre=1); mat('feuille', '#3f7a30', .8); mat('vit', '#7fa0a8', .05, .3, verre=1); mat('lampe', '#ffe7b0', .4, emis=2.5, verre=1)
    cs = ['#7d2530', '#174e57', '#24402d', '#96416a', '#237796', '#1f6b40', '#a8461f', '#55407a']; L = 4.8
    for i in range(-1, 9):
        k = i % 8; random.seed(k * 11); x = i * L; c = mat('dev%d' % i, cs[k], .4, bruit=.12)
        t.boite('mur', x, x + .3, 0, .5, 0, 3.75, b=.02); t.boite('mur', x + L - .3, x + L, 0, .5, 0, 3.75, b=.02); t.boite('mur', x, x + L, 0, .5, 3.75, 4.3); t.boite('soub', x, x + .32, -.05, .5, 0, .5, b=.02); t.boite('soub', x + L - .32, x + L, -.05, .5, 0, .5, b=.02)
        D = 'dev%d' % i; a, b = x + .3, x + L - .3
        t.boite(D, a, b, -.16, .5, 2.95, 3.65, b=.02); t.boite(D, a - .05, b + .05, -.28, .1, 3.65, 3.78, b=.03); t.boite(D, a, b, -.2, .1, 2.86, 2.95, b=.02); t.boite(D, a, x + 3.2, -.1, .6, 0, .62, b=.02)
        for u in (a, x + 3.12, b - .2): t.boite(D, u, u + .2, -.14, .5, 0, 2.95, b=.02); t.boite(D, u + .04, u + .16, -.18, 0, .7, 2.7, b=.02)
        for u in (a + .3, a + 1.45): t.boite(D, u, u + 1.02, -.13, 0, .12, .5, b=.04)
        t.boite(D, a + 1.36, a + 1.44, -.05, .2, .62, 2.86, b=.01)
        # intérieur de la vitrine
        t.ajoute('int', [(a, 1.7, 0), (b, 1.7, 0), (b, 1.7, 3), (a, 1.7, 3)], [[0, 1, 2, 3]], hexa('#c98a45')); [t.boite('objet', a, b - 1.4, 1.2, 1.7, z, z + .04, hexa('#8a5f38')) for z in (1.05, 1.6, 2.15)]
        pal = [['#d9984f', '#b9742f', '#eec07c', '#8f5522'], ['#fff', '#7a4a2a', '#c23b2a', '#e9d8b0'], ['#a33', '#357', '#eb5', '#474', '#eee'], ['#e64a78', '#ffd23e', '#fff', '#b04ad0', '#e8472b'], ['#ffb3c7', '#fff1cf', '#8fd6c0', '#7a4a2a'], ['#fff', '#2fa866', '#dfeee6'], ['#d94f30', '#f3d27a', '#fff', '#356'], ['#e6452e', '#f59a23', '#8bbf3f', '#f7d63e', '#6b3f7a']][k]
        for z in (.62, 1.09, 1.64, 2.19):
            u = a + .1
            while u < x + 3.0:
                w = rr(.08, .26); h = rr(.1, .4); q = hexa(random.choice(pal)); y = .3 if z < 1 else 1.0
                if k in (3, 7): [t.tour('objet' if random.random() < .7 else 'feuille', [(0, -.05), (.05, 0), (0, .05)], (u + rr(0, w), y + rr(0, .2), z + rr(.04, h)), 6, q if random.random() < .7 else (1, 1, 1)) for _ in range(9)]
                else: t.boite('objet', u, u + w, y, y + .25, z, z + h, q, b=.015)
                u += w + rr(.02, .07)
        # porte
        t.boite(D, x + 3.44, b - .32, .115, .2, 0, .85, b=.02); t.boite(D, x + 3.32, x + 3.44, .1, .2, 0, 2.5, b=.01); t.boite(D, b - .32, b - .2, .1, .2, 0, 2.5, b=.01); t.boite(D, x + 3.32, b - .2, .08, .2, 2.5, 2.6, b=.01); t.boite('or', x + 3.46, x + 3.5, .02, .1, 1, 1.4, b=.01)
        for u in (a + .5, a + 1.9, x + 3.7): t.tour('lampe', [(0, -.09), (.09, 0), (0, .09)], (u, .9, 2.6), 10, hexa('#ffe2a8')); t.boite('fer', u - .01, u + .01, .89, .91, 2.7, 3)
        tx = bpy.data.curves.new('tx', 'FONT'); tx.body = NOMS[k]; tx.size = .52; tx.align_x = 'CENTER'; tx.extrude = .025; tx.bevel_depth = .006; o = bpy.data.objects.new('tx', tx); bpy.context.scene.collection.objects.link(o); o.location = (x + L / 2, -.17, 3.12); o.rotation_euler = (PI / 2, 0, 0); o.data.materials.append(MATS['or'])
        if NOMS[k]: 
            pass
    # le texte n'a pas d'attribut de couleur : matière dorée simple
    m = MATS['or']; n = m.node_tree; [n.links.remove(q) for q in list(n.nodes['Principled BSDF'].inputs['Base Color'].links)]; n.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*hexa('#f8dc9c'), 1)
    t.objets(); c = camera(4 * L, 2.15, 8 * L); bpy.context.scene.render.pixel_aspect_y = 1
    # 38,4 m × 4,3 m : pixels étirés pour tenir en 4096 × 512
    bpy.context.scene.render.pixel_aspect_x = (38.4 / 4096) / (4.3 / 512) if (38.4 / 4096) > (4.3 / 512) else 1
    bpy.context.scene.render.pixel_aspect_y = 1 if (38.4 / 4096) > (4.3 / 512) else (4.3 / 512) / (38.4 / 4096)
    quatre('S', 4096, 512, lum=True, tn=(2048, 256))

if __name__ == '__main__':
    F_ = dict(H=H, O=O, P=P_, G=G, M=M, S=S)
    for k in (sys.argv[1:] or F_): F_[k](); print('façade', k, flush=True)
