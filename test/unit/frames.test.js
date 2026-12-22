import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, GUTTER, currentScore, gameDone, isSplit, scoreFrames, validFrames } from '../../site/js/core/rules/frames.js';
import { framesFrom, mask } from './helpers.js';

const score = downs => {
  const frames = framesFrom(downs);
  assert.ok(gameDone(frames), 'game should be complete');
  assert.ok(validFrames(frames));
  return currentScore(frames);
};

test('scores whole games', () => {
  assert.equal(score(Array(20).fill(0)), 0);
  assert.equal(score(Array(20).fill(1)), 20);
  assert.equal(score(Array(12).fill(10)), 300);
  assert.equal(score(Array(21).fill(5)), 150);
  assert.equal(score(Array(10).fill([9, 0]).flat()), 90);
  assert.equal(score([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]), 167);
  assert.equal(score([...Array(5).fill([10, 5, 5]).flat(), 10]), 200);
});

test('tenth frame gives bonus balls only after a strike or spare', () => {
  const nine = Array(18).fill(0);
  assert.equal(score([...nine, 10, 10, 10]), 30);
  assert.equal(score([...nine, 10, 3, 7]), 20);
  assert.equal(score([...nine, 10, 3, 4]), 17);
  assert.equal(score([...nine, 4, 6, 5]), 15);
  assert.equal(score([...nine, 4, 5]), 9);
  assert.ok(!gameDone(framesFrom([...nine, 10, 0])));
});

test('totals wait for the bonus balls', () => {
  const totals = downs => scoreFrames(framesFrom(downs)).map(f => f.total).slice(0, 3);
  assert.deepEqual(totals([10]), [null, null, null]);
  assert.deepEqual(totals([10, 10]), [null, null, null]);
  assert.deepEqual(totals([10, 10, 5]), [25, null, null]);
  assert.deepEqual(totals([5, 5]), [null, null, null]);
  assert.deepEqual(totals([5, 5, 3]), [13, null, null]);
  assert.deepEqual(totals([10, 3, 4]), [17, 24, null]);
});

test('marks strikes, spares, misses and splits', () => {
  const marks = downs => scoreFrames(framesFrom(downs)).map(f => f.marks.map(m => m.text).join(''));
  assert.deepEqual(marks([10, 0, 10, 7, 3, 0, 4]).slice(0, 4), ['X', '-/', '7/', '-4']);
  assert.equal(marks([...Array(18).fill(0), 10, 10, 10])[9], 'XXX');
  assert.equal(marks([...Array(18).fill(0), 10, 0, 10])[9], 'X-/');
  const frames = framesFrom([]);
  frames[0] = [mask(7, 10), mask(7, 10)];
  assert.deepEqual(scoreFrames(frames)[0].marks, [{ text: '8', split: true }, { text: '-', split: false }]);
});

test('recognises splits', () => {
  for (const pins of [[7, 10], [4, 6], [5, 7], [5, 10], [2, 7], [3, 10], [4, 5], [5, 6], [7, 8], [9, 10], [4, 6, 7, 10], [6, 7, 10], [8, 10], [2, 10], [4, 5, 8], [5, 6, 9], [2, 3, 5], [3, 7], [4, 6, 7, 8, 10], [2, 3]]) {
    assert.ok(isSplit(mask(...pins)), pins.join('-'));
  }
  for (const pins of [[], [7], [10], [2, 4], [2, 5], [2, 8], [3, 9], [3, 6, 10], [2, 4, 5, 8], [6, 10], [1, 7, 10], [1, 2, 10], [2, 4, 7]]) {
    assert.ok(!isSplit(mask(...pins)), pins.join('-'));
  }
});

test('rejects impossible saved frames', () => {
  const empty = () => Array.from({ length: 10 }, () => []);
  const withFirst = (...rolls) => { const f = empty(); f[0] = rolls; return f; };
  assert.ok(validFrames(empty()));
  assert.ok(validFrames(withFirst(FULL | GUTTER, 0)));
  for (const bad of [null, [], withFirst(-1), withFirst(1.5), withFirst('1'), withFirst(4096), withFirst(0, 0),
    withFirst(1, 2), withFirst(1, 1, 1), withFirst(1 | GUTTER)]) {
    assert.ok(!validFrames(bad), JSON.stringify(bad));
  }
  const gap = empty();
  gap[1] = [0];
  assert.ok(!validFrames(gap));
});
