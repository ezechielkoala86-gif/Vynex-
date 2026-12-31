"""Tracé du circuit, relief et outils de maçonnerie de la ville (repère du jeu : x, y vers le haut, z)."""
from commun import *
PTS = [[-420, 400, 6], [-150, 412, 6], [120, 396, 6], [330, 402, 8], [520, 330, 16], [612, 190, 26], [575, 40, 31], [612, -120, 29], [540, -290, 20], [370, -375, 12], [190, -335, 8], [50, -395, 8], [-140, -440, 8], [-320, -375, 8], [-365, -210, 8], [-260, -80, 9], [-262, 60, 9], [-410, 120, 7], [-585, 175, 6], [-655, 295, 6], [-560, 390, 6]]
W = 9.0
def _courbe():
    p = np.array([(a, c, b) for a, b, c in PTS], float); n = len(p); out = []; mk = []
    for i in range(n):
        q = [p[(i + k) % n] for k in (-1, 0, 1, 2)]; t = [0]
        for k in range(3): t.append(t[-1] + np.linalg.norm(q[k + 1] - q[k]) ** .5)
        mk.append(len(out))
        for u in np.linspace(t[1], t[2], 400, endpoint=False):
            A = [((t[k + 1] - u) * q[k] + (u - t[k]) * q[k + 1]) / (t[k + 1] - t[k]) for k in range(3)]; B = [((t[k + 2] - u) * A[k] + (u - t[k]) * A[k + 1]) / (t[k + 2] - t[k]) for k in range(2)]; out.append(((t[2] - u) * B[0] + (u - t[1]) * B[1]) / (t[2] - t[1]))
    return np.array(out), mk
_c, _m = _courbe(); _d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([_c, _c[:1]]), axis=0), axis=1))]
L = float(_d[-1]); N = round(L / 4); DS = L / N
_s = np.arange(N) * DS; _cc = np.vstack([_c, _c[:1]]); P = np.stack([np.interp(_s, _d, _cc[:, k]) for k in range(3)], 1)
_t = np.roll(P, -1, 0) - np.roll(P, 1, 0); TH = np.unwrap(np.arctan2(_t[:, 0], _t[:, 2])); TH = np.r_[TH, TH[0] + round((TH[-1] - TH[0]) / (2 * PI)) * 2 * PI]
NX, NZ = -np.cos(TH[:N]), np.sin(TH[:N])
_ctl = [int(round(_d[m] / DS)) % N for m in _m]
def ctl(c):
    i = int(c); f = c - i; a = _ctl[i % 21]; b = _ctl[(i + 1) % 21]; b = b if b > a else b + N; return N if c >= 21 else int(round(a + (b - a) * f))
def lieu(s, d=0.):
    f = (s % L) / DS; i = int(f) % N; j = (i + 1) % N; t = f - int(f); th = TH[i] + (TH[i + 1] - TH[i]) * t; p = P[i] + (P[j] - P[i]) * t
    return dict(x=p[0] - math.cos(th) * d, y=p[1], z=p[2] + math.sin(th) * d, th=th, i=i, s=s, d=d)
ZONES = [dict(nom='Front de mer', a=0, b=3.2, mer=1), dict(nom='La corniche', a=3.2, b=6.5, mer=1, ml=1), dict(nom='Tunnel du Cap', a=6.5, b=8.1, ml=1, mr=1), dict(nom='Les Tours', a=8.1, b=12.4), dict(nom='Grand Boulevard', a=12.4, b=15), dict(nom='Vieille Ville', a=15, b=18), dict(nom='Les Jardins', a=18, b=21)]
for z in ZONES: z['i0'] = ctl(z['a']) if z['a'] else 0; z['i1'] = ctl(z['b'])
zMer, zCor, zTun, zTours, zBoul, zVieux, zJard = ZONES
zone = lambda i: next((k for k, z in enumerate(ZONES) if z['i0'] <= i < z['i1']), 0)
def _lisse(k):
    v = np.array([ZONES[zone(i)].get(k, 0) for i in range(N)], float); return np.mean([np.roll(v, j) for j in range(-14, 15)], 0)
MER, ML, MR = _lisse('mer'), _lisse('ml'), _lisse('mr')

def _h(x, y): n = np.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - np.floor(n)
def vn(x, y):
    i, j = np.floor(x), np.floor(y); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); m = lambda a, b, t: a + (b - a) * t
    return m(m(_h(i, j), _h(i + 1, j), u), m(_h(i, j + 1), _h(i + 1, j + 1), u), v)
def fbm(x, y): x, y = np.asarray(x, float), np.asarray(y, float); return vn(x, y) * .5 + vn(x * 2.1 + 5, y * 2.1) * .26 + vn(x * 4.3, y * 4.3 + 9) * .14 + vn(x * 8.7, y * 8.7) * .1
def ss(a, b, v): v = np.clip((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)
_J = np.arange(0, N, 4)
def proche(x, z):
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float)); dx, dz = x[:, None] - P[_J, 0], z[:, None] - P[_J, 2]; q = dx * dx + dz * dz; w = 1 / (q + 900) ** 2; sw = w.sum(1); r = dx * NX[_J] + dz * NZ[_J] > 0
    k = _J[q.argmin(1)]; o = (k[:, None] + np.arange(-4, 5)) % N; q2 = (x[:, None] - P[o, 0]) ** 2 + (z[:, None] - P[o, 2]) ** 2; b = q2.argmin(1); i = o[np.arange(len(x)), b]
    return dict(i=i, dist=np.sqrt(q2.min(1)), y=(w * P[_J, 1]).sum(1) / sw, mont=(np.where(r, MR[_J], ML[_J]) * w).sum(1) / sw, mer=(np.where(r, MER[_J], 0) * w).sum(1) / sw)
def relief(x, z, p=None):
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float)); p = p or proche(x, z); n = fbm(x * .006 + 20, z * .006 + 40); n2 = fbm(x * .03, z * .03); y0 = P[p['i'], 1] - .75
    h = y0 + (p['y'] - .75 - y0) * ss(24, 75, p['dist']); fin = np.where(p['i'] >= zCor['i0'], 50, 84.)
    eau = np.maximum.reduce([ss(.35, .65, p['mer']) * ss(27, fin, p['dist']), ss(452, 525, z), ss(690, 760, x) * ss(-190, -90, z)])
    h = h + ss(20, 150, p['dist']) * p['mont'] * (1 - eau) * (45 + 130 * n + 18 * n2); r = np.hypot(x * .92, z * 1.12); h = h + ss(690, 1300, r) * (90 + 330 * n + 40 * n2) * (1 - eau)
    return h + (-7 - h) * eau

# ── maçonnerie groupée par matière et par secteur ──
lots = {}; _tc = {}
rnd = random.Random(7); R = rnd.random; rr = rnd.uniform; ri = rnd.randint; pick = rnd.choice
def teinte(c):
    if not isinstance(c, str): return c
    if c not in _tc: _tc[c] = hexa(c)
    return _tc[c]
def lot(m, x, z):
    k = (m, int((x + 3000) // 340), int((z + 3000) // 340))
    return lots.setdefault(k, dict(p=[], u=[], c=[], ao=1))
def quad(l, a, b, c, d, uv=(0, 0, 1, 0, 1, 1, 0, 1), t=(1, 1, 1)):
    t = teinte(t); l['p'].append((a, b, c, d)); l['u'].append(uv); l['c'].append(t if isinstance(t[0], tuple) else (t,) * 4)
def boite(m, x, y, z, lx, h, lz, rot=0., t='#fff', us=4., vs=4., trav=0, n=4, v0=0., v1=None, u0=0., hx=None, hz=None, f='xXzZt', b=0):
    l = lot(m, x, z); c, s = math.cos(rot), math.sin(rot); X, Z = lx / 2, lz / 2; A, B = (lx if hx is None else hx) / 2, (lz if hz is None else hz) / 2; H = y + h; t = teinte(t)
    q = lambda a, bb, e: (x + a * c + e * s, bb, z - a * s + e * c); r = lambda v: max(1, round(v / trav)) / n if trav else v / us; v1 = v0 + h / vs if v1 is None else v1
    def fa(a, bb, cc, d, ln): quad(l, a, bb, cc, d, (u0, v0, u0 + r(ln), v0, u0 + r(ln), v1, u0, v1), t)
    if 'X' in f: fa(q(X, y, Z), q(X, y, -Z), q(A, H, -B), q(A, H, B), lz)
    if 'x' in f: fa(q(-X, y, -Z), q(-X, y, Z), q(-A, H, B), q(-A, H, -B), lz)
    if 'Z' in f: fa(q(-X, y, Z), q(X, y, Z), q(A, H, B), q(-A, H, B), lx)
    if 'z' in f: fa(q(X, y, -Z), q(-X, y, -Z), q(-A, H, -B), q(A, H, -B), lx)
    if 't' in f and A > .05: quad(l, q(-A, H, B), q(A, H, B), q(A, H, -B), q(-A, H, -B), (0, 0, 2 * A / us, 0, 2 * A / us, 2 * B / vs, 0, 2 * B / vs), t)
    if 'b' in f: quad(l, q(-X, y, -Z), q(X, y, -Z), q(X, y, Z), q(-X, y, Z), (0, 0, 1, 0, 1, 1, 0, 1), t)
def tour(m, x, y, z, prof, n=16, t='#fff', us=4., vs=4., a0=0., a1=2 * PI, ouv=1.):
    """Révolution autour de la verticale."""
    l = lot(m, x, z); t = teinte(t); cum = 0
    for (r0, h0), (r1, h1) in zip(prof[:-1], prof[1:]):
        dl = math.hypot(r1 - r0, h1 - h0)
        for k in range(n):
            a, b = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n; q = lambda r, h, g: (x + r * math.cos(g), y + h, z - r * math.sin(g)); u, w = k / n * us, (k + 1) / n * us
            quad(l, q(r0, h0, a), q(r0, h0, b), q(r1, h1, b), q(r1, h1, a), (u, cum / vs, w, cum / vs, w, (cum + dl) / vs, u, (cum + dl) / vs), t)
        cum += dl
def profil(m, i0, i1, pts, t='#fff', su=4., sv=4., haut=0, trou=None, uvd=0):
    """Profil [écart, hauteur] de gauche à droite en passant par le haut, tiré le long de la route."""
    tc = [teinte(q[2]) if len(q) > 2 else teinte(t) for q in pts]
    for i in range(i0, i1):
        a, b = i % N, (i + 1) % N
        if trou and trou(a): continue
        l = lot(m, P[a, 0], P[a, 2]); q = lambda j, p: (P[j, 0] + NX[j] * p[0], P[j, 1] + p[1], P[j, 2] + NZ[j] * p[0]); s0, s1 = i * DS / su, (i + 1) * DS / su
        for k in range(len(pts) - 1):
            A, B = pts[k], pts[k + 1]; vert = haut and abs(A[1] - B[1]) > 1e-6; va, vb = (A[1] / sv, B[1] / sv) if vert else (A[0] / sv, B[0] / sv)
            quad(l, q(a, A), q(a, B), q(b, B), q(b, A), (va, s0, vb, s0, vb, s1, va, s1) if uvd else (s0, va, s0, vb, s1, vb, s1, va), (tc[k], tc[k + 1], tc[k + 1], tc[k]))
occupe = []
def coins(x, z, lx, lz, rot): c, s = math.cos(rot), math.sin(rot); return [(x + a * lx / 2 * c + b * lz / 2 * s, z - a * lx / 2 * s + b * lz / 2 * c) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
def sat(A, B):
    for p in (A, B):
        for i in range(2):
            ax, az = p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]; a = [q[0] * ax + q[1] * az for q in A]; b = [q[0] * ax + q[1] * az for q in B]
            if max(a) <= min(b) or max(b) <= min(a): return False
    return True
def libre(x, z, lx, lz, rot, marge):
    c = coins(x, z, lx - .6, lz - .6, rot); q = np.array(c + [(x, z), ((c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2), ((c[2][0] + c[3][0]) / 2, (c[2][1] + c[3][1]) / 2)])
    if (((q[:, None, 0] - P[None, :, 0]) ** 2 + (q[:, None, 1] - P[None, :, 2]) ** 2).min()) < marge * marge: return False
    if any((o[0] - x) ** 2 + (o[1] - z) ** 2 < 5000 and sat(o[2], c) for o in occupe): return False
    occupe.append((x, z, c)); return True
