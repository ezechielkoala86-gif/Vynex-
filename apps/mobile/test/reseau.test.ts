import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budget, FIRST_PIECE, nextAvg, nextLevel, nextPiece, passing, patience, pause, rankOf, smaller } from '../src/core/reseauPlan.ts';

test('connexion : lente, puis très lente, sans changer d\'avis à chaque demande', () => {
  assert.equal(nextLevel(0, 400), 0); assert.equal(nextLevel(0, 1300), 1); assert.equal(nextLevel(0, 5000), 2);
  assert.equal(nextLevel(1, 900), 1, 'reste lente entre les deux seuils'); assert.equal(nextLevel(1, 600), 0); assert.equal(nextLevel(2, 2000), 2); assert.equal(nextLevel(2, 1000), 1);
});
test('les messages et les appels ne font jamais la queue', () => {
  const b = 'https://x.supabase.co';
  for (const u of ['/rest/v1/rpc/send_message', '/rest/v1/rpc/send_batch', '/rest/v1/rpc/start_call', '/auth/v1/token?grant_type=refresh_token', '/storage/v1/object/attachments/a/b/c.jpg']) assert.equal(rankOf(b + u), 0, u);
  for (const u of ['/rest/v1/messages?select=*', '/rest/v1/rpc/inbox', '/rest/v1/rpc/mark_read', '/rest/v1/conversations?id=eq.1']) assert.equal(rankOf(b + u), 1, u);
  for (const u of ['/rest/v1/stories', '/rest/v1/visible_profiles', '/storage/v1/object/sign/avatars', '/storage/v1/object/list/attachments', '/rest/v1/conversation_members']) assert.equal(rankOf(b + u), 2, u);
});
test('nouveaux essais : de plus en plus espacés, jamais plus de trente secondes', () => {
  assert.deepEqual([0, 1, 2, 6, 50].map(pause), [1500, 1500, 3000, 30_000, 30_000]);
  assert.equal(patience(400, 0), 5000); assert.equal(patience(3000, 0), 9000); assert.equal(patience(60_000, 0), 12_000); assert.equal(patience(400, 1), 15_000); assert.equal(patience(400, 0, true), 20_000);
});
test('un refus définitif s\'affiche, une panne passagère se réessaie', () => {
  for (const c of ['54000', '40001', '57014', '08006', '53300', '28000', 'PGRST301', 'PGRST002']) assert.ok(passing(c), c);
  for (const c of ['42501', '22023', '23505', '23514', 'P0002', 'P0001', 'PGRST116']) assert.ok(!passing(c), c);
});
test('mesure : monte vite, redescend après trois bonnes réponses', () => {
  let a = 450; for (let i = 0; i < 4; i++) a = nextAvg(a, 6000, 0); assert.ok(a > 4000); assert.equal(nextLevel(1, a), 2);
  a = nextAvg(a, 300, 1); a = nextAvg(a, 300, 2); a = nextAvg(a, 300, 3); assert.equal(nextLevel(2, a), 0);
  assert.ok(nextAvg(450, 60_000, 0) < 2500, 'une seule demande perdue ne suffit pas à dire « très lente »');
});
test('morceaux : environ six secondes chacun, plus petits après une coupure', () => {
  assert.equal(nextPiece(16_000, 16_000), 8000); assert.equal(nextPiece(16_000, 2000), 48_000); assert.equal(nextPiece(48_000, 100), 1_000_000);
  assert.equal(smaller(16_000), 8000); assert.equal(smaller(5000), 4000); assert.equal(nextPiece(FIRST_PIECE, 200), 240_000); assert.ok(budget(200_000) < 20_000);
});
