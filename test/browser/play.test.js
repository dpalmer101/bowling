import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { launch } from '../../tools/chrome.js';
import { serve } from '../../tools/serve.js';

let server, page;
before(async () => {
  server = await serve();
  page = await launch({ touch: true });
});
after(async () => {
  await page?.close();
  server?.close();
});
afterEach(() => assert.deepEqual(page.errors, []));

const open = async () => {
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.until("document.documentElement.dataset.ready === 'true' && bowling.game.phase === 'aim'", 5000).catch(e => { throw new Error(`${e.message}\n${page.errors.join('\n')}`); });
};
const rolls = () => page.evaluate('bowling.game.match.players[0].frames.flat().length');
const settle = () => page.until("bowling.game.phase === 'aim' || bowling.game.phase === 'over'");

test('shows the copyright line', async () => {
  await open();
  assert.match(await page.evaluate('document.body.innerText'), /© 2026 Dan Palmer/);
});

test('swiping up throws the ball and scores it', async () => {
  await open();
  await page.swipe([[195, 640], [196, 600], [197, 520], [198, 430], [199, 340]], 120);
  await page.until("bowling.game.phase !== 'aim'");
  const { angle, speed } = await page.evaluate('bowling.launch');
  assert.ok(angle > 0 && angle < 0.01 && speed > 5);
  await settle();
  assert.equal(await rolls(), 1);
});

test('dragging sideways moves the ball without throwing it', async () => {
  await open();
  await page.swipe([[195, 640], [220, 641], [260, 640], [290, 640]], 120);
  assert.equal(await page.evaluate('bowling.game.phase'), 'aim');
  assert.ok(await page.evaluate('bowling.controls.values.position') > 0.4);
});

test('a mouse can throw too', async () => {
  await open();
  await page.drag([[195, 640], [195, 560], [195, 460], [195, 360]], 120);
  await page.until("bowling.game.phase !== 'aim'");
});

test('the keyboard sets position, direction, speed and spin in turn', async () => {
  await open();
  await page.key('ArrowRight');
  await page.until("!document.querySelector('#steps').hidden");
  for (const step of ['Position', 'Direction', 'Speed', 'Spin']) {
    await page.until(`document.querySelector('#step-name').textContent === '${step}'`);
    await page.key(' ', 'Space');
  }
  await page.until("bowling.game.phase === 'roll'");
});

test('trying to throw while paused does nothing, and play carries on afterwards', async () => {
  await open();
  await page.key('p', 'KeyP');
  await page.swipe([[195, 640], [195, 500], [195, 360]], 120);
  assert.equal(await page.evaluate('bowling.game.phase'), 'aim');
  await page.key('p', 'KeyP');
  await page.swipe([[195, 640], [195, 500], [195, 360]], 120);
  await page.until("bowling.game.phase !== 'aim'");
});

test('a whole game plays through to the end', async () => {
  await open();
  await page.evaluate('bowling.game.speedUp = 40');
  for (let ball = 0; ball < 21; ball++) {
    await settle();
    if (await page.evaluate("bowling.game.phase === 'over'")) break;
    await page.evaluate(`bowling.game.throwBall({ position: 0, direction: ${(ball % 5) / 10 - 0.2}, power: 0.6, spin: 0 })`);
  }
  await page.until("bowling.game.phase === 'over'");
  assert.ok(await page.evaluate('Number(document.querySelector("#frames li:last-child .total").textContent)') > 20);
});
