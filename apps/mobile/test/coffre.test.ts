import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as S from '../src/core/serrure.ts';

/** Valeur officielle de la norme RFC 9180 (HPKE, P-256, HKDF-SHA256, AES-256-GCM). La même est essayée sur chaque téléphone (Essais.kt). */
const v = JSON.parse(readFileSync(new URL('./hpke.json', import.meta.url), 'utf8')) as { priv: string; pub: string; info: string; aad: string; box: string; clair: string; ephemere: { priv: string; pub: string } };
const un = (s: string) => Uint8Array.from(Buffer.from(s, 'hex')), hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
test('HPKE : valeur officielle, dans les deux sens', async () => {
  assert.equal(hex(await S.wrap(un(v.pub), un(v.info), un(v.aad), un(v.clair), { priv: un(v.ephemere.priv), pub: un(v.ephemere.pub) })), v.box);
  assert.equal(hex(await S.unwrap({ priv: un(v.priv), pub: un(v.pub) }, un(v.info), un(v.aad), un(v.box))), v.clair);
});
test('Kotlin et JavaScript ont la même valeur officielle', () => { const k = readFileSync(new URL('../modules/vynex-alertes/android/src/main/java/expo/modules/vynexcoffre/Essais.kt', import.meta.url), 'utf8').replace(/" \+\s*"/g, ''); for (const x of [v.priv, v.pub, v.info, v.aad, v.box, v.clair]) assert.ok(k.includes(`"${x}"`)); });
test('message : modifié, il ne s\'ouvre plus', async () => {
  const key = S.random(32), aad = S.octets('place'), box = await S.seal(key, aad, S.octets('bonjour')); assert.equal(new TextDecoder().decode(await S.open(key, aad, box)), 'bonjour');
  for (const i of [0, 20, box.length - 1]) { const b = box.slice(); b[i] ^= 1; await assert.rejects(S.open(key, aad, b)); } await assert.rejects(S.open(key, S.octets('ailleurs'), box)); await assert.rejects(S.open(S.random(32), aad, box));
});
test('fichier : coupé ou raccourci, il est refusé', async () => {
  const d = new Uint8Array(150_000).fill(7), { key, data } = await S.sealBytes(d); assert.equal(data.length, 150_000 + 3 * 16); assert.equal(hex(await S.openBytes(key, data)), hex(d)); await assert.rejects(S.openBytes(key, data.slice(0, 65_552))); await assert.rejects(S.openBytes(key, data.slice(0, -1)));
});
