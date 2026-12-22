import { validRecord } from './rules/stats.js';

const FORMAT = 'bowling-stats';
export const MAX_GAMES = 20000;

export const validGames = games => (Array.isArray(games) ? games.filter(validRecord).slice(-MAX_GAMES) : []);

export const makeBackup = games => JSON.stringify({ format: FORMAT, version: 1, games });

// Returns null when the text is not a backup from this game.
export function readBackup(text) {
  try {
    const data = JSON.parse(text);
    return data?.format === FORMAT && data.version === 1 ? validGames(data.games) : null;
  } catch {
    return null;
  }
}
