import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getExampleNumber } from 'libphonenumber-js/min';
import examples from 'libphonenumber-js/mobile/examples';
import { COUNTRIES } from '../src/core/countries.ts';
import { chunkedStore } from '../src/core/chunkedStore.ts';
import { authMessage, birthDate, cleanUsername, emailError, passwordError, phoneE164, phoneIso, typeDate, usernameError } from '../src/features/auth/validation.ts';

test('e-mail et mot de passe', () => {
  assert.equal(emailError(' awa@exemple.bf '), ''); assert.ok(emailError('awa@exemple')); assert.ok(passwordError('court1')); assert.ok(passwordError('sanschiffre')); assert.equal(passwordError('évident2026'), '');
});
test('identifiant : accents et majuscules nettoyés', () => { assert.equal(cleanUsername('Ézéchiel Koné!'), 'ezechielkone'); assert.ok(usernameError('ab')); assert.equal(usernameError('goste_226'), ''); });
test('téléphone : indicatif du Burkina ajouté', () => { assert.equal(phoneE164('70 12 34 56'), '+22670123456'); assert.equal(phoneE164('00226 70-12-34-56'), '+22670123456'); assert.equal(phoneE164('+33 6 12 34 56 78'), '+33612345678'); assert.equal(phoneE164('123'), null); });
test('date de naissance', () => {
  const now = new Date(2026, 11, 24); assert.equal(typeDate('24122000'), '24/12/2000'); assert.equal(birthDate('24/12/2000', now).iso, '2000-12-24'); assert.equal(birthDate('24/12/2013', now).iso, '2013-12-24');
  assert.match(birthDate('25/12/2013', now).error!, /13 ans/); assert.match(birthDate('31/02/2000', now).error!, /existe pas/); assert.match(birthDate('1/1/2000', now).error!, /JJ/);
});
test('erreurs traduites', () => { assert.match(authMessage({ code: 'invalid_credentials' }), /incorrect/); assert.match(authMessage(new TypeError('Network request failed')), /réseau/); });
test('session longue découpée, réduite puis effacée du coffre', async () => {
  const m = new Map<string, string>(), s = chunkedStore({ getItemAsync: async (k) => m.get(k) ?? null, setItemAsync: async (k, v) => { assert.ok(v.length <= 1000); m.set(k, v); }, deleteItemAsync: async (k) => { m.delete(k); } });
  const long = 'x'.repeat(3456) + 'fin'; await s.setItem('a', long); assert.equal(await s.getItem('a'), long); await s.setItem('a', 'court'); assert.equal(await s.getItem('a'), 'court'); assert.equal(m.size, 2); await s.removeItem('a'); assert.equal(m.size, 0); assert.equal(await s.getItem('a'), null);
});
test('numéros de tous les pays : forme locale et forme internationale', () => {
  const bad: string[] = [];
  for (const [iso, name, dial] of COUNTRIES) {
    const x = getExampleNumber(iso as never, examples as never); if (!x) { bad.push(`${name} sans exemple`); continue; }
    if (phoneE164(x.formatNational(), iso) !== x.number || phoneE164(x.formatInternational(), 'BF') !== x.number || phoneE164(x.number.replace('+', '00'), 'FR') !== x.number || !x.number.startsWith(`+${dial}`)) bad.push(name);
  }
  assert.deepEqual(bad.filter((b) => !/sans exemple/.test(b)), []); assert.ok(bad.length < 5, bad.join()); assert.ok(COUNTRIES.length >= 240);
  assert.equal(phoneE164('07 12 34 56 78', 'CI'), '+2250712345678'); assert.equal(phoneE164('06 12 34 56 78', 'FR'), '+33612345678'); assert.equal(phoneIso('+225 07'), 'CI'); assert.equal(phoneE164('123', 'CI'), null);
});
