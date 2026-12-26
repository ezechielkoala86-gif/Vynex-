import assert from 'node:assert/strict';
import { test } from 'node:test';
import { videoPlan } from '../src/core/videoPlan.ts';
const v = (s: number, mbps: number, w = 1920, h = 1080, mime = 'video/mp4') => ({ s, w, h, mime, size: (s * mbps * 1e6) / 8 });
test('une vidéo légère part telle quelle', () => { assert.equal(videoPlan(v(20, 5)), null); assert.equal(videoPlan(v(180, 1.5)), null); });
test('toute vidéo jusqu\'à 10 minutes tient dans 50 Mo', () => {
  for (const s of [25, 60, 120, 180, 300, 450, 600, 605]) for (const saver of [false, true]) { const p = videoPlan(v(s, 17), saver)!; assert.ok(p, `${s}`); assert.ok(((p.bitrate + 128_000) * s) / 8 < 47e6, `${s} s`); assert.ok(p.bitrate >= 350_000); assert.equal(p.w % 2 + p.h % 2, 0); }
});
test('garde le sens de la vidéo et n\'agrandit jamais', () => { const p = videoPlan(v(60, 17, 1080, 1920))!; assert.equal(p.w, 720); assert.equal(p.h, 1280); const q = videoPlan(v(400, 9, 640, 360))!; assert.deepEqual([q.w, q.h], [640, 360]); });
test('un format que tous les téléphones ne lisent pas est converti', () => assert.ok(videoPlan(v(10, 5, 1920, 1080, 'video/quicktime'))));
test('une story est plus légère', () => { const p = videoPlan(v(30, 5), false, true)!; assert.ok(p.bitrate <= 1_300_000); assert.equal(Math.min(p.w, p.h), 720); assert.equal(videoPlan(v(20, 1.5), false, true), null); });
