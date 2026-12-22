import { MAX_NAME, MAX_PLAYERS } from '../core/rules/match.js';
import { $, el } from '../util/dom.js';

// The title screen: who is playing, and in which theme.
export class Menu {
  constructor({ themes, settings, onChange, onPlay }) {
    this.settings = settings;
    this.onChange = onChange;
    this.players = $('#players');
    $('#add-player').addEventListener('click', () => {
      settings.players.push({ name: '', bumpers: false });
      this.showPlayers();
      this.players.lastElementChild.querySelector('input').focus();
      onChange();
    });
    $('#themes').append(...themes.map(theme => el('label', { class: 'theme', vars: { a: theme.sky.middle, b: theme.ui.accent, c: theme.party[2] } },
      el('input', { type: 'radio', name: 'theme', value: theme.id, checked: theme.id === settings.theme, onchange: () => { settings.theme = theme.id; onChange(); } }),
      el('span', {}, theme.name))));
    $('#play').addEventListener('click', onPlay);
    this.showPlayers();
  }

  refresh() {
    for (const radio of document.getElementsByName('theme')) radio.checked = radio.value === this.settings.theme;
  }

  showPlayers() {
    const { players } = this.settings;
    const change = () => { this.showPlayers(); this.onChange(); };
    this.players.replaceChildren(...players.map((player, i) => el('li', {},
      el('input', {
        type: 'text', value: player.name, placeholder: `Player ${i + 1}`, maxlength: String(MAX_NAME), autocomplete: 'off', enterkeyhint: 'done',
        'aria-label': `Name of player ${i + 1}`, oninput: e => { player.name = e.target.value; this.onChange(); },
        onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }, // puts a phone's keyboard away
      }),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: player.bumpers, onchange: e => { player.bumpers = e.target.checked; this.onChange(); } }), 'Bumpers'),
      players.length > 1 && el('button', { type: 'button', 'aria-label': `Remove player ${i + 1}`, onclick: () => { players.splice(i, 1); change(); } }, '×'))));
    $('#add-player').hidden = players.length >= MAX_PLAYERS;
    $('#solo-note').textContent = players.length > 1 ? 'Stats are only kept for one-player games.' : '';
  }
}
