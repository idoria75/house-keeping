import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutDay } from './layout.js';

const t = (id, who, start, end) => ({ id, who, start, end });

test('no clash: halves as in the design', () => {
  const m = layoutDay([t('a', 'ivan', 9, 18), t('b', 'thai', 8, 17), t('c', 'both', 21, 23)]);
  assert.deepEqual(m.get('a'), { left: 0, width: 0.5 });
  assert.deepEqual(m.get('b'), { left: 0.5, width: 0.5 });
  assert.deepEqual(m.get('c'), { left: 0, width: 1 });
});

test('two tasks of one person at the same time split only that half', () => {
  const m = layoutDay([t('a', 'ivan', 9, 18), t('b', 'ivan', 10, 11), t('c', 'thai', 8, 17), t('d', 'thai', 17.5, 18.5)]);
  assert.deepEqual(m.get('a'), { left: 0, width: 0.25 });
  assert.deepEqual(m.get('b'), { left: 0.25, width: 0.25 });
  assert.deepEqual(m.get('c'), { left: 0.5, width: 0.5 }, 'Thai keeps the whole right half');
  assert.deepEqual(m.get('d'), { left: 0.5, width: 0.5 });
});

test('a later clash-free group keeps the default', () => {
  const m = layoutDay([t('a', 'ivan', 9, 11), t('b', 'ivan', 10, 12), t('c', 'thai', 15, 16)]);
  assert.deepEqual(m.get('c'), { left: 0.5, width: 0.5 });
});

test('joint task overlapping a personal one: three columns, Ivan left, Thai right', () => {
  const m = layoutDay([t('t', 'thai', 19, 20), t('k', 'both', 19.5, 21), t('i', 'ivan', 19, 20)]);
  assert.equal(m.get('i').left, 0);
  assert.ok(m.get('k').left > m.get('i').left && m.get('k').left < m.get('t').left);
  for (const id of ['i', 'k', 't']) assert.ok(Math.abs(m.get(id).width - 1 / 3) < 1e-9);
});

test('touching tasks do not overlap', () => {
  const m = layoutDay([t('a', 'ivan', 9, 10), t('b', 'ivan', 10, 11)]);
  assert.deepEqual(m.get('a'), { left: 0, width: 0.5 });
  assert.deepEqual(m.get('b'), { left: 0, width: 0.5 });
});
