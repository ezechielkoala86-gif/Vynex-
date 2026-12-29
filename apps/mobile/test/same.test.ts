import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameIds, samePages } from '../src/core/same.ts';

const m = (id: string, body = id) => ({ id, body, message_receipts: [{ user_id: 'x', read_at: null }] }), copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
test('un message de plus en tête : les autres gardent le même objet', () => {
  const old = [m('c'), m('b'), m('a')], now = sameIds(old, copy([m('d'), ...old])) as object[];
  assert.equal(now.length, 4); assert.deepEqual(now.slice(1).map((x, i) => x === old[i]), [true, true, true]);
});
test('rien n\'a changé : la même liste revient ; un seul change : lui seul est neuf', () => {
  const old = [m('b'), m('a')]; assert.equal(sameIds(old, copy(old)), old);
  const now = sameIds(old, copy([m('b'), m('a', 'modifié')])) as object[]; assert.notEqual(now, old); assert.equal(now[0], old[0]); assert.notEqual(now[1], old[1]);
  assert.notEqual(sameIds(old, copy([m('a'), m('b')])), old, 'l\'ordre compte'); assert.equal((sameIds(old, copy([m('a')])) as object[]).length, 1);
});
test('discussion par pages : un message passé à la page suivante est reconnu', () => {
  const old = { pages: [[m('d'), m('c')], [m('b'), m('a')]], pageParams: [null, 'x'] }, now = samePages(old, copy({ pages: [[m('e'), m('d')], [m('c'), m('b')]], pageParams: [null, 'y'] })) as typeof old;
  assert.equal(now.pages[0][1], old.pages[0][0]); assert.equal(now.pages[1][0], old.pages[0][1]); assert.equal(now.pages[1][1], old.pages[1][0]); assert.equal(samePages(old, copy(old)), old);
  assert.deepEqual(samePages(undefined, old), old);
});
