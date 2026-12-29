"""Icônes de Vynex : deux petites polices et le fichier src/core/icones.tsx, à partir des tracés de outils/icones.json.

Une icône écrite comme une lettre coûte un seul élément au téléphone. Dessinée en SVG, elle en coûtait cinq ou six, à chaque affichage.
Ajouter une icône : copier son tracé (lucide.dev, licence ISC) dans outils/icones.json, puis lancer
    pip install fonttools skia-pathops && python3 outils/icones.py
Les codes existants ne changent jamais : les nouvelles icônes se placent à la suite.
"""
import json, os, re
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
import pathops

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
EM, K, DEBUT = 2400, 100, 0xE000  # une grille de 24, cent unités par case
TRAITS = {'VynexIcones': 1.9, 'VynexIconesGras': 2.5}
PLEINES = {'Play': 'PlayFull'}  # la même, remplie
SENS = {'ArrowLeft', 'ChevronRight', 'LogOut', 'Send'}  # montrent une direction : retournées dans une langue écrite de droite à gauche
# Barres d'un message vocal, de 4 à 26 points de haut dans une ligne de 28 : une lettre chacune, donc un seul élément pour tout le vocal
# Quatre points par barre : un nombre rond de pixels sur presque tous les téléphones, la fin du vocal n'est jamais coupée
BARRES, LIGNE, PAS, LARGE = 0xE200, 28, 4, 2.5


def trace(tag, a):
    p = pathops.Path(); pen = p.getPen(); f = lambda k, d=0.0: float(a.get(k, d))
    if tag == 'path': parse_path(a['d'], pen)
    elif tag == 'line': pen.moveTo((f('x1'), f('y1'))); pen.lineTo((f('x2'), f('y2'))); pen.endPath()
    else:
        if tag == 'circle': x, y, w, h, rx, ry = f('cx') - f('r'), f('cy') - f('r'), 2 * f('r'), 2 * f('r'), f('r'), f('r')
        else:
            x, y, w, h = f('x'), f('y'), f('width'), f('height'); rx, ry = f('rx', f('ry')), f('ry', f('rx')); rx, ry = min(rx, w / 2), min(ry, h / 2)
        parse_path(f'M{x + rx} {y}H{x + w - rx}A{rx} {ry} 0 0 1 {x + w} {y + ry}V{y + h - ry}A{rx} {ry} 0 0 1 {x + w - rx} {y + h}H{x + rx}A{rx} {ry} 0 0 1 {x} {y + h - ry}V{y + ry}A{rx} {ry} 0 0 1 {x + rx} {y}Z' if rx and ry else f'M{x} {y}H{x + w}V{y + h}H{x}Z', pen)
    return p


def forme(traces, trait, pleine=False):
    tout = pathops.OpBuilder()
    for tag, a in traces:
        p = trace(tag, a)
        if pleine or a.get('fill') == 'currentColor': tout.add(p, pathops.PathOp.UNION)
        s = trace(tag, a); s.stroke(trait, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4); s.convertConicsToQuads(0.005); s.simplify(fix_winding=True)
        tout.add(s, pathops.PathOp.UNION)
    r = tout.resolve(); r.convertConicsToQuads(0.005); r.simplify(fix_winding=True)
    return r


def glyphe(p):
    pen = TTGlyphPen(None)
    # y vers le haut dans une police, vers le bas dans un dessin
    p.draw(TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=False), (K, 0, 0, -K, 0, EM)))
    return pen.glyph()


def barre(h):
    u = EM / LIGNE; x, w, r = (PAS - LARGE) / 2 * u, LARGE * u, LARGE / 2 * u; y = EM / 2 - h * u / 2; p = pathops.Path()
    parse_path(f'M{x + r} {y}A{r} {r} 0 0 1 {x + w} {y + r}V{y + h * u - r}A{r} {r} 0 0 1 {x} {y + h * u - r}V{y + r}A{r} {r} 0 0 1 {x + r} {y}Z', p.getPen())
    pen = TTGlyphPen(None); p.draw(TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=False), (1, 0, 0, -1, 0, EM))); return pen.glyph()


def police(nom, trait, icones, codes):
    barres = {f'barre{h}': BARRES + h - 4 for h in range(4, 27)}; ordre = ['.notdef'] + list(codes) + list(barres); g = {'.notdef': TTGlyphPen(None).glyph()}
    for n in codes: base = next((k for k, v in PLEINES.items() if v == n), n); g[n] = glyphe(forme(icones[base], trait, n != base))
    for n, c in barres.items(): g[n] = barre(c - BARRES + 4)
    fb = FontBuilder(EM, isTTF=True); fb.setupGlyphOrder(ordre); fb.setupCharacterMap({c: n for n, c in {**codes, **barres}.items()}); fb.setupGlyf(g)
    t = fb.font['glyf']; fb.setupHorizontalMetrics({n: (round(PAS * EM / LIGNE) if n in barres else EM, getattr(t[n], 'xMin', 0) or 0) for n in ordre})
    # La lettre remplit exactement sa case : pas de décalage, quel que soit le téléphone
    fb.setupHorizontalHeader(ascent=EM, descent=0, lineGap=0)
    fb.setupNameTable({'familyName': nom, 'styleName': 'Regular', 'uniqueFontIdentifier': nom, 'fullName': nom, 'psName': nom, 'version': 'Version 1.000', 'licenseDescription': 'Dessins : Lucide, licence ISC'})
    fb.setupOS2(version=4, sTypoAscender=EM, sTypoDescender=0, sTypoLineGap=0, usWinAscent=EM, usWinDescent=0, fsSelection=0x40 | 0x80)
    fb.setupPost(keepGlyphNames=False); fb.font['head'].created = fb.font['head'].modified = 3_900_000_000
    fb.font['gasp'] = __import__('fontTools.ttLib', fromlist=['newTable']).newTable('gasp'); fb.font['gasp'].gaspRange = {0xFFFF: 0x000A}
    os.makedirs(f'{RACINE}/assets/icones', exist_ok=True); f = f'{RACINE}/assets/icones/{nom}.ttf'; fb.save(f); return os.path.getsize(f)


def main():
    icones = json.load(open(f'{ICI}/icones.json')); ts = f'{RACINE}/src/core/icones.tsx'
    vieux = {n: int(c, 16) for n, c in re.findall(r'export const (\w+) = make\((0x[0-9a-f]+)\)', open(ts).read())} if os.path.exists(ts) else {}
    noms = [n for n in list(icones) + list(PLEINES.values())]; codes = {n: vieux[n] for n in noms if n in vieux}; suite = max(vieux.values(), default=DEBUT - 1) + 1
    for n in noms:
        if n not in codes: codes[n] = suite; suite += 1
    codes = dict(sorted(codes.items(), key=lambda x: x[1]))
    for nom, trait in TRAITS.items(): print(nom, police(nom, trait, icones, codes), 'octets')
    corps = open(f'{ICI}/icones.modele.tsx').read()
    open(ts, 'w').write(corps + '\n'.join(f'export const {n} = make({hex(c)}{", true" if n in SENS else ""});' for n, c in codes.items()) + '\n'); print(len(codes), 'icônes')


main()
