// Retakes every picture in docs/gallery by playing the real game in Chrome.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMatch, recordBall, turn } from '../site/js/core/rules/match.js';
import { gameRecord } from '../site/js/core/rules/stats.js';
import { THEMES } from '../site/js/themes/index.js';
import { animate } from './webp.js';
import { launch } from './chrome.js';
import { serve } from './serve.js';

const OUT = fileURLToPath(new URL('../docs/gallery/', import.meta.url));
const PHONE = { width: 390, height: 760, scale: 1, touch: true };
const FPS = 15;
const STILL = { format: 'webp', quality: 85 };
const STRIKE = { position: -1, direction: 0.5, power: 0.55, spin: 0 };
const HOOK = { position: 0.5, direction: 0.8, power: 0.55, spin: -0.6 };
const GUTTER = { position: 0.4, direction: 1, power: 0.5, spin: 0 };

const server = await serve();
await mkdir(OUT, { recursive: true });

async function withPage(size, theme, work) {
  const page = await launch({ ...PHONE, ...size });
  const click = selector => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.until("document.documentElement.dataset.ready === 'true'");
    await click(`[value=${theme}]`);
    await work({ page, click });
    if (page.errors.length) throw new Error(page.errors.join('\n'));
  } finally {
    await page.close();
  }
}

const still = (name, theme, steps = async () => {}, size) => withPage(size, theme, async tools => {
  await steps(tools);
  await tools.page.wait(900);
  await tools.page.screenshot(`${OUT}${name}.webp`, STILL);
});

const throwing = (name, theme, launchWith, { from = 0, seconds }) => withPage({ width: 300, height: 585 }, theme, async ({ page, click }) => {
  await click('#play');
  await page.wait(900);
  await page.evaluate(`bowling.stepped = true; bowling.game.throwBall(${JSON.stringify(launchWith)})`);
  const frames = [];
  for (let i = 0; i < seconds * FPS; i++) {
    await page.evaluate(`bowling.advance(1 / ${FPS * 2}); bowling.advance(1 / ${FPS * 2})`);
    if (i >= from * FPS) frames.push(await page.screenshot(null, { format: 'webp', quality: 60 }));
  }
  await writeFile(`${OUT}${name}.webp`, animate(frames, { width: 300, height: 585, ms: 1000 / FPS, lastMs: 1500 }));
});

const addPlayers = names => `${JSON.stringify(names)}.forEach((name, i) => {
  if (i) document.querySelector('#add-player').click();
  const input = document.querySelector('#players li:last-child input');
  input.value = name;
  input.dispatchEvent(new Event('input'));
})`;

// Plays believable balls, from a fixed starting number so the pictures stay the same.
let seed = 7;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
function play(match, balls = Infinity) {
  for (let now, i = 0; i < balls && (now = turn(match)); i++) {
    const skill = random() < 0.35 ? 1 : 0.8;
    let standing = now.rack;
    for (let bit = 1; bit <= 512; bit *= 2) if (standing & bit && random() < skill) standing &= ~bit;
    recordBall(match, { standing, gutter: standing === now.rack, launch: { speed: 7 + random() * 3, spin: random() * 1.2 - 0.8 } });
  }
  return match;
}

const themeIds = THEMES.map(t => t.id);
const sampleGames = Array.from({ length: 48 }, (_, i) => gameRecord(play(createMatch({ id: 1.7e12 + i, theme: themeIds[i % themeIds.length], players: [{}] }))));
const threePlayers = theme => createMatch({ theme, players: [{ name: 'Ann' }, { name: 'Bo' }, { name: 'Cy' }] });

const continueWith = async ({ page, click }, match) => {
  await page.evaluate(`localStorage.setItem('bowling.match', ${JSON.stringify(JSON.stringify(match))})`);
  await click('#continue');
};
const openStats = async ({ page, click }) => {
  await page.evaluate(`bowling.library.add(${JSON.stringify(sampleGames)})`);
  await click('#menu [data-open=stats]');
};
const finishGame = async tools => {
  const match = play(threePlayers('frozen'));
  match.players[2].frames[9].pop();
  await continueWith(tools, match);
  await tools.page.evaluate(`bowling.game.speedUp = 20; bowling.game.throwBall(${JSON.stringify(STRIKE)})`);
  await tools.page.until("document.querySelector('#over').open");
};

const jobs = [
  () => still('menu', 'classic'),
  () => still('menu-players', 'arcade', ({ page }) => page.evaluate(addPlayers(['Ann', 'Bo', 'Cy']))),
  () => still('scores', 'jungle', tools => continueWith(tools, play(threePlayers('jungle'), 31))),
  () => still('steps', 'classic', async ({ page, click }) => { await click('#play'); await page.key('ArrowRight'); await page.key(' ', 'Space'); await page.key(' ', 'Space'); }),
  () => still('pause', 'jungle', async ({ click }) => { await click('#play'); await click('#pause'); }),
  () => still('ask', 'arcade', async ({ page, click }) => { await page.evaluate(`localStorage.setItem('bowling.match', ${JSON.stringify(JSON.stringify(play(threePlayers('arcade'), 9)))})`); await click('#play'); }),
  () => still('settings', 'frozen', ({ click }) => click('#menu [data-open=settings]')),
  () => still('help', 'classic', ({ click }) => click('#menu [data-open=help]')),
  () => still('results', 'frozen', finishGame),
  () => still('stats', 'arcade', openStats),
  () => still('stats-more', 'classic', async tools => { await openStats(tools); await tools.page.evaluate("document.querySelector('#stats').scrollTop = 1080"); }),
  () => still('sideways', 'jungle', async ({ page, click }) => { await click('#play'); await page.key('ArrowRight'); }, { width: 780, height: 390 }),
  ...THEMES.map(({ id }) => () => still(`aim-${id}`, id, ({ click }) => click('#play'))),
  ...THEMES.map(({ id }) => () => throwing(`strike-${id}`, id, STRIKE, { from: 1, seconds: 5 })),
  () => throwing('hook', 'classic', HOOK, { seconds: 4 }),
  () => throwing('gutter', 'frozen', GUTTER, { seconds: 4 }),
  () => throwing('pinsetter', 'jungle', { ...STRIKE, direction: 0 }, { from: 5, seconds: 9 }),
];

const worker = async () => { for (let job; (job = jobs.shift());) await job(); };
await Promise.all([worker(), worker(), worker(), worker()]);
server.close();
