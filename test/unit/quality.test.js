import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quality } from '../../site/js/render/quality.js';

const REFRESH = 1 / 60;
// Frames wait for the next screen refresh, so they take a whole number of them.
const settle = (work, quality = new Quality()) => {
  for (let i = 0; i < 1000; i++) quality.measure(Math.ceil(work(quality.scale, i) / REFRESH - 1e-6) * REFRESH);
  return quality.scale;
};

test('fast devices keep full resolution, even if loading is slow', () => {
  assert.equal(settle(() => 0.01), 1);
  assert.equal(settle((_, i) => (i < 5 || i === 60 ? 0.18 : 0.01)), 1);
});
test('resolution drops only as far as needed', () => {
  assert.equal(settle(scale => 0.022 * scale ** 2), 0.8);
  for (const cost of [0.027, 0.033, 0.1]) assert.equal(settle(scale => cost * scale ** 2), 0.6);
});
test('resolution is kept when lowering it does not help', () => assert.equal(settle(() => 1 / 30), 1));
test('it is judged again after a restart', () => {
  const quality = new Quality();
  settle(() => 0.01, quality);
  quality.restart();
  assert.equal(settle(scale => 0.033 * scale ** 2, quality), 0.6);
});
