import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { content, extOf, FERME, fold, pairCode, readContent, sameSeal } from '../src/features/messages/scellePlan.ts';

test('contenu fermé : aller-retour, sans valeurs vides', () => {
  const x = { k: 'image', b: 'Salut 👋', p: { path: 'a/b.bin', w: 10, h: undefined, name: null } };
  assert.deepEqual(readContent(content(x)), { k: 'image', b: 'Salut 👋', p: { path: 'a/b.bin', w: 10 } });
});
test('contenu venu d\'un autre téléphone : lu avec prudence', () => {
  assert.deepEqual(readContent('{"k":"system","b":5,"p":[1]}'), { k: 'text', b: '5', p: {} });
  assert.deepEqual(readContent('pas du json'), { k: 'text', b: 'pas du json', p: {} });
  assert.equal(readContent(JSON.stringify({ k: 'text', b: 'x'.repeat(9000) })).b.length, 4000);
});
test('déjà ouvert : seulement si le sceau est le même et la clé connue', () => {
  const m = { sealed: '1.k.d.' + 'A'.repeat(40), sealed_thumb: null }, sceau = `${'A'.repeat(24)}|`;
  assert.equal(sameSeal({ sceau }, m), true); assert.equal(sameSeal({ sceau, bad: 'cle' }, m), false); assert.equal(sameSeal({ sceau: 'autre|' }, m), false); assert.equal(sameSeal(undefined, m), false);
});
test('messages fermés d\'avant ce téléphone : une ligne par suite, rien d\'avant mon arrivée', () => {
  const m = (id: string, at: string, locked?: string) => ({ id, created_at: at, locked });
  const l = [m('6', '2026-01-06'), m('5', '2026-01-05', 'cle'), m('4', '2026-01-04', 'appareil'), m('3', '2026-01-03', 'cle'), m('2', '2026-01-02', 'faux'), m('1', '2026-01-01', 'cle')];
  assert.deepEqual(fold(l).map((x) => [x.id, (x as { folded?: number }).folded]), [['6', undefined], ['5', 3], ['2', undefined], ['1', undefined]]);
  assert.deepEqual(fold(l, '2026-01-04').map((x) => [x.id, (x as { folded?: number }).folded]), [['6', undefined], ['5', 2], ['2', undefined]]);
  const plain = [m('1', '2026-01-01')]; assert.equal(fold(plain), plain);
});
test('code à comparer : le même des deux côtés', () => {
  const a = '1'.repeat(30), b = '2'.repeat(30); assert.equal(pairCode(a, b), pairCode(b, a)); assert.equal(pairCode(a, b).split(' ').length, 12);
});
test('nom de fichier d\'après son contenu', () => { assert.equal(extOf('image/jpeg'), 'jpg'); assert.equal(extOf('application/x-foo', 'liste.XLSX'), 'xlsx'); assert.equal(extOf(undefined, undefined), 'bin'); });
test('texte destiné aux anciennes versions : le même dans la base, et jamais traduit', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/0027_chiffrement.sql', import.meta.url), 'utf8'); assert.ok(sql.includes(`'${FERME}'::text`));
  for (const l of ['en', 'es', 'pt', 'ar', 'hi', 'id', 'sw', 'ha']) assert.equal(FERME in (JSON.parse(readFileSync(new URL(`../outils/langues/${l}.json`, import.meta.url), 'utf8')) as { textes: object }).textes, false);
});
