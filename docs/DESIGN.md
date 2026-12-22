# Design decisions

Each entry gives the decision, then the reason for it.

## Project

- **No dependencies, including for tests.** The site is plain HTML, CSS and JavaScript modules, so there is
  no build step and nothing to license, audit or update. Tests use Node's built-in runner and a small Chrome
  DevTools client ([tools/chrome.js](../tools/chrome.js)). The cost is that only Chrome is tested automatically.
- **Everything served lives in `site/`.** The local server, GitHub Pages and the size limit all use that
  folder, so what is tested is what is published.
- **The local server only listens on this computer by default.** Sharing on the network is a separate
  command, so it is always a deliberate choice. Its default port, 47310, is unusual so it rarely clashes.
- **A Content Security Policy blocks everything from other origins.** This enforces the no third-party rule at
  run time. [tools/check.js](../tools/check.js) enforces it in CI.
- **Actions are pinned to commit hashes.** A moved tag cannot change what runs in CI.

## Repository protection

- `main` only accepts squash-merged pull requests that pass CI. Rebase merges are off because GitHub cannot
  sign them, and `main` requires signed commits.
- The rules have no bypass list, so they apply to the owner too.

## Rules and stats

- **Each ball is stored as the set of pins left standing**, not as a number. The score, whose turn it is,
  splits and every statistic are worked out from that, so they cannot disagree with each other.
- **A split** follows the USBC rule: the headpin is down, and a pin is missing either between two of the pins
  left (7-9) or directly in front of two neighbours (5-6). So 4-5-8 is a split, but 2-8 and 2-4-5-8 are not.
- **Pins return to their spots between balls.** A real pinsetter puts a pin back where it had slid to.
- **There are no foot fouls**, because there is no bowler to step over the line.
- **Only finished solo games count towards stats.** Bumper games are flagged so they can be shown separately.
- **Strike rate includes the tenth-frame bonus balls**, but the first-ball chart counts one ball per frame.
- **Saved and imported games are checked against the rules**, because anyone can edit them.
