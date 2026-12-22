import { HEADPIN_Z } from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';
import { alley, dice, lane, roundBall, roundPin, sweepBar } from './kit.js';

const STONE = '#9a9572';
const DARK_STONE = '#6b684b';
const GOLD = '#e8b83a';
const TEAL = '#1f9a8a';
const CLAY = '#d9572b';
const LEAVES = ['#1f7a3e', '#2a8a48', '#3c9a48', '#186436'];

function leaf(s, colour, place) {
  s.cutout([[0, 0], [0.16, 0.3], [0.14, 0.75], [0, 1.1], [-0.14, 0.75], [-0.16, 0.3]], colour, { depth: 0.02, ...place });
}

function temple(s) {
  const z = HEADPIN_Z + 2.6;
  for (let i = 0; i < 6; i++) s.box(9 - i * 1.35, 0.75, 4 - i * 0.5, i % 2 ? STONE : '#87835f', { at: [0, i * 0.75, z + 2.2 + i * 0.25] });
  // The idol's face surrounds the pins, as if they stand in its mouth.
  const face = HEADPIN_Z - 0.35;
  s.box(2.3, 1.5, 0.5, STONE, { at: [0, 0.74, face + 0.2] });
  s.box(1.7, 0.4, 0.45, '#a9a37d', { at: [0, 2.24, face + 0.2] });
  for (const side of [-1, 1]) {
    s.box(0.36, 2.1, 0.6, '#87835f', { at: [side * 1.05, 0, face + 0.15] });
    s.box(0.62, 0.14, 0.2, DARK_STONE, { at: [side * 0.52, 1.75, face - 0.1], turn: [0, 0, side * 0.22] });
    s.box(0.5, 0.3, 0.06, '#26230f', { at: [side * 0.52, 1.38, face - 0.06] });
    s.box(0.28, 0.5, 0.3, GOLD, { at: [side * 1.32, 1.1, face + 0.15], glow: 0.25 });
  }
  s.cone(0.2, 0.5, DARK_STONE, { at: [0, 1.02, face - 0.04], sides: 4, flat: true });
  for (let i = -3; i <= 3; i++) s.box(0.17, 0.13, 0.1, '#e8dfb8', { at: [i * 0.215, 0.7, face - 0.08] });
}

function tree(s, x, z, roll) {
  s.cylinder(0.32, 7, '#5b4027', { at: [x, -0.1, z], top: 0.2, sides: 9 });
  for (let i = 0; i < 9; i++) leaf(s, LEAVES[i % 4], { at: [x, 4.2 + (i % 3) * 0.4, z], turn: [0.5, 0, (i / 9) * Math.PI * 2 + roll(0, 0.4)], size: 2.2 });
}

function vine(s, [x, y, z], size, length) {
  for (let k = 0; k < length; k++) leaf(s, LEAVES[k % 4], { at: [x, y - k * 0.85 * size, z], turn: [0, 0, Math.PI + (k % 2 ? 0.8 : -0.8)], size });
}

// Rows of trees fading into misty hills, which hide the sky down to the ground.
function backdrop(s, roll) {
  for (const [x, height] of [[-20, 13], [2, 17], [23, 12]]) s.ball(14, '#3f8a55', { at: [x, 0, 56], squash: height / 14, sides: 20 });
  [['#1c6b38', 28], ['#2a7d42', 33], ['#3a8f4c', 39]].forEach(([colour, z], row) => {
    for (let i = -9; i <= 9; i++) {
      const x = i * (2.6 + row * 0.5) + roll(-0.6, 0.6);
      const y = 4.2 + row * 1.5 + roll(-0.7, 0.9);
      s.cylinder(0.3, y, '#4d3a26', { at: [x, 0, z], sides: 7 });
      s.ball(roll(1.7, 2.3), colour, { at: [x, y, z], squash: 0.75, sides: 9, rings: 6, flat: true });
      s.ball(roll(1.5, 2), LEAVES[(i + 9) % 4], { at: [x + 1, 0.8, z - 0.5], sides: 8, rings: 5, flat: true });
      if (!row && i % 2) vine(s, [x + 0.8, y - 0.8, z - 1.9], 0.4, 7);
    }
  });
}

function eye() {
  return new Shapes().ball(0.11, '#ffb52e', { glow: 1, sides: 12, rings: 8 });
}

function flame() {
  return new Shapes().lathe([[0, 0.05], [0.09, 0.11], [0.2, 0.08], [0.4, 0]], 8, '#ff7a1f', { glow: 1 })
    .lathe([[0.02, 0.03], [0.09, 0.07], [0.17, 0.05], [0.29, 0]], 8, '#ffd24a', { glow: 1, at: [0, 0, -0.06] });
}

function build() {
  const s = new Shapes();
  const roll = dice(23);
  alley(s, { gutter: '#3f5a38', rim: '#7f7b58', wall: DARK_STONE, pit: '#14120a', floor: '#467a3a', halfWidth: 30 });
  temple(s);
  backdrop(s, dice(8));
  const torches = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) tree(s, side * roll(3.4, 7), i * 3.6 + roll(-1, 1), roll);
    for (let i = 0; i < 26; i++) {
      const x = side * roll(1.7, 5);
      const z = roll(-1, 20);
      for (let k = -2; k <= 2; k++) leaf(s, LEAVES[(i + k + 2) % 4], { at: [x, -0.05, z], turn: [roll(-0.3, 0.5), roll(-0.5, 0.5), k * 0.5], size: roll(0.45, 1) });
    }
    for (let i = 0; i < 9; i++) s.ball(roll(0.12, 0.32), i % 2 ? STONE : '#7e8a5c', { at: [side * roll(1.05, 1.7), 0, i * 2.1], squash: 0.6, sides: 7, rings: 5, flat: true });
    for (let i = 0; i < 6; i++) vine(s, [side * (1.9 + i * 0.35), 4.6 - (i % 2) * 0.3, 4 + i * 2.4], 0.26, 9);
    for (const z of [6, 12, HEADPIN_Z - 0.6]) {
      s.cylinder(0.045, 1, '#6a4224', { at: [side * 1.4, 0, z], top: 0.06, sides: 7 });
      s.cylinder(0.08, 0.09, '#3a2a14', { at: [side * 1.4, 0.98, z], top: 0.11, sides: 8 });
      torches.push([side * 1.4, 1.06, z]);
    }
  }
  const eyes = eye();
  const fire = flame();
  const zigzag = (y, a) => (Math.abs(((a / Math.PI) * 5) % 2 - 1) * 0.03 + 0.085 > y && y > Math.abs(((a / Math.PI) * 5) % 2 - 1) * 0.03 + 0.055);
  return {
    scene: s,
    lane: lane({ boards: ['#a29d78', '#b3ad86', '#979270', '#aaa47e'], mark: CLAY, line: CLAY }),
    pin: roundPin((y, a) => {
      if (y > 0.35) return CLAY;
      if (zigzag(y, a)) return TEAL;
      if ((y > 0.128 && y < 0.14) || (y > 0.032 && y < 0.043)) return '#4a2814';
      if (y > 0.235 && y < 0.262) return GOLD;
      return Math.sin(a * 9 + y * 60) > 0.75 ? '#a8683a' : '#bd7c46';
    }),
    ball: roundBall((y, a) => (Math.sin(a * 2 + y * 22) + Math.sin(a * 5 - y * 31) > 0.95 ? '#6fa03f' : Math.sin(a * 7 + y * 70) > 0.8 ? '#77745f' : '#a29f88'), null, { sides: 22, rings: 14, flat: true }),
    sweep: sweepBar(DARK_STONE, GOLD),
    moving: [
      ...torches.map((at, i) => ({ shapes: fire, move: time => [at, [Math.sin(time * 7 + i) * 0.08, 0, Math.sin(time * 9 + i * 2) * 0.12], 1 + Math.sin(time * 13 + i) * 0.1] })),
      // The idol's eyes flare when all the pins go down.
      ...[-0.52, 0.52].map(x => ({ shapes: eyes, move: (time, { burst }) => [[x, 1.53, HEADPIN_Z - 0.42], [], burst === null ? 0.8 + Math.sin(time * 1.5) * 0.1 : 1.5 + Math.sin(time * 20) * 0.25] })),
    ],
  };
}

export default {
  id: 'jungle',
  name: 'Jungle Temple',
  words: { strike: 'Treasure!', spare: 'Relic!', gutter: 'Swamped!' },
  ui: { floor: '#a29d78', ink: '#fbf0cf', panel: '#2b2412e6', accent: '#e8b83a', 'on-accent': '#2b2412', font: "Palatino, 'Palatino Linotype', 'Book Antiqua', serif" },
  sound: { wave: 'triangle', pin: 420, ring: 0.09, noise: 0.5, roll: 170, strike: [57, 60, 64, 69, 72, 69, 76], spare: [57, 64, 69], gutter: [52, 45] },
  sky: { top: '#2f7a4a', middle: '#8fc46a', bottom: '#ffe2a0', fog: '#a9cf84', haze: 0.026 },
  light: { from: [0.45, 1, -0.6], colour: '#a8986a', above: '#97a37c', below: '#4f5f3c' },
  gloss: { pin: 0.35, ball: 0.15, lane: 0.14 },
  guide: '#fff3c0',
  particles: { count: 70, size: 0.04, colours: ['#ffe98a', '#d8ff8a'] },
  party: [GOLD, '#ffe98a', CLAY, TEAL],
  build,
};
