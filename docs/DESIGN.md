# Design decisions

Each entry gives the decision, then the reason for it.

## Project

- **No dependencies, including for tests.** The site is plain HTML, CSS and JavaScript modules, so there is
  no build step and nothing to license, audit or update. Tests use Node's built-in runner and a small Chrome
  DevTools client ([tools/chrome.js](../tools/chrome.js)). The cost is that only Chrome is tested automatically.
- **Everything served lives in `site/`.** The local server, GitHub Pages and the size limit all use that
  folder, so what is tested is what is published.
- **The local server only listens on this computer by default.** Sharing on the network is a separate
  command, so it is always a deliberate choice.
- **A Content Security Policy blocks everything from other origins.** This enforces the no third-party rule at
  run time. [tools/check.js](../tools/check.js) enforces it in CI.
- **Actions are pinned to commit hashes.** A moved tag cannot change what runs in CI.

## Repository protection

- `main` only accepts squash-merged pull requests that pass CI. Rebase merges are off because GitHub cannot
  sign them, and `main` requires signed commits.
- The rules have no bypass list, so they apply to the owner too.
