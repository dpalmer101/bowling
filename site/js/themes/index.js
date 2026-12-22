import arcade from './arcade.js';
import classic from './classic.js';
import frozen from './frozen.js';
import jungle from './jungle.js';

export const THEMES = [classic, frozen, jungle, arcade];
export const themeById = id => THEMES.find(t => t.id === id);
