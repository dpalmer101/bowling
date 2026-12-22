import { $ } from '../util/dom.js';
import { themePicker } from './theme-picker.js';

export class SettingsDialog {
  constructor({ themes, settings, onChange }) {
    this.showTheme = themePicker($('#settings-themes'), themes, id => { settings.theme = id; onChange(); });
    this.boxes = [...document.querySelectorAll('[data-setting]')];
    for (const box of this.boxes) box.addEventListener('change', () => { settings[box.dataset.setting] = box.checked; onChange(); });
  }

  refresh(values) {
    this.showTheme(values.theme);
    for (const box of this.boxes) box.checked = values[box.dataset.setting];
  }
}
