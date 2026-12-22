import { BALL_RADIUS, HEADPIN_Z } from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';
import { alley, dice, hood, lane, sweepBar } from './kit.js';
import { writing } from './lettering.js';

const CYAN = '#3fd8ff';
const PINK = '#ff3f94';
const GOLD = '#ffcf33';
const WHITE = '#ffffff';
const NIGHT = '#1b1740';

const SPRITES = [
  ['0010100', '0111110', '1101011', '1111111', '0100010'],
  ['0110110', '1111111', '1111111', '0111110', '0001000'],
  ['0001000', '0011100', '0111110', '1111111', '1010101'],
];

// Draws rows of squares, centred on x. `put` receives each square's middle.
const sprite = (rows, size, put) => rows.forEach((row, r) => [...row].forEach((on, i) => on === '1' && put((i - 3) * size, (rows.length - 1 - r) * size)));

// Returns a box builder for something standing at (x, z). `across` and `forward` are measured from its middle, as it faces.
const standing = (s, x, z, turn) => (w, h, d, colour, y, forward, { across = 0, glow = 0 } = {}) => s.box(w, h, d, colour, {
  at: [x + across * Math.cos(turn) - forward * Math.sin(turn), y, z - across * Math.sin(turn) - forward * Math.cos(turn)], turn: [0, turn, 0], glow,
});

function cabinet(s, x, z, turn, colour, picture) {
  const put = standing(s, x, z, turn);
  put(0.9, 0.95, 0.8, colour, 0, 0);
  put(0.78, 1, 0.5, NIGHT, 0.95, -0.15);
  for (const across of [-0.42, 0.42]) put(0.06, 1, 0.8, colour, 0.95, 0, { across });
  put(0.9, 0.3, 0.8, colour, 1.95, 0);
  put(0.74, 0.2, 0.02, GOLD, 2, 0.41, { glow: 0.9 });
  put(0.7, 0.62, 0.02, '#0b2b52', 1.2, 0.11, { glow: 0.8 });
  sprite(SPRITES[picture], 0.07, (across, y) => put(0.07, 0.07, 0.02, CYAN, 1.33 + y, 0.13, { across, glow: 1 }));
  put(0.78, 0.08, 0.36, '#2c2a55', 0.95, 0.28);
  put(0.04, 0.14, 0.04, WHITE, 1.03, 0.3, { across: -0.2 });
  for (const across of [0.1, 0.25]) put(0.07, 0.03, 0.07, PINK, 1.03, 0.3, { across, glow: 0.8 });
}

function tower(s, x, z, turn, width, height, roll, firstWindow = 1) {
  const put = standing(s, x, z, turn);
  put(width, height, 2, '#2a2560', 0, 0);
  for (let y = firstWindow; y < height - 0.6; y += 1.1) for (let across = 0.6 - width / 2; across < width / 2 - 0.3; across += 0.8) {
    if (roll() > 0.6) put(0.34, 0.5, 0.05, roll() > 0.25 ? '#f2b866' : '#6fb7e0', y, 1, { across, glow: 0.7 });
  }
}

function shop(s, x, z, turn, neon, roll) {
  tower(s, x, z, turn, 4.6, roll(4.5, 7.5), roll, 3.3);
  const put = standing(s, x, z, turn);
  put(4.7, 0.09, 2.5, neon, 2.75, 0, { glow: 0.9 });
  for (const across of [-1.35, 0, 1.35]) put(1.2, 1.7, 0.05, across ? '#6a4fb5' : '#17132f', across ? 0.6 : 0, 1, { across, glow: 0.6 });
}

function neonSign(s, text, colour, [x, y, z], turn) {
  const put = standing(s, x, z, turn);
  put(4, 1.3, 0.14, colour, y, 0, { glow: 0.9 });
  put(3.86, 1.16, 0.2, NIGHT, y + 0.07, 0);
  for (const across of [-1.6, 1.6]) put(0.12, y, 0.12, '#3a3270', 0, 0, { across });
  const at = [x - Math.sin(turn) * 0.12, y, z - Math.cos(turn) * 0.12];
  for (const outline of writing(text, 0.22, 0.17)) s.cutout(outline, colour, { at, turn: [0, turn, 0], size: 4, glow: 1 });
}

// Everything is stacked squares, so the pins look built from blocks.
const PIN_BLOCKS = [[0, 0.052, 0.04], [0.04, 0.085, 0.14], [0.14, 0.066, 0.18], [0.18, 0.042, 0.215], [0.215, 0.03, 0.275], [0.275, 0.048, 0.36], [0.36, 0.03, 0.381]];

function blockPin() {
  const s = new Shapes();
  const block = (y0, half, y1, colour) => s.box(half * 1.72, y1 - y0, half * 1.72, colour, { at: [0, y0, 0] });
  for (const [y0, half, y1] of PIN_BLOCKS) block(y0, half * 0.82, y1, WHITE);
  block(0.222, 0.029, 0.24, PINK);
  block(0.25, 0.029, 0.268, PINK);
  return s;
}

function blockBall() {
  const s = new Shapes();
  const size = BALL_RADIUS / 4.5;
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) for (let z = -4; z <= 4; z++) {
    const far = Math.hypot(x, y, z);
    if (far > 4.4 || far < 3) continue; // hollow, because the middle never shows
    s.box(size, size, size, y ? '#2f7de0' : WHITE, { at: [x * size, (y - 0.5) * size, z * size] });
  }
  return s;
}

function build() {
  const s = new Shapes();
  const roll = dice(11);
  alley(s, { gutter: '#24224a', rim: PINK, rimGlow: 0.85, wall: '#3a2f7a', pit: '#0c0b1e', floor: '#2a2458', halfWidth: 1 });
  // The floor runs past the towers, so its edges never show.
  for (const side of [-1, 1]) for (let i = 0; i < 24; i++) for (let k = 0; k < 24; k++) {
    const x = side * (1 + i * 2);
    s.floor(Math.min(x, x + side * 2), k * 2 - 6, Math.max(x, x + side * 2), k * 2 - 4, -0.002, (i + k) % 2 ? '#2a2458' : '#312a66');
  }
  hood(s, NIGHT, CYAN, { glow: 0.9 });
  sprite(SPRITES[0], 0.07, (x, y) => s.box(0.07, 0.07, 0.04, GOLD, { at: [x, 0.83 + y, HEADPIN_Z - 0.43], glow: 0.9 }));
  const colours = ['#c73650', '#2f62d0', '#2a9a6a', '#8a3fc0', '#d0762a'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) cabinet(s, side * 2.7, 4.5 + i * 5, side, colours[i], i);
    for (let i = 0; i < 7; i++) cabinet(s, side * 5.4, 3 + i * 2.6, side, colours[(i * 2) % 5], (i + 2) % 3);
    for (let i = 0; i < 7; i++) shop(s, side * 9.5, i * 4.8, side * Math.PI / 2, [CYAN, PINK, GOLD][(i + side + 1) % 3], roll);
    s.box(0.06, 0.03, 34, CYAN, { at: [side * 4, 0, 13], glow: 0.9 });
  }
  neonSign(s, 'INSERT COIN', PINK, [0, 1.6, HEADPIN_Z + 2], 0);
  neonSign(s, 'HIGH SCORE', CYAN, [-6.2, 2.6, 21], -0.4);
  neonSign(s, 'GAME ON', GOLD, [6.2, 2.6, 21], 0.4);
  for (let i = -9; i <= 9; i++) {
    tower(s, i * 3.6, 31, 0, 3.2, roll(2.5, 4.5) + Math.abs(i) * 0.4, roll);
    tower(s, i * 3.6 + 1.8, 38, 0, 3.4, roll(5, 8) + Math.abs(i) * 0.4, roll);
  }
  // A stepped moon
  for (const [w, h] of [[2, 3.6], [3, 3], [3.6, 2]]) s.box(w, h, 0.2, '#ffe9a8', { at: [-6, 13 - h / 2, 46], glow: 0.9 });

  const coin = new Shapes().cylinder(0.17, 0.06, GOLD, { sides: 8, turn: [-Math.PI / 2, 0, 0], glow: 0.35 });
  return {
    scene: s,
    lane: lane({ boards: ['#d98a4e', '#e09458', '#d38246'], mark: WHITE, line: GOLD, glow: 0.25 }),
    pin: blockPin(),
    ball: blockBall(),
    sweep: sweepBar('#3a2f7a', CYAN),
    moving: [-1, 1].map(side => ({
      shapes: coin,
      move: (time, { burst }) => [[side * 1.5, 0.9 + Math.sin(time * 2.4) * 0.08 + (burst === null ? 0 : Math.abs(Math.sin(burst * 6)) * 0.5), 12], [0, time * (burst === null ? 2 : 9), 0]],
    })),
  };
}

export default {
  id: 'arcade',
  name: '8-Bit Arcade',
  words: { strike: '1UP!', spare: 'Combo!', gutter: 'Miss!' },
  ui: { floor: '#d98a4e', ink: WHITE, panel: '#110f2aee', accent: GOLD, 'on-accent': '#110f2a', font: "'Courier New', monospace", radius: '0px' },
  sound: { wave: 'square', pin: 660, ring: 0.05, noise: 0.25, roll: 300, tuneVolume: 0.09, strike: [72, 76, 79, 84, 79, 84, 88], spare: [72, 79, 84], gutter: [55, 50, 45] },
  sky: { top: '#120e34', middle: '#43268a', bottom: '#d0588c', fog: '#4a2c86', haze: 0.016, stars: 0.8 },
  light: { from: [-0.4, 1, -0.7], colour: '#8f86a8', above: '#8a84b0', below: '#554c80' },
  gloss: { pin: 0.2, ball: 0.4, lane: 0.35 },
  guide: WHITE,
  particles: null,
  party: [GOLD, CYAN, PINK, WHITE],
  build,
};
