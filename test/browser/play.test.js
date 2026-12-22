import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.js';

const { page, open } = browser();
const play = async () => {
  await open();
  await page().evaluate("document.querySelector('#play').click()");
};
const rolls = () => page().evaluate('bowling.game.match.players[0].frames.flat().length');
const settle = () => page().until("bowling.game.phase === 'aim' || bowling.game.phase === 'over'");

test('the copyright line shows on the home screen only', async () => {
  await open();
  assert.match(await page().evaluate('document.body.innerText'), /© 2026 Dan Palmer/);
  await play();
  assert.doesNotMatch(await page().evaluate('document.body.innerText'), /©/);
});

test('swiping up throws the ball and scores it', async () => {
  await play();
  await page().swipe([[195, 640], [196, 600], [197, 520], [198, 430], [199, 340]], 120);
  await page().until("bowling.game.phase !== 'aim'");
  const { angle, speed } = await page().evaluate('bowling.game.launch');
  assert.ok(angle > 0 && angle < 0.01 && speed > 5);
  await page().evaluate('bowling.game.speedUp = 40');
  await settle();
  assert.equal(await rolls(), 1);
});

test('dragging sideways moves the ball without throwing it', async () => {
  await play();
  await page().swipe([[195, 640], [220, 641], [260, 640], [290, 640]], 120);
  assert.equal(await page().evaluate('bowling.game.phase'), 'aim');
  assert.ok(await page().evaluate('bowling.controls.values.position') > 0.4);
});

test('a mouse can throw too', async () => {
  await play();
  await page().drag([[195, 640], [195, 560], [195, 460], [195, 360]], 120);
  await page().until("bowling.game.phase !== 'aim'");
});

test('the keyboard sets position, direction, speed and spin in turn', async () => {
  await play();
  await page().key('ArrowRight');
  await page().until("!document.querySelector('#steps').hidden");
  for (const step of ['Position', 'Direction', 'Speed', 'Spin']) {
    await page().until(`document.querySelector('#step-name').textContent === '${step}'`);
    await page().key(' ', 'Space');
  }
  await page().until("bowling.game.phase === 'roll'");
});

test('trying to throw while paused does nothing, and play carries on afterwards', async () => {
  await play();
  await page().key('p', 'KeyP');
  await page().swipe([[195, 640], [195, 500], [195, 360]], 120);
  assert.equal(await page().evaluate('bowling.game.phase'), 'aim');
  await page().key('p', 'KeyP');
  await page().swipe([[195, 640], [195, 500], [195, 360]], 120);
  await page().until("bowling.game.phase !== 'aim'");
});

test('strike text keeps its style while it fades, and pops up again next time', async () => {
  await play();
  const banner = property => page().evaluate(`getComputedStyle(document.querySelector('#banner')).${property}`);
  await page().evaluate('bowling.game.speedUp = 40');
  for (let ball = 0; ball < 2; ball++) {
    await settle();
    await page().evaluate("bowling.game.throwBall({ position: 0, direction: 0, power: 1, spin: 0 }); bowling.game.sim.standing = () => 0");
    await page().until("document.querySelector('#banner').className === 'show big'");
    assert.equal(await banner('animationName'), 'pop');
    const size = await banner('fontSize');
    await page().until("!document.querySelector('#banner').classList.contains('show')");
    assert.deepEqual([await banner('fontSize'), await banner('backgroundColor'), await banner('animationName')], [size, 'rgba(0, 0, 0, 0)', 'none']);
  }
});

test('a whole game plays through to the end', async () => {
  await play();
  await page().evaluate('bowling.game.speedUp = 40');
  for (let ball = 0; ball < 21; ball++) {
    await settle();
    if (await page().evaluate("bowling.game.phase === 'over'")) break;
    await page().evaluate(`bowling.game.throwBall({ position: 0, direction: ${(ball % 5) / 10 - 0.2}, power: 0.6, spin: 0 })`);
  }
  await page().until("bowling.game.phase === 'over'");
  assert.ok(await page().evaluate('Number(document.querySelector("#frames li:last-child .total").textContent)') > 20);
});

test('the alley carries on below a page that is shorter than the screen, without moving the ball', async () => {
  await play();
  // Where the ball is drawn, in pixels from the top, and whether anything is drawn in the bottom row.
  const look = () => page().evaluate(`{
    const { renderer, director, game, controls } = bowling, { canvas, gl, camera } = renderer, { x, y, z } = game.sim.ball;
    director.draw(game, 10, controls);
    const row = new Uint8Array(canvas.width * 4);
    gl.readPixels(0, 0, canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    const at = r => camera[r] * x + camera[r + 4] * y + camera[r + 8] * z + camera[r + 12];
    ({ ball: (1 - at(1) / at(3)) / 2 * canvas.clientHeight, filled: row.every((v, i) => i % 4 || v + row[i + 1] + row[i + 2] > 60), below: canvas.getBoundingClientRect().bottom - innerHeight });
  }`);
  const before = await look();
  await page().evaluate("document.querySelector('#stage').style.height = 'calc(100% + 100px)'");
  const after = await look();
  assert.ok(Math.abs(after.ball - before.ball) < 1, `moved from ${before.ball} to ${after.ball}`);
  assert.equal(after.below, 100);
  assert.ok(after.filled);
});

test('the page goes back to the top when a phone closes its keyboard', async () => {
  await open();
  await page().evaluate("document.querySelector('#stage').style.height = 'calc(100% + 100px)'; document.body.style.height = document.documentElement.style.height = 'calc(100vh + 100px)'");
  await page().evaluate("document.querySelector('#players input').focus(); scrollTo(0, 80)");
  assert.equal(await page().evaluate('scrollY'), 80);
  await page().evaluate("document.querySelector('#players input').blur()");
  assert.equal(await page().evaluate('scrollY'), 0);
});

test('nothing covers the ball while aiming, upright or sideways', async () => {
  const covered = () => page().evaluate(`{
    const { camera } = bowling.renderer, { x, y, z } = bowling.game.sim.ball;
    const at = (r, dx, dy) => camera[r] * (x + dx) + camera[r + 4] * (y + dy) + camera[r + 8] * z + camera[r + 12];
    const spot = (dx, dy) => [(1 + at(0, dx, dy) / at(3, dx, dy)) / 2 * innerWidth, (1 - at(1, dx, dy) / at(3, dx, dy)) / 2 * innerHeight];
    const edges = [[0, -0.108], [0, 0.108], [-0.108, 0], [0.108, 0]].map(([dx, dy]) => spot(dx, dy));
    ['#hud header', '#hint', '#steps'].filter(selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return edges.some(([px, py]) => px > r.left && px < r.right && py > r.top && py < r.bottom);
    });
  }`);
  for (const [width, height] of [[390, 760], [402, 714], [667, 375], [568, 320]]) {
    await page().resize(width, height, 1, true);
    for (const buttons of [false, true]) {
      await play();
      if (buttons) await page().key('ArrowRight');
      for (const position of [-1, 1]) {
        await page().evaluate(`bowling.controls.values.position = ${position}`);
        // Two frames for the page to catch up, then the camera skips to where it is heading.
        await page().evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
        await page().evaluate('bowling.director.draw(bowling.game, 10, bowling.controls)');
        assert.deepEqual(await covered(), [], `${width}x${height}, buttons ${buttons}, position ${position}`);
      }
    }
  }
  await page().resize(390, 760, 1, true);
});
