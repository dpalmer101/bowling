import brand from './brand.js';
import { Game } from './core/game.js';
import { FULL, currentScore, isSplit } from './core/rules/frames.js';
import { createMatch, ranking, turn, validMatch } from './core/rules/match.js';
import { gameRecord } from './core/rules/stats.js';
import { cleanSettings } from './core/settings.js';
import { Controls } from './input/controls.js';
import { library } from './library.js';
import { Director } from './render/director.js';
import { Renderer } from './render/renderer.js';
import { Sound } from './sound.js';
import { THEMES, themeById } from './themes/index.js';
import { ask, closeDialogs, dialogOpen, wireDialogs } from './ui/dialogs.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { fillResults } from './ui/results.js';
import { addScrollbar } from './ui/scrollbar.js';
import { SettingsDialog } from './ui/settings.js';
import { StatsDialog } from './ui/stats.js';
import { $, setVars } from './util/dom.js';
import { load, remove, save } from './util/store.js';

const MATCH = 'bowling.match';
const SETTINGS = 'bowling.settings';
function start() {
  const themeIds = THEMES.map(t => t.id);
  const settings = cleanSettings(load(SETTINGS), themeIds);
  const deviceCalm = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => settings.calm ?? deviceCalm.matches;
  const sound = new Sound();
  const canvas = $('#stage');
  const renderer = new Renderer(canvas);
  const director = new Director(renderer);
  let theme;

  const game = new Game({
    turn(now) {
      controls.enable();
      hud.scores(game.match, now);
      hud.rack(now.rack);
      hud.readout(null);
      if (now.frame) hud.clearHint();
      else hud.showHint();
      if (game.match.players.length > 1 && !now.ball) hud.announce(`${game.match.players[now.player].name}'s turn`);
    },
    thrown(launch) {
      controls.disable();
      sound.roll(launch.speed);
      hud.readout(launch);
      hud.clearHint();
    },
    impact: event => sound.impact(event),
    result(result) {
      sound.stopRoll();
      sound.tune(result.kind);
      hud.scores(game.match, result);
      hud.rack(result.standing);
      const words = theme.words[result.kind];
      if (words) hud.announce(words, result.kind !== 'gutter');
      else hud.announce(result.fresh && isSplit(result.standing) ? `${result.down}, split!` : String(result.down));
      if (turn(game.match)) save(MATCH, game.match);
      else finish();
    },
    reset: () => sound.pinsetter(),
    over: () => $('#over').showModal(),
  });

  // Saves as soon as the last ball is scored, so closing the page during the celebration loses nothing.
  function finish() {
    remove(MATCH);
    const places = ranking(game.match);
    const record = gameRecord(game.match);
    let note = '';
    if (record) {
      const { score } = places[0];
      const best = library.games.filter(g => g.bumpers === record.bumpers).reduce((top, g) => Math.max(top, currentScore(g.frames)), -1);
      if (!library.add([record])) note = 'This browser could not save the game to your stats.';
      else if (best >= 0 && score > best) note = `A new best! The old one was ${best}.`;
    }
    fillResults(places, note);
  }

  const controls = new Controls(canvas, {
    onThrow: t => game.throwBall(t),
    onSkip: () => game.skip(),
    onPause: pause,
    blocked: () => !game.match || dialogOpen(),
  });
  const hud = new Hud(controls);
  const menu = new Menu({ themes: THEMES, settings, onChange: apply, onPlay: startNew });
  const settingsDialog = new SettingsDialog({ themes: THEMES, settings, onChange: () => { apply(); menu.refresh(); } });
  const statsDialog = new StatsDialog({ library, themeName: id => themeById(id)?.name ?? id, fileName: `${brand.name.toLowerCase()}-stats.json` });

  function apply() {
    save(SETTINGS, settings);
    if (theme?.id !== settings.theme) {
      theme = themeById(settings.theme);
      renderer.setTheme(theme);
      sound.setTheme(theme);
      const { font, radius = '10px', ...colours } = theme.ui;
      setVars(document.documentElement, { ...colours, font, radius, edge: theme.sky.top });
      document.documentElement.dataset.theme = theme.id;
    }
    if (game.match) {
      game.match.theme = theme.id;
      if (turn(game.match)) save(MATCH, game.match);
    }
    game.calm = calm();
    document.documentElement.toggleAttribute('data-calm', game.calm);
    controls.setButtons(settings.buttons);
    controls.steps.timed = settings.timed;
    sound.setOn(settings.sound);
    $('#mute').setAttribute('aria-pressed', String(!settings.sound));
  }

  const newMatch = () => createMatch({ theme: theme.id, players: settings.players });

  async function startNew() {
    if (!savedMatch() || await ask('Start a new game? Your unfinished game will be lost.', 'New game')) play(newMatch());
  }

  function savedMatch() {
    const match = load(MATCH);
    return validMatch(match, themeIds) && turn(match) ? match : null;
  }

  function play(match) {
    closeDialogs();
    $('#menu').hidden = true;
    $('#hud').hidden = false;
    settings.theme = match.theme;
    game.play(match);
    apply();
  }

  function toMenu() {
    closeDialogs();
    game.leave();
    controls.disable();
    sound.stopRoll();
    hud.rack(FULL);
    $('#hud').hidden = true;
    $('#menu').hidden = false;
    $('#continue').hidden = !savedMatch();
    menu.refresh();
  }

  function pause() {
    if (!game.match || !turn(game.match) || dialogOpen()) return;
    game.paused = true;
    sound.setPaused(true);
    $('#paused').showModal();
  }

  wireDialogs({ settings: () => settingsDialog.refresh({ ...settings, calm: calm() }), stats: () => statsDialog.refresh() });
  $('#paused').addEventListener('close', () => {
    game.paused = false;
    sound.setPaused(false);
  });
  $('#paused').addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'p' || e.repeat) return;
    e.stopPropagation();
    $('#paused').close();
  });
  $('#over').addEventListener('cancel', e => { e.preventDefault(); toMenu(); });
  $('#pause').addEventListener('click', e => { e.currentTarget.blur(); pause(); });
  document.querySelectorAll('.sheet').forEach(addScrollbar);
  $('#mute').addEventListener('click', e => {
    e.currentTarget.blur(); // or Space would press it again instead of throwing
    settings.sound = !settings.sound;
    apply();
    sound.unlock();
  });
  $('#quit').addEventListener('click', toMenu);
  $('#to-menu').addEventListener('click', toMenu);
  $('#again').addEventListener('click', () => play(newMatch()));
  $('#continue').addEventListener('click', () => play(savedMatch() ?? newMatch()));
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  for (const type of ['pointerup', 'keydown']) window.addEventListener(type, () => sound.unlock());
  $('#title').textContent = brand.name;

  const app = globalThis.bowling = { game, controls, director, renderer, library, sound };
  apply();
  toMenu();

  app.advance = dt => {
    if (!game.paused) controls.tick(dt);
    game.aimFrom(controls.values);
    game.tick(dt);
    hud.tick();
    director.draw(game, dt, controls);
  };
  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    // A hidden tab stops the loop, so cap the gap instead of fast-forwarding when it returns.
    const gap = (now - last) / 1000;
    const dt = Math.min(0.05, gap);
    last = now;
    if (gap < 1) renderer.quality.measure(gap);
    if (!app.stepped) app.advance(dt); // the gallery tool steps through frames itself
    requestAnimationFrame(loop);
  });
}

try {
  start();
  // iPhones scroll the page to make room for the keyboard, and leave it there.
  addEventListener('focusout', () => scrollTo(0, 0));
  document.documentElement.dataset.ready = 'true';
  // Only on the published site, so changes show at once when developing.
  if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js');
} catch (error) {
  const problem = $('#problem');
  problem.hidden = false;
  problem.textContent = 'Sorry, this game needs a browser with WebGL 2. Try updating your browser or turning on hardware acceleration.';
  console.error(error);
}
