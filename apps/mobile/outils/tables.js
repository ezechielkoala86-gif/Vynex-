/**
 * Prépare les tableaux de traductions lus par l'app : langues/xx.json (faciles à relire) → src/core/tables/xx.json (compacts).
 * À lancer après chaque changement : npm run langues. Un texte pas encore traduit prend la version anglaise.
 */
const fs = require('fs'), path = require('path'), DIR = path.join(__dirname, 'langues'), OUT = path.join(__dirname, '../src/core/tables');
const load = (l) => JSON.parse(fs.readFileSync(path.join(DIR, l), 'utf8'));
/** Une phrase arabe qui commence par un mot latin (« Vynex… ») ou par une valeur serait rangée de gauche à droite : une marque invisible fixe son sens. */
const arab = (s) => (/[\u0600-\u06ff]/.test(s) && !/^[^\p{L}{]*[\u0600-\u06ff]/u.test(s) ? '\u200f' + s : s);
exports.make = () => {
  const en = load('en.json');
  return Object.fromEntries(fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => {
    const x = load(f), miss = (k, o, e) => (o[k] === undefined || (o[k] === '' && e[k] !== '') ? e[k] : o[k]);
    const put = f === 'ar.json' ? arab : (s) => s;
    return [f, JSON.stringify({ t: Object.keys(en.textes).map((k) => put(miss(k, x.textes, en.textes))), d: Object.fromEntries(Object.keys(en.serveur).map((k) => [k, put(miss(k, x.serveur, en.serveur))])) }) + '\n'];
  }));
};
if (require.main === module) { fs.mkdirSync(OUT, { recursive: true }); for (const [f, s] of Object.entries(exports.make())) { fs.writeFileSync(path.join(OUT, f), s); console.log(f, Math.round(s.length / 1000), 'Ko'); } }
