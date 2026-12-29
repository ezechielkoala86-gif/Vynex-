// Pages web des règles de Vynex, faites depuis src/features/legal/textes.ts : node outils/pages.js <dossier> [--brouillon]
// Google Play demande ces pages en ligne : confidentialité, protection des enfants, suppression du compte.
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '../src/features/legal/textes.ts'), [dir, draft] = process.argv.slice(2);
if (!dir) { console.error('Donnez un dossier : node outils/pages.js <dossier>'); process.exit(1); }
(async () => {
const { LEGAL, DATE, CONTACT } = await import(require('url').pathToFileURL(file).href);
if (!CONTACT.email && draft !== '--brouillon') { console.error('Adresse de contact manquante dans textes.ts : une personne sans l\'app ne pourrait joindre personne.'); process.exit(1); }
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (s) => esc(s).replace(/[\w.+-]+@[\w-]+\.[\w.]+\w/g, (x) => `<a href="mailto:${x}">${x}</a>`);
const CSS = ':root{color-scheme:light dark;--fond:#fff;--texte:#0B0B38;--doux:#51567F;--ligne:#DFDFF2;--bleu:#0000FD}@media(prefers-color-scheme:dark){:root{--fond:#07071F;--texte:#EEEEFF;--doux:#A4A8CF;--ligne:#1D1D47;--bleu:#8B93FF}}*{box-sizing:border-box}body{margin:0;background:var(--fond);color:var(--texte);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main,header,footer{max-width:44rem;margin:0 auto;padding:0 20px}header{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;justify-content:space-between;padding-top:22px;padding-bottom:22px;border-bottom:1px solid var(--ligne)}a{color:var(--bleu)}header strong{letter-spacing:.14em}h1{font-size:clamp(1.7rem,6vw,2.3rem);line-height:1.2;margin:34px 0 14px;text-wrap:balance}h2{font-size:1.2rem;margin:34px 0 8px}ul{padding-left:1.2em;margin:0}li{margin:8px 0}footer{color:var(--doux);font-size:15px;padding-top:26px;padding-bottom:44px;margin-top:40px;border-top:1px solid var(--ligne)}footer a{display:inline-block;margin:4px 16px 4px 0}';
const page = (l, title, text, body, other) => `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Vynex</title><meta name="description" content="${esc(text)}"><style>${CSS}</style></head>
<body><header><strong>VYNEX</strong><a href="${other}" lang="${l === 'fr' ? 'en' : 'fr'}">${l === 'fr' ? 'English' : 'Français'}</a></header><main><h1>${esc(title)}</h1><p>${link(text)}</p>${body}</main>
<footer>${Object.keys(LEGAL).map((k) => `<a href="${k}.html">${esc(LEGAL[k][l].titre)}</a>`).join('')}<p>${l === 'fr' ? 'Mise à jour :' : 'Updated:'} ${DATE[l]}</p></footer></body></html>
`;
for (const l of ['fr', 'en']) {
  const to = path.join(dir, l === 'fr' ? '' : 'en'); fs.mkdirSync(to, { recursive: true });
  for (const [k, v] of Object.entries(LEGAL)) {
    const p = v[l], body = p.parts.map(([t, x]) => `<h2>${esc(t)}</h2>${x.length > 1 ? `<ul>${x.map((y) => `<li>${link(y)}</li>`).join('')}</ul>` : `<p>${link(x[0])}</p>`}`).join('');
    fs.writeFileSync(path.join(to, `${k}.html`), page(l, p.titre, p.intro, body, l === 'fr' ? `en/${k}.html` : `../${k}.html`));
  }
  const title = l === 'fr' ? 'Règles de Vynex' : 'Vynex rules', text = l === 'fr' ? 'Vynex est une messagerie pour Android.' : 'Vynex is a messaging app for Android.';
  fs.writeFileSync(path.join(to, 'index.html'), page(l, title, text, `<ul>${Object.keys(LEGAL).map((k) => `<li><a href="${k}.html">${esc(LEGAL[k][l].titre)}</a></li>`).join('')}</ul>`, l === 'fr' ? 'en/index.html' : '../index.html'));
}
console.log(`Pages écrites dans ${dir}`);
})();
