import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const need = createRequire(import.meta.url), { transformSync } = need('@babel/core'), plugin = need.resolve('../outils/langue.js'), DIR = new URL('../outils/langues/', import.meta.url), OUT = new URL('../src/core/tables/', import.meta.url);
type Lang = { textes: Record<string, string>; serveur: Record<string, string> };
const load = (f: string) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) as Lang, en = load('en.json'), all = readdirSync(DIR);
/** Le vrai moteur de l'app (langue.ts), sans le téléphone. */
const src = readFileSync(new URL('../src/core/langue.ts', import.meta.url), 'utf8');
const engine = /globalThis\.__t = ([\s\S]*?);\n/.exec(src)![1].replace(/\(_, k\?: string, f = ''\)/, "(_, k, f = '')"), forms = Object.fromEntries([...src.matchAll(/^ {2}(\w\w): \{ nom: .*?(?:form: (\w+))?[ ,}].*$/gm)].map((m) => [m[1], /form: (\w+)/.exec(m[0])?.[1]]));
const rule = (l: string): ((n: number) => number) => { const name = forms[l]; if (!name) return (n) => (n === 1 ? 0 : 1); return new Function(`return ${new RegExp(`const ${name} = (.*?);\\n`).exec(src)![1].replace(/\(n: number\)/, '(n)')}`)(); };
const speak = (l: string) => new Function('T', 'form', `return ${engine}`)(JSON.parse(readFileSync(new URL(`${l}.json`, OUT), 'utf8')), rule(l)) as (i: number, v?: unknown[]) => string;
/** Le code tel que l'app le reçoit, puis exécuté dans les deux langues. */
const out = (code: string) => transformSync(code, { filename: '/app/src/essai.tsx', configFile: false, babelrc: false, plugins: [plugin], parserOpts: { plugins: ['jsx', 'typescript'] } }).code as string;
const both = (code: string, vars: Record<string, unknown> = {}, l = 'en') => [false, true].map((e) => new Function('__l', '__t', ...Object.keys(vars), `return ${out(code)}`)(e, speak(l), ...Object.values(vars)));

test('langue : texte simple, espaces gardés', () => { assert.deepEqual(both("('Fermer')"), ['Fermer', 'Close']); assert.deepEqual(both("(' à ')"), [' à ', ' at ']); });
test('langue : valeurs et pluriels', () => {
  const t = "(`${n} personne${n > 1 ? 's' : ''}`)"; assert.deepEqual(both(t, { n: 1 }), ['1 personne', '1 person']); assert.deepEqual(both(t, { n: 3 }), ['3 personnes', '3 people']);
  assert.deepEqual(both("(`Appel vidéo manqué de ${n}`)", { n: 'Awa' }), ['Appel vidéo manqué de Awa', 'Missed video call from Awa']);
  // Une valeur qui ressemble à un repère est rendue telle quelle
  assert.equal(both("(`Ajouter ${n}`)", { n: '{0} [a|b]' })[1], 'Add {0} [a|b]');
});
test('langue : pluriels propres à chaque langue', () => {
  const say = (l: string, n: number) => both("(`${n} personne${n > 1 ? 's' : ''}`)", { n }, l)[1];
  assert.deepEqual([0, 1, 2].map((n) => say('pt', n)), ['0 pessoa', '1 pessoa', '2 pessoas']); assert.deepEqual([0, 1, 2].map((n) => say('es', n)), ['0 personas', '1 persona', '2 personas']);
  assert.deepEqual([1, 2, 3, 10, 11, 103].map((n) => say('ar', n)), ['شخص واحد', 'شخصان', '3 أشخاص', '10 أشخاص', '11 شخصًا', '103 أشخاص']); assert.equal(say('id', 5), '5 orang'); assert.equal(say('sw', 5), 'watu 5');
});
test('langue : écran, attribut et texte entre deux balises', () => { const x = out('<A label="Fermer">\n  Annuler\n</A>'); assert.match(x, /label=\{__l \? __t\(\d+\) : "Fermer"\}/); assert.match(x, /\{__l \? __t\(\d+\) : "Annuler"\}/); });
test('langue : ni les imports, ni les types, ni les clés, ni les pages, ni les textes inconnus', () => { const s = "import x from 'Fermer';\ntype T = 'Fermer';\nconst o = { 'Fermer': 1, k: 'texte jamais vu' };\nn.navigate('Contacts');\n<Stack.Screen name=\"Contacts\" />;"; assert.ok(!out(s).includes('__l')); });
test('langue : les tableaux lus par l\'app suivent les traductions (sinon : npm run langues)', () => { const made = need('../outils/tables.js').make() as Record<string, string>; for (const [f, s] of Object.entries(made)) assert.equal(readFileSync(new URL(f, OUT), 'utf8'), s, f); });
for (const f of all) test(`langue ${f} : mêmes textes, mêmes valeurs, pluriels bien écrits`, () => {
  const x = load(f);
  for (const part of ['textes', 'serveur'] as const) {
    assert.deepEqual(Object.keys(en[part]).filter((k) => x[part][k] === undefined), [], 'textes sans traduction'); assert.deepEqual(Object.keys(x[part]).filter((k) => en[part][k] === undefined), [], 'textes inconnus');
    for (const [fr, e] of Object.entries(x[part])) {
      for (const v of e.match(/\{\d+\}/g) ?? []) assert.ok(fr.includes(v), `${fr} → ${e}`);
      for (const v of e.match(/\[(\d+):/g) ?? []) assert.ok(fr.includes(`{${v.slice(1, -1)}}`), `${fr} → ${e}`);
      assert.ok(!/\[[^\]|]*\]/.test(e) || /\[/.test(fr), `crochets sans choix : ${e}`);
    }
  }
});
