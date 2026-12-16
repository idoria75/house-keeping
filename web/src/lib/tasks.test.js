import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attention, byDayTime, endsAt, isLate } from './tasks.js';

const monday = new Date(2026, 11, 14);
const t = (id, day, start, end, extra = {}) => ({ id, day, start, end, title: id, who: 'ivan', kind: 'duty', priority: false, ...extra });

test('endsAt: day offset and minutes; 24h is next midnight', () => {
  assert.deepEqual(endsAt(monday, t('a', 2, 19, 19.75)), new Date(2026, 11, 16, 19, 45));
  assert.deepEqual(endsAt(monday, t('a', 6, 22, 24)), new Date(2026, 11, 21, 0, 0));
});

test('isLate: only undone, countable tasks whose end has passed', () => {
  const now = new Date(2026, 11, 16, 20, 0); // Wed 20h
  assert.equal(isLate(t('a', 2, 19, 19.75), monday, {}, now), true);
  assert.equal(isLate(t('a', 2, 19, 21), monday, {}, now), false, 'still running');
  assert.equal(isLate(t('a', 1, 7, 8), monday, { a: { by: 'ivan' } }, now), false, 'done');
  assert.equal(isLate(t('a', 1, 9, 18, { kind: 'work' }), monday, {}, now), false, 'work');
  assert.equal(isLate(t('a', 4, 7, 8), monday, {}, now), false, 'future');
});

test('attention: late first; priority only if not late and not done; sorted', () => {
  const now = new Date(2026, 11, 16, 20, 0);
  const tasks = [
    t('late2', 1, 9, 10),
    t('late1', 0, 7, 8, { priority: true }),
    t('prio-later', 5, 10, 11, { priority: true }),
    t('prio-done', 4, 10, 11, { priority: true }),
    t('prio-soon', 3, 8, 9, { priority: true }),
    t('plain-future', 6, 10, 11),
  ];
  const a = attention(tasks, monday, { 'prio-done': { by: 'thai' } }, now);
  assert.deepEqual(a.late.map((x) => x.id), ['late1', 'late2']);
  assert.deepEqual(a.priority.map((x) => x.id), ['prio-soon', 'prio-later']);
  assert.deepEqual(attention(tasks, monday, null, now), { late: [], priority: [] }, 'nothing while loading');
});

test('byDayTime', () => {
  const sorted = [t('c', 1, 8, 9), t('b', 0, 20, 21), t('a', 0, 7, 8)].sort(byDayTime);
  assert.deepEqual(sorted.map((x) => x.id), ['a', 'b', 'c']);
});
