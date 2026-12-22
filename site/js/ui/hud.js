import { STEPS } from '../core/throws.js';
import { count, currentScore, scoreFrames } from '../core/rules/frames.js';
import { $, el } from '../util/dom.js';
import { mph } from '../util/units.js';

const STEP_NAMES = { position: 'Position', direction: 'Direction', power: 'Speed', spin: 'Spin' };
const PIN_ROWS = [[7, 8, 9, 10], [4, 5, 6], [2, 3], [1]];
const HINTS = {
  touch: 'Drag to move, then swipe up to throw. Curve the swipe to spin.',
  mouse: 'Drag to move and swipe up to throw, or use the arrow keys and Space.',
};

function frameCells(frames, active) {
  return scoreFrames(frames).map((f, i) => {
    const slots = i === 9 ? 3 : 2;
    const { marks } = f;
    // A strike goes in the right-hand box, as on a paper score sheet.
    const lead = i < 9 && marks[0]?.text === 'X' ? [null] : [];
    const boxes = Array.from({ length: slots }, (_, k) => [...lead, ...marks][k] ?? null);
    return el('li', { class: i === active ? 'frame active' : 'frame', 'aria-current': i === active ? 'true' : null },
      el('span', { class: 'number' }, String(i + 1)),
      el('span', { class: 'marks' }, boxes.map(m => el('b', { class: m?.split ? 'split' : '' }, m?.text ?? ''))),
      el('span', { class: 'total' }, f.total === null ? '' : String(f.total)));
  });
}

export class Hud {
  constructor(controls) {
    this.controls = controls;
    this.root = $('#hud');
    this.shownStep = null;
    this.timer = 0;
    this.meter = $('#meter-value');
    $('#pins').append(...PIN_ROWS.map(row => el('div', {}, row.map(n => el('i', { 'data-pin': String(n) })))));
    this.pins = Array.from({ length: 10 }, (_, i) => $(`[data-pin="${i + 1}"]`));
    this.steps = $('#steps');
    for (const [id, key] of [['#step-left', 'ArrowLeft'], ['#step-right', 'ArrowRight']]) {
      const button = $(id);
      const release = () => controls.held.delete(key);
      button.addEventListener('pointerdown', () => controls.hold(key));
      for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, release);
      // Lets the buttons work from a keyboard or a screen reader, which send clicks without pointer events.
      button.addEventListener('click', e => { if (!e.detail) { controls.hold(key); setTimeout(release, 120); } });
    }
    $('#step-ok').addEventListener('click', () => controls.press('confirm'));
    $('#step-back').addEventListener('click', () => controls.press('back'));
  }

  scores(match, now) {
    const { player, frame } = now;
    const current = match.players[player];
    $('#player').textContent = current.name;
    $('#frames').replaceChildren(...frameCells(current.frames, frame));
    $('#others').replaceChildren(...(match.players.length < 2 ? [] : match.players.map((p, i) =>
      el('li', { class: i === player ? 'me' : '' }, el('span', {}, p.name), el('b', {}, String(currentScore(p.frames)))))));
  }

  rack(mask) {
    this.pins.forEach((pin, i) => pin.classList.toggle('down', !(mask & (1 << i))));
    $('#pins').setAttribute('aria-label', `${count(mask)} pins standing`);
  }

  announce(text, big = false, ms = 1700) {
    const banner = $('#banner');
    banner.textContent = text;
    banner.className = big ? 'show big' : 'show';
    clearTimeout(this.timer);
    // Only `show` goes, so big text stays big while it fades out.
    this.timer = setTimeout(() => banner.classList.remove('show'), ms);
  }

  readout(launch) {
    const { speed, spin } = launch ?? {};
    const turn = Math.round(Math.abs(spin) * 100);
    $('#readout').textContent = launch ? `${mph(speed)} mph, ${turn ? `${turn}% spin ${spin < 0 ? 'left' : 'right'}` : 'no spin'}` : '';
  }

  clearHint() { $('#hint').textContent = ''; }

  showHint() { $('#hint').textContent = HINTS[matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse']; }

  // Called every frame, so it only touches the page when something has changed.
  tick() {
    const { enabled, mode, steps } = this.controls;
    const step = enabled && mode === 'steps' ? steps.step : null;
    const shown = `${step} ${steps.moving}`;
    if (shown !== this.shownStep) {
      this.shownStep = shown;
      this.steps.hidden = !step;
      this.root.classList.toggle('stepping', Boolean(step));
      if (step) {
        $('#step-name').textContent = STEP_NAMES[step];
        $('#step-back').disabled = step === STEPS[0];
        $('#meter').dataset.step = step;
        for (const id of ['#step-left', '#step-right']) $(id).disabled = steps.moving;
        $('#step-ok').textContent = step === STEPS.at(-1) ? 'Throw' : steps.moving ? 'Stop' : 'Next';
      }
    }
    if (step) {
      const v = steps.values[step];
      const at = step === 'power' ? v : (v + 1) / 2;
      this.meter.style.transform = `translateX(${(at * 100).toFixed(2)}%)`;
    }
  }
}
