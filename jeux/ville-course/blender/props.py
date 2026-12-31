"""Objets répétés (arbres, lampadaires, bancs, bateaux…), modélisés une fois puis instanciés. Repère Blender : z vers le haut."""
from plan import *
def card(t, m, pts, uv, c=(1, 1, 1)): t.ajoute(m, pts, [[0, 1, 2, 3]], c, True, uv)
def cercle(r, z=0, n=10): return [(r, z)]
def kit():
    K = {}; random.seed(11); u = random.uniform; U = [(0, 0), (1, 0), (1, 1), (0, 1)]
    def neuf(n): K[n] = Tas(); return K[n]
    # palmier : stipe annelé et courbé, 26 palmes retombantes, régime sec sous la couronne
    for v, (H, pen) in enumerate(((9., .10), (11.5, .16))):
        t = neuf('palmier%d' % v); n = 22; pts = [(pen * H * (k / n) ** 2, 0, H * k / n) for k in range(n + 1)]; V = []; Fa = []; C = []
        for k, p in enumerate(pts):
            r = .19 + .16 * (1 - k / n) ** 3 + (.05 if k % 2 else 0) + (.10 if k > n - 3 else 0)
            for a in range(9): V.append((p[0] + r * math.cos(a * 2 * PI / 9), r * math.sin(a * 2 * PI / 9), p[2]))
        for k in range(n):
            for a in range(9): Fa.append([k * 9 + a, k * 9 + (a + 1) % 9, (k + 1) * 9 + (a + 1) % 9, (k + 1) * 9 + a]); g = .78 if k % 2 else 1; C.append((.40 * g, .29 * g, .18 * g))
        t.ajoute('uni', V, Fa, C, True); top = pts[-1]
        for k in range(30):
            a = k * 2.39996; f = k / 30; el = 1.25 - 1.75 * f; Lg = u(3.3, 4.2) * (1 - .15 * f); w = .56; m = 5; V = []; uv = []; Fa = []; C = []
            for i in range(m + 1):
                s_ = i / m; an = el - s_ * (1.15 + .35 * f); 
                if i == 0: x, z = .15, 0.
                else: x += Lg / m * math.cos(an); z += Lg / m * math.sin(an)
                for e in (-1, 0, 1): yy = e * w * (1 if 0 < i else .5); zz = z - abs(e) * .22 * math.sin(s_ * 3); V.append((top[0] + x * math.cos(a) - yy * math.sin(a), top[1] + x * math.sin(a) + yy * math.cos(a), top[2] + zz + .1)); uv.append((.5 + e * .5, s_))
            g = .62 + .5 * (1 - f)
            for i in range(m):
                for e in (0, 1): Fa.append([i * 3 + e, i * 3 + e + 1, i * 3 + e + 4, i * 3 + e + 3]); C.append((g * (1.35 if f > .85 else 1), g, g * (.5 if f > .85 else .9)))
            t.ajoute('palme', V, Fa, C, True, uv)
    # platane et arbre des jardins
    for v in range(2):
        t = neuf('arbre%d' % v); H = 3.2 if v == 0 else 2.6; E = '#a79a80' if v == 0 else '#6d5a44'; t.tube('uni', [(0, 0, 0), (.05, .02, H * .5), (-.04, .05, H)], .21, 9, hexa(E), .15); br = []
        for k in range(7): a = k * .9 + u(-.2, .2); e = u(.6, 1.15); l_ = u(1.6, 2.5); p1 = (l_ * .5 * math.cos(a) * math.cos(e), l_ * .5 * math.sin(a) * math.cos(e), H + l_ * .5 * math.sin(e)); p2 = (l_ * math.cos(a), l_ * math.sin(a), H + l_ * math.sin(e) * 1.05); t.tube('uni', [(0, 0, H - .2), p1, p2], .085, 6, hexa(E), .02)
        lob = [(0, 0, H + 2.5, 1.55)] + [(1.25 * math.cos(q), 1.25 * math.sin(q), H + 1.55 + u(-.25, .45), u(1.2, 1.5)) for q in [v + k * 1.2566 for k in range(5)]]; cc = np.array((0, 0, H + 1.6))
        for (lx, ly, lz, lr) in lob:
            for k in range(11):
                y = 1 - 2 * (k + .5) / 11; r = math.sqrt(1 - y * y); a = k * 2.39996 + lx * 3; e = u(.5, .92); c = np.array((lx + r * math.cos(a) * lr * e, ly + r * math.sin(a) * lr * e, lz + y * lr * .85 * e)); d = c - cc + [u(-1.1, 1.1) for _ in range(3)]; d /= np.linalg.norm(d); x = np.cross(d, (0, 0, 1)); x /= np.linalg.norm(x) + 1e-6; z = np.cross(x, d); an = u(0, 6); x, z = x * math.cos(an) + z * math.sin(an), z * math.cos(an) - x * math.sin(an); s_ = u(.72, 1.05); q = np.linalg.norm((c - cc) * (1, 1, 1.1)) / 2.6; g = (.42 + .62 * min(1, q)) * (.8 + .25 * y) * u(.88, 1.1)
                card(t, 'feuillage', [tuple(c + (-x - z) * s_), tuple(c + (x - z) * s_), tuple(c + (x + z) * s_), tuple(c + (-x + z) * s_)], U, (g * u(.92, 1.2), g, g * .82))
    # buisson fleuri
    t = neuf('buisson')
    for k in range(9): a = k * 2.4; y = u(.2, .7); c = np.array((.45 * math.cos(a), .45 * math.sin(a), y)); an = u(0, 6); x = np.array((math.cos(an), math.sin(an), 0)); z = np.array((-.4 * math.sin(an), .4 * math.cos(an), .9)); s_ = u(.5, .75); g = u(.6, 1); card(t, 'feuillage', [tuple(c + (-x - z) * s_), tuple(c + (x - z) * s_), tuple(c + (x + z) * s_), tuple(c + (-x + z) * s_)], U, (g, g, g))
    # lampadaires : double lanterne (mer, vieille ville) et mât moderne
    t = neuf('lampe0'); V_ = hexa('#23383c'); t.tour('uni', [(.26, 0), (.26, .12), (.17, .2), (.17, .75), (.22, .82), (.1, .95), (.075, 2.2), (.1, 2.3), (.07, 2.4), (.055, 4.3), (.09, 4.38), (.05, 4.5), (.05, 5.1), (0, 5.3)], n=12, c=V_)
    for s_ in (-1, 1):
        t.tube('uni', [(0, 0, 3.9), (s_ * .35, 0, 4.25), (s_ * .75, 0, 4.4), (s_ * .85, 0, 4.25)], .03, 6, V_); t.tour('uni', [(.06, 4.24), (.2, 4.12), (.21, 4.08), (0, 4.06)], (s_ * .85, 0, 0), 8, V_); t.tour('lampe', [(.17, 4.08), (.11, 3.62)], (s_ * .85, 0, 0), 8, hexa('#fff0cf')); t.tour('uni', [(.12, 3.62), (.08, 3.55), (0, 3.5)], (s_ * .85, 0, 0), 8, V_)
        t.tour('toile', [(.02, 0), (.0, 0)], n=3)
    t = neuf('lampe1'); G_ = hexa('#59666c'); t.tour('uni', [(.2, 0), (.2, .5), (.12, .55), (.07, 7.6), (0, 7.65)], n=10, c=G_); t.tube('uni', [(0, 0, 7.4), (.9, 0, 7.75), (2.5, 0, 7.8)], .045, 6, G_); t.boite('uni', 2.0, 3.0, -.16, .16, 7.74, 7.86, hexa('#cfd6d9'), b=.03); t.boite('lampe', 2.1, 2.9, -.12, .12, 7.71, 7.74, hexa('#fff0cf')); t.boite('toile', -.03, .03, .1, .85, 4.2, 6.2, hexa('#1799a6')); t.boite('toile', -.03, .03, -.85, -.1, 4.2, 6.2, hexa('#e8432a')); [t.boite('uni', -.02, .02, -.9, .9, z, z + .04, G_) for z in (4.18, 6.2)]
    # banc, table de café, potelet, bac fleuri, panneaux
    t = neuf('banc'); [t.boite('uni', -.95, .95, -.05 + k * .13, .06 + k * .13, .44, .48, hexa('#9a6a3c'), b=.01) for k in range(4)]; [t.boite('uni', -.95, .95, .44 + k * .03, .47 + k * .03, .56 + k * .14, .67 + k * .14, hexa('#9a6a3c'), b=.01) for k in range(3)]; [t.boite('uni', x - .03, x + .03, -.03, .5, 0, .46, hexa('#20292c')) for x in (-.75, .75)]
    t = neuf('cafe'); t.tour('uni', [(.04, 0), (.04, 2.45), (0, 2.5)], n=6, c=hexa('#e9e2d2'))
    for k in range(8):
        a, b = k * PI / 4, (k + 1) * PI / 4; q = lambda r, z, a: (r * math.cos(a), r * math.sin(a), z); cc = hexa('#fff8e8' if k % 2 else '#d8402c'); t.ajoute('toile', [(0, 0, 2.75), q(1.55, 2.2, a), q(1.55, 2.2, b)], [[0, 1, 2]], cc); t.ajoute('toile', [q(1.55, 2.2, a), q(1.55, 2.0, a), q(1.55, 2.0, b), q(1.55, 2.2, b)], [[0, 1, 2, 3]], cc)
    t.tour('uni', [(0, .74), (.48, .74), (.48, .70), (0, .70)][::-1], n=16, c=hexa('#fffdf6'))
    for k in range(3): a = k * 2.1 + .4; x, y = .85 * math.cos(a), .85 * math.sin(a); t.boite('uni', x - .2, x + .2, y - .2, y + .2, .43, .47, hexa('#b98a55')); t.boite('uni', x * 1.2 - .19, x * 1.2 + .19, y * 1.2 - .03, y * 1.2 + .03, .47, .9, hexa('#b98a55')); [t.boite('uni', x + i - .015, x + i + .015, y + j - .015, y + j + .015, 0, .44, hexa('#3a2c20')) for i in (-.17, .17) for j in (-.17, .17)]
    t = neuf('borne'); t.tour('uni', [(.11, 0), (.11, .1), (.07, .14), (.065, .72), (.1, .76), (.1, .82), (.04, .92), (0, .93)], n=10, c=hexa('#2b3a3d'))
    t = neuf('bac'); t.tour('uni', [(.42, 0), (.55, .1), (.62, .55), (.7, .6), (.7, .7), (.58, .7), (.55, .6), (0, .6)], n=14, c=hexa('#d8b48a'))
    for k in range(7): a = k * 2.4; an = u(0, 6); c = np.array((.25 * math.cos(a), .25 * math.sin(a), .95)); x = np.array((math.cos(an), math.sin(an), 0)); z = np.array((-.3 * math.sin(an), .3 * math.cos(an), .9)); g = u(.7, 1.1); card(t, 'feuillage', [tuple(c + (-x - z) * .5), tuple(c + (x - z) * .5), tuple(c + (x + z) * .5), tuple(c + (-x + z) * .5)], U, (g, g, g))
    for n, (a, b) in dict(p50=(0, 768), prio=(256, 768), chevg=(512, 768), chevd=(768, 768)).items():
        t = neuf('sig_' + n); t.tour('uni', [(.045, 0), (.045, 3.1 if n[0] == 'p' else 1.2), (0, 3.1 if n[0] == 'p' else 1.2)], n=8, c=hexa('#c9cfd2')); r = .5 if n == 'p50' else .56 if n == 'prio' else .62; z = 2.75 if n[0] == 'p' else 1.25; uv = lambda x, y: ((a + 128 + 122 * x) / 2048, 1 - (b + 128 - 122 * y) / 1024); m = 20 if n == 'p50' else 4; pt = [(math.sin(k * 2 * PI / m + (PI / 4 if n[0] == 'c' else 0)), math.cos(k * 2 * PI / m + (PI / 4 if n[0] == 'c' else 0))) for k in range(m)]
        if n[0] == 'c': pt = [(x * 1.414, y * 1.414) for x, y in pt]
        t.ajoute('panneaux', [(-x * r, .06, z + y * r) for x, y in pt], [list(range(m))[::-1]], uv=[uv(x, y) for x, y in pt]); t.ajoute('uni', [(-x * r, .055, z + y * r) for x, y in pt], [list(range(m))], hexa('#9aa2a6'))
    # voilier et yacht (avant = -Y)
    def coque(t, L_, l_, h, c, zb=-.5, m='uni'):
        n = 10; V = []; Fa = []
        for i in range(n + 1):
            s_ = i / n; w = l_ * (1 - max(0, (s_ - .35) / .65) ** 2.2) * (.82 + .18 * min(1, s_ * 4)); y = L_ / 2 - L_ * s_; up = h * (1 + .35 * s_ ** 2)
            V += [(-w, y - (.12 * L_ * (s_ > .9)), up), (-w * .8, y, h * .3), (0, y + .06 * L_ * (s_ > .8), zb), (w * .8, y, h * .3), (w, y - (.12 * L_ * (s_ > .9)), up)]
        for i in range(n):
            for k in range(4): a = i * 5 + k; Fa.append([a, a + 1, a + 6, a + 5])
        Fa.append([0, 4, 3, 2, 1]); t.ajoute(m, V, Fa, hexa(c), False); t.ajoute('uni', [(x, y, z - .12) for i in range(n + 1) for x, y, z in (V[i * 5], V[i * 5 + 4])], [[i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1] for i in range(n)], hexa('#c99a63'))
    t = neuf('voilier'); coque(t, 11, 1.7, 1.2, '#ffffff'); t.boite('uni', -.8, .8, -1.5, 2, 1.1, 1.75, hexa('#f4f4f0'), b=.1); t.boite('noirr', -.82, .82, -1.2, 1.4, 1.35, 1.6, hexa('#22303a')); t.tour('uni', [(.08, 1), (.05, 15.5), (0, 15.5)], (0, -1, 0), 6, hexa('#eef0f0')); t.boite('uni', -.05, .05, -1, 3.8, 2.4, 2.5, hexa('#eef0f0')); t.ajoute('toile', [(0, -.9, 2.7), (.25, 1.4, 2.7), (0, 3.7, 2.7), (.18, .6, 8), (0, -.9, 15)], [[0, 1, 3, 4], [1, 2, 3], [2, 4, 3]], hexa('#fffdf4')); t.ajoute('toile', [(0, -5.8, 1.7), (.3, -2.6, 1.9), (0, -1.1, 13)], [[0, 1, 2]], hexa('#e8432a'))
    t = neuf('yacht'); coque(t, 26, 3.4, 2.9, '#ffffff', -.8); t.boite('uni', -2.7, 2.7, -5.5, 9.5, 2.8, 5.0, hexa('#fbfbf8'), b=.35); t.boite('noirr', -2.74, 2.74, -5.6, 7, 3.6, 4.5, hexa('#16222b'), b=.05); t.boite('uni', -2.9, 2.9, -4, 9.8, 5.0, 5.2, hexa('#ffffff'), b=.08); t.boite('uni', -2.1, 2.1, -2.6, 5, 5.2, 7.1, hexa('#fbfbf8'), b=.3); t.boite('noirr', -2.14, 2.14, -2.7, 3.5, 5.8, 6.7, hexa('#16222b'), b=.05); t.boite('uni', -2.3, 2.3, -1.4, 5.5, 7.1, 7.3, hexa('#fff'), b=.08); t.boite('uni', -.12, .12, 2, 2.6, 7.3, 9.6, hexa('#eee')); t.boite('uni', -.9, .9, 2, 2.3, 8.6, 8.9, hexa('#fff'), b=.1)
    t = neuf('barque'); coque(t, 5, .95, .7, '#2f86a8', -.2); [t.boite('uni', -.8, .8, y, y + .3, .5, .56, hexa('#c99a63')) for y in (-.8, .6)]
    # parasol et transats de plage
    t = neuf('plage'); t.tour('uni', [(.035, 0), (.035, 2.3), (0, 2.3)], n=5, c=hexa('#fff'))
    for k in range(10):
        a, b = k * PI / 5, (k + 1) * PI / 5; q = lambda r, z, a: (r * math.cos(a), r * math.sin(a), z); cc = hexa('#ffffff' if k % 2 else '#1799a6'); t.ajoute('toile', [(0, 0, 2.6), q(.9, 2.4, a), q(.9, 2.4, b)], [[0, 1, 2]], cc); t.ajoute('toile', [q(.9, 2.4, a), q(1.6, 1.95, a), q(1.6, 1.95, b), q(.9, 2.4, b)], [[0, 1, 2, 3]], cc)
    for s_ in (-1, 1): t.boite('uni', s_ * 1.0 - .32, s_ * 1.0 + .32, -1.2, .4, .26, .34, hexa('#fff'), b=.02); t.ajoute('uni', [(s_ - .32, .4, .3), (s_ + .32, .4, .3), (s_ + .32, .95, .75), (s_ - .32, .95, .75)], [[0, 1, 2, 3], [3, 2, 1, 0]], hexa('#fff'))
    # fontaine
    t = neuf('fontaine'); t.tour('uni', [(3.4, 0), (3.4, .5), (3.55, .55), (3.55, .75), (3.2, .75), (3.1, .4), (0, .4)], n=28, c=hexa('#e9dcc2')); t.tour('eauf', [(3.12, .62), (0, .62)][::-1], n=24); t.tour('uni', [(.6, .4), (.35, .8), (.3, 1.7), (.5, 1.8), (1.5, 2.1), (1.6, 2.25), (1.4, 2.2), (0, 2.1)], n=20, c=hexa('#efe3cb')); t.tour('uni', [(.3, 2.1), (.18, 2.5), (.18, 3), (.75, 3.25), (.8, 3.35), (0, 3.2)], n=16, c=hexa('#efe3cb')); t.tour('uni', [(.2, 3.2), (.3, 3.6), (.1, 3.9), (.16, 4.1), (0, 4.3)], n=10, c=hexa('#d8a83c')); t.tour('ecume', [(1.55, 2.2), (1.9, 1.7), (2.05, .65)], n=24); t.tour('ecume', [(.78, 3.3), (1.0, 2.9), (1.08, 2.2)], n=20)
    # objets de course
    t = neuf('bouteille'); t.tour('nitro', [(0, 0), (.24, .02), (.3, .1), (.3, .78), (.22, .95), (.1, 1.02), (.1, 1.12), (0, 1.12)], n=16); t.tour('uni', [(.13, 1.12), (.13, 1.24), (0, 1.26)], n=10, c=hexa('#f4f4f0')); t.tour('uni', [(.305, .3), (.305, .55)], n=16, c=hexa('#ffffff'))
    t = neuf('piece'); t.tour('or', [(0, .05), (.34, .05), (.36, .09), (.46, .09), (.48, .05), (.48, -.05), (.46, -.09), (.36, -.09), (.34, -.05), (0, -.05)][::-1], (0, 0, .7), 24, ax='y'); [t.boite('or', -.05 + x, .05 + x, -.08, .08, .5, .9, b=.02, tf=(lambda s_: lambda p: (p[0] + s_ * (p[2] - .7) * .35, p[1], p[2]))(-1 if x < 0 else 1)) for x in (-.07, .07)]
    # grande roue : disque et nacelle séparés
    t = neuf('roue_d'); BL = hexa('#ffffff')
    for x in (-1.3, 1.3):
        for r, e in ((20, .24), (17.4, .13), (5, .12)): pts = [(x, r * math.cos(k * PI / 32), r * math.sin(k * PI / 32)) for k in range(65)]; t.tube('uni', pts, e, 6, BL)
        for k in range(20): a = k * PI / 10; t.tube('uni', [(x, 0, 0), (x, 20 * math.cos(a), 20 * math.sin(a))], .06, 4, BL)
    for k in range(40): a = k * PI / 20; b = (k + 1) * PI / 20; t.tube('uni', [(-1.3, 20 * math.cos(a), 20 * math.sin(a)), (1.3, 17.4 * math.cos(b), 17.4 * math.sin(b))], .06, 4, BL); t.boite('lampe', -1.5, -1.34, 20 * math.cos(a) - .14, 20 * math.cos(a) + .14, 20 * math.sin(a) - .14, 20 * math.sin(a) + .14, hexa('#fff0c8')); t.boite('lampe', 1.34, 1.5, 20 * math.cos(a) - .14, 20 * math.cos(a) + .14, 20 * math.sin(a) - .14, 20 * math.sin(a) + .14, hexa('#fff0c8'))
    t.tour('uni', [(.9, -2.2), (.9, 2.2), (0, 2.2)], n=16, ax='x', c=hexa('#e8432a'))
    t = neuf('roue_p')
    for x in (-3.4, 3.4): [t.tube('uni', [(x * .75, 0, 0), (x, s_ * 11, -25)], .5, 10, BL) for s_ in (-1, 1)]
    t.boite('uni', -6, 6, -14, 14, -26, -24.6, hexa('#e4d6bb')); t.boite('uni', -4, 4, -5, 5, -24.6, -22, hexa('#1799a6'), b=.1); t.boite('uni', -4.6, 4.6, -5.6, 5.6, -22, -21.6, hexa('#fff'))
    t = neuf('nacelle'); t.tour('uni', [(0, -1.5), (.9, -1.4), (1.25, -.8), (1.25, -.3)], n=12, c=(1, 1, 1)); t.tour('noirr', [(1.22, -.3), (1.2, .5)], n=12, c=hexa('#2b4350')); t.tour('uni', [(1.25, .5), (1.1, .8), (0, 1.1)], n=12, c=(1, 1, 1)); t.tour('uni', [(.06, 1), (.06, 1.6), (0, 1.6)], n=6, c=(1, 1, 1))
    # fourgon de circulation (avant = -Y)
    return K
