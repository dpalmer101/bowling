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

## Code layout

- **`core/` is the game itself**: rules, stats, physics and match flow. It may not import or use anything from the
  browser, so all of it is tested in Node. [tools/check.js](../tools/check.js) enforces this.
- **`input/`, `render/` and `ui/` sit around it** and only talk to it through its methods and events.
  `util/` holds small general helpers.
- **Re-branding touches two places.** [brand.js](../site/js/brand.js) has the name, description and copyright line.
  `themes/` has one file per theme with its colours, scenery, wording and sounds. The page repeats the name and copyright
  line so they show without scripts, and the check fails if the two differ.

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

## Physics

- **Everything is to scale**, including the 18.3 m lane and its regulation pins and ball.
- **The physics is hand-written and only does what bowling needs**: one ball, ten pins and some flat surfaces.
  Each pin collides as a stack of nine spheres plus points round its base, which is quick to test and lets
  pins topple, roll and knock each other over.
- **It runs in fixed steps, 480 a second.** The same throw gives the same result on any screen, which is fair to
  players and makes it testable. Small steps also stop fast pins passing through each other.
- **Hook comes from friction.** The first 11 m of the lane are oiled, so a spinning ball slides, then grips
  and curves late, as on a real lane. Full spin is deliberately too much: thrown straight from one edge, it ends
  up on the other side.
- **It is tuned so about 60% of good pocket hits strike.** That rewards aim without making strikes automatic.

## Menus, saving and stats

- **A match is saved after every ball**, so closing the page never loses more than one throw. It holds only which
  pins stood after each ball, and everything else is worked out from that.
- **Only finished one-player games count.** Games with bumpers are shown separately.
- **Everything stays in the browser.** Browsers can clear it, so stats can be saved to a file and loaded again.
  Loading adds to what is there and never counts a game twice.
- **Saved data is checked before use**, because it may be damaged, edited or from an older version.
- **Menus use the browser's own dialogs, forms and tables**, which already work with keyboards and screen readers.

## Sound

- **Sounds are generated as they play**, so there are no audio files. Each theme sets the tone and its short tunes.

## Graphics

- **WebGL 2 is used directly.** Each theme's scenery is a single mesh, so a frame needs about 40 draw calls.
- **The shiny lane is the scene drawn again upside down** below a slightly see-through floor.
- **There are no image files.** Colours are stored in the meshes, and skies and particles are made in shaders.

## Controls

- **A swipe sets the whole throw**: its angle, speed and curve. Only the last upward stroke counts, so players can
  drag the ball into place first.
- **The keyboard and on-screen buttons set one thing at a time**, with moving meters for speed and spin.
  Every input produces the same four numbers, so the rest of the game does not know which was used.
