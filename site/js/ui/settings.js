import { $, el } from '../util/dom.js';

export class SettingsDialog {
  constructor({ themes, settings, onChange }) {
    this.select = $('#theme-select');
    this.select.append(...themes.map(t => el('option', { value: t.id }, t.name)));
    this.select.addEventListener('change', () => { settings.theme = this.select.value; onChange(); });
    this.boxes = [...document.querySelectorAll('[data-setting]')];
    for (const box of this.boxes) box.addEventListener('change', () => { settings[box.dataset.setting] = box.checked; onChange(); });
  }

  refresh(values) {
    this.select.value = values.theme;
    for (const box of this.boxes) box.checked = values[box.dataset.setting];
  }
}
