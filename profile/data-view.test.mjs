import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageShares, sampleData, streaks } from './data-view.mjs';

test('longest streak respects gaps; current streak can end yesterday', () => {
  const calendar = [
    ['2026-12-13', 1], ['2026-12-14', 1], ['2026-12-15', 1],
    ['2026-12-17', 1], ['2026-12-18', 1], ['2026-12-19', 0]
  ].map(([date, count]) => ({ date, count }));
  const { current, longest } = streaks(calendar);
  assert.deepEqual(current, calendar.slice(3, 5));
  assert.deepEqual(longest, calendar.slice(0, 3));
  assert.equal(streaks(calendar.slice(0, 5)).current.length, 2);
});

test('language grid allocates exactly 100 blocks and handles no data', () => {
  const names = 'ABCDEFG'.split('').map(name => ({ name, size: 1 }));
  const shares = languageShares(names);
  assert.equal(shares.length, 6);
  assert.equal(shares.at(-1).name, 'Other');
  assert.equal(shares.reduce((sum, item) => sum + item.percent, 0), 100);
  assert.deepEqual(languageShares([]), []);
  assert.equal(new Set(sampleData().calendar.map(day => day.date)).size, 365);
});
