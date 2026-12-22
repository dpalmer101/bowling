import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.js';

const { page, open, stopServer } = browser();

test('Chrome accepts the app for the Home Screen', async () => {
  await open();
  const { errors } = await page().send('Page.getAppManifest');
  assert.deepEqual(errors, []);
  const { installabilityErrors } = await page().send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
});

test('the game loads and plays without a connection', async () => {
  await open();
  await page().evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => true)");
  await page().until('navigator.serviceWorker.controller !== null');
  await stopServer();
  await open({ keep: true });
  await page().evaluate("document.querySelector('#play').click()");
  await page().evaluate('bowling.game.speedUp = 40; bowling.game.throwBall({ position: 0, direction: 0, power: 1, spin: 0 })');
  await page().until('bowling.game.match.players[0].frames[0].length > 0');
  assert.deepEqual(page().errors, []);
  assert.equal(await page().evaluate("fetch('missing.js').then(() => 'online', () => 'offline')"), 'offline');
  page().errors.length = 0; // the failed request above is expected
});
