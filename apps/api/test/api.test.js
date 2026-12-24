// Démarre la vraie API face à un faux Supabase local
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { loadConfig } from '../dist/common/config.js';
import { createApp } from '../dist/main.js';

const ME = '00000000-0000-4000-8000-000000000001', YOU = '00000000-0000-4000-8000-000000000002', CALL = '00000000-0000-4000-8000-0000000000aa';
let seen = [], refuse = false, ended = null, app, url, fake;
before(async () => {
  fake = createServer((q, r) => {
    let b = ''; q.on('data', (x) => (b += x)).on('end', () => {
      seen.push({ m: q.method, u: q.url, auth: q.headers.authorization, b });
      const go = (c, d) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(d)); };
      if (q.url.startsWith('/auth/v1/user')) return q.headers.authorization === 'Bearer bon' ? go(200, { id: ME, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' }) : go(401, { msg: 'invalid' });
      if (q.url.includes('/rpc/start_call')) return refuse ? go(403, { code: '42501', message: "cette personne n'accepte pas tes appels" }) : go(200, CALL);
      if (q.url.includes('/calls?')) return go(200, [{ video: true, ended_at: ended }]);
      if (q.url.includes('/profiles?')) return go(200, { name: 'Awa' });
      if (q.url.startsWith('/auth/v1/admin/users/')) return go(200, {});
      go(200, []);
    });
  });
  await new Promise((ok) => fake.listen(0, ok));
  app = await createApp(loadConfig({ SUPABASE_URL: `http://127.0.0.1:${fake.address().port}`, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', LIVEKIT_URL: 'wss://x', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's'.repeat(32) }), true);
  await app.listen(0); url = await app.getUrl(); url = url.replace('[::1]', 'localhost');
});
after(async () => { await app.close(); fake.close(); });
const call = async (m, p, body, token = 'bon') => { const r = await fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) }); return { s: r.status, b: await r.json() }; };

test('configuration incomplète : refuse de démarrer en nommant ce qui manque', () => assert.throws(() => loadConfig({ SUPABASE_URL: 'https://a.co' }), /SUPABASE_ANON_KEY/));
test('santé', async () => assert.deepEqual((await call('GET', '/health', null, '')).b, { status: 'ok', database: true, calls: true }));
test('sans jeton ou jeton faux : refusé', async () => { assert.equal((await call('POST', '/calls', { userIds: [YOU], video: true }, '')).s, 401); assert.equal((await call('GET', '/account/export', null, 'faux')).s, 401); });
test('appel : droits vérifiés avec le compte de l\'appelant, jeton limité à la salle', async () => {
  seen = []; const r = await call('POST', '/calls', { userIds: [YOU], video: true }); assert.equal(r.s, 201);
  const claims = JSON.parse(Buffer.from(r.b.token.split('.')[1], 'base64url')); assert.equal(claims.video.room, CALL); assert.equal(claims.sub, ME); assert.ok(!claims.video.roomAdmin);
  assert.equal(seen.find((x) => x.u.includes('start_call')).auth, 'Bearer bon');
});
test('appel refusé par la base : message clair', async () => { refuse = true; const r = await call('POST', '/calls', { userIds: [YOU], video: false }); refuse = false; assert.equal(r.s, 403); assert.match(r.b.message, /n'accepte pas/); });
test('appel terminé et données invalides', async () => { ended = '2026-01-01'; assert.equal((await call('POST', `/calls/${CALL}/join`)).s, 410); ended = null; assert.equal((await call('POST', '/calls', { userIds: ['x'], video: true })).s, 400); assert.equal((await call('POST', '/calls/pas-un-id/join')).s, 400); });
test('suppression du compte : confirmation exigée, puis effacement', async () => { seen = []; assert.equal((await call('DELETE', '/account', {})).s, 400); assert.ok(!seen.some((x) => x.u.includes('admin/users'))); assert.equal((await call('DELETE', '/account', { confirm: 'SUPPRIMER' })).s, 200); assert.ok(seen.some((x) => x.m === 'DELETE' && x.u.includes(ME))); });
test('limite de requêtes', async () => { let last; for (let i = 0; i < 70; i++) last = (await call('POST', '/calls', { userIds: [YOU], video: true })).s; assert.equal(last, 429); });
