import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, GUTTER } from '../../site/js/core/rules/frames.js';
import { createMatch } from '../../site/js/core/rules/match.js';
import { computeStats, gameRecord, mergeGames, validRecord } from '../../site/js/core/rules/stats.js';
import { framesFrom, mask } from './helpers.js';

let id = 1;
const game = (downs, extra = {}) => ({ id: id++, theme: 'classic', bumpers: false, frames: framesFrom(downs), ...extra });
const flat = n => game(Array(10).fill([n, 0]).flat());

test('has safe values with no games', () => {
  const s = computeStats([]);
  assert.equal(s.games, 0);
  for (const key of ['best', 'worst', 'average', 'median', 'spread', 'trend', 'recentAverage', 'strikeRate', 'spareRate', 'splitRate', 'firstBallAverage', 'tenthAverage']) {
    assert.equal(s[key], null, key);
  }
});

test('summarises scores', () => {
  const s = computeStats([1, 2, 3, 6].map(flat));
  assert.deepEqual([s.best, s.worst, s.average, s.median], [60, 10, 30, 25]);
  assert.equal(s.spread.toFixed(2), '18.71');
  assert.equal(s.trend, null);
  const longer = computeStats([...Array(5).fill(1), ...Array(10).fill(4)].map(flat));
  assert.equal(longer.trend, 30);
  assert.equal(longer.recentAverage, 40);
});

test('counts a perfect game', () => {
  const s = computeStats([game(Array(12).fill(10))]);
  assert.deepEqual(s.strikes, { made: 12, tries: 12, longest: 12, doubles: 0, turkeys: 0, longer: 1 });
  assert.deepEqual([s.perfectGames, s.cleanGames, s.openFrames, s.spares.tries, s.tenthAverage], [1, 1, 0, 0, 30]);
  assert.equal(s.firstBall[10], 10);
});

test('counts strike runs and first-ball values', () => {
  const s = computeStats([game([10, 10, 3, 4, 10, 10, 10, 0, 0, 5, 5, 9, 1, 9, 0])]);
  assert.equal(s.strikes.doubles, 1);
  assert.equal(s.strikes.turkeys, 1);
  assert.equal(s.strikes.longest, 3);
  assert.deepEqual([s.firstBall[10], s.firstBall[3], s.firstBall[0], s.firstBall[5], s.firstBall[9]], [5, 1, 1, 1, 2]);
  assert.equal(s.openFrames, 3);
  assert.deepEqual([s.spares.made, s.spares.tries], [2, 5]);
});

test('a miss on the first ball makes the second a spare attempt at ten pins', () => {
  const s = computeStats([game([0, 10, ...Array(18).fill(0)])]);
  assert.equal(s.strikes.made, 0);
  assert.equal(s.strikes.tries, 10);
  assert.deepEqual(s.spares.byPins[9], { made: 1, tries: 10 });
});

test('tenth-frame bonus balls count as strike and spare attempts', () => {
  const s = computeStats([game([...Array(18).fill(0), 10, 6, 4])]);
  assert.deepEqual([s.strikes.made, s.strikes.tries], [1, 11]);
  assert.equal(s.spares.byPins[3].made, 1);
});

test('counts splits, leaves and gutters', () => {
  const g = flat(0);
  g.frames[0] = [mask(7, 10), 0];
  g.frames[1] = [mask(7, 10), mask(10)];
  g.frames[2] = [mask(5, 7), mask(5, 7)];
  g.frames[3] = [FULL | GUTTER, FULL | GUTTER];
  const s = computeStats([g]);
  assert.deepEqual(s.splits, { left: 3, made: 1, types: [{ name: '7-10', left: 2, made: 1 }, { name: '5-7', left: 1, made: 0 }] });
  assert.equal(s.leaves[6], 3 + 7);
  assert.equal(s.gutters, 2);
});

test('records only finished solo games', () => {
  const solo = createMatch({ id: 5, theme: 'classic', players: [{ name: 'A', bumpers: true }] });
  assert.equal(gameRecord(solo), null);
  solo.players[0].frames = framesFrom(Array(12).fill(10));
  solo.players[0].throws = Array(12).fill([8, 0.1]);
  const record = gameRecord(solo);
  assert.equal(record.throws.length, 12);
  assert.ok(validRecord(record));
  assert.equal(record.bumpers, true);
  const pair = createMatch({ theme: 'classic', players: [{}, {}] });
  for (const p of pair.players) p.frames = framesFrom(Array(12).fill(10));
  assert.equal(gameRecord(pair), null);
});

test('rejects bad records and merges without duplicates', () => {
  const g = flat(1);
  assert.ok(validRecord(g));
  for (const bad of [null, {}, { ...g, id: 'x' }, { ...g, frames: framesFrom([1]) }, { ...g, bumpers: 1 }, { ...g, id: 0 }, { ...g, id: 1e300 }, { ...g, theme: '' }, { ...g, theme: '__proto__' }, { ...g, throws: 1 }, { ...g, throws: [[8]] }, { ...g, throws: [['8', 0]] }, { ...g, throws: [[8, 2]] }, { ...g, throws: Array(22).fill([8, 0]) }]) assert.ok(!validRecord(bad));
  assert.deepEqual(mergeGames([{ id: 3 }, { id: 1 }], [{ id: 2 }, { id: 3 }]).map(x => x.id), [1, 2, 3]);
});

test('works out rates, totals and averages', () => {
  const s = computeStats([game([10, 5, 5, 3, 4, ...Array(14).fill(0)], { theme: 'frozen' }), flat(2), flat(4)]);
  assert.deepEqual([s.pins, s.balls], [27 + 20 + 40, 19 + 20 + 20]);
  assert.equal(s.median, 40);
  assert.equal(s.strikeRate, 1 / 30);
  assert.equal(s.spareRate, 1 / 29);
  assert.equal(s.firstBallAverage, (18 + 20 + 40) / 30);
  assert.deepEqual([s.cleanGames, s.perfectGames, s.openFrames], [0, 0, 28]);
  assert.equal(s.tenthAverage, 2);
  assert.deepEqual(s.themes, {
    frozen: { games: 1, best: 40, total: 40, average: 40 },
    classic: { games: 2, best: 40, total: 60, average: 30 },
  });
  assert.equal(computeStats([flat(1), flat(2), flat(9)]).median, 20);
});

test('works out speed and spin, skipping games that did not record them', () => {
  assert.equal(computeStats([flat(1)]).throws, null);
  const s = computeStats([flat(1), { ...flat(1), throws: [[6, -0.5], [8, 0]] }, { ...flat(1), throws: [[10, 0.25], [8, 0.25]] }]);
  assert.deepEqual(s.throws, { speed: 8, fastest: 10, slowest: 6, spin: 0.25, left: 0.25, right: 0.5 });
});

test('counts a split left by the last ball of a game', () => {
  const g = game([...Array(18).fill(0), 10, 10, 8]);
  g.frames[9][2] = mask(7, 10);
  const s = computeStats([g]);
  assert.deepEqual([s.splits.left, s.splits.made, s.splitRate], [1, 0, 0]);
});

test('hostile theme names cannot touch built-in objects', () => {
  computeStats([flat(1)].map(g => ({ ...g, theme: '__proto__' })));
  assert.equal({}.games, undefined);
});

test('copes with a very large history', () => {
  const g = flat(1);
  assert.equal(computeStats(Array(150_000).fill(g)).best, 10);
});
