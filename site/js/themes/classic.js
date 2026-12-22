import { HEADPIN_Z } from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';
import { alley, hood, lane, roundBall, roundPin, sweepBar } from './kit.js';
import { poster } from './posters.js';

const RED = '#d62839';
const CREAM = '#f8ead0';
const TEAL = '#1f8a8c';
const CHROME = '#c9d3d6';
const GOLD = '#ffd166';

function build() {
  const s = new Shapes();
  alley(s, { gutter: '#5b2c1c', rim: '#7c1520', wall: '#7c1520', pit: '#1a0c0a', floor: '#8f2b35', approach: '#d8a05c' });
  hood(s, RED, GOLD, { glow: 0.6 });
  const back = HEADPIN_Z + 3;
  s.box(14, 4.2, 0.2, TEAL, { at: [0, 0, back] });
  for (const side of [-1, 1]) {
    s.box(0.2, 4.2, 26, TEAL, { at: [side * 5, 0, 9] });
    s.box(0.24, 1, 26, CREAM, { at: [side * 4.98, 0, 9] });
    for (let i = 0; i < 78; i++) for (let r = 0; r < 2; r++) if ((i + r) % 2) {
      s.cutout([[-0.165, 0], [0.165, 0], [0.165, 0.16], [-0.165, 0.16]], '#1d1410', { at: [side * 4.897, 1 + r * 0.16, -3.8 + i * 0.33], turn: [0, side * Math.PI / 2, 0] });
    }
    s.box(0.28, 0.05, 26, RED, { at: [side * 4.97, 0.98, 9] });
    for (let z = 1; z < 18; z += 3.4) {
      s.cylinder(0.3, 0.05, CHROME, { at: [side * 3.9, 0, z] });
      s.cylinder(0.05, 0.62, CHROME, { at: [side * 3.9, 0, z] });
      s.cylinder(0.3, 0.13, RED, { at: [side * 3.9, 0.62, z], sides: 16 });
    }
    for (let z = 2; z < 20; z += 4) {
      s.cylinder(0.015, 1, '#1d1410', { at: [side * 2.2, 2.6, z], sides: 6 });
      s.lathe([[0, 0.42], [0.2, 0.14], [0.26, 0]], 16, RED, { at: [side * 2.2, 2.4, z] });
      s.ball(0.15, '#fff0c2', { at: [side * 2.2, 2.42, z], glow: 1 });
    }
    jukebox(s, side * 2.6, HEADPIN_Z + 1.4);
    for (let i = 0; i < 6; i++) poster(s, side > 0 ? i : i + 3, [side * 4.88, 2.2, 1 + i * 3.2], side * Math.PI / 2);
  }
  s.box(12, 0.1, 30, '#2a8f90', { at: [0, 3.9, 10], glow: 0.35 });
  [-3.9, -1.35, 1.35, 3.9].forEach((x, i) => poster(s, i, [x, 2.05, back - 0.11]));
  // Starburst clock over the pins
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.box(0.03, i % 2 ? 0.42 : 0.56, 0.03, GOLD, { at: [0, 2.35, HEADPIN_Z + 2.8], turn: [0, 0, a], glow: 0.3 });
  }
  s.cylinder(0.24, 0.06, CREAM, { at: [0, 2.35, HEADPIN_Z + 2.8], turn: [-Math.PI / 2, 0, 0], sides: 24, glow: 0.4 });

  return {
    scene: s,
    lane: lane({ boards: ['#e8a857', '#f0ba6c', '#e19c48', '#ecb161'], mark: '#7c1520', line: '#7c1520' }),
    pin: roundPin(y => ((y > 0.232 && y < 0.244) || (y > 0.258 && y < 0.27) ? RED : '#fffaf0')),
    ball: roundBall(RED, '#2a060c'),
    sweep: sweepBar('#7c1520', GOLD),
    moving: [],
  };
}

function jukebox(s, x, z) {
  const arch = (w, h) => [[-w, 0], [w, 0], ...Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * w, h + Math.sin((i / 8) * Math.PI) * w])];
  s.cutout(arch(0.55, 1.05), RED, { depth: 0.5, at: [x, 0, z] });
  s.cutout(arch(0.45, 1.05), GOLD, { at: [x, 0.02, z - 0.01], glow: 1 });
  s.cutout(arch(0.36, 1), '#ff7b54', { at: [x, 0.07, z - 0.02], glow: 1 });
  s.box(0.6, 0.3, 0.02, CREAM, { at: [x, 0.95, z - 0.03], glow: 0.8 });
  for (let i = -2; i <= 2; i++) s.box(0.06, 0.55, 0.02, CHROME, { at: [x + i * 0.12, 0.15, z - 0.04] });
}

export default {
  id: 'classic',
  name: 'Classic Alley',
  words: { strike: 'Strike!', spare: 'Spare!', gutter: 'Gutter!' },
  ui: { floor: '#e8a857', ink: '#fff6df', panel: '#2a0c10e6', accent: '#ffd166', 'on-accent': '#2a0c10', font: "Georgia, 'Times New Roman', serif" },
  sound: { wave: 'triangle', pin: 900, ring: 0.07, noise: 0.6, roll: 240, strike: [60, 64, 67, 72, 76, 72, 79], spare: [64, 67, 72], gutter: [55, 51] },
  sky: { top: '#0f5a5c', middle: '#1f8a8c', bottom: '#37b3ae', fog: '#1c6f70', haze: 0.018 },
  light: { from: [-0.35, 1, -0.55], colour: '#8c8069', above: '#a89f92', below: '#6b4a40' },
  gloss: { pin: 0.8, ball: 1, lane: 0.3 },
  guide: '#fffaf0',
  particles: null,
  party: [RED, GOLD, '#fff6df', '#37b3ae'],
  build,
};
