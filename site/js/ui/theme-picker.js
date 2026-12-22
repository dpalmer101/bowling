import { el } from '../util/dom.js';

// Fills `container` with one tile per theme. Returns a function that marks the chosen one.
export function themePicker(container, themes, onPick) {
  const radios = themes.map(theme => el('input', { type: 'radio', name: container.id, value: theme.id, onchange: () => onPick(theme.id) }));
  container.append(...themes.map((theme, i) => el('label', { class: 'theme', vars: { a: theme.sky.middle, b: theme.ui.accent, c: theme.party[2] } },
    radios[i], el('span', {}, theme.name))));
  return id => { for (const radio of radios) radio.checked = radio.value === id; };
}
