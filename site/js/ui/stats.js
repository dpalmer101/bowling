import { makeBackup, readBackup } from '../core/backup.js';
import { computeStats } from '../core/rules/stats.js';
import { $, el } from '../util/dom.js';
import { mph } from '../util/units.js';
import { ask } from './dialogs.js';

const number = (value, digits = 0) => (value === null ? '–' : value.toFixed(digits));
const percent = value => (value === null ? '–' : `${Math.round(value * 100)}%`);
const signed = value => (value === null ? '–' : `${value > 0 ? '+' : ''}${value.toFixed(1)}`);

const tiles = entries => el('dl', { class: 'tiles' }, entries.map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, String(value)))));

const table = (caption, head, rows) => el('table', {}, el('caption', {}, caption),
  el('thead', {}, el('tr', {}, head.map(h => el('th', { scope: 'col' }, h)))),
  el('tbody', {}, rows.map(([first, ...rest]) => el('tr', {}, el('th', { scope: 'row' }, first), rest.map(cell => el('td', {}, String(cell)))))));

// Columns with their values above them, unless `quiet`. `note` adds detail on hover.
function columns(caption, entries) {
  const most = Math.max(1, ...entries.map(e => e.value));
  return el('figure', {}, el('figcaption', {}, caption),
    el('ul', { class: 'columns' }, entries.map(({ label, value, note, quiet }) => el('li', { title: note },
      el('span', { class: 'value' }, value && !quiet ? String(value) : ''),
      el('span', { class: 'column', vars: { size: value / most } }),
      el('span', { class: 'label' }, label)))));
}

function statsPage(s, themeName) {
  if (!s.games) return [el('p', {}, 'Finish a one-player game to see your stats here.')];
  const { strikes, spares, splits, throws } = s;
  const first = s.firstBall.reduce((a, b) => a + b, 0);
  const recent = s.scores.slice(-20);
  return [
    tiles([['Best', s.best], ['Average', number(s.average, 1)], ['Median', number(s.median, 1)], ['Worst', s.worst], ['Games', s.games], ['Last 10 average', number(s.recentAverage, 1)]]),
    columns(recent.length < s.games ? `Scores in your last ${recent.length} games` : 'Your scores', recent.map((value, i) => {
      const game = s.games - recent.length + i + 1;
      return { label: recent.length < 11 || game % 5 === 0 ? String(game) : '', value, note: `Game ${game}: ${value}`, quiet: recent.length > 10 && value !== Math.max(...recent) };
    })),
    columns('Pins knocked down by the first ball', s.firstBall.map((value, pins) => ({ label: pins === 10 ? 'X' : String(pins), value, note: `${pins} pins: ${value} times, ${percent(value / first)}` }))),
    tiles([['Strikes', strikes.made], ['Strike rate', percent(s.strikeRate)], ['Longest run', strikes.longest], ['Doubles', strikes.doubles], ['Turkeys', strikes.turkeys], ['Four or more', strikes.longer]]),
    tiles([['Spares', spares.made], ['Spare rate', percent(s.spareRate)], ['Splits left', splits.left], ['Splits made', splits.made], ['Split rate', percent(s.splitRate)], ['Open frames', s.openFrames]]),
    tiles([['Gutter balls', s.gutters], ['Clean games', s.cleanGames], ['Perfect games', s.perfectGames], ['First ball average', number(s.firstBallAverage, 1)], ['10th frame average', number(s.tenthAverage, 1)],
      ['Trend', signed(s.trend)], ['Spread', number(s.spread, 1)], ['Pins', s.pins], ['Balls', s.balls]]),
    throws && tiles([['Average mph', mph(throws.speed)], ['Fastest mph', mph(throws.fastest)], ['Slowest mph', mph(throws.slowest)],
      ['Average spin', percent(throws.spin)], ['Balls spun left', percent(throws.left)], ['Balls spun right', percent(throws.right)]]),
    columns('Pins most often left by the first ball', s.leaves.map((value, i) => ({ label: String(i + 1), value, note: `Pin ${i + 1} left ${value} times` }))),
    table('Spares by pins left', ['Pins left', 'Tries', 'Made', 'Rate'], spares.byPins.map(({ made, tries }, i) => [String(i + 1), tries, made, percent(tries ? made / tries : null)])),
    splits.types.length > 0 && table('Most common splits', ['Split', 'Left', 'Made'], splits.types.slice(0, 8).map(t => [t.name, t.left, t.made])),
    table('By theme', ['Theme', 'Games', 'Average', 'Best'], Object.entries(s.themes).map(([id, t]) => [themeName(id), t.games, number(t.average, 1), t.best])),
  ].filter(Boolean);
}

export class StatsDialog {
  constructor({ library, themeName, fileName }) {
    this.library = library;
    this.themeName = themeName;
    for (const radio of document.getElementsByName('kind')) radio.addEventListener('change', () => this.refresh());
    $('#backup').addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([makeBackup(library.games)], { type: 'application/json' }));
      el('a', { href: url, download: fileName }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    const file = $('#restore-file');
    $('#restore').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const games = readBackup(await file.files[0].text());
      file.value = '';
      this.refresh(games ? this.restore(games) : 'That file is not a bowling backup.');
    });
    $('#clear').addEventListener('click', async () => {
      if (!await ask('Delete every saved game? This cannot be undone.', 'Delete')) return;
      this.refresh(library.clear() ? 'All stats deleted.' : 'The stats could not be deleted.');
    });
  }

  restore(games) {
    const before = this.library.games.length;
    if (!this.library.add(games)) return 'There was no room to save those games.';
    return `Games added: ${this.library.games.length - before}. Any others were already here.`;
  }

  refresh(note = '') {
    const bumpers = document.querySelector('[name=kind]:checked').value === 'bumpers';
    $('#stats-page').replaceChildren(...statsPage(computeStats(this.library.games.filter(g => g.bumpers === bumpers)), this.themeName));
    $('#stats-note').textContent = note;
  }
}
