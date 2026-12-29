import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const need = createRequire(import.meta.url), { transformSync } = need('@babel/core'), plugin = need.resolve('../outils/langue.js'), en = need('../outils/en.json') as Record<string, string>;
/** Le code tel que l'app le reçoit, puis exécuté dans les deux langues. */
const out = (code: string) => transformSync(code, { filename: '/app/src/essai.tsx', configFile: false, babelrc: false, plugins: [plugin], parserOpts: { plugins: ['jsx', 'typescript'] } }).code as string;
const both = (code: string, vars: Record<string, unknown> = {}) => [false, true].map((e) => new Function('__en', ...Object.keys(vars), `return ${out(code)}`)(e, ...Object.values(vars)));

test('langue : texte simple, espaces gardés', () => { assert.deepEqual(both("('Fermer')"), ['Fermer', 'Close']); assert.deepEqual(both("(' à ')"), [' à ', ' at ']); });
test('langue : valeurs et pluriels', () => {
  const t = "(`${n} personne${n > 1 ? 's' : ''}`)"; assert.deepEqual(both(t, { n: 1 }), ['1 personne', '1 person']); assert.deepEqual(both(t, { n: 3 }), ['3 personnes', '3 people']);
  assert.deepEqual(both("(`Appel ${v ? 'vidéo' : 'audio'} manqué`)", { v: true }), ['Appel vidéo manqué', 'Missed video call']);
});
test('langue : écran, attribut et texte entre deux balises', () => { const x = out('<A label="Fermer">\n  Annuler\n</A>'); assert.match(x, /label=\{__en \? "Close" : "Fermer"\}/); assert.match(x, /\{__en \? "Cancel" : "Annuler"\}/); });
test('langue : ni les imports, ni les types, ni les clés, ni les textes inconnus', () => { const s = "import x from 'Fermer';\ntype T = 'Fermer';\nconst o = { 'Fermer': 1, k: 'texte jamais vu' };"; assert.ok(!out(s).includes('__en')); });
test('langue : chaque version anglaise reprend seulement des valeurs qui existent', () => {
  for (const [fr, e] of Object.entries(en)) for (const v of e.match(/\{\d+\}/g) ?? []) assert.ok(fr.includes(v), fr);
});
