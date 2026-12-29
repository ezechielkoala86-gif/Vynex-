import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, kept, read, tapped, type Do, type State } from '../src/features/ai/oralPlan.ts';

/** Joue une suite de signaux : [instant, type, champs]. Rend l'état et tout ce que l'app a fait. */
function play(s: State, list: [number, string, object?][], keep = false) {
  const did: string[] = [], bad: string[] = []; for (const [t, type, more] of list) { const r = read(s, { type, ...more }, t, keep); s = r.s; did.push(...r.act.map((a: Do) => `${t} ${a}`)); if (r.bad) bad.push(r.bad); if (r.code) bad.push(r.code); }
  return { s, did, bad };
}
const say = (t: number, from: number, to: number): [number, string, object?][] => [[t, 'input_audio_buffer.speech_started', { audio_start_ms: from }], [t + to - from - 750, 'input_audio_buffer.speech_stopped', { audio_end_ms: to }]];

test('un échange complet : écouter, répondre, écouter de nouveau', () => {
  const r = play(begin(false), [[0, 'session.created'], [1000, 'input_audio_buffer.speech_started', { audio_start_ms: 700 }], [3000, 'input_audio_buffer.speech_stopped', { audio_end_ms: 3000 }], [3100, 'response.created'], [3500, 'output_audio_buffer.started'], [3900, 'response.done', { response: { status: 'completed', output: [{ type: 'message' }], usage: { total_tokens: 90 } } }]]);
  assert.equal(r.s.step, 'speak'); assert.deepEqual(r.s.gaps, [500]); assert.equal(r.s.used, 90); assert.deepEqual(r.did, ['1000 hush', '3100 loud', '3500 loud']);
  assert.equal(read(r.s, { type: 'output_audio_buffer.stopped' }, 9000).s.step, 'listen');
});
test('couper la parole : la voix se coupe au premier signal, puis revient pour la réponse suivante', () => {
  const r = play({ ...begin(false), step: 'speak', spoke: 0 }, [[5000, 'input_audio_buffer.speech_started', { audio_start_ms: 5000 }], [5010, 'output_audio_buffer.cleared'], [5020, 'response.done', { response: { status: 'cancelled', status_details: { reason: 'turn_detected' } } }]]);
  assert.equal(r.s.step, 'hear'); assert.equal(r.s.cuts, 1); assert.deepEqual(r.did, ['5000 hush']);
  assert.deepEqual(play(r.s, [[7000, 'input_audio_buffer.speech_stopped', { audio_end_ms: 7700 }], [7100, 'response.created']]).did, ['7100 loud']);
});
test('une réponse coupée avant d\'avoir commencé ne se fait pas entendre', () => {
  const r = play({ ...begin(false), step: 'think' }, [[0, 'input_audio_buffer.speech_started', { audio_start_ms: 0 }], [10, 'response.created'], [20, 'output_audio_buffer.started']]);
  assert.equal(r.s.step, 'hear'); assert.deepEqual(r.did, ['0 hush']);
});
test('le téléphone s\'entend lui-même : après trois fois, le micro se ferme pendant que l\'IA parle', () => {
  let s: State = { ...begin(false), step: 'listen' }, t = 0;
  for (let i = 0; i < 3; i++, t += 5000) { assert.equal(s.guard, false); s = play(s, [[t, 'response.created'], [t + 100, 'output_audio_buffer.started'], ...say(t + 700, t, t + 1300)]).s; }
  assert.equal(s.guard, true); assert.equal(s.echo, true);
  const r = play(s, [[t, 'response.created'], [t + 100, 'output_audio_buffer.started'], [t + 4000, 'output_audio_buffer.stopped']]);
  assert.deepEqual(r.did, [`${t} loud`, `${t + 100} loud`, `${t + 100} deaf`, `${t + 4000} ears`]);
});
test('une personne qui reprend sa phrase n\'est pas prise pour un écho', () => {
  let s: State = { ...begin(false), step: 'listen' }, t = 0;
  for (let i = 0; i < 6; i++, t += 9000) s = play(s, [[t, 'response.created'], [t + 100, 'output_audio_buffer.started'], ...say(t + 600, t, t + 3200)]).s;
  assert.equal(s.guard, false); assert.equal(s.cuts, 6);
});
test('le texte n\'est noté que si la personne l\'a choisi, et dans l\'ordre', () => {
  const list: [number, string, object?][] = [[0, 'input_audio_buffer.committed', { item_id: 'a' }], [1, 'response.output_audio_transcript.done', { item_id: 'b', transcript: 'Bonjour !' }], [2, 'conversation.item.input_audio_transcription.completed', { item_id: 'a', transcript: ' Salut ' }], [3, 'input_audio_buffer.committed', { item_id: 'c' }]];
  assert.deepEqual(kept(play(begin(false), list, true).s.lines), [{ role: 'user', content: 'Salut' }, { role: 'assistant', content: 'Bonjour !' }]);
  assert.deepEqual(kept(play(begin(false), list).s.lines), [{ role: 'assistant', content: 'Bonjour !' }]);
});
test('pannes : crédit épuisé, réponse vide, refus sans importance', () => {
  const t: State = { ...begin(false), step: 'think' };
  assert.deepEqual(play(t, [[0, 'response.done', { response: { status: 'failed', status_details: { error: { code: 'insufficient_quota' } } } }]]).bad, ['quota', 'insufficient_quota']);
  assert.equal(play(t, [[0, 'response.done', { response: { status: 'completed', output: [] } }]]).s.step, 'listen');
  assert.deepEqual(play(t, [[0, 'error', { error: { code: 'response_cancel_not_active' } }]]).bad, []);
  assert.deepEqual(play(t, [[0, 'inconnu'], [1, 'rate_limits.updated']]).s, t);
});
test('toucher la boule : elle se tait, ou la phrase se termine', () => {
  assert.deepEqual(tapped({ ...begin(true), step: 'speak' }).act, ['hush', 'ears']);
  assert.deepEqual(tapped({ ...begin(false), step: 'speak' }).send, [{ type: 'response.cancel' }, { type: 'output_audio_buffer.clear' }]);
  // Dans le bruit : le micro se ferme jusqu'à la fin de la réponse, puis se rouvre
  const r = tapped({ ...begin(false), step: 'hear' }); assert.deepEqual(r.act, ['deaf']);
  const end = play(r.s, [[0, 'input_audio_buffer.speech_stopped', { audio_end_ms: 900 }], [1, 'response.created'], [2, 'output_audio_buffer.started'], [3, 'output_audio_buffer.stopped']]); assert.deepEqual(end.did, ['1 loud', '2 loud', '3 ears']); assert.equal(end.s.held, false);
  assert.deepEqual(tapped({ ...begin(false), step: 'listen' }), { s: { ...begin(false), step: 'listen' }, act: [], send: [] });
  assert.deepEqual(tapped(begin(false)).send, []);
});
