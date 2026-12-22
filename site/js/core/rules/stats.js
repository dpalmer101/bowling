import { FRAMES, balls, currentScore, gameDone, isSplit, pinsIn, validFrames } from './frames.js';
import { validId, validThrows } from './match.js';

const mean = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const median = list => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const highest = list => (list.length ? list.reduce((a, b) => Math.max(a, b)) : null);
const lowest = list => (list.length ? list.reduce((a, b) => Math.min(a, b)) : null);
const ratio = (made, tries) => (tries ? made / tries : null);

// Only finished solo games count.
export function gameRecord(match) {
  if (match.players.length !== 1 || !gameDone(match.players[0].frames)) return null;
  const { frames, bumpers, throws } = match.players[0];
  return { id: match.id, theme: match.theme, bumpers, frames: frames.map(f => [...f]), ...(throws && { throws }) };
}

export const validRecord = r => Boolean(r) && validId(r.id)
  && typeof r.theme === 'string' && /^[a-z]{1,20}$/.test(r.theme)
  && typeof r.bumpers === 'boolean' && validFrames(r.frames) && gameDone(r.frames) && validThrows(r.throws);

export function mergeGames(a, b) {
  const byId = new Map([...a, ...b].map(g => [g.id, g]));
  return [...byId.values()].sort((x, y) => x.id - y.id);
}

// Null if no game has any throws recorded.
function throwStats(throws) {
  if (!throws.length) return null;
  const speeds = throws.map(([speed]) => speed);
  const spins = throws.map(([, spin]) => spin);
  return {
    speed: mean(speeds),
    fastest: highest(speeds),
    slowest: lowest(speeds),
    spin: mean(spins.map(Math.abs)),
    left: spins.filter(n => n < 0).length / throws.length,
    right: spins.filter(n => n > 0).length / throws.length,
  };
}

// `games` must be oldest first.
export function computeStats(games) {
  const scores = games.map(g => currentScore(g.frames));
  const s = {
    games: games.length,
    pins: 0,
    balls: 0,
    firstBall: Array(11).fill(0),
    strikes: { made: 0, tries: 0, longest: 0, doubles: 0, turkeys: 0, longer: 0 },
    spares: { made: 0, tries: 0, byPins: Array.from({ length: 10 }, () => ({ made: 0, tries: 0 })) },
    splits: { left: 0, made: 0, types: [] },
    leaves: Array(10).fill(0),
    openFrames: 0,
    gutters: 0,
    cleanGames: 0,
    perfectGames: 0,
  };
  const splitTypes = new Map();
  const themes = new Map(); // not an object, because names can come from imported files
  const tenths = [];
  const splitType = mask => {
    const name = pinsIn(mask).join('-');
    if (!splitTypes.has(name)) splitTypes.set(name, { name, left: 0, made: 0 });
    return splitTypes.get(name);
  };

  games.forEach((game, g) => {
    let run = 0;
    let open = 0;
    const endRun = () => {
      if (run === 2) s.strikes.doubles++;
      if (run === 3) s.strikes.turkeys++;
      if (run > 3) s.strikes.longer++;
      s.strikes.longest = Math.max(s.strikes.longest, run);
      run = 0;
    };

    game.frames.forEach((frame, index) => {
      const thrown = balls(frame);
      s.firstBall[thrown[0].down]++;
      let cleared = false;
      for (const ball of thrown) {
        s.balls++;
        s.pins += ball.down;
        if (ball.gutter) s.gutters++;
        if (ball.after === 0) cleared = true;
        if (ball.fresh) {
          s.strikes.tries++;
          if (ball.after === 0) { s.strikes.made++; run++; } else {
            endRun();
            for (const pin of pinsIn(ball.after)) s.leaves[pin - 1]++;
            if (isSplit(ball.after)) splitType(ball.after).left++;
          }
        } else {
          const made = ball.after === 0 ? 1 : 0;
          const left = pinsIn(ball.rack);
          s.spares.tries++;
          s.spares.made += made;
          s.spares.byPins[left.length - 1].tries++;
          s.spares.byPins[left.length - 1].made += made;
          if (isSplit(ball.rack)) splitType(ball.rack).made += made;
        }
      }
      if (!cleared) open++;
      if (index === FRAMES - 1) tenths.push(thrown.reduce((n, b) => n + b.down, 0));
    });
    endRun();

    s.openFrames += open;
    if (!open) s.cleanGames++;
    if (scores[g] === 300) s.perfectGames++;
    const theme = themes.get(game.theme) ?? { games: 0, best: 0, total: 0 };
    themes.set(game.theme, theme);
    theme.games++;
    theme.total += scores[g];
    theme.best = Math.max(theme.best, scores[g]);
  });

  s.splits.types = [...splitTypes.values()].sort((a, b) => b.left - a.left || a.name.localeCompare(b.name));
  for (const t of s.splits.types) { s.splits.left += t.left; s.splits.made += t.made; }
  for (const t of themes.values()) t.average = t.total / t.games;

  const average = mean(scores);
  const recent = scores.slice(-10);
  const earlier = scores.slice(0, -10);
  return {
    ...s,
    themes: Object.fromEntries(themes),
    scores,
    best: highest(scores),
    worst: lowest(scores),
    average,
    median: median(scores),
    spread: scores.length > 1 ? Math.sqrt(mean(scores.map(x => (x - average) ** 2))) : null,
    recentAverage: mean(recent),
    trend: earlier.length ? mean(recent) - mean(earlier) : null,
    firstBallAverage: ratio(s.firstBall.reduce((n, times, value) => n + times * value, 0), games.length * FRAMES),
    strikeRate: ratio(s.strikes.made, s.strikes.tries),
    spareRate: ratio(s.spares.made, s.spares.tries),
    splitRate: ratio(s.splits.made, s.splits.left),
    tenthAverage: mean(tenths),
    throws: throwStats(games.flatMap(g => g.throws ?? [])),
  };
}
