import { validGames } from './core/backup.js';
import { mergeGames } from './core/rules/stats.js';
import { load, save } from './util/store.js';

const KEY = 'bowling.games';

// The finished games behind the stats page. Always read from the browser, because another tab may have added some.
// Changes return false if the browser could not save them.
export const library = {
  get games() { return validGames(load(KEY)); },
  add(games) { return save(KEY, validGames(mergeGames(this.games, games))); },
  clear: () => save(KEY, []),
};
