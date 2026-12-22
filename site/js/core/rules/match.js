import { FRAMES, FULL, GUTTER, currentScore, frameDone, nextRack, validFrames } from './frames.js';

export const MAX_PLAYERS = 6;
export const MAX_NAME = 12;

// Ids are creation times. A finished match keeps its id in the stats, so it can never be counted twice.
export const validId = id => Number.isSafeInteger(id) && id > 0 && id <= 8.64e15;

// Each throw is [speed, spin]. Games saved before these were recorded have none.
export const validThrows = throws => throws === undefined || (Array.isArray(throws) && throws.length <= FRAMES * 2 + 1
  && throws.every(t => Array.isArray(t) && t.length === 2 && t.every(Number.isFinite) && t[0] > 0 && t[0] < 20 && Math.abs(t[1]) <= 1));

// Match state is plain JSON, so it can be saved after every ball.
export function createMatch({ players, theme, id = Date.now() }) {
  if (!players.length || players.length > MAX_PLAYERS) throw new RangeError(`1 to ${MAX_PLAYERS} players`);
  return {
    id,
    theme,
    players: players.map(({ name, bumpers = false }, i) => ({
      name: String(name ?? '').trim().slice(0, MAX_NAME) || `Player ${i + 1}`,
      bumpers: Boolean(bumpers),
      frames: Array.from({ length: FRAMES }, () => []),
    })),
  };
}

// Whose turn it is comes from the frames themselves, so it can never disagree with the scoreboard.
export function turn(match) {
  for (let frame = 0; frame < FRAMES; frame++) {
    for (let player = 0; player < match.players.length; player++) {
      const rolls = match.players[player].frames[frame];
      if (!frameDone(rolls, frame)) return { player, frame, ball: rolls.length, rack: nextRack(rolls) };
    }
  }
  return null;
}

export function recordBall(match, { standing, gutter = false, launch }) {
  const now = turn(match);
  if (!now) throw new Error('The match is over');
  if (standing & ~now.rack || standing < 0) throw new RangeError('Pins cannot stand back up');
  const gutterBall = gutter && standing === now.rack;
  const player = match.players[now.player];
  player.frames[now.frame].push((standing & FULL) | (gutterBall ? GUTTER : 0));
  if (launch) (player.throws ??= []).push([launch.speed, launch.spin].map(n => Math.round(n * 100) / 100));
  return turn(match);
}

export function ranking(match) {
  return match.players
    .map((p, player) => ({ player, name: p.name, score: currentScore(p.frames) }))
    .sort((a, b) => b.score - a.score)
    .map((entry, _, all) => ({ ...entry, place: all.findIndex(e => e.score === entry.score) + 1 }));
}

export function validMatch(match, themes) {
  if (!match || !validId(match.id) || !themes.includes(match.theme) || !Array.isArray(match.players)) return false;
  if (!match.players.length || match.players.length > MAX_PLAYERS) return false;
  if (!match.players.every(p => p && typeof p.bumpers === 'boolean' && typeof p.name === 'string' && p.name.length <= MAX_NAME && validFrames(p.frames) && validThrows(p.throws))) return false;
  // Nobody can be ahead of the player whose turn it is.
  const now = turn(match);
  return !now || match.players.every((p, i) =>
    p.frames.every((f, n) => !f.length || n < now.frame || (n === now.frame && i <= now.player)));
}
