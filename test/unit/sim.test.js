import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL_RADIUS, DECK_END, HEADPIN_Z, LANE_HALF, PIT_END, WALL_X } from '../../site/js/core/physics/dimensions.js';
import { Sim } from '../../site/js/core/physics/sim.js';
import { MAX_ANGLE, MAX_X, SPEED_RANGE } from '../../site/js/core/throws.js';
import { FULL, count } from '../../site/js/core/rules/frames.js';

const roll = (launch, options) => {
  const sim = new Sim(options);
  sim.throw(launch);
  return { sim, ...sim.finish() };
};
const at = (cm, speed = 8) => ({ x: 0, angle: Math.atan(cm / 100 / HEADPIN_Z), speed, spin: 0 });

test('the same throw always gives the same result', () => {
  const launch = { x: 0.1, angle: -0.012, speed: 8.3, spin: 0.4 };
  const a = roll(launch);
  const b = roll(launch);
  assert.equal(a.standing, b.standing);
  assert.deepEqual(a.sim.pins.map(p => [p.x, p.y, p.z]), b.sim.pins.map(p => [p.x, p.y, p.z]));
});

test('good hits usually strike and poor ones do not', () => {
  const strikes = offsets => offsets.flatMap(cm => [7, 8, 9].map(speed => roll(at(cm, speed)))).filter(r => r.standing === 0).length;
  const pocket = strikes([-14, -12, -10, -8, -6, 6, 8, 10, 12, 14]);
  assert.ok(pocket >= 12 && pocket <= 27, `${pocket} strikes from 30 pocket hits`);
  assert.equal(strikes([-40, -30, -26, 26, 30, 40]), 0);
});

test('a ball in the gutter hits nothing', () => {
  const r = roll({ x: 0, angle: MAX_ANGLE, speed: 8, spin: 0 });
  assert.equal(r.gutter, true);
  assert.equal(r.standing, FULL);
});

test('bumpers keep the ball on the lane', () => {
  for (const angle of [-MAX_ANGLE, MAX_ANGLE]) {
    const sim = new Sim({ bumpers: true });
    sim.throw({ x: 0, angle, speed: 8, spin: 0 });
    while (sim.phase === 'rolling') {
      sim.step();
      if (!sim.ball.gone && sim.ball.z < HEADPIN_Z - 0.5) assert.ok(Math.abs(sim.ball.x) <= LANE_HALF - BALL_RADIUS + 0.002);
    }
    assert.ok(count(sim.standing()) < 10);
  }
});

test('spin curves the ball, and mostly late', () => {
  const path = spin => {
    const sim = new Sim({ rack: 0 });
    sim.throw({ x: 0, angle: 0, speed: 8, spin });
    let middle = 0;
    while (sim.ball.z < HEADPIN_Z - 0.2) {
      sim.step();
      if (sim.ball.z < HEADPIN_Z / 2) middle = sim.ball.x;
    }
    return { middle, end: sim.ball.x };
  };
  const left = path(-0.5);
  const right = path(0.5);
  assert.ok(left.end < -0.25 && right.end > 0.25);
  assert.ok(Math.abs(left.end + right.end) < 1e-9, 'left and right mirror each other');
  assert.ok(Math.abs(left.middle) < Math.abs(left.end) / 3);
  assert.equal(path(0).end, 0);
});

test('missing pins stay missing', () => {
  const r = roll({ x: 0, angle: MAX_ANGLE, speed: 8, spin: 0 }, { rack: 0b1001000001 });
  assert.equal(r.standing, 0b1001000001);
});

test('untouched pins do not fall over by themselves', () => {
  const sim = new Sim();
  for (const pin of sim.pins) pin.awake = true;
  sim.throw({ x: 0, angle: MAX_ANGLE * 3, speed: 6, spin: 0 });
  assert.equal(sim.finish().standing, FULL);
  assert.ok(sim.pins[0].uy > 0.999);
});

test('every kind of throw finishes with sensible numbers', () => {
  for (let i = 0; i < 60; i++) {
    const pick = (n, lo, hi) => lo + ((i * n) % 17) / 16 * (hi - lo);
    const { sim } = roll({ x: pick(3, -MAX_X, MAX_X), angle: pick(5, -MAX_ANGLE, MAX_ANGLE), speed: pick(7, ...SPEED_RANGE), spin: pick(11, -1, 1) }, { bumpers: i % 2 === 0 });
    assert.ok(sim.time < 15, `throw ${i} took ${sim.time}s`);
    for (const p of sim.pins) {
      assert.ok([p.x, p.y, p.z, p.qw].every(Number.isFinite));
      assert.ok(p.y > -1 && p.y < 4 && Math.abs(p.x) < 1.2, `pin escaped to ${p.x}, ${p.y}, ${p.z} on throw ${i}`);
    }
  }
});

test('a pin that drops into the pit or a gutter stays there', () => {
  for (let i = 0; i < 80; i++) {
    const sim = new Sim({ bumpers: i % 5 === 0 });
    sim.throw(at((i % 21 - 10) * 4, 6 + i % 5));
    const inPit = new Set();
    const inGutter = new Set();
    while (sim.phase === 'rolling') {
      sim.step();
      for (const p of sim.pins) {
        if (p.z > DECK_END && p.y < -0.1) inPit.add(p);
        else if (p.z < DECK_END && Math.abs(p.x) > LANE_HALF && p.y < -0.01) inGutter.add(p);
        if (inPit.has(p)) assert.ok(p.y <= 0.001 && p.z >= DECK_END - 0.001, `throw ${i}: left the pit`);
        if (inGutter.has(p)) assert.ok(p.y <= 0.001 && (p.z >= DECK_END || Math.abs(p.x) >= LANE_HALF - 0.001), `throw ${i}: left the gutter`);
        assert.ok(Math.abs(p.x) < WALL_X && p.z < PIT_END, `throw ${i}: went through a wall`);
      }
    }
  }
});

test('pins lying head to head touch', () => {
  const sim = new Sim();
  const [p, q] = sim.pins;
  for (const [pin, x, turn] of [[p, 0, -1], [q, 0.44, 1]]) {
    Object.assign(pin, { x, y: 1, z: 0, qz: turn * Math.SQRT1_2, qw: Math.SQRT1_2, ux: -turn, uy: 0 });
    sim.placeSpheres(pin);
  }
  sim.used = 0;
  sim.pinAgainstPin(p, q);
  assert.equal(sim.used, 1);
});

test('full spin crosses the lane at any speed, and gentle spin does not', () => {
  const finalX = (speed, spin) => {
    const sim = new Sim({ rack: 0 });
    sim.throw({ x: MAX_X, angle: 0, speed, spin });
    while (sim.phase === 'rolling' && sim.ball.z < HEADPIN_Z) sim.step();
    return sim.ball.x;
  };
  for (const speed of [SPEED_RANGE[0], 8, SPEED_RANGE[1]]) assert.ok(finalX(speed, -1) < -0.35, `${speed} m/s ended at ${finalX(speed, -1)}`);
  assert.ok(finalX(8, -0.25) > 0 && finalX(8, -0.25) < 0.3);
});
