import { Game } from './core/game.js';
import { isSplit } from './core/rules/frames.js';
import { createMatch } from './core/rules/match.js';
import { Controls } from './input/controls.js';
import { Director } from './render/director.js';
import { Renderer } from './render/renderer.js';
import theme from './themes/classic.js';
import { Hud } from './ui/hud.js';
import { $ } from './util/dom.js';

const HINT = matchMedia('(pointer: coarse)').matches
  ? 'Drag to move, then swipe up to throw. Curve the swipe to spin.'
  : 'Drag to move and swipe up to throw, or use the arrow keys and Space.';

function start() {
  const canvas = $('#stage');
  const renderer = new Renderer(canvas);
  renderer.setTheme(theme);
  const director = new Director(renderer);
  const app = globalThis.bowling = { renderer };

  const game = app.game = new Game({
    turn(now) {
      controls.enable();
      hud.scores(game.match, now);
      hud.rack(now.rack);
      hud.readout(null);
      hud.hint(now.frame ? '' : HINT);
      if (game.match.players.length > 1 && !now.ball) hud.announce(`${game.match.players[now.player].name}'s turn`);
    },
    thrown(launch) {
      controls.disable();
      app.launch = launch;
      hud.readout(launch);
      hud.hint('');
    },
    result(result) {
      hud.scores(game.match, result);
      hud.rack(result.standing);
      const words = theme.words[result.kind];
      if (words) hud.announce(words, result.kind !== 'gutter');
      else hud.announce(result.fresh && isSplit(result.standing) ? `${result.down}, split!` : String(result.down));
    },
    over() {
      hud.announce('Game over', true);
      setTimeout(play, 3000);
    },
  });
  const controls = app.controls = new Controls(canvas, {
    onThrow: t => game.throwBall(t),
    onSkip: () => game.skip(),
    onPause: () => { game.paused = !game.paused; },
  });
  const hud = new Hud(controls);
  const play = () => game.play(createMatch({ theme: theme.id, players: [{ name: 'Player 1' }] }));
  $('#pause').addEventListener('click', e => { e.currentTarget.blur(); controls.onPause(); });
  play();

  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    // A hidden tab stops the loop, so cap the gap instead of fast-forwarding when it returns.
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!game.paused) controls.tick(dt);
    game.aimFrom(controls.values);
    game.tick(dt);
    hud.tick();
    director.draw(game, dt, controls);
    requestAnimationFrame(loop);
  });
}

try {
  start();
  document.documentElement.dataset.ready = 'true';
} catch (error) {
  const problem = $('#problem');
  problem.hidden = false;
  problem.textContent = 'Sorry, this game needs a browser with WebGL 2. Try updating your browser or turning on hardware acceleration.';
  console.error(error);
}
