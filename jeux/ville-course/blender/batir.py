"""Immeubles et monuments. sens : côté rue (-1 = rive gauche, +1 = rive droite)."""
from plan import *
F = 3.2
OCRES = ['#f0b46a', '#e8935c', '#eea98c', '#f3cf86', '#e07f5e', '#f1dcb4', '#e2a552', '#d97f68', '#f0c9a0', '#c98f5a']
STONES = ['#ffffff', '#fbf1e0', '#f6ecd8', '#fff7ea', '#f0e6d6']; TOITS = ['#fff', '#f3d9c8', '#ffe2cc', '#e2c0ae']
T_P = ['#ffffff', '#fdf0dc', '#fbe0d2', '#e9f3f4', '#fff3cf']; T_G = ['#ffffff', '#bfe6ee', '#cfdcf4', '#b9ddd2', '#f4d9b4']; T_M = ['#ffffff', '#f6e6d4', '#e2ebee', '#f4d6c2', '#efe9da']
LUMI = '#fff8ec'
def enseigne(k, x, y, z, w, h, rot, dbl=0, dy=0):
    """k = case du panneau : (u0, v0, u1, v1) en pixels de l'atlas 2048 × 1024."""
    a, b, c_, d = k; u = (a / 2048, 1 - d / 1024, c_ / 2048, 1 - d / 1024, c_ / 2048, 1 - b / 1024, a / 2048, 1 - b / 1024); c, s = math.cos(rot), math.sin(rot); l = lot('panneaux', x, z); q = lambda e, yy, g=0: (x + e * c + g * s, yy, z - e * s + g * c)
    quad(l, q(-w / 2, y), q(w / 2, y), q(w / 2, y + h), q(-w / 2, y + h), u)
    if dbl: quad(l, q(w / 2, y, -.06), q(-w / 2, y, -.06), q(-w / 2, y + h, -.06), q(w / 2, y + h, -.06), (u if dbl == 1 else u))
C_ = dict(pub=(0, 0, 2048, 128), gp=(0, 128, 1024, 256), tunnel=(1024, 128, 2048, 256), tours=(0, 256, 512, 384), boul=(512, 256, 1024, 384), vieux=(1024, 256, 1536, 384), jard=(1536, 256, 2048, 384), corn=(0, 384, 512, 512), hotel=(512, 384, 1024, 512), casino=(1024, 384, 1536, 512), vynex=(1536, 384, 2048, 512), p50=(0, 768, 256, 1024), prio=(256, 768, 512, 1024), chevg=(512, 768, 768, 1024), chevd=(768, 768, 1024, 1024))
AFF = [(i * 512, 512, i * 512 + 512, 768) for i in range(4)]

def garde(x0, y, z0, x1, z1, h=1.):
    n = max(1, round(math.hypot(x1 - x0, z1 - z0) / 2)); quad(lot('garde', x0, z0), (x0, y, z0), (x1, y, z1), (x1, y + h, z1), (x0, y + h, z0), (0, 0, n, 0, n, 1, 0, 1))

def immeuble(st, x, y, z, lx, n, lz, rot, sens, loin=0, titre=None):
    lz = max(2, round(lz / F)) * F; c, s = math.cos(rot), math.sin(rot); q = lambda a, b: (x + a * c + b * s, z - a * s + b * c); h = y
    t = pick(dict(O=OCRES, H=STONES, P=T_P, G=T_G, M=T_M)[st]); v0 = ri(0, 3) / 4; u0 = ri(0, 3) / 4; rue = lx / 2 * sens; fr = 'X' if sens > 0 else 'x'
    if loin: boite('uni', x, h - 10, z, lx, 10.1, lz, rot, '#a59a86', f='xXzZ')
    else:
        boite('uni', x, h - 3, z, lx + .3, 3.35, lz + .1, rot, '#8f8778'); boite('S', x, h, z, lx, 4.3, lz, rot, '#ffffff' if st in 'HOP' else '#dfe6ea', trav=4.8, n=8, u0=ri(0, 7) / 8, v1=1, f='xXzZ'); h += 4.3
        boite('uni', x, h - .14, z, lx + .9, .34, lz + .1, rot, LUMI)
    def pile(hh, k, LX=lx, LZ=lz, X=x, Z=z, f='xXzZ'):
        # le bas de chaque façade est découpé pour garder un bel ombrage de contact
        o = 0
        for e in ([k] if loin or k < 3 else [1, k - 1]): boite(st, X, hh + o * F, Z, LX, e * F, LZ, rot, t, trav=F, n=4, u0=u0, v0=v0 + o / 4, v1=v0 + (o + e) / 4, f=f); o += e
    def balcon(yy, a, l_=None, av=.85, plein=0):
        l_ = l_ or lz - .5; p = q(rue + sens * av / 2, a); boite('uni', p[0], yy - .16, p[1], av, .2, l_, rot, LUMI, f='xXzZtb')
        for e in (1, -1): p0 = q(rue, a + e * l_ / 2); p1 = q(rue + sens * av * .96, a + e * l_ / 2); garde(*(p0[0], yy + .04, p0[1], p1[0], p1[1]))
        p0, p1 = q(rue + sens * av * .96, a - l_ / 2), q(rue + sens * av * .96, a + l_ / 2); garde(p0[0], yy + .04, p0[1], p1[0], p1[1])
    if st == 'H':
        pile(h, n); 
        if not loin: balcon(h + .28, 0); balcon(h + (n - 1) * F + .28, 0)
        h += n * F
        for e, k in ((.35, .22), (.7, .22), (1.05, .26)): boite('uni', x, h, z, lx + e * 2, k, lz + .08, rot, LUMI, f='xXzZtb' if e > 1 else 'xXzZ'); h += k
        boite('zinc', x, h, z, lx, 3.6, lz, rot, '#8496a6', hx=lx - 2.6, hz=lz - .1, us=4, vs=4, f='xXzZ'); boite('zinc', x, h + 3.6, z, lx - 2.6, 1.1, lz - .1, rot, '#93a3b0', hx=1.5, hz=lz - .2, us=4, vs=4)
        if not loin:
            k = F / 2
            while k < lz - 1:
                for sg in (sens, -sens) if lz < 22 else (sens,):
                    p = q(sg * (lx / 2 - 1.15), k - lz / 2); boite('uni', p[0], h + .35, p[1], 1.9, 2.0, 1.35, rot, '#f7f1e4'); boite('zinc', p[0], h + 2.35, p[1], 2.2, .5, 1.75, rot, '#7f909f', hx=2.0, hz=.2); w = q(sg * (lx / 2 - .19), k - lz / 2); boite('lumf', w[0], h + .6, w[1], .06, 1.55, .85, rot, '#3a4c58', f='Xx')
                k += F
            for k in (-.48, .48):
                p = q(0, k * lz); boite('uni', p[0], h + 2.6, p[1], lx * .5, 3.4, .7, rot, '#dcc3a4'); boite('uni', p[0], h + 6, p[1], lx * .5 + .2, .2, .9, rot, '#efe2cc')
                for e in range(-3, 4): w = q(e * lx * .07, k * lz); tour('uni', w[0], h + 6.2, w[1], [(.17, 0), (.13, .75), (0, .75)], 6, '#c05c34')
    elif st == 'O':
        pile(h, n); h += n * F; g = min(lx, lz) * .5; pp = rr(.36, .5)
        for e, k in ((.3, .15), (.6, .15)): boite('uni', x, h, z, lx + e * 2, k, lz + e, rot, '#f6e9d2'); h += k
        boite('uni', x, h, z, lx + 1.7, .14, lz + 1.1, rot, '#8a5f42', f='xXzZtb'); boite('tuile', x, h + .14, z, lx + 1.8, g * pp, lz + 1.2, rot, pick(TOITS), us=3, vs=3, hx=max(.05, lx - g * 2), hz=max(.1, lz - g * 1.15)); 
        if not loin:
            p = q(-rue * .35, lz * .22); boite('uni', p[0], h + .5, p[1], .9, g * pp + .9, .8, rot, '#e9cfae'); boite('tuile', p[0], h + g * pp + 1.4, p[1], 1.2, .25, 1.1, rot, '#fff', hx=.4)
            if R() < .5: k = ri(1, n - 1); balcon(y + 4.3 + k * F + .72 - .6, (ri(0, 1) - .5) * lz * .45, 2.9)
            if R() < .65:
                w_ = lz * rr(.5, .9); a = q(rue + sens * .06, 0); t2 = pick(['#d8402c', '#f4ead4', '#1f8794', '#e6a92c', '#2f6f45']); l = lot('toile', x, z); m_ = max(4, round(w_ / .4))
                for e in range(m_):
                    a0, a1 = -w_ / 2 + w_ * e / m_, -w_ / 2 + w_ * (e + 1) / m_; A, B = q(rue + sens * .05, a0), q(rue + sens * .05, a1); C, D = q(rue + sens * 1.75, a1), q(rue + sens * 1.75, a0); tt = t2 if e % 2 else '#fffaf0'; pts = [(A[0], y + 3.5, A[1]), (B[0], y + 3.5, B[1]), (C[0], y + 2.75, C[1]), (D[0], y + 2.75, D[1])]; low = [(D[0], y + 2.75, D[1]), (C[0], y + 2.75, C[1]), (C[0], y + 2.5, C[1]), (D[0], y + 2.5, D[1])]
                    quad(l, *(pts if sens < 0 else pts[::-1]), t=tt); quad(l, *(low if sens < 0 else low[::-1]), t=tt)
    elif st == 'P':
        pile(h, n); h += n * F
        for e, k in ((.4, .25), (.8, .25), (1.2, .3)): boite('uni', x, h, z, lx + e * 2, k, lz + e, rot, '#ffffff', f='xXzZtb' if e > 1 else 'xXzZ'); h += k
        boite('uni', x, h, z, lx + .6, .1, lz, rot, '#cfc8ba')
        for a0, b0, a1, b1 in ((rue + sens * .9, -lz / 2, rue + sens * .9, lz / 2),): A, B = q(a0, b0), q(a1, b1); garde(A[0], h, A[1], B[0], B[1], 1.1)
        if not loin:
            for e in (-1, 1):
                p = q(rue - sens * 3.2, e * (lz / 2 - 3.2)); boite('uni', p[0], h, p[1], 6.4, 3.6, 6.4, rot, '#ffffff'); boite('uni', p[0], h + 3.6, p[1], 7.2, .45, 7.2, rot, '#fffdf5'); w = q(rue + sens * .02, e * (lz / 2 - 3.2)); boite('lumf', w[0], h + .7, w[1], .1, 2.1, 1.5, rot, '#3b4c57', f='Xx')
                tour('zinc', p[0], h + 4.05, p[1], [(3.1, 0), (3.25, .8), (3.0, 1.9), (2.3, 3.1), (1.2, 4), (.5, 4.4), (.5, 5.3), (.62, 5.4), (0, 6.4)], 20, '#5fa3a2', us=8, vs=4); boite('uni', p[0], h + 10.3, p[1], .09, 3.6, .09, rot, '#e9e9e6'); f = q(rue - sens * 3.2, e * (lz / 2 - 3.2) + .95); cc = pick(['#e8432a', '#1799a6', '#ffc02c', '#ffffff']); boite('toile', f[0], h + 12.6, f[1], .03, 1.2, 1.8, rot, cc)
            p = q(rue - sens * 1, 0); boite('uni', p[0], h, p[1], 3, 2.6, min(lz * .4, 12), rot, '#ffffff', hz=min(lz * .4, 12) * .55)
            if titre: w = q(rue - sens * .2, 0); boite('uni', w[0], h + 2.6, w[1], .4, 2.2, 9.4, rot, '#222b30'); w = q(rue + sens * .06, 0); enseigne(C_[titre], w[0], h + 2.7, w[1], 9.2, 2.0, rot + PI / 2 * sens)
    else:
        forme = R(); haut = n > 12
        if st == 'G' and haut and forme < .3: # tour ronde
            r = min(lx, lz) / 2 - .5; m_ = 24; boite('uni', x, h, z, lx, 1, lz, rot, '#dfe5e8'); tour('G', x, h + 1, z, [(r, 0), (r, n * F * .6), (r, n * F)], m_, t, us=round(2 * PI * r / F) / 4, vs=4 * F); hh = h + 1 + n * F
            tour('uni', x, hh, z, [(r + .35, 0), (r + .35, 1.4), (r - .4, 1.4), (r - .4, .2), (0, .2)], m_, '#eef2f3'); tour('G', x, hh + .2, z, [(r * .62, 0), (r * .62, 2 * F), (0, 2 * F)], m_, t, us=round(r * 3.9 / F) / 4, vs=4 * F); tour('uni', x, hh + 2 * F, z, [(.5, 0), (.12, 16), (0, 16)], 8, '#e8edef')
        elif haut:
            k = max(4, int(n * rr(.45, .7))); pile(h, k); h += k * F; LX, LZ, rest = lx, lz, n - k
            while rest > 0:
                boite('uni', x, h, z, LX + .5, .55, LZ + .5, rot, '#e4eaec', f='xXzZtb'); h += .55; LX -= rr(3, 6); LZ = max(2, round((LZ - rr(4, 8)) / F)) * F; e = min(rest, ri(3, 9)) if LX > 9 and LZ > 9 else rest; pile(h, e, LX, LZ); h += e * F; rest -= e
                if LX < 9: break
            boite('uni', x, h, z, LX + .5, 1.6, LZ + .5, rot, '#f2f5f6', f='xXzZb'); boite('uni', x, h, z, LX, .3, LZ, rot, '#8c959a'); boite('uni', x, h, z, LX * .5, 3.4, LZ * .5, rot, '#c4ccd0')
            if forme > .5: tour('uni', x, h + 3.4, z, [(.45, 0), (.3, 7), (.08, 7.1), (.05, 18), (0, 18)], 8, '#e8edef')
            if not loin and forme > .55: w = q(rue + sens * .32, 0); enseigne(C_['vynex'] if forme > .8 else AFF[ri(0, 3)], w[0], h - 7.2 if forme <= .8 else h - 3.4, w[1], 12 if forme <= .8 else 11, 6 if forme <= .8 else 2.7, rot + PI / 2 * sens)
        else:
            pile(h, n); h += n * F; boite('uni', x, h, z, lx + .8, .3, lz + .6, rot, '#fbfaf5', f='xXzZtb'); boite('uni', x, h + .3, z, lx - .3, .9, lz - .3, rot, '#f3f0e8', f='xXzZ'); boite('uni', x, h + .3, z, lx - .3, .25, lz - .3, rot, '#a9a294')
            if not loin: p = q(-rue * .3, rr(-3, 3)); boite('M', p[0], h + .55, p[1], 7, 3.2, 9.6, rot, t, trav=F, v0=v0, v1=v0 + .25, f='xXzZ'); boite('uni', p[0], h + 3.75, p[1], 8, .25, 10.6, rot, '#fffdf8', f='xXzZtb')

def eglise(p):
    c, s = math.cos(p['th']), math.sin(p['th']); X, Y, Z, th = p['x'], p['y'], p['z'], p['th']; q = lambda a, b: (X + a * c + b * s, Z - a * s + b * c); O_ = '#f2cf8e'; B_ = '#fff5df'
    boite('crepi', X, Y - 1, Z, 13, 13, 25, th, O_); boite('uni', X, Y + 11.6, Z, 14, .6, 26, th, B_); boite('tuile', X, Y + 12.2, Z, 14.4, 4.6, 26.4, th, '#fff', us=3, vs=3, hx=.1, hz=26.4)
    for k in range(-2, 3):
        for e in (-1, 1): w = q(e * 6.55, k * 4.8); boite('uni', w[0], Y, w[1], .5, 11.6, .9, th, B_)
        w = q(6.5, k * 4.8 + 2.4) if k < 2 else None
        if w: boite('lumf', w[0], Y + 4.5, w[1], .12, 4.6, 1.5, th, '#5b3c58')
    fa = q(0, -12.6); boite('crepi', fa[0], Y - 1, fa[1], 13.4, 15.5, .8, th, O_); boite('uni', fa[0], Y + 14.5, fa[1], 14.2, .5, 1.6, th, B_); boite('uni', fa[0], Y + 15, fa[1], 13.4, 3, .9, th, B_, hx=.4); d = q(0, -13.02); boite('uni', d[0], Y, d[1], 3, 5, .3, th, B_); d = q(0, -13.15); boite('uni', d[0], Y, d[1], 2.2, 4.3, .2, th, '#5e3a22'); d = q(0, -13.05); boite('lumf', d[0], Y + 8, d[1], 2.4, 2.4, .2, th, '#6a4260')
    t = q(4.2, -8.6); boite('crepi', t[0], Y - 1, t[1], 5.6, 30, 5.6, th, '#f6dba4')
    for y in (8, 15.5, 22.5, 28.6): boite('uni', t[0], Y + y, t[1], 6.5, .5, 6.5, th, B_, f='xXzZtb')
    for y, hh in ((10, 3.6), (17.2, 3.8), (24, 4)): boite('noirr', t[0], Y + y, t[1], 5.7, hh, 1.6, th, '#1d2226'); boite('noirr', t[0], Y + y, t[1], 1.6, hh, 5.7, th, '#1d2226')
    tour('uni', t[0], Y + 29.1, t[1], [(3, 0), (3, 1.2), (2.6, 1.3)], 16, B_); tour('zinc', t[0], Y + 30.3, t[1], [(2.7, 0), (2.8, .8), (2.4, 2.2), (1.5, 3.4), (.45, 4.2), (.45, 5.4), (0, 6.6)], 20, '#3f9a94', us=8); boite('uni', t[0], Y + 36.7, t[1], .16, 2.2, .16, th, '#e9c25a'); boite('uni', t[0], Y + 37.9, t[1], .16, .16, 1.2, th, '#e9c25a')

def arche(p):
    """Arc de triomphe au-dessus du boulevard."""
    c, s = math.cos(p['th']), math.sin(p['th']); X, Y, Z, th = p['x'], p['y'], p['z'], p['th']; q = lambda a, b: (X + a * c + b * s, Z - a * s + b * c); O_ = '#fff3dc'; B_ = '#fffaf0'
    for k in (-1, 1):
        w = q(k * (W + 5), 0); boite('pierre', w[0], Y - .5, w[1], 5.8, 17.5, 9, th, O_, us=4, vs=4); boite('uni', w[0], Y, w[1], 6.5, 1.5, 9.7, th, B_); boite('uni', w[0], Y + 10.6, w[1], 6.4, .7, 9.6, th, B_, f='xXzZtb')
        for e in (-1, 1):
            for g in (-2.3, 2.3): v = q(k * (W + 5) + g, e * 4.9); tour('uni', v[0], Y + 1.5, v[1], [(.55, 0), (.55, .3), (.42, .5), (.36, 8.2), (.55, 8.6), (.55, 9.1)], 12, B_)
            v = q(k * (W + 5), e * 4.7); boite('uni', v[0], Y + 3, v[1], 2.6, 5.4, .5, th, '#e3cfa4'); boite('uni', v[0], Y + 3.4, v[1], 2, 4.6, .8, th, '#c9b283', hx=1.2)
    n = 14; r = W + 2.1; l = lot('uni', X, Z)
    for k in range(n):
        a, b = PI * k / n, PI * (k + 1) / n; g = lambda t, e, dr=0: (*[q(math.cos(t) * (r + dr), e)[0]], Y + 11 + math.sin(t) * (5 + dr), q(math.cos(t) * (r + dr), e)[1]); u = lambda t, e: (g(t, e)[0], Y + 17, g(t, e)[2]); quad(l, g(a, 4.5), g(a, -4.5), g(b, -4.5), g(b, 4.5), t='#d9c598')
        for e, o in ((4.5, 1), (-4.5, -1)): f = [g(a, e), g(b, e), u(b, e), u(a, e)]; quad(l, *(f[::-1] if o > 0 else f), t='#f4e6c8'); f = [g(a, e * 1.06), g(b, e * 1.06), g(b, e * 1.06, .7), g(a, e * 1.06, .7)]; quad(l, *(f[::-1] if o > 0 else f), t=B_)
    boite('pierre', X, Y + 17, Z, 2 * W + 16.8, 5, 9.2, th, O_)
    for y, e in ((16.8, .8), (21.4, 1.2), (22, .5)): boite('uni', X, Y + y, Z, 2 * W + 16.8 + e, .6, 9.2 + e, th, B_, f='xXzZtb')
    w = q(0, -4.75); enseigne(C_['boul'], w[0], Y + 18.1, w[1], 11, 2.7, th + PI); boite('uni', X, Y + 22.6, Z, 9, 1.4, 4.6, th, '#efe0bf')
    for e in (-2.6, 0, 2.6): v = q(e, 0); tour('uni', v[0], Y + 24, v[1], [(.9, 0), (.6, 1.2), (.75, 2.4), (.5, 3.2), (.25, 3.5), (.36, 4), (0, 4.4)], 10, '#d8a83c')

def portique(p, k, petit=1):
    c, s = math.cos(p['th']), math.sin(p['th']); X, Y, Z, th = p['x'], p['y'], p['z'], p['th']; h = 6.8 if petit else 7.4; co = '#8c979c' if petit else '#f6f6f2'
    for e in (-1, 1):
        x, z = X - c * e * (W + 3.2), Z + s * e * (W + 3.2)
        if petit: tour('uni', x, Y, z, [(.24, 0), (.17, h + .9), (0, h + 1)], 10, co)
        else:
            for a in (-.55, .55):
                for b in (-.55, .55): boite('uni', x + a, Y, z + b, .12, h + 2.6, .12, th, co)
            for y in np.arange(.6, h + 2.4, 1.1): boite('uni', x, Y + float(y), z, 1.2, .08, 1.2, th, co)
            boite('uni', x, Y, z, 1.8, .5, 1.8, th, '#e8432a')
    if petit:
        for y in (h - .1, h + .75): boite('uni', X, Y + y, Z, 2 * W + 6.4, .12, .12, th, co)
        n = 16
        for i in range(n): a = (i + .5 - n / 2) * (2 * W + 6.4) / n; boite('uni', X + a * c, Y + h - .1, Z - a * s, .07, .9, .07, th + 0, co)
        d = 4; enseigne(k, X - c * d - s * .22, Y + h - .75, Z + s * d - c * .22, 8.8, 2.2, th + PI); boite('uni', X - c * d, Y + h - .75, Z + s * d, 8.8, 2.2, .12, th, '#55606a')
    else:
        boite('uni', X, Y + h, Z, 2 * W + 6.5, 2.5, 1.1, th, co); [enseigne(k, X - s * .6 * e, Y + h + .18, Z - c * .6 * e, 17, 2.13, th + (PI if e > 0 else 0)) for e in (1, -1)]
        for i in range(-7, 8): a = i * 1.35; boite('lampe', X + a * c - s * .7, Y + h - .28, Z - a * s - c * .7, .4, .26, .3, th, '#fff4d8')

def passerelle(p):
    c, s = math.cos(p['th']), math.sin(p['th']); X, Y, Z, th = p['x'], p['y'], p['z'], p['th']; LG = 2 * W + 26
    for e in (-1, 1): x, z = X - c * e * (W + 5), Z + s * e * (W + 5); boite('uni', x, Y, z, 1.2, 8, 3.4, th, '#dfe4e6', hz=5)
    boite('uni', X, Y + 7.8, Z, LG, .7, 5.4, th, '#f4f6f6', f='xXzZtb'); boite('G', X, Y + 8.5, Z, LG, 3.2, 4.8, th, '#d2f2f4', trav=F, v1=.25, f='xXzZ'); boite('uni', X, Y + 11.7, Z, LG + 1, .45, 6, th, '#ffffff', f='xXzZtb')
    for i in range(-10, 10): a = i * LG / 21 + LG / 42; [boite('uni', X + a * c + s * e * 2.55, Y + 8.4, Z - a * s + c * e * 2.55, .14, 3.4, .14, th, '#fff') for e in (-1, 1)]
    enseigne(C_['vynex'], X - s * 2.75, Y + 8.9, Z - c * 2.75, 9.6, 2.4, th + PI)
