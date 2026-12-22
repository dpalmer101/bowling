# Bowling

A ten pin bowling game that runs entirely in the browser, with no third-party dependencies.

**Play it:** <https://dpalmer101.github.io/bowling/>

[Gallery](docs/GALLERY.md) · [Design decisions](docs/DESIGN.md)

| Classic Alley | Frozen Peak | Jungle Temple | 8-Bit Arcade |
| --- | --- | --- | --- |
| ![A strike in Classic Alley](docs/gallery/strike-classic.webp) | ![A strike in Frozen Peak](docs/gallery/strike-frozen.webp) | ![A strike in Jungle Temple](docs/gallery/strike-jungle.webp) | ![A strike in 8-Bit Arcade](docs/gallery/strike-arcade.webp) |

> **Disclaimer:** this game and all of its source code, artwork, sound and documentation are
> entirely AI generated. It is a personal experiment and in no way attempts to be a
> representation of high quality engineering.

## Controls

| | Touch or mouse | Keyboard |
| --- | --- | --- |
| Position | Drag sideways | Left and right arrows, then Space |
| Direction | Angle of an upward swipe | Left and right arrows, then Space |
| Speed | Speed of the swipe | Space stops the meter |
| Spin | Curve of the swipe | Space stops the meter |

Backspace goes back a step, and P or Escape pauses.

## Stats and saved games

Finished one-player games are added to the stats page, with bumper games kept apart. An unfinished game can be
continued from the menu. All of this stays in your browser: use **Stats > Save backup** to keep a copy.

## Put it on your phone's Home Screen

Open the link above on your phone. On iPhone, use Safari and tap **Share > Add to Home Screen**. On Android, open the
Chrome menu and tap **Add to Home screen** or **Install app**. After the first visit it works without a connection.

The iPhone app may keep its stats apart from Safari's. If yours are missing, save a backup in Safari and load it in
the app.

This needs the published link. A copy on your own network can be played, but browsers do not let it work offline.

## Run it

You need [Node.js](https://nodejs.org) 22 or later. There is nothing to install.

```bash
npm start
```

Then open <http://localhost:47310>. To choose another port, use `PORT=47311 npm start`.

To play on other devices on your network, run this and open the address it prints:

```bash
npm run start:lan
```

Each device plays its own game. Your firewall may ask you to allow the connection.

## Test it

The browser tests also need Google Chrome. Set `CHROME_PATH` if it is not found automatically.

```bash
npm test
```

| Command | What it does |
| --- | --- |
| `npm run check` | Syntax, imports, whitespace, no external URLs, download size |
| `npm run test:unit` | Everything that runs without a browser |
| `npm run test:browser` | The real page in headless Chrome |
| `npm run gallery` | Retakes the gallery pictures |
| `npm run icons` | Redraws the app icons from `site/icons/icon.svg` |

## Copyright

© 2026 Dan Palmer. All rights reserved. No licence is granted to reuse this code or its assets.
