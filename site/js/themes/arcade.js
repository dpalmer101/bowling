import { BALL_RADIUS, HEADPIN_Z } from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';
import { alley, dice, hood, lane, sweepBar } from './kit.js';

const CYAN = '#40e0ff';
const PINK = '#ff3f94';
const YELLOW = '#ffd800';
const NIGHT = '#200060';

function cabinet(s, x, z, turn, colour) {
  const put = (w, h, d, c, y, forward, glow = 0) => s.box(w, h, d, c, { at: [x + Math.sin(turn) * -forward, y, z - Math.cos(turn) * forward], turn: [0, turn, 0], glow });
  put(0.8, 1.9, 0.7, colour, 0, 0);
  put(0.62, 0.5, 0.04, CYAN, 1.05, 0.36, 1);
  put(0.7, 0.22, 0.05, YELLOW, 1.66, 0.36, 1);
  put(0.8, 0.12, 0.35, '#181830', 0.84, 0.45);
  put(0.1, 0.12, 0.1, PINK, 0.96, 0.52, 1);
}

// Everything is stacked squares, so the pins look built from blocks.
const PIN_BLOCKS = [[0, 0.052, 0.04], [0.04, 0.085, 0.14], [0.14, 0.066, 0.18], [0.18, 0.042, 0.215], [0.215, 0.03, 0.275], [0.275, 0.048, 0.36], [0.36, 0.03, 0.381]];

function blockPin() {
  const s = new Shapes();
  const block = (y0, half, y1, colour) => s.box(half * 1.72, y1 - y0, half * 1.72, colour, { at: [0, y0, 0] });
  for (const [y0, half, y1] of PIN_BLOCKS) block(y0, half * 0.82, y1, '#ffffff');
  block(0.222, 0.029, 0.24, PINK);
  block(0.25, 0.029, 0.268, PINK);
  return s;
}

function coin() {
  return new Shapes().cylinder(0.16, 0.05, YELLOW, { sides: 8, turn: [-Math.PI / 2, 0, 0], glow: 0.5 })
    .box(0.06, 0.18, 0.07, '#ff9a20', { at: [0, -0.09, -0.025], glow: 0.5 });
}

function build() {
  const s = new Shapes();
  const roll = dice(5);
  alley(s, { gutter: '#202050', rim: PINK, rimGlow: 0.9, wall: '#402880', pit: '#080818', floor: '#180840', halfWidth: 12 });
  hood(s, NIGHT, CYAN, { glow: 1 });
  // Square invader-style badge on the hood
  const badge = ['0110110', '1111111', '1101011', '1111111', '0100010'];
  badge.forEach((row, r) => [...row].forEach((on, i) => on === '1' && s.box(0.07, 0.07, 0.04, YELLOW, { at: [(i - 3) * 0.07, 1.13 - r * 0.07, HEADPIN_Z - 0.43], glow: 1 })));
  for (let x = -12; x <= 12; x += 1) if (Math.abs(x) > 0) s.floor(x - 0.02, -4, x + 0.02, 30, 0, '#b026ff', { glow: 1 });
  for (let z = -4; z < 30; z += 1) for (const side of [-1, 1]) s.floor(side > 0 ? 0.84 : -12, z - 0.02, side > 0 ? 12 : -0.84, z + 0.02, 0, '#b026ff', { glow: 1 });
  for (let i = 0; i < 26; i++) {
    const x = -22 + i * 1.75;
    const h = roll(2, 7.5);
    s.box(1.6, h, 1, i % 2 ? '#302068' : '#402880', { at: [x, 0, 31] });
    for (let y = 0.4; y < h - 0.3; y += 0.5) for (let k = -1; k <= 1; k++) if (roll() > 0.45) s.box(0.24, 0.24, 0.05, roll() > 0.3 ? YELLOW : CYAN, { at: [x + k * 0.45, y, 30.45], glow: 1 });
  }
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) cabinet(s, side * 2.35, 2.2 + i * 2.6, side * 1.1, ['#d02040', '#2060f0', '#20a050'][i % 3]);
  s.box(2.4, 4, 0.3, '#ffe878', { at: [7, 7, 33], glow: 1 });
  s.box(4, 2.4, 0.3, '#ffe878', { at: [7, 7.8, 33], glow: 1 });
  s.box(3.2, 3.2, 0.3, '#ffe878', { at: [7, 7.4, 33], glow: 1 });

  const gold = coin();
  return {
    scene: s,
    lane: lane({ boards: ['#e08040', '#f0a050', '#d87030'], mark: '#ffffff', line: YELLOW, glow: 0.6 }),
    pin: blockPin(),
    ball: new Shapes().ball(BALL_RADIUS, y => (Math.abs(y) < 0.03 ? '#ffffff' : '#2070ff'), { sides: 10, rings: 7, flat: true }),
    sweep: sweepBar('#402880', CYAN),
    moving: [-1, 1].flatMap(side => [5, 10, 15].map((z, i) => ({
      shapes: gold,
      move: (time, { burst }) => [[side * 1.25, 0.9 + Math.sin(time * 2.4 + i) * 0.08 + (burst === null ? 0 : Math.abs(Math.sin(burst * 6)) * 0.5), z], [0, time * (burst === null ? 2 : 9) + i, 0]],
    }))),
  };
}

export default {
  id: 'arcade',
  name: '8-Bit Arcade',
  pixelated: true,
  words: { strike: '1UP!', spare: 'Combo!', gutter: 'Miss!' },
  ui: { ink: '#ffffff', panel: '#080818ee', accent: '#ffd800', 'on-accent': '#080818', font: "'Courier New', monospace", radius: '0px' },
  sound: { wave: 'square', pin: 660, ring: 0.05, noise: 0.25, roll: 300, tuneVolume: 0.09, strike: [72, 76, 79, 84, 79, 84, 88], spare: [72, 79, 84], gutter: [55, 50, 45] },
  sky: { top: '#200060', middle: '#7a1cb0', bottom: '#ff7a70', fog: '#5a1890', haze: 0.012, stars: 1, bands: 9 },
  light: { from: [-0.4, 1, -0.7], colour: '#908aa0', above: '#8f86a8', below: '#5a4a80' },
  gloss: { pin: 0.2, ball: 0.6, lane: 0.3 },
  guide: '#ffffff',
  particles: null,
  party: [YELLOW, CYAN, PINK, '#ffffff'],
  build,
};
