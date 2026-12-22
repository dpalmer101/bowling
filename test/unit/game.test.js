import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../../site/js/core/game.js';
import { gameDone } from '../../site/js/core/rules/frames.js';
import { createMatch } from '../../site/js/core/rules/match.js';

const start = (players = 1) => {
  const log = [];
  const on = Object.fromEntries(['turn', 'thrown', 'impact', 'result', 'reset', 'over'].map(name => [name, value => log.push([name, value])]));
  const game = new Game(on);
  game.play(createMatch({ theme: 'classic', players: Array(players).fill({}) }));
  return { game, log, named: name => log.filter(([n]) => n === name).map(([, value]) => value) };
};
const straight = { position: 0, direction: 0, power: 0.5, spin: 0 };
const run = (game, until) => { for (let i = 0; i < 5000 && game.phase !== until; i++) game.tick(1 / 30); assert.equal(game.phase, until); };

test('plays a whole two-player match without a screen', () => {
  const { game, named } = start(2);
  while (game.phase !== 'over') {
    game.throwBall({ ...straight, direction: named('thrown').length % 7 / 30 });
    for (const phase of ['reveal', 'reset']) run(game, phase);
    while (game.phase === 'reset') game.tick(1 / 30);
  }
  assert.ok(game.match.players.every(p => gameDone(p.frames)));
  assert.equal(named('result').length, named('thrown').length);
  assert.equal(named('over').length, 1);
});

test('reports each ball in order', () => {
  const { game, log } = start();
  game.throwBall(straight);
  run(game, 'aim');
  assert.deepEqual(log.map(([n]) => n).filter(n => n !== 'impact'), ['turn', 'thrown', 'result', 'reset', 'turn']);
});

test('clearing all ten after a miss is a spare', () => {
  const { game, named } = start();
  game.throwBall({ ...straight, direction: 1 });
  run(game, 'aim');
  assert.equal(named('result')[0].kind, 'gutter');
  game.throwBall(straight);
  game.sim.standing = () => 0;
  run(game, 'reveal');
  assert.equal(named('result')[1].kind, 'spare');
});

test('pausing stops play and blocks throws', () => {
  const { game } = start();
  game.paused = true;
  game.throwBall(straight);
  assert.equal(game.phase, 'aim');
  game.paused = false;
  game.throwBall(straight);
  game.tick(0.1);
  const { z } = game.sim.ball;
  game.paused = true;
  game.tick(0.1);
  assert.equal(game.sim.ball.z, z);
});

test('leaving a match clears it', () => {
  const { game } = start();
  game.throwBall(straight);
  game.leave();
  game.tick(1);
  assert.deepEqual([game.phase, game.match], ['idle', null]);
});
