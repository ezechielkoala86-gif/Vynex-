import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summaryFirst, type Part } from '../src/core/mp4.ts';

const enc = (s: string) => new TextEncoder().encode(s), u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const cat = (...l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const box = (type: string, ...body: Uint8Array[]) => { const b = cat(...body); return cat(u32(b.length + 8), enc(type), b); };
const reader = (f: Uint8Array) => async (at: number, len: number) => f.slice(at, at + len);
const build = (f: Uint8Array, l: Part[]) => cat(...l.map((p) => ('bytes' in p ? p.bytes : f.slice(p.at, p.at + p.len))));
const table = (wide: boolean, at: number[]) => box(wide ? 'co64' : 'stco', u32(0), u32(at.length), ...at.flatMap((x) => (wide ? [u32(0), u32(x)] : [u32(x)])));
const movie = (wide: boolean, at: number[]) => box('moov', box('mvhd', new Uint8Array(20)), box('trak', box('tkhd', new Uint8Array(12)), box('mdia', box('minf', box('stbl', box('stsz', new Uint8Array(8)), table(wide, at))))));
/** Où le sommaire dit que se trouvent les morceaux de vidéo. */
const places = (f: Uint8Array) => { const t = new TextDecoder('latin1').decode(f), i = Math.max(t.indexOf('stco'), t.indexOf('co64')), w = t.indexOf('co64') > 0 ? 8 : 4, r = (p: number) => (f[p] << 24) | (f[p + 1] << 16) | (f[p + 2] << 8) | f[p + 3]; return Array.from({ length: r(i + 8) }, (_, k) => r(i + 12 + k * w + (w - 4))); };

for (const wide of [false, true]) test(`sommaire remis au début, adresses corrigées (${wide ? '64' : '32'} bits)`, async () => {
  const head = cat(box('ftyp', enc('isom0000')), box('free', new Uint8Array(5))), data = enc('----IMAGE1----IMAGE2----'), a = head.length + 8 + 4, b = head.length + 8 + 14;
  const f = cat(head, box('mdat', data), movie(wide, [a, b]), box('udta', enc('fin')));
  const n = build(f, (await summaryFirst(reader(f), f.length))!), t = new TextDecoder('latin1').decode(n);
  assert.equal(n.length, f.length); assert.ok(t.indexOf('moov') < t.indexOf('mdat')); assert.ok(t.endsWith('fin'));
  assert.deepEqual(places(n).map((p) => new TextDecoder().decode(n.slice(p, p + 6))), ['IMAGE1', 'IMAGE2']);
  assert.equal(await summaryFirst(reader(n), n.length), null, 'déjà rangé : rien à refaire');
});
test('un fichier inhabituel ou abîmé est laissé tel quel', async () => {
  const ftyp = box('ftyp', enc('isom0000')), mdat = box('mdat', enc('abcdefgh'));
  for (const f of [enc('pas une vidéo du tout, juste du texte'), cat(ftyp, mdat), cat(ftyp, movie(false, [60]), mdat), cat(ftyp, mdat, movie(false, [30]), box('moof', new Uint8Array(4))), cat(ftyp, mdat, box('moov', box('cmov', new Uint8Array(9)))), cat(ftyp, mdat, movie(false, [30])).slice(0, -6), new Uint8Array(0)]) assert.equal(await summaryFirst(reader(f), f.length), null);
});
