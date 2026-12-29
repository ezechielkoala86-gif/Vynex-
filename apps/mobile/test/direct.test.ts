import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bump, known, place, reacted, received, ticks, touch, voted } from '../src/features/messages/directPlan.ts';

const msg = (id: string, at: string, sender = 'ami', extra: object = {}) => ({ id, conversation_id: 'c', sender_id: sender, kind: 'text', body: id, payload: {}, reply_to: null, created_at: at, edited_at: null, deleted_at: null, expires_at: null, pinned_at: null, message_reactions: [], message_receipts: [], poll_votes: [], ...extra }) as any;
const line = (id: string, at: string, extra: object = {}) => ({ id, type: 'direct', title: null, avatar_path: null, ttl_seconds: null, last_message_at: at, last_id: 'vieux', last_body: 'vieux', last_kind: 'text', last_sender: 'ami', last_deleted: false, last_state: null, unread: 0, other_id: 'ami', member_count: 2, pinned_at: null, archived_at: null, muted_until: null, cleared_at: null, favorite: false, ...extra }) as any;
const T = (s: number) => `2026-12-28T10:00:${String(s).padStart(2, '0')}+00:00`;

test('un message prend sa place, même arrivé en retard, et jamais deux fois', () => {
  const l = [msg('b', T(20)), msg('a', T(10))];
  assert.deepEqual(place(l, msg('c', T(30))).map((x) => x.id), ['c', 'b', 'a']);
  assert.deepEqual(place(l, msg('retard', T(15))).map((x) => x.id), ['b', 'retard', 'a']);
  assert.equal(place(l, msg('b', T(40))), l); assert.equal(place(l, msg('très vieux', T(1))), l); assert.equal(place([], msg('premier', T(1))).length, 1);
  assert.deepEqual(place([msg('x', '2026-12-28T10:00:05.12345+00:00')], msg('y', '2026-12-28T10:00:05.123456+00:00')).map((x) => x.id), ['y', 'x'], 'microsecondes');
});
test('accueil : dernier message, pastille, ordre', () => {
  const l = [line('autre', T(50)), line('c', T(10))];
  let r = bump(msg('n', T(55)), 'moi', false)(l); assert.deepEqual(r.map((x) => x.id), ['c', 'autre']); assert.equal(r[0].unread, 1); assert.equal(r[0].last_body, 'n');
  assert.equal(bump(msg('n', T(55)), 'moi', false)(r), r, 'compté une seule fois'); assert.equal(bump(msg('vieux message', T(5)), 'moi', false)(r), r);
  r = bump(msg('o', T(56)), 'moi', true)(r); assert.equal(r[0].unread, 1, 'déjà à l\'écran'); r = bump(msg('p', T(57), 'moi'), 'moi', false)(r); assert.equal(r[0].unread, 1); assert.equal(r[0].last_state, 'sent');
  const p = [line('épinglée', T(1), { pinned_at: T(0) }), line('c', T(10))]; assert.equal(bump(msg('n', T(58)), 'moi', false)(p)[0].id, 'épinglée');
});
test('coches : distribué puis lu, sans jamais reculer', () => {
  const x = (user: string, read: string | null) => ({ message_id: 'm', user_id: user, delivered_at: T(1), read_at: read }), l = [line('c', T(10), { last_id: 'm', last_sender: 'moi', last_state: 'sent' })];
  let m = received(msg('m', T(10), 'moi'), x('a', null)); assert.equal(m.message_receipts.length, 1); assert.equal(received(m, x('a', null)), m); m = received(m, x('a', T(5))); assert.equal(m.message_receipts[0].read_at, T(5)); assert.equal(received(m, x('a', null)), m, 'une annonce en retard ne retire pas « lu »');
  let r = ticks(x('a', null), 'moi', [null])(l); assert.equal(r[0].last_state, 'delivered'); r = ticks(x('a', T(5)), 'moi', [T(5), null])(r); assert.equal(r[0].last_state, 'delivered', 'groupe : pas encore lu par tous');
  r = ticks(x('b', T(6)), 'moi', [T(5), T(6)])(r); assert.equal(r[0].last_state, 'read'); assert.equal(ticks(x('c', null), 'moi', [T(5), T(6), null])(r), r); assert.equal(ticks(x('a', T(5)), 'ami', [T(5)])(l), l, 'seulement pour mes messages');
});
test('réactions, votes, suppression : seul le message touché change', () => {
  const l = [msg('b', T(20)), msg('a', T(10))], n = touch(l, 'a', (m) => reacted(m, 'x', '👍')); assert.equal(n[0], l[0]); assert.equal(n[1].message_reactions.length, 1);
  assert.equal(touch(n, 'a', (m) => reacted(m, 'x', '👍')), n); assert.equal(touch(n, 'a', (m) => reacted(m, 'x', null))[1].message_reactions.length, 0); assert.equal(touch(l, 'absent', () => null), l); assert.deepEqual(touch(l, 'b', () => null).map((x) => x.id), ['a']);
  assert.equal(voted(voted(msg('s', T(1)), 'x', 0), 'x', 2).poll_votes[0].choice, 2); assert.equal(voted(voted(msg('s', T(1)), 'x', 0), 'x', null).poll_votes.length, 0);
  assert.deepEqual(known({ id: 'a', body: null, payload: null, pinned_at: null } as any), { id: 'a', pinned_at: null }, 'un texte trop long pour l\'annonce n\'efface pas l\'ancien');
});
