import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, GUTTER, gameDone } from '../../site/js/core/rules/frames.js';
import { createMatch, ranking, recordBall, turn, validMatch } from '../../site/js/core/rules/match.js';
import { leave } from './helpers.js';

const make = n => createMatch({ theme: 'classic', players: Array.from({ length: n }, () => ({ name: '' })) });

test('names are trimmed, shortened and defaulted', () => {
  const m = createMatch({ theme: 'classic', players: [{ name: '  Ann ' }, { name: ' ' }, { name: 'x'.repeat(40) }] });
  assert.deepEqual(m.players.map(p => p.name), ['Ann', 'Player 2', 'x'.repeat(12)]);
});

test('allows one to six players', () => {
  assert.throws(() => make(0), RangeError);
  assert.throws(() => make(7), RangeError);
  assert.equal(make(6).players.length, 6);
});

test('players take a whole frame each', () => {
  const m = make(2);
  const order = [];
  for (const standing of [0, leave(FULL, 4), leave(FULL, 5), 0]) {
    const { player, frame, ball } = turn(m);
    order.push([player, frame, ball]);
    recordBall(m, { standing });
  }
  assert.deepEqual(order, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 1, 0]]);
});

test('the rack resets in the tenth frame after clearing it', () => {
  const m = make(1);
  for (let i = 0; i < 9; i++) recordBall(m, { standing: 0 });
  recordBall(m, { standing: 1 });
  assert.equal(turn(m).rack, 1);
  recordBall(m, { standing: 0 });
  assert.equal(turn(m).rack, FULL);
  assert.equal(recordBall(m, { standing: 0 }), null);
  assert.throws(() => recordBall(m, { standing: 0 }));
});

test('pins cannot reappear and gutter balls are flagged', () => {
  const m = make(1);
  recordBall(m, { standing: FULL, gutter: true });
  assert.equal(m.players[0].frames[0][0], FULL | GUTTER);
  recordBall(m, { standing: 0 });
  recordBall(m, { standing: 1, gutter: true });
  assert.equal(m.players[0].frames[1][0], 1, 'a ball that hit pins is not a gutter ball');
  assert.throws(() => recordBall(m, { standing: 2 }), RangeError);
});

test('ties share a place', () => {
  const m = make(3);
  for (const n of [3, 0, 5, 0, 3, 0]) recordBall(m, { standing: leave(turn(m).rack, n) });
  assert.deepEqual(ranking(m).map(r => [r.player, r.score, r.place]), [[1, 5, 1], [0, 3, 2], [2, 3, 2]]);
});

test('random matches always finish and stay valid', () => {
  let seed = 7;
  const random = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let g = 0; g < 200; g++) {
    const m = make(1 + g % 6);
    let guard = 0;
    while (turn(m)) {
      recordBall(m, { standing: turn(m).rack & random(1024) & (random(3) ? 1023 : 0) });
      assert.ok(validMatch(JSON.parse(JSON.stringify(m)), ['classic']));
      assert.ok(++guard <= 126);
    }
    assert.ok(m.players.every(p => gameDone(p.frames)));
  }
});

test('rejects tampered matches', () => {
  const change = f => { const m = make(2); f(m); return validMatch(m, ['classic']); };
  assert.ok(change(() => {}));
  for (const f of [m => { m.players[0].bumpers = 'yes'; }, m => { delete m.players[0].bumpers; }, m => { m.players[0].name = 5; },
    m => { m.players[0].name = 'x'.repeat(13); }, m => { m.players[0].frames = []; }, m => { m.players = []; },
    m => { m.players = Array(7).fill(m.players[0]); }, m => { m.players[1] = null; }]) assert.ok(!change(f), String(f));
  assert.ok(!validMatch(null, ['classic']));
  assert.ok(!validMatch(make(1), ['other']));
  const ahead = make(2);
  ahead.players[1].frames[0] = [0];
  assert.ok(!validMatch(ahead, ['classic']));
  const late = make(2);
  late.players[0].frames[0] = [0];
  late.players[0].frames[1] = [0];
  assert.ok(!validMatch(late, ['classic']));
});
