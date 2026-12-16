import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mondayOf, isoDate, fmtHour, rangeLabel, weekdayIndex } from './dates.js';

test('mondayOf: every day of a week maps to its Monday', () => {
  for (let d = 14; d <= 20; d++) assert.equal(isoDate(mondayOf(new Date(2026, 11, d, 23, 30))), '2026-12-14');
  assert.equal(isoDate(mondayOf(new Date(2026, 11, 21))), '2026-12-21');
});

test('mondayOf across a year boundary', () => {
  assert.equal(isoDate(mondayOf(new Date(2027, 0, 1))), '2026-12-28');
});

test('weekdayIndex: Monday is 0, Sunday is 6', () => {
  assert.equal(weekdayIndex(new Date(2026, 11, 14)), 0);
  assert.equal(weekdayIndex(new Date(2026, 11, 20)), 6);
});

test('fmtHour', () => {
  assert.equal(fmtHour(7), '7h');
  assert.equal(fmtHour(18.5), '18h30');
  assert.equal(fmtHour(19.75), '19h45');
});

test('rangeLabel', () => {
  assert.equal(rangeLabel(new Date(2026, 11, 28)), '28 dez – 3 jan');
});
