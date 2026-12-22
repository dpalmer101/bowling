import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.js';

const { page, open } = browser();
const click = selector => page().evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const text = selector => page().evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
const shown = selector => page().evaluate(`document.querySelector(${JSON.stringify(selector)}).checkVisibility()`);
const type = (selector, value) => page().evaluate(`{ const input = document.querySelector(${JSON.stringify(selector)}); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input')); }`);
const throwBall = async () => {
  await page().until("bowling.game.phase === 'aim'");
  await page().evaluate('bowling.game.speedUp = 40; bowling.game.throwBall({ position: 0, direction: 0.1, power: 0.6, spin: 0 })');
  await page().until("bowling.game.phase === 'aim' || bowling.game.phase === 'over'");
};
const playOut = async () => {
  while (await page().evaluate("bowling.game.phase !== 'over'")) await throwBall();
};

test('a finished solo game is added to the stats once', async () => {
  await open();
  await click('#play');
  await playOut();
  const score = await text('#over-title');
  assert.match(score, /^You scored \d+$/);
  await click('#over [data-open=stats]');
  assert.match(await text('#stats-page'), new RegExp(`Best${score.match(/\d+/)[0]}`));
  assert.match(await text('#stats-page'), /Average mph19\.2.*Average spin0%/);
  await open({ keep: true });
  assert.equal(await page().evaluate('bowling.library.games.length'), 1);
  assert.equal(await shown('#continue'), false);
});

test('names, bumpers and turns work for two players, and their game is not in the stats', async () => {
  await open();
  await click('#add-player');
  await type('#players li:nth-child(1) input', 'Ann');
  await type('#players li:nth-child(2) input', '<b>Bo</b>');
  await click('#players li:nth-child(2) [type=checkbox]');
  await click('#play');
  assert.equal(await text('#player'), 'Ann');
  assert.deepEqual(await page().evaluate('bowling.game.match.players.map(p => p.bumpers)'), [false, true]);
  await playOut();
  assert.match(await text('#ranking'), /<b>Bo<\/b>/);
  assert.equal(await page().evaluate('bowling.library.games.length'), 0);
});

test('a game carries on after the page is reloaded', async () => {
  await open();
  await click('[value=jungle]');
  await click('#play');
  await throwBall();
  const rolls = 'JSON.stringify(bowling.game.match.players)';
  const before = await page().evaluate(rolls);
  await open({ keep: true });
  await click('#continue');
  assert.equal(await page().evaluate(rolls), before);
  assert.equal(await page().evaluate('document.documentElement.dataset.theme'), 'jungle');
});

test('pausing stops the ball, and leaving returns to the menu', async () => {
  await open();
  await click('#play');
  await page().evaluate('bowling.game.throwBall({ position: 0, direction: 0, power: 0, spin: 0 })');
  await page().wait(200);
  await page().key('Escape');
  assert.ok(await shown('#paused'));
  const z = await page().evaluate('bowling.game.sim.ball.z');
  await page().wait(150);
  assert.equal(await page().evaluate('bowling.game.sim.ball.z'), z);
  await page().key('Escape');
  await page().until(`bowling.game.sim.ball.z > ${z}`);
  await click('#pause');
  await click('#quit');
  assert.ok(await shown('#menu') && await shown('#continue'));
});

test('damaged saved data is ignored', async () => {
  await open();
  await page().evaluate(`for (const key of ['games', 'match', 'settings']) localStorage.setItem('bowling.' + key, '{"players":[null],"theme":7}')`);
  await open({ keep: true });
  await click('#play');
  await page().until("bowling.game.phase === 'aim'");
});

test('settings and names are remembered', async () => {
  await open();
  await type('#players input', 'Ann');
  await click('[data-open=settings]');
  await click('[data-setting=sound]');
  await click('[data-setting=buttons]');
  await click('#settings [data-close]');
  await type('#players input', 'Ann');
  await open({ keep: true });
  assert.equal(await page().evaluate("document.querySelector('#players input').value"), 'Ann');
  await click('#play');
  await page().until("!document.querySelector('#steps').hidden");
  assert.equal(await page().evaluate('bowling.sound.on'), false);
});

test('every theme draws', async () => {
  await open();
  for (const theme of ['classic', 'frozen', 'jungle', 'arcade']) {
    await click(`[value=${theme}]`);
    await page().wait(100);
    assert.equal(await page().evaluate('bowling.renderer.gl.getError()'), 0, theme);
  }
});

test('six players with wide names fit on small screens, upright and sideways', async () => {
  await open();
  for (let i = 1; i < 6; i++) await click('#add-player');
  for (let i = 1; i <= 6; i++) await type(`#players li:nth-child(${i}) input`, 'WWWWWWWWWWWW');
  await click('[value=arcade]');
  await click('[data-open=settings]');
  await click('[data-setting=buttons]');
  await click('#settings [data-close]');
  const fits = selector => page().evaluate(`{ const e = document.querySelector('${selector}'), r = e.getBoundingClientRect(); [e.scrollWidth <= e.clientWidth, r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= innerHeight].every(Boolean); }`);
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page().resize(width, height, 1, true);
    assert.ok(await fits('#menu'), `menu at ${width}`);
    await click('#play');
    await page().until("!document.querySelector('#steps').hidden");
    assert.ok(await fits('#hud header') && await fits('#steps .buttons'), `game at ${width}`);
    assert.ok(await page().evaluate("{ const a = document.querySelector('#hud header').getBoundingClientRect(), b = document.querySelector('#steps').getBoundingClientRect(); a.bottom <= b.top || a.right <= b.left; }"), `score sheet and buttons overlap at ${width}`);
    await page().evaluate("bowling.game.match.players.forEach(p => { p.frames = [...Array(9).fill([0]), [0, 0, 0]]; }); bowling.game.nextTurn()");
    assert.ok(await fits('#over'), `results at ${width}`);
    await click('#to-menu');
    await page().evaluate("localStorage.removeItem('bowling.match')");
  }
  await page().resize(390, 760, 1, true);
});

test('touching Menu while the ball is rolling pauses the game', async () => {
  await open();
  await click('#play');
  await page().evaluate('bowling.game.throwBall({ position: 0, direction: 0, power: 0, spin: 0 })');
  const [x, y] = await page().evaluate("{ const r = document.querySelector('#pause').getBoundingClientRect(); [r.x + r.width / 2, r.y + r.height / 2]; }");
  await page().swipe([[x, y], [x, y]], 40);
  await page().until("document.querySelector('#paused').open && bowling.game.paused");
});

test('long pages have their own scroll bar, which can be dragged', async () => {
  await open();
  await page().evaluate(`globalThis.scrolling = () => {
    const box = document.querySelector('#help'), b = box.getBoundingClientRect(), t = box.querySelector('.thumb').getBoundingClientRect();
    return { x: t.x + t.width / 2, y: t.y + t.height / 2, above: t.top - b.top, below: b.bottom - t.bottom, left: box.scrollHeight - box.clientHeight - box.scrollTop };
  }`);
  // The bar is drawn a frame late, so wait until its size matches the contents.
  const drawn = selector => page().until(`{ const box = document.querySelector('${selector}'); Math.abs(box.querySelector('.thumb').offsetHeight - box.clientHeight ** 2 / box.scrollHeight) < 1; }`);
  await page().resize(390, 400, 1, true);
  await click('#menu [data-open=help]');
  await drawn('#help');
  const { x, y, above, left } = await page().evaluate('scrolling()');
  assert.ok(left > 50 && above >= 0 && above < 4);
  await page().drag([[x, y], [x, y + 100], [x, y + 400]], 100);
  await page().until('(({ left, below }) => left < 2 && below >= 0 && below < 4)(scrolling())');

  // Contents that shrink in one go until they fit leave no bar behind.
  await click('#help [data-close]');
  await page().resize(390, 730, 1, true);
  for (let i = 0; i < 5; i++) await click('#add-player');
  await drawn('#menu');
  await page().evaluate("for (let i = 0; i < 5; i++) document.querySelector('#players li:last-child button').click()");
  await page().until("document.querySelector('#menu .scrollbar').hidden");
  await page().resize(390, 760, 1, true);
});

test('the mute button turns the sound off and is remembered', async () => {
  await open();
  await click('#play');
  await page().click('#mute');
  assert.equal(await page().evaluate('bowling.sound.on'), false);
  assert.equal(await page().evaluate('bowling.game.paused'), false);
  await open({ keep: true });
  assert.equal(await page().evaluate('bowling.sound.on'), false);
  await click('#continue');
  await page().click('#mute');
  assert.equal(await page().evaluate('bowling.sound.on && bowling.sound.audio !== null'), true);
});

test('changing theme while paused is kept after leaving and continuing', async () => {
  await open();
  await click('#play');
  await click('#pause');
  await click('#settings-themes [value=arcade]');
  await click('#quit');
  await click('#continue');
  assert.equal(await page().evaluate('document.documentElement.dataset.theme'), 'arcade');
});

test('Enter in a name box closes the keyboard and keeps the saved game', async () => {
  await open();
  await click('#add-player');
  await click('#play');
  await click('#pause');
  await click('#quit');
  await page().evaluate("document.querySelector('#players input').focus()");
  await page().key('Enter', 'Enter');
  assert.equal(await page().evaluate('document.activeElement === document.body'), true);
  assert.ok(await shown('#menu') && await shown('#continue'));
});

test('replacing a saved game or deleting stats asks first', async () => {
  await open();
  await click('#play');
  await throwBall();
  await open({ keep: true });
  await click('#play');
  assert.match(await text('#ask-question'), /unfinished game will be lost/);
  await page().key('Escape');
  assert.equal(await shown('#menu'), true);
  await click('#play');
  await click('#ask-yes');
  await page().until("bowling.game.phase === 'aim'");
  assert.equal(await page().evaluate('bowling.game.match.players[0].frames.flat().length'), 0);

  await page().evaluate(`bowling.library.add([{ id: 5, theme: 'classic', bumpers: false, frames: [...Array(9).fill([0]), [0, 0, 0]] }])`);
  await open({ keep: true });
  await click('#menu [data-open=stats]');
  await click('#clear');
  await click('#ask [data-close]');
  assert.equal(await page().evaluate('bowling.library.games.length'), 1);
  await click('#clear');
  await click('#ask-yes');
  await page().until('bowling.library.games.length === 0');
});

test('bumper games have their own stats', async () => {
  await open();
  await click('#players [type=checkbox]');
  await click('#play');
  await playOut();
  await click('#over [data-open=stats]');
  assert.match(await text('#stats-page'), /^Finish a one-player game/);
  await click('[name=kind][value=bumpers]');
  assert.match(await text('#stats-page'), /Games1/);
});

test('a backup restores deleted stats', async () => {
  await open();
  await click('[data-open=stats]');
  await page().evaluate(`{
    const games = [{ id: 5, theme: 'classic', bumpers: false, frames: [...Array(9).fill([0]), [0, 0, 0]] }];
    const files = new DataTransfer();
    files.items.add(new File([JSON.stringify({ format: 'bowling-stats', version: 1, games })], 'backup.json'));
    const input = document.querySelector('#restore-file');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
  }`);
  await page().until("document.querySelector('#stats-note').textContent.startsWith('Games added: 1.')");
  assert.match(await text('#stats-page'), /Best300/);
});

test('sound starts with the first key press and plays without errors', async () => {
  await open();
  assert.equal(await page().evaluate('bowling.sound.audio'), null);
  await page().key('Tab');
  await page().until("bowling.sound.audio?.state === 'running'");
  await click('#play');
  await throwBall();
});
