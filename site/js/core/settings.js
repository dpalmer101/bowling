import { MAX_NAME, MAX_PLAYERS } from './rules/match.js';

const FLAGS = { sound: true, buttons: false, timed: true, calm: null }; // null follows the device's own setting

// Saved settings may be old, damaged or edited, so anything unusable falls back to its default.
export function cleanSettings(saved, themes) {
  const s = saved ?? {};
  const players = (Array.isArray(s.players) ? s.players : []).slice(0, MAX_PLAYERS)
    .map(p => ({ name: typeof p?.name === 'string' ? p.name.slice(0, MAX_NAME) : '', bumpers: p?.bumpers === true }));
  const flags = Object.entries(FLAGS).map(([key, value]) => [key, typeof s[key] === 'boolean' ? s[key] : value]);
  return {
    ...Object.fromEntries(flags),
    theme: themes.includes(s.theme) ? s.theme : themes[0],
    players: players.length ? players : [{ name: '', bumpers: false }],
  };
}
