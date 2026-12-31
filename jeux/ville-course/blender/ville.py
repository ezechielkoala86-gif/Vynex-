"""Assemble la ville, calcule l'ombrage ambiant avec Cycles, exporte vers le jeu et enregistre le fichier Blender."""
import sys, json, gzip, time
from batir import *
import props, voitures
T0 = time.time(); dit = lambda *a: print('%5.0fs' % (time.time() - T0), *a, flush=True)
inst = {}
def met(n, x, y, z, r=0., s=1., **k): inst.setdefault(n, []).append((x, y, z, r, s))
tun = lambda i: zTun['i0'] <= i < zTun['i1']
LIGNE = 90
RAMPES = [dict(s=ctl(c) * DS, d=d, w=w, len=20, h=2.5) for c, d, w in ((1.55, 4, 7), (10.55, -3.6, 7), (13.5, 0, 8), (19.1, 3.5, 7))]
hR = lambda t, r: r['h'] * t * t * (1.6 - .6 * t)

def chaussee():
    G = lambda v: (v, v, v * 1.01); cols = [(-9, 0, G(.82)), (-7.2, 0, G(1)), (-5.6, 0, G(.7)), (-3.6, 0, G(.78)), (-2, 0, G(1)), (0, 0, G(1.05)), (2, 0, G(1)), (3.6, 0, G(.78)), (5.6, 0, G(.7)), (7.2, 0, G(1)), (9, 0, G(.82))]
    P_ = lambda v: (v, v * .97, v * .92); cp = [(a, b, P_(c[0] * 1.05)) for a, b, c in cols]
    profil('bitume', 0, zVieux['i0'], cols, su=8, sv=8); profil('pave', zVieux['i0'], zVieux['i1'], cp, su=4, sv=4); profil('bitume', zVieux['i1'], N, cols, su=8, sv=8)
    for c in (-1, 1):
        t = [[-20, .16], [-14, .16], [-W - .35, .16]] if c < 0 else [[W + .35, .16], [14, .16], [20, .16]]; profil('trottoir', 0, N, t, su=3, sv=3, trou=tun)
        profil('uni', 0, N, [[-W - .35, .16], [-W, .13], [-W, -.05]] if c < 0 else [[W, -.05], [W, .13], [W + .35, .16]], '#ece6da')
        profil('pierre', 0, N, [[-20, -7], [-20, .16]] if c < 0 else [[20, .16], [20, -7]], '#e6dcc8', haut=1, trou=lambda i: tun(i) or zTours['i0'] <= i < zJard['i0'])
    # marquages
    def bande(d, w, i0, i1, plein=1, h=.02, t='#f1efe6'):
        for i in range(i0, i1):
            if not plein and i % 3 == 0 or tun(i) and 0: continue
            a, b = i % N, (i + 1) % N; q = lambda j, e: (P[j, 0] + NX[j] * e, P[j, 1] + h, P[j, 2] + NZ[j] * e); quad(lot('marque', P[a, 0], P[a, 2]), q(a, d - w / 2), q(a, d + w / 2), q(b, d + w / 2), q(b, d - w / 2), t=t)
    for d in (-.17, .17): bande(d, .15, 0, N, t='#f5d66a' if 0 else '#f1efe6')
    for d in (-4.55, 4.55): bande(d, .15, 0, zVieux['i0'], 0); bande(d, .15, zVieux['i1'], N, 0)
    for d in (-8.55, 8.55): bande(d, .17, 0, N)
    for c in (1.05, 9.4, 11.0, 12.9, 14.2, 16.2, 17.3, 19.7, 20.5):
        s0 = ctl(c) * DS; l = lot('marque', *[lieu(s0)[k] for k in 'xz'])
        for k in range(15): d = -8.4 + k * 1.2; q = lambda s, e: (lambda o: (o['x'], o['y'] + .022, o['z']))(lieu(s0 + s, e)); quad(l, q(0, d), q(0, d + .6), q(3.8, d + .6), q(3.8, d), t='#f3f1ea')
    # flèches et bouches d'égout
    for s in np.arange(60, L, 130):
        o = lieu(s); 
        if tun(o['i']) or zVieux['i0'] <= o['i'] < zVieux['i1']: continue
        for d in (2.3, 6.8):
            q = lambda a, e: (lambda o: (o['x'], o['y'] + .021, o['z']))(lieu(s + a, d + e)); l = lot('marque', o['x'], o['z']); quad(l, q(0, -.12), q(0, .12), q(2.6, .12), q(2.6, -.12), t='#efece2'); quad(l, q(2.6, -.5), q(2.6, .5), q(4.2, 0), q(4.2, 0), t='#efece2')
    # damier de départ et grille
    for a in range(24):
        for b in range(4): s, d = LIGNE + b * .75, -9 + a * .75; q = lambda s, e: (lambda o: (o['x'], o['y'] + .026, o['z']))(lieu(s, e)); quad(lot('marque', *[lieu(LIGNE)[k] for k in 'xz']), q(s, d), q(s, d + .75), q(s + .75, d + .75), q(s + .75, d), t='#ffffff' if (a + b) % 2 else '#15171a')
    # protections
    def bar(m, z, c, h, e, coiffe=None, **o):
        a = -W - 1.6 - e if c < 0 else W + 1.6; b = a + e; profil(m, z['i0'], z['i1'], [[a, 0], [a, h], [b, h], [b, 0]], haut=1, **o)
        if coiffe: profil('uni', z['i0'], z['i1'], [[a - .08, h - .02], [a - .08, h + .12], [b + .08, h + .12], [b + .08, h - .02]], coiffe)
    bar('haie', zMer, -1, 1.3, 1.3, su=2, sv=2); bar('pierre', zMer, 1, .85, .55, '#f3e8d2', su=4, sv=4)
    for c in (-1, 1):
        a = -W - 1.9 if c < 0 else W + 1.6; profil('rail', zCor['i0'], zCor['i1'], [[a, .40], [a - .03, .62], [a, .70], [a - .03, .78], [a, 1.02], [a + .12, 1.04], [a + .12, 1.02], [a + .15, .78], [a + .12, .70], [a + .15, .62], [a + .12, .40]], haut=1, su=3.2, sv=.64)
        for i in range(zCor['i0'], zCor['i1']): boite('uni', P[i, 0] + NX[i] * (a + c * .16 + .06), P[i, 1] - .2, P[i, 2] + NZ[i] * (a + c * .16 + .06), .13, 1.15, .13, TH[i], '#8f979c')
        bar('uni', zTours, c, 1.0, .34, su=4, sv=4); a = -W - 1.6 if c < 0 else W + 1.6
        for i in range(zTours['i0'], zTours['i1']):
            A, B_ = i % N, (i + 1) % N; dd = (-W - 1.58) if c < 0 else (W + 1.58); q = lambda j, h: (P[j, 0] + NX[j] * dd, P[j, 1] + h, P[j, 2] + NZ[j] * dd); k = (i % 20) / 20; k2 = k + .05; v0, v1 = 1 - 126 / 1024, 1 - 2 / 1024; l = lot('panneaux', P[A, 0], P[A, 2])
            quad(l, q(B_, .12), q(A, .12), q(A, .95), q(B_, .95), (1 - k2, v0, 1 - k, v0, 1 - k, v1, 1 - k2, v1)) if c > 0 else quad(l, q(A, .12), q(B_, .12), q(B_, .95), q(A, .95), (k, v0, k2, v0, k2, v1, k, v1))
        bar('pierre', zBoul, c, .8, .5, '#fbf3e2', su=4, sv=4); bar('pierre', zVieux, c, .8, .45, '#f6e2be', su=4, sv=4, t='#ffe9c8')
    bar('pierre', zJard, -1, .85, .5, '#f6ecd6', su=4, sv=4); bar('haie', zJard, 1, 1.25, 1.2, su=2, sv=2)
    # promenade : garde-corps côté plage
    for i in range(zMer['i0'] + 3, zMer['i1'] - 4): a, b = i, i + 1; d = 19.6; garde(P[a, 0] + NX[a] * d, P[a, 1] + .16, P[a, 2] + NZ[a] * d, P[b, 0] + NX[b] * d, P[b, 2] + NZ[b] * d)

def tunnel():
    a = W + 1.7; pf = [(a, -.1), (a, 1), (a, 2.4), (a, 4.), (a, 5.2), (a - .7, 6.4), (a - 2.2, 7.3), (a - 5, 7.8), (0, 7.95), (-a + 5, 7.8), (-a + 2.2, 7.3), (-a + .7, 6.4), (-a, 5.2), (-a, 4.), (-a, 2.4), (-a, 1), (-a, -.1)]; n = zTun['i1'] - zTun['i0']
    def lum(k, d, h):
        v = 0
        for e in (-1, 1):
            for m in (-2, -1, 0, 1, 2): kk = round(k / 3) * 3 + m * 3; D = ((k - kk) * 4) ** 2 + (d - e * 7.2) ** 2 + (h - 6.7) ** 2; v += 5.2 / (D + 5)
        v = v * (.62 + .38 * min(1, h / 5)); bout = max(0, 1 - min(k, n - k) / 9) ** 2; return (min(1, v * 1.35 + bout * .9), min(1, v * .72 + bout * .92), min(1, v * .28 + bout * .95))
    for k in range(n):
        i, j = (zTun['i0'] + k) % N, (zTun['i0'] + k + 1) % N; l = lot('tunnel', P[i, 0], P[i, 2]); l['ao'] = 0; cum = 0
        for (d0, h0), (d1, h1) in zip(pf[:-1], pf[1:]):
            q = lambda m, d, h: (P[m, 0] + NX[m] * d, P[m, 1] + h, P[m, 2] + NZ[m] * d); dl = math.hypot(d1 - d0, h1 - h0); quad(l, q(i, d0, h0), q(i, d1, h1), q(j, d1, h1), q(j, d0, h0), (k * 1., cum / 4, k * 1., (cum + dl) / 4, k + 1., (cum + dl) / 4, k + 1., cum / 4), (lum(k, d0, h0), lum(k, d1, h1), lum(k + 1, d1, h1), lum(k + 1, d0, h0))); cum += dl
        if k % 3 == 0: [boite('neon', P[i, 0] + NX[i] * e * 7.2, P[i, 1] + 6.95, P[i, 2] + NZ[i] * e * 7.2, .45, .14, 2.6, TH[i], '#ffd9a0', f='xXzZb') for e in (-1, 1)]
        if k % 2 == 0: [boite('neon', P[i, 0] + NX[i] * e * (W + 1.6), P[i, 1] + .75, P[i, 2] + NZ[i] * e * (W + 1.6), .06, .14, .5, TH[i], '#ff6a3c' if e > 0 else '#ffffff', f='xXzZt') for e in (-1, 1)]
    D = np.arange(-66, 67, 6)
    def toit(k, c): i = (zTun['i0'] + k) % N; e = math.sin(k / n * PI); b = min(1, k / 5, (n - k) / 5); return (P[i, 0] + NX[i] * c, P[i, 1] + 13 + b * (e * 62 * (1 - .3 * (c / 66) ** 2) * (.6 + .8 * float(fbm(k * .09, c * .02))) + float(vn(k * .5, c * .3)) * 5), P[i, 2] + NZ[i] * c)
    for k in range(n):
        for c in D[:-1]: c = float(c); l = lot('roche', P[(zTun['i0'] + k) % N, 0], P[(zTun['i0'] + k) % N, 2]); g = float(fbm(k * .22, c * .06)); quad(l, toit(k, c), toit(k, c + 6), toit(k + 1, c + 6), toit(k + 1, c), (c / 10, k * .4, c / 10 + .6, k * .4, c / 10 + .6, k * .4 + .4, c / 10, k * .4 + .4), '#9db070' if g > .5 else '#e8dcc6')
        for c in np.arange(-60, 61, 5):
            if R() < .5: p = toit(k, float(c) + rr(-2, 2)); lointain(p[0], p[1] - .5, p[2], rr(5, 9))
    for i, v in ((zTun['i0'], -1), (zTun['i1'], 1)):
        t = TH[i]; o = P[i]
        def b(d, y, w, h, m, c, e=2.4, **k): boite(m, o[0] + NX[i] * d, o[1] + y, o[2] + NZ[i] * d, w, h, e, t, c, **k)
        for c in (-1, 1): b(c * (W + 8.2), -1, 13, 17, 'pierre', '#fff'); b(c * (W + 2.6), -.5, 1.9, 9.2, 'uni', '#f6ecd8', 3.4); b(c * (W + 2.6), 8.7, 2.5, .6, 'uni', '#fffaf0', 4); [b(c * (W + 2.6), y, 2.2, .18, 'uni', '#dccfb4', 3.7) for y in (1.5, 3, 4.5, 6, 7.5)]
        b(0, 7.95, 24, 8, 'pierre', '#fff'); b(0, 7.9, 21, .8, 'uni', '#fffaf0', 3.3); b(0, 15.8, 52, .9, 'uni', '#fffaf0', 3.6); [b(d, 16.7, .8, 1.1, 'uni', '#f2e7d0', .8) for d in range(-24, 25, 4)]
        s_ = -1 if v < 0 else 1; enseigne(C_['tunnel'], o[0] + math.sin(t) * 1.3 * s_, o[1] + 10.4, o[2] + math.cos(t) * 1.3 * s_, 14, 1.9, t + (PI if v < 0 else 0))

pins = []
def lointain(x, y, z, h, k=None):
    k = k if k is not None else pick([0, 1, 1, 2, 2, 3, 3]); u, v = (k % 2) / 2, .5 - (k // 2) / 2; l = lot('lointains', x, z); a = R() * 3; g = rr(.75, 1.1); t = (g * rr(.95, 1.15), g, g * rr(.8, 1)); w = h * .5
    for e in range(2):
        c, s = math.cos(a + e * PI / 2) * w, math.sin(a + e * PI / 2) * w; m = .006; quad(l, (x - c, y, z - s), (x + c, y, z + s), (x + c, y + h, z + s), (x - c, y + h, z - s), (u + m, v + m, u + .5 - m, v + m, u + .5 - m, v + .5 - m, u + m, v + .5 - m), t)

def falaise(i0, i1, c, H=1.):
    rg = [0, 1.5, 3.2, 5.2, 7.6, 10.5, 14, 18, 23, 29, 36, 44]
    def q(j2, k): # j2 : demi-pas de 2 m
        s = j2 * DS / 2; o = lieu(s); i = o['i']; bout = float(ss(i0, i0 + 9, j2 / 2)); g = float(fbm(j2 * .024, 3)); h = rg[k] * H * (.55 + .95 * g) * bout; e = 16.6 + h * .30 + ((float(fbm(j2 * .11, k * .55 + c)) - .5) * 11 + (float(vn(j2 * .5, k * 1.3)) - .5) * 2.6) * min(1, k / 3) * (.4 + .6 * bout); e = max(e, 15.2); return (o['x'] - math.cos(o['th']) * c * e, P[i % N, 1] - 1 + h + ((float(vn(j2 * .45, k * 2.)) - .5) * 1.6 if k else 0), o['z'] + math.sin(o['th']) * c * e)
    G_ = {(j, k): q(j, k) for j in range(i0 * 2, i1 * 2 + 1) for k in range(len(rg))}
    for j in range(i0 * 2, i1 * 2):
        for k in range(len(rg) - 1):
            a, b, cc, d = G_[j, k + 1], G_[j, k], G_[j + 1, k], G_[j + 1, k + 1]; u, u2, v, w = j * DS / 18, (j + 1) * DS / 18, rg[k] * H / 9, rg[k + 1] * H / 9; l = lot('roche', a[0], a[2]); f = lambda j, k: (lambda g, z: (z * (.80 if g > .56 and k > 3 else 1.02), z * (.92 if g > .56 and k > 3 else .97), z * (.52 if g > .56 and k > 3 else .88)))(float(fbm(j * .09, k * .7 + 7)), .72 + .4 * float(vn(j * .3, k * .9)))
            t = (f(j, k + 1), f(j, k), f(j + 1, k), f(j + 1, k + 1)); uv = (u, w, u, v, u2, v, u2, w)
            quad(l, a, b, cc, d, uv, t) if c < 0 else quad(l, b, a, d, cc, (u, v, u, w, u2, w, u2, v), (t[1], t[0], t[3], t[2]))
            if R() < (.10 if k > 3 else .03) and k: m = [(a[z] + cc[z]) / 2 for z in range(3)]; met('buisson', m[0], m[1] - .5, m[2], R() * 6, rr(1.2, 2.6))
        for _ in range(2):
            t = G_[j, len(rg) - 1]; 
            if R() < .55: lointain(t[0] + rr(-3, 3), t[1] - 1.5, t[2] + rr(-3, 3), rr(6, 11))

def rives(z, c, st, n, lz, lx, front, pate, rue, deb=4, titres=()):
    s = z['i0'] * DS + deb; fin = z['i1'] * DS - 6; k = 0; titres = list(titres)
    while s < fin:
        g = pick(st); a = max(2, round(rr(*lz) / F)) * F; b = rr(*lx); o = lieu(s + a / 2, c * (front + b / 2))
        if libre(o['x'], o['z'], b, a, o['th'], front - 1.5):
            immeuble(g, o['x'], o['y'], o['z'], b, ri(*n[g]), a, o['th'], c, 0, titres.pop(0) if g == 'P' and titres else None); s += a + .04; k += 1
            if k % pate == 0:
                if rue > 9: # débouché de rue : chaussée, arbres
                    u = lieu(s + rue / 2, c * 34); l = lot('bitume', u['x'], u['z']); q = lambda e, d: (lambda o: (o['x'], o['y'] + .17, o['z']))(lieu(s + rue / 2 + e, c * d)); pts = [q(-3, 14), q(3, 14), q(3, 44), q(-3, 44)]; quad(l, *(pts if c < 0 else pts[::-1]), uv=(0, 0, .75, 0, .75, 4, 0, 4))
                    for d in (19, 27, 35):
                        for e in (-1, 1): v = lieu(s + rue / 2 + e * (rue / 2 - 1.4), c * d); met('arbre%d' % ri(0, 1), v['x'], v['y'] + .1, v['z'], R() * 6, rr(.75, .95))
                s += rue
        else: s += 5

def ville():
    chaussee(); tunnel(); falaise(zCor['i0'] + 5, zTun['i0'], -1); falaise(zTun['i0'] - 13, zTun['i0'], 1, .8); 
    for c in (-1, 1): # sortie du tunnel : falaise qui redescend
        g = len(lots); falaise(zTun['i1'], zTun['i1'] + 14, c, .55)
    dit('route'); mi = lambda z, f: z['i0'] + (z['i1'] - z['i0']) * f
    e = lieu(mi(zVieux, .55) * DS, -27.5); libre(e['x'], e['z'], 17, 28, e['th'], 14); eglise(e); arche(lieu(mi(zBoul, .42) * DS)); passerelle(lieu(ctl(11.4) * DS))
    o = lieu(mi(zVieux, .3) * DS, 25); libre(o['x'], o['z'], 14, 16, o['th'], 14); met('fontaine', o['x'], o['y'] + .1, o['z']); [met('cafe', (v := lieu(mi(zVieux, .3) * DS + a, d))['x'], v['y'] + .12, v['z'], R() * 6) for a, d in ((-6, 21), (6, 21), (-6, 28), (6, 28))]
    o = lieu(mi(zJard, .5) * DS, -31); libre(o['x'], o['z'], 22, 30, o['th'], 18); met('fontaine', o['x'], o['y'] + .1, o['z'], 0, 1.5)
    rives(zMer, -1, ['P', 'P', 'H'], dict(P=(5, 8), H=(5, 6)), (26, 39), (15, 19), 22, 2, 14, titres=['hotel', 'casino', 'hotel', 'casino', 'hotel'])
    for c in (-1, 1):
        rives(zTours, c, ['G', 'G', 'M'], dict(G=(10, 32), M=(6, 13)), (24, 34), (20, 28), 21, 2, 16, 60); rives(zBoul, c, ['H'], dict(H=(5, 6)), (16, 26), (13, 16), 19.5, 4, 12); rives(zVieux, c, ['O'], dict(O=(3, 5)), (9.6, 17), (11, 14), 16.4, 5, 7); rives(zJard, c, ['O', 'P', 'M'], dict(O=(2, 3), P=(3, 4), M=(3, 5)), (15, 22), (12, 15), 24.5, 1, 15)
    dit('rives')
    X, Z = np.meshgrid(np.arange(-900, 760, 36.), np.arange(-820, 460, 36.), indexing='ij'); X = X.ravel() + np.array([rr(-3, 3) for _ in range(X.size)]); Z = Z.ravel() + np.array([rr(-3, 3) for _ in range(Z.size)]); p = proche(X, Z); Y = relief(X, Z, p); nb = 0
    for k in range(len(X)):
        if p['dist'][k] < 34 or p['dist'][k] > 340 or p['mont'][k] > .3 or p['mer'][k] > .12 or not 3 < Y[k] < 100 or (Y[k] > 38 and R() < .4): continue
        zo = zone(p['i'][k]); tr = zo == 3 and p['dist'][k] < 190; st = pick('GGM') if tr else 'H' if zo == 4 else pick('PH') if zo == 0 and p['dist'][k] < 110 else 'O'; lx, lz = rr(16, 24), rr(16, 26); rot = (.12 if zo % 2 else -.08) if Y[k] < 14 else R() * 3
        c = coins(X[k], Z[k], lx, lz, rot); bas = float(relief([q[0] for q in c], [q[1] for q in c]).min())
        if Y[k] - bas > 11: continue
        if libre(X[k], Z[k], lx, lz, rot, 22): immeuble(st, X[k], Y[k] - .2, Z[k], lx, ri(8, 28) if tr else ri(2, 5) if st == 'O' else ri(4, 7), lz, rot, 1, 1); nb += 1
        for _ in range(2):
            a, b = X[k] + rr(-18, 18), Z[k] + rr(-18, 18)
            if min((P[:, 0] - a) ** 2 + (P[:, 2] - b) ** 2) > 30 ** 2 and abs(a - X[k]) + abs(b - Z[k]) > 22: lointain(a, float(relief(a, b)[0]) - .3, b, rr(5, 9))
    dit('îlots', nb)
    # végétation et mobilier le long du circuit
    def bord(z, pas, c, d, f, deb=7):
        s = z['i0'] * DS + deb
        while s < z['i1'] * DS - 6: o = lieu(s, c * d); f(o); s += pas
    pal = lambda o: met('palmier%d' % ri(0, 1), o['x'], o['y'] + .1, o['z'], R() * 6, rr(.85, 1.12)); arb = lambda o: met('arbre%d' % ri(0, 1), o['x'], o['y'] + .1, o['z'], R() * 6, rr(.95, 1.25)); mel = lambda o: (pal if R() < .4 else arb)(o)
    bord(zMer, 16, 1, 13.4, pal); bord(zMer, 16, -1, 17.6, pal); bord(zBoul, 12, -1, 14.4, arb); bord(zBoul, 12, 1, 14.4, arb); bord(zJard, 10.5, -1, 15.8, mel); bord(zJard, 10.5, 1, 15.6, mel); bord(zJard, 10.5, -1, 21.5, mel); bord(zTours, 26, -1, 15.4, arb); bord(zTours, 26, 1, 15.4, pal); bord(zVieux, 36, 1, 13.9, pal); bord(zCor, 40, 1, 15, pal)
    for z in ZONES:
        if z is zTun: continue
        k = 0; s = z['i0'] * DS + 14; mod_ = 1 if z in (zCor, zTours) else 0
        while s < z['i1'] * DS - 8: c = 1 if k % 2 else -1; o = lieu(s, c * (W + 2.6)); met('lampe%d' % mod_, o['x'], o['y'] + .14, o['z'], o['th'] + (0 if not mod_ else (0 if c > 0 else PI))); k += 1; s += 28 if mod_ else 22
    for z in (zBoul, zVieux, zJard, zTours):
        for c in (-1, 1): bord(z, 15 if z is zVieux else 8, c, 12.7, lambda o: R() < .5 and met('gare_' + pick(['berline', 'pepite', 'berline', 'boreal']), o['x'], o['y'] + .16, o['z'], o['th'] + (PI if c < 0 else 0)))
    ban = lambda c: (lambda o: met('banc', o['x'], o['y'] + .16, o['z'], o['th'] + (PI / 2 if c > 0 else -PI / 2)))
    bord(zMer, 16, 1, 17.6, ban(-1), 15); bord(zMer, 32, 1, 15.6, lambda o: met('bac', o['x'], o['y'] + .16, o['z']), 15); bord(zBoul, 24, 1, 16, ban(1), 13); bord(zBoul, 24, -1, 16, ban(-1), 13)
    for c in (-1, 1): bord(zVieux, 5, c, 11.9, lambda o: met('borne', o['x'], o['y'] + .16, o['z'])); bord(zVieux, 9, c, 14.7, lambda o: R() < .55 and met('cafe', o['x'], o['y'] + .16, o['z'], R() * 6)); bord(zBoul, 14, c, 17.3, lambda o: R() < .5 and met('cafe', o['x'], o['y'] + .16, o['z'], R() * 6)); bord(zTours, 26, c, 17.5, lambda o: met('bac', o['x'], o['y'] + .16, o['z']), 20)
    for n, c, d, s in [('p50', 1, 12, 150), ('prio', 1, 12.2, 215), ('p50', 1, 12, zTours['i0'] * DS + 50), ('p50', 1, 12, zBoul['i0'] * DS + 40), ('prio', 1, 12.2, zJard['i0'] * DS + 40), ('p50', -1, 12, zCor['i0'] * DS + 60)]: o = lieu(s, c * d); met('sig_' + n, o['x'], o['y'], o['z'], o['th'] + 0)
    K = np.diff(TH)[:N] / DS; K = np.mean([np.roll(K, j) for j in range(-4, 5)], 0); i = 0
    while i < N: # chevrons dans les virages serrés
        if abs(K[i]) > .0105 and not tun(i): c = 1 if K[i] > 0 else -1; o = lieu(i * DS, c * (W + 2.4)); met('sig_chev' + ('g' if c > 0 else 'd'), o['x'], o['y'] + .1, o['z'], o['th']); i += 3
        else: i += 1
    # plage, port, bateaux, phare, roue
    s = zMer['i0'] * DS + 20
    while s < zMer['i1'] * DS - 60:
        for d in (30, 36.5, 43):
            o = lieu(s + rr(-1, 1), d); y = float(relief(o['x'], o['z'])[0])
            if y > .7 and R() < .75: met('plage', o['x'], y - .05, o['z'], o['th'] + PI / 2)
        s += 6.2
    for k, x in enumerate((-330, -262, -194)):
        z0 = 470; boite('uni', x, .7, z0 + 45, 3, .5, 90, 0, '#c9a274'); [boite('uni', x + e * 1.3, -4, z0 + 5 + q * 12, .4, 6, .4, 0, '#7a5f43') for q in range(8) for e in (-1, 1)]
        for q in range(7):
            for e in (-1, 1):
                if R() < .9: g = pick(['yacht', 'voilier', 'voilier', 'barque']); met(g, x + e * (17 if g == 'yacht' else 8.5 if g == 'voilier' else 4.5), 0, z0 + 10 + q * 12.4, PI / 2 * e + rr(-.03, .03), rr(.9, 1.1))
    for _ in range(26): met(pick(['voilier', 'voilier', 'yacht', 'barque']), rr(-60, 640), 0, rr(520, 900), R() * 6, rr(1, 1.5))
    for _ in range(12): met(pick(['voilier', 'yacht']), rr(700, 1000), 0, rr(-60, 420), R() * 6, rr(1, 1.4))
    p = lieu(ctl(5) * DS, 60); X, Z = p['x'], p['z']; tour('roche', X, -7, Z, [(19, 0), (17, 7), (14, 11), (10.5, 14.5), (7, 16), (0, 16.2)], 14, '#efe2cc', us=6, vs=9); tour('uni', X, 9, Z, [(4.6, 0), (4.6, 1.2), (3.6, 1.4)], 20, '#fffaf0')
    for k in range(5): r0, r1 = 3.4 - k * .26, 3.4 - (k + 1) * .26; tour('uni', X, 10.4 + k * 4.4, Z, [(r0, 0), (r1, 4.4)], 24, '#ffffff' if k % 2 else '#d63a28')
    tour('uni', X, 32.4, Z, [(2.1, 0), (3.1, .6), (3.1, .9), (1.6, .9)], 20, '#ffffff'); tour('lampe', X, 33.3, Z, [(1.5, 0), (1.5, 2.4)], 16, '#ffeab4'); tour('uni', X, 35.7, Z, [(1.9, 0), (1.9, .2), (.3, 1.7), (.2, 2.6), (0, 2.7)], 16, '#d63a28'); g = 14
    for k in range(g): a, b = 2 * PI * k / g, 2 * PI * (k + 1) / g; garde(X + 3.05 * math.cos(a), 33.3, Z + 3.05 * math.sin(a), X + 3.05 * math.cos(b), Z + 3.05 * math.sin(b))
    r = lieu(ctl(2.35) * DS, 64); inst['roue'] = [(r['x'], 28, r['z'], .35, 1)]
    # portiques, affiches géantes, tremplins
    portique(lieu(LIGNE), C_['gp'], 0)
    for c, k in ((8.75, 'tours'), (12.25, 'boul'), (15.1, 'vieux'), (18.2, 'jard'), (3.1, 'corn')): portique(lieu(ctl(c) * DS), C_[k])
    for r in RAMPES:
        n = 8; b = r['w'] / 2; q = lambda s, d, h: (lambda o: (o['x'], o['y'] + h, o['z']))(lieu(r['s'] + s, r['d'] + d)); l = lot('saut', *[lieu(r['s'])[k] for k in 'xz']); f = lot('uni', *[lieu(r['s'])[k] for k in 'xz'])
        for k in range(n):
            s0, s1 = k / n * r['len'], (k + 1) / n * r['len']; h0, h1 = hR(k / n, r) + .03, hR((k + 1) / n, r) + .03; quad(l, q(s0, -b, h0), q(s0, b, h0), q(s1, b, h1), q(s1, -b, h1), (0, k / n * 3, 1, k / n * 3, 1, (k + 1) / n * 3, 0, (k + 1) / n * 3)); quad(f, q(s1, -b, 0), q(s0, -b, 0), q(s0, -b, h0), q(s1, -b, h1), t='#ffc02c'); quad(f, q(s0, b, 0), q(s1, b, 0), q(s1, b, h1), q(s0, b, h0), t='#ffc02c')
        quad(f, q(r['len'], b, 0), q(r['len'], -b, 0), q(r['len'], -b, r['h']), q(r['len'], b, r['h']), t='#3b4247')
    # forêts des collines
    X = np.array([rr(-1300, 1000) for _ in range(9000)]); Z = np.array([rr(-1300, 440) for _ in range(9000)]); p = proche(X, Z); Y = relief(X, Z, p); n = 0
    for k in range(len(X)):
        if n >= 2600: break
        if p['dist'][k] > 30 and Y[k] > 6 and Y[k] < 360 and (p['mont'][k] > .25 or Y[k] > 24): lointain(X[k], Y[k] - .7, Z[k], rr(7, 13)); n += 1
    dit('décor', {k: len(v) for k, v in inst.items()})

def terrain():
    n = 176; C = 2950; xs = np.linspace(-60 - C / 2, -60 + C / 2, n + 1); zs = np.linspace(-160 - C / 2, -160 + C / 2, n + 1); X, Z = np.meshgrid(xs, zs, indexing='ij'); p = proche(X.ravel(), Z.ravel()); Y = relief(X.ravel(), Z.ravel(), p).reshape(X.shape); e = C / n
    gx = np.gradient(Y, e, axis=0); gz = np.gradient(Y, e, axis=1); nrm = np.stack([-gx, np.ones_like(gx), -gz], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True); f = fbm(X * .02, Z * .02); zj = np.array([zone(i) == 6 for i in p['i']]).reshape(X.shape); D, M, ME = (p[k].reshape(X.shape) for k in ('dist', 'mont', 'mer')); col = np.zeros((*X.shape, 3))
    for ij in np.ndindex(X.shape):
        y, g = Y[ij], f[ij]
        if y < 5 and (ME[ij] > .3 or Z[ij] > 400): k = '#7fb3a4' if y < -.3 else '#f5dfae'
        elif nrm[ij][1] < .74: k = '#b9a98c' if g > .5 else '#d2c4a8'
        elif D[ij] < 340 and M[ij] < .25 and y < 18 and not zj[ij]: k = '#b8ad98' if g > .5 else '#a79e8c'
        else: k = '#8f9a55' if g > .56 else '#6b8a42' if g > .42 else '#54753a'
        col[ij] = teinte(k)
    return X, Y, Z, nrm, col

def exporte(meshes, tete, nom):
    """Format compact : positions sur 16 bits, normales et couleurs sur 8 bits, le tout compressé."""
    out = []; t = []; pos = 0
    def push(a):
        nonlocal pos
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); out.append(b); r = pos; pos += len(b); return r
    for m in meshes:
        p, n, u, c = (np.asarray(m[k], np.float64) for k in 'pnuc'); lo, hi = p.min(0), p.max(0); ech = np.maximum(hi - lo, 1e-6); u = u - np.floor(u.min(0)); ul, uh = u.min(0), u.max(0); ue = np.maximum(uh - ul, 1e-6)
        q = np.concatenate([np.round((p - lo) / ech * 65535), np.round(n * 127), np.round((u - ul) / ue * 65535), np.round(np.clip(c, 0, 1) * 255)], 1).astype(np.int32)
        uq, prem, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); ordre = np.argsort(prem); rang = np.empty_like(ordre); rang[ordre] = np.arange(len(ordre)); q = uq[ordre]; idx = rang[inv.ravel()][np.asarray(m['i'], np.int64)].astype(np.int64)
        T_ = idx.reshape(-1, 3); T_ = T_[(T_[:, 0] != T_[:, 1]) & (T_[:, 1] != T_[:, 2]) & (T_[:, 0] != T_[:, 2])]; idx = T_.ravel()
        dl = lambda a, d: np.diff(a, axis=0, prepend=0).astype(d).T.copy()
        t.append(dict(m=m['m'], n=len(q), k=len(idx), lo=[round(float(x), 4) for x in lo], e=[float(x) for x in ech], ul=[float(x) for x in ul], ue=[float(x) for x in ue], o=[push(dl(q[:, :3], np.uint16)), push(dl(q[:, 3:6], np.uint8)), push(dl(q[:, 6:8], np.uint16)), push(dl(q[:, 8:12], np.uint8)), push(np.diff(idx, prepend=0).astype(np.int32))], **({'g': m['g']} if 'g' in m else {})))
    j = json.dumps(dict(meshes=t, **tete), separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); brut = np.array([len(j)], np.uint32).tobytes() + j + b''.join(out); z = gzip.compress(brut, 9, mtime=0); open(os.path.join(SORTIE, nom), 'wb').write(z)
    dit(nom, 'sommets', sum(x['n'] for x in t), 'triangles', sum(x['k'] for x in t) // 3, 'maillages', len(t), '%.1f Mo' % (len(z) / 1e6))

def tas_vers(t, g):
    """Maillage d'un objet répété → tableaux, avec normales lissées par Blender."""
    r = []
    for m, o in t.d.items():
        me = bpy.data.meshes.new('k'); me.from_pydata(o['v'], [], o['f']); me.polygons.foreach_set('use_smooth', o['lisse']); me.update(); 
        if m not in ('palme', 'feuillage'): me.set_sharp_from_angle(angle=.8)
        me.calc_loop_triangles(); n = np.array([q.vector for q in me.corner_normals]); v = np.array([me.vertices[l.vertex_index].co for l in me.loops]); idx = np.array([list(q.loops) for q in me.loop_triangles]).ravel(); lt = [len(q) for q in o['f']]; c = np.repeat(np.array([(*q, 1.) for q in o['c']]), lt, axis=0)
        if m in ('palme', 'feuillage'): # normales vers l'extérieur du houppier : lumière douce
            ctr = np.array((v[:, 0].mean(), v[:, 1].mean(), v[:, 2].min() - .6)); d = v - ctr; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6; n = d * .75 + np.array((0, 0, .35)); n /= np.linalg.norm(n, axis=1, keepdims=True)
        sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); r.append(dict(m=m, g=g, p=sw(v), n=sw(n), u=np.array(o['uv']), c=c, i=idx)); bpy.data.meshes.remove(me)
    return r

if __name__ == '__main__':
    s = vide(); MATS.clear(); voitures.matieres(); info = {}
    for k in voitures.MOD: c, e = voitures.fabrique(k, 2 if k != 'berline' else 1); voitures.lisse_angle(c.objects); info[k] = [round(x, 4) for x in c['roues']]
    dit('voitures'); ville(); X, Y, Z, nr, tc = terrain(); dit('terrain'); K = props.kit(); dit('objets')
    # ── objets Blender de la ville + ombrage ambiant (Cycles, sommets)
    col = bpy.data.collections.new('Ville'); s.collection.children.link(col); obs = []; vb = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1); noms = ['uni', 'marque', 'bitume', 'pave', 'trottoir', 'pierre', 'haie', 'rail', 'panneaux', 'S', 'H', 'O', 'P', 'G', 'M', 'tuile', 'zinc', 'roche', 'crepi', 'toile', 'lumf', 'noirr', 'lampe', 'neon', 'tunnel', 'garde', 'lointains', 'saut', 'terre', 'palme', 'feuillage', 'eauf', 'ecume', 'nitro', 'or']
    for n in noms: MATS.get(n) or mat(n)
    def objet(n, v, m):
        me = bpy.data.meshes.new(n); q = len(v) // 4; me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(q * 4); me.loops.foreach_set('vertex_index', np.arange(q * 4)); me.polygons.add(q); me.polygons.foreach_set('loop_start', np.arange(q) * 4); me.update(calc_edges=True); me.materials.append(MATS[m]); o = bpy.data.objects.new(n, me); col.objects.link(o); return o
    for (m, a, b), l in lots.items():
        p = np.array(l['p'], float).reshape(-1, 4, 3); o = objet('%s_%d_%d' % (m, a, b), vb(p).reshape(-1, 3), m); me = o.data; uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array(l['u'], np.float32).ravel()); obs.append((o, m, l, p))
    n = X.shape[0] - 1; G = np.stack([X, Y, Z], -1); blocs = []
    for a in range(0, n, 22):
        for b in range(0, n, 22):
            I, J = (q.ravel() for q in np.meshgrid(np.arange(a, a + 22), np.arange(b, b + 22), indexing='ij')); ii = np.stack([I, I, I + 1, I + 1], 1); jj = np.stack([J, J + 1, J + 1, J], 1); p = G[ii, jj]; o = objet('terrain_%d_%d' % (a, b), vb(p).reshape(-1, 3), 'terre'); o.data.polygons.foreach_set('use_smooth', [True] * len(p)); uv = o.data.uv_layers.new(name='UVMap'); u = p[..., [0, 2]] / 7; uv.data.foreach_set('uv', u.astype(np.float32).ravel()); blocs.append((o, p, nr[ii, jj], tc[ii, jj], u, ii, jj))
    dit('maillages Blender', len(obs) + len(blocs))
    for q in ('comete', 'boreal', 'pepite', 'berline'):
        for g in (q, q + '_expo'):
            for o in bpy.data.collections[g].objects: o.hide_render = True
    w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = 14; s.cycles.samples = 48; s.cycles.use_denoising = False
    bpy.ops.object.select_all(action='DESELECT'); cib = [q[0] for q in obs if q[1] not in ('tunnel', 'neon', 'lointains', 'garde', 'lampe', 'panneaux')] + [q[0] for q in blocs]
    for q in obs:
        if q[1] in ('lointains', 'garde', 'marque', 'panneaux'): q[0].hide_render = True
    for o in cib:
        if o.hide_render: continue
        c = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = c; o.select_set(True)
    bpy.context.view_layer.objects.active = next(o for o in cib if not o.hide_render); s.render.bake.target = 'VERTEX_COLORS'; s.render.bake.margin = 0
    bpy.ops.object.bake(type='AO'); dit('ombrage ambiant')
    def ao(o, k):
        a = o.data.color_attributes.get('AO')
        if a is None: return np.ones(k)
        v = np.empty(k * 4, np.float32); a.data.foreach_get('color', v); return np.round(np.clip(v[::4], 0, 1) * 40) / 40
    sortie = []
    def attr_col(o, c): a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', c.astype(np.float32).ravel()); o.data.color_attributes.active_color = a
    for o, m, l, p in obs:
        k = len(p) * 4; nn = np.cross(p[:, 1] - p[:, 0], p[:, 3] - p[:, 0]); z = np.linalg.norm(nn, axis=1) < 1e-7; nn[z] = np.cross(p[z, 2] - p[z, 1], p[z, 3] - p[z, 1]); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12; nn = np.repeat(nn, 4, 0)
        if m == 'roche': # normales adoucies par position
            pr = np.round(p.reshape(-1, 3), 2); _, inv = np.unique(pr, axis=0, return_inverse=True); inv = inv.ravel(); ac = np.zeros((inv.max() + 1, 3)); np.add.at(ac, inv, nn); nn = ac[inv]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        if m == 'lointains': nn = np.tile((0, 1., 0), (k, 1))
        c = np.concatenate([np.array(l['c']).reshape(-1, 3), ao(o, k)[:, None]], 1); attr_col(o, np.concatenate([c[:, :3], np.ones((k, 1))], 1)); u = np.array(l['u'], float).reshape(-1, 4, 2)
        if m not in ('panneaux', 'lointains', 'saut', 'S'): u = u - np.floor(u.min(1, keepdims=True)) if m in ('bitume', 'pave', 'trottoir', 'roche', 'haie', 'pierre', 'rail', 'tunnel', 'tuile', 'zinc') else u
        i = (np.arange(len(p))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(); sortie.append(dict(m=m, p=p.reshape(-1, 3), n=nn, u=u.reshape(-1, 2), c=c, i=i))
    acc = np.zeros((*X.shape, 2))
    for o, p, q, c, u, ii, jj in blocs: a = ao(o, len(p) * 4); np.add.at(acc, (ii.ravel(), jj.ravel()), np.stack([a, np.ones_like(a)], 1))
    A = acc[..., 0] / np.maximum(acc[..., 1], 1)
    for o, p, q, c, u, ii, jj in blocs: k = len(p) * 4; cc = np.concatenate([c.reshape(-1, 3), A[ii, jj].reshape(-1, 1)], 1); attr_col(o, np.concatenate([cc[:, :3], np.ones((k, 1))], 1)); sortie.append(dict(m='terre', p=p.reshape(-1, 3), n=q.reshape(-1, 3), u=u.reshape(-1, 2), c=cc, i=(np.arange(len(p))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel()))
    r4 = lambda v: [round(float(x), 3) for x in v]
    tete = dict(L=L, N=N, W=W, P=[r4(q) for q in P], TH=[round(float(x), 5) for x in TH], zones=[dict(nom=z['nom'], i0=z['i0'], i1=z['i1']) for z in ZONES], rampes=[{k: float(v) for k, v in r.items()} for r in RAMPES], ligne=LIGNE, inst={k: [r4(q) for q in v] for k, v in inst.items()})
    exporte(sortie, tete, 'ville.bin'); ob = []
    for g, t in K.items(): ob += tas_vers(t, g)
    exporte(ob, {}, 'objets.bin'); vo = []
    for g in voitures.MOD:
        for o in bpy.data.collections[g].objects:
            me = o.data; me.calc_loop_triangles(); M_ = np.array([q.vector for q in me.corner_normals]); v = np.array([me.vertices[l.vertex_index].co for l in me.loops]); tri = np.array([list(q.loops) for q in me.loop_triangles]); mi = np.array([q.material_index for q in me.loop_triangles]); uv = me.uv_layers.active; u = np.array([q.uv for q in uv.data]) if uv else np.zeros((len(v), 2)); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
            h = v[:, 2]; roue = '_roue_' in o.name; ab = np.ones(len(v)) if roue else np.clip(.35 + h * 1.3, .35, 1)
            for k, mm in enumerate(me.materials):
                q = tri[mi == k]
                if len(q): ui, iv = np.unique(q, return_inverse=True); vo.append(dict(m=mm.name.split('.')[0], g=g + ('_roue' if roue else ''), p=sw(v[ui]), n=sw(M_[ui]), u=u[ui], c=np.concatenate([np.ones((len(ui), 3)), ab[ui][:, None]], 1), i=iv.ravel()))
    # version légère pour la circulation et le stationnement
    for g in voitures.MOD:
        for o in list(bpy.data.collections[g].objects) + list(bpy.data.collections[g + '_expo'].objects):
            if '_roue_' in o.name and o.name in bpy.data.collections[g].objects: continue
            q = bpy.data.objects.new('leger', o.data); s.collection.objects.link(q); q.matrix_world = o.matrix_world; m_ = q.modifiers.new('d', 'DECIMATE'); m_.ratio = .2 if len(o.data.polygons) > 120 else 1; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_basis); me.calc_loop_triangles(); M_ = np.array([k.vector for k in me.corner_normals]); v = np.array([me.vertices[l.vertex_index].co for l in me.loops]); tri = np.array([list(k.loops) for k in me.loop_triangles]).reshape(-1, 3); mi = np.array([k.material_index for k in me.loop_triangles]); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); uv = me.uv_layers.active; u = np.array([k.uv for k in uv.data]) if uv and len(uv.data) else np.zeros((len(v), 2))
            for k, mm in enumerate(me.materials):
                t_ = tri[mi == k]
                if len(t_): ui, iv = np.unique(t_, return_inverse=True); vo.append(dict(m=mm.name.split('.')[0], g='gare_' + g, p=sw(v[ui]), n=sw(M_[ui]), u=u[ui], c=np.concatenate([np.ones((len(ui), 3)), np.clip(.35 + v[ui][:, 2:3] * 1.3, .35, 1)], 1), i=iv.ravel()))
            bpy.data.objects.remove(q)
    exporte(vo, dict(roues=info), 'voitures.bin')
    import pickle; pickle.dump(inst, open(os.path.join(TMP, 'inst.pkl'), 'wb')); s['pret'] = 1; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'ville_brute.blend'), compress=True); dit('fini')
