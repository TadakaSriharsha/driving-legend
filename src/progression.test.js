import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProgress, normalizeProgress } from './progression.js';

const initialSave = {
  coins: 0,
  xp: 0,
  level: 1,
  unlocked: ['pulse'],
  stats: {},
  daily: null,
  achievements: [],
};

test('daily challenges reset on the next local calendar day', () => {
  const yesterday = new Date(2026, 11, 3, 23, 59);
  const today = new Date(2026, 11, 4, 0, 1);
  const save = applyProgress(initialSave, { distance: 1800 }, yesterday);

  assert.equal(save.daily.progress.distance, 1800);
  assert.equal(normalizeProgress(save, today).daily.progress.distance, 0);
});

test('daily challenge rewards are awarded exactly once', () => {
  const date = new Date(2026, 11, 4, 12);
  const first = applyProgress(initialSave, { distance: 3000 }, date);
  const second = applyProgress(first, { distance: 500 }, date);

  assert.equal(first.coins, 150);
  assert.equal(second.coins, 150);
  assert.equal(second.daily.progress.distance, 3000);
});

test('progress unlocks achievements from driving stats', () => {
  const save = applyProgress(initialSave, { distance: 10000, bestSpeed: 205 }, new Date(2026, 11, 4));

  assert.deepEqual(save.achievements.sort(), ['distance-10k', 'speed-200']);
});
