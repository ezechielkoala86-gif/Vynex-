"""Réunit tout le jeu (code, moteur 3D, ville, voitures, textures, polices) dans un seul fichier HTML, jouable sans Internet.
  python3 un_seul_fichier.py BaieVive.html"""
import base64, json, os, re, sys

ici = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app')
TYPES = {'.webp': 'image/webp', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.js': 'text/javascript'}


def donnees(chemin):
    with open(os.path.join(ici, chemin), 'rb') as f:
        return 'data:%s;base64,%s' % (TYPES[os.path.splitext(chemin)[1]], base64.b64encode(f.read()).decode())


def remplace(texte, avant, apres):
    if texte.count(avant) != 1:
        raise SystemExit('introuvable ou en double : ' + avant)
    return texte.replace(avant, apres)


page = open(os.path.join(ici, 'index.html'), encoding='utf-8').read()
jeu = open(os.path.join(ici, 'jeu.js'), encoding='utf-8').read()

page = re.sub(r'url\((assets/[^)]+\.woff2)\)', lambda m: 'url(%s)' % donnees(m[1]), page)
jeu = remplace(jeu, './three.module.min.js', 'three')
jeu = remplace(jeu, '`assets/${n}.bin`', 'FICHIERS[`${n}.bin`]')
jeu = remplace(jeu, '`assets/${n}.webp`', 'FICHIERS[`${n}.webp`]')
if '</script' in jeu:
    raise SystemExit('le code contient une balise script')

fichiers = {n: donnees('assets/' + n) for n in sorted(os.listdir(os.path.join(ici, 'assets'))) if n.endswith(('.bin', '.webp'))}
licence = open(os.path.join(ici, 'three.LICENSE.txt'), encoding='utf-8').read()
page = remplace(page, '<script type="module" src="jeu.js"></script>', '\n'.join([
    '<!-- Moteur 3D : Three.js\n' + licence.replace('--', '- -') + '-->',
    '<script type="importmap">' + json.dumps({'imports': {'three': donnees('three.module.min.js')}}) + '</script>',
    '<script>const FICHIERS=' + json.dumps(fichiers) + '</script>',
    '<script type="module">\n' + jeu + '\n</script>']))
open(sys.argv[1], 'w', encoding='utf-8').write(page)
print(sys.argv[1], round(len(page) / 1e6, 1), 'Mo')
