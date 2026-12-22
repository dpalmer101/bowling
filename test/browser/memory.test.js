import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.js';

const { page, open } = browser();

const heap = async () => {
  await page().send('HeapProfiler.collectGarbage');
  return (await page().send('Runtime.getHeapUsage')).usedSize;
};

test('memory does not grow over 20 games in changing themes', async () => {
  await open();
  await page().evaluate(`globalThis.playGames = count => {
    const { game } = bowling;
    const themes = [...document.getElementsByName('themes')];
    for (let i = 0; i < count; i++) {
      themes[i % themes.length].click();
      document.querySelector('#play').click();
      for (let k = 0; game.phase !== 'over'; k++) {
        if (game.phase === 'aim') game.throwBall({ position: 0, direction: (k % 7) / 10 - 0.3, power: 1, spin: 0 });
        game.tick(0.05);
      }
      document.querySelector('#to-menu').click();
    }
  }`);
  // Themes, compiled code and caches fill up during the first few games.
  await page().evaluate('playGames(4)');
  const before = await heap();
  for (let i = 0; i < 4; i++) await page().evaluate('playGames(5)');
  const grown = await heap() - before;
  assert.ok(grown < 1_000_000, `grew by ${grown} bytes`);
  assert.equal(await page().evaluate('bowling.renderer.gl.getError()'), 0);
});
