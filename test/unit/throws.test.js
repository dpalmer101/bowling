import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEPS, StepThrow, readSwipe, toLaunch } from '../../site/js/core/throws.js';

const H = 800;
// A swipe up the screen: `lean` moves the end sideways and `bow` bends the middle, both in pixels.
const swipe = ({ lean = 0, bow = 0, ms = 160, length = 360, n = 12 } = {}) => Array.from({ length: n }, (_, i) => {
  const k = i / (n - 1);
  return { x: 200 + lean * k + bow * Math.sin(k * Math.PI), y: 700 - length * k, t: ms * k };
});

test('reads direction, speed and spin from a swipe', () => {
  const straight = readSwipe(swipe(), H);
  assert.ok(Math.abs(straight.direction) < 1e-9);
  assert.equal(straight.spin, 0);
  assert.ok(readSwipe(swipe({ lean: 60 }), H).direction > 0.2);
  assert.ok(readSwipe(swipe({ lean: -60 }), H).direction < -0.2);
  assert.ok(readSwipe(swipe({ ms: 120 }), H).power > readSwipe(swipe({ ms: 300 }), H).power);
});

test('a curved swipe starts out one way and spins back the other', () => {
  const right = readSwipe(swipe({ bow: 40 }), H);
  assert.ok(right.direction > 0 && right.spin < -0.3);
  const left = readSwipe(swipe({ bow: -40 }), H);
  assert.ok(Math.abs(left.spin + right.spin) < 1e-9);
  assert.ok(Math.abs(left.direction + right.direction) < 1e-9);
});

test('small wobbles do not add spin', () => {
  assert.equal(readSwipe(swipe({ bow: 5 }), H).spin, 0);
});

test('ignores movements that are not throws', () => {
  assert.equal(readSwipe([], H), null);
  assert.equal(readSwipe(swipe({ length: 30 }), H), null);
  assert.equal(readSwipe(swipe({ length: -300 }), H), null);
  assert.equal(readSwipe(swipe({ lean: 600 }), H), null);
  assert.equal(readSwipe(swipe({ ms: 4000 }), H), null);
});

test('pulling back first does not change the throw', () => {
  const pull = Array.from({ length: 6 }, (_, i) => ({ x: 120 + i * 16, y: 600 + i * 20, t: i * 30 - 200 }));
  assert.deepEqual(readSwipe([...pull, ...swipe()], H), readSwipe(swipe(), H));
});

test('launches stay within limits', () => {
  assert.deepEqual(toLaunch({ position: 9, direction: -9, power: 9, spin: 9 }), { x: 0.4, angle: -0.045, speed: 11, spin: 1 });
});

test('steps set one part at a time', () => {
  const s = new StepThrow({ timed: false });
  const seen = [];
  let done = null;
  for (let i = 0; i < 4; i++) { seen.push(s.step); s.tick(0.5, 1); done = s.confirm(); }
  assert.deepEqual(seen, STEPS);
  for (const key of STEPS) assert.ok(done[key] > 0, key);
  s.reset();
  assert.equal(s.step, 'position');
  assert.ok(s.values.position > 0, 'position carries over');
  assert.equal(s.values.spin, 0);
});

test('timed steps move by themselves and stay in range', () => {
  const s = new StepThrow();
  s.tick(1, 0);
  assert.equal(s.values.position, 0);
  s.confirm();
  s.confirm();
  const power = Array.from({ length: 100 }, () => { s.tick(0.05, 0); return s.values.power; });
  assert.ok(Math.min(...power) < 0.05 && Math.min(...power) >= 0 && Math.max(...power) > 0.95 && Math.max(...power) <= 1);
  s.back();
  assert.equal(s.step, 'direction');
});

test('small wobbles do not spoil a swipe', () => {
  const line = Array.from({ length: 19 }, (_, i) => ({ x: 195, y: 640 - i * 20, t: i * 10 }));
  const clean = readSwipe(line, 800);
  for (const wobbly of [[...line, { x: 195, y: 281, t: 190 }], line.map((p, i) => (i === 9 ? { ...p, y: line[8].y + 1 } : p))]) {
    const swipe = readSwipe(wobbly, 800);
    assert.ok(Math.abs(swipe.power - clean.power) < 0.15);
    assert.deepEqual([swipe.direction, swipe.spin], [0, 0]);
  }
});

test('dragging into place first does not bend the throw', () => {
  const drag = Array.from({ length: 12 }, (_, i) => ({ x: 79 + i * 10.5, y: 644 - i * 0.35, t: i * 16 }));
  const swipe = Array.from({ length: 19 }, (_, i) => ({ x: 195, y: 640 - i * 20, t: 200 + i * 10 }));
  const { direction, spin } = readSwipe([...drag, ...swipe], 800);
  assert.deepEqual([direction, spin].map(v => Math.round(v * 10) / 10 + 0), [0, 0]);
});
