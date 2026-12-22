import { HEADPIN_Z, WALL_X } from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';
import { alley, dice, lane, roundBall, roundPin, sweepBar } from './kit.js';

const SNOW = '#f4fbff';
const ICE = '#a9ddf0';
const DEEP = '#2f77a5';
const RED = '#e8364f';
const ORANGE = '#ff9a2e';

function pine(s, x, z, size) {
  s.cylinder(0.12, 0.5, '#5b3b2a', { at: [x, 0, z], size, sides: 6 });
  for (let i = 0; i < 3; i++) {
    s.cone(0.8 - i * 0.18, 0.95, '#1c6a62', { at: [x, (0.35 + i * 0.5) * size, z], size, sides: 9, flat: true });
    s.cone(0.42 - i * 0.09, 0.5, SNOW, { at: [x, (0.82 + i * 0.5) * size, z], size, sides: 9, flat: true });
  }
}

function mountain(s, x, z, w, h) {
  s.cutout([[-w, 0], [w, 0], [w * 0.45, h * 0.55], [0, h], [-w * 0.5, h * 0.55]], '#5a92bd', { at: [x, -0.5, z] });
  s.cutout([[0, h], [-w * 0.24, h * 0.7], [-w * 0.1, h * 0.76], [0, h * 0.64], [w * 0.12, h * 0.77], [w * 0.245, h * 0.755]], SNOW, { at: [x, -0.5, z - 0.1] });
}

function penguin() {
  const s = new Shapes();
  s.lathe([[0, 0], [0.02, 0.15], [0.2, 0.2], [0.42, 0.15], [0.52, 0.12], [0.66, 0.11], [0.74, 0]], 14, (y, a) => (y < 0.5 && Math.sin(a) < -0.45 ? '#ffffff' : '#1d2f4a'));
  for (const side of [-1, 1]) {
    s.ball(0.022, '#ffffff', { at: [side * 0.045, 0.63, -0.1], sides: 8, rings: 5 });
    s.ball(0.013, '#0b1526', { at: [side * 0.045, 0.63, -0.119], sides: 6, rings: 4 });
    s.ball(0.07, ORANGE, { at: [side * 0.08, 0.02, -0.08], squash: 0.35, sides: 8, rings: 5 });
    s.ball(0.15, '#14253f', { at: [side * 0.19, 0.28, 0], turn: [0, 0, side * 0.35], squash: 1.1, size: 0.75, sides: 8, rings: 6 });
  }
  s.cone(0.035, 0.1, ORANGE, { at: [0, 0.59, -0.1], turn: [-Math.PI / 2, 0, 0], sides: 6 });
  s.cylinder(0.145, 0.07, RED, { at: [0, 0.47, 0] });
  return s;
}

function build() {
  const s = new Shapes();
  const roll = dice(11);
  alley(s, { gutter: '#4d9cc4', rim: SNOW, wall: ICE, pit: '#1c4668', floor: '#e4f3fa', halfWidth: 26 });
  // An igloo built round the pins
  const z = HEADPIN_Z - 0.35;
  for (let ring = 0; ring < 3; ring++) {
    const r = WALL_X + 0.24 + ring * 0.3;
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5 + (ring % 2) / 2) / 9.5) * Math.PI;
      s.box(0.52 + ring * 0.09, 0.27, 0.8 - ring * 0.2, (i + ring) % 2 ? SNOW : '#d3ecf6', { at: [Math.cos(a) * r, Math.sin(a) * r * 1.02, z + ring * 0.25], turn: [0, 0, a - Math.PI / 2] });
    }
  }
  for (const [x, far, w, h] of [[-17, 50, 13, 10], [-5.5, 58, 11, 12.5], [8, 54, 11, 10.5], [22, 48, 14, 9], [-33, 46, 14, 9]]) mountain(s, x, far, w, h);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) pine(s, side * roll(3.2, 9), i * 2.3 + roll(-1, 1), roll(0.7, 1.5));
    for (let i = 0; i < 12; i++) s.ball(roll(0.25, 0.6), SNOW, { at: [side * roll(1.25, 2.4), -0.1, i * 1.7], squash: 0.45, sides: 10, rings: 6 });
    for (let i = 0; i < 7; i++) s.cone(0.05, roll(0.2, 0.5), ICE, { at: [side * (0.86 + roll(0, 0.1)), 0, 2 + i * 2.4], sides: 5, flat: true });
  }
  const spots = [[-1.45, 3.4], [1.5, 5.2], [-1.5, 9.5], [1.5, 12.6], [-1.42, 16.4], [1.42, 16.9]];
  const bird = penguin();
  return {
    scene: s,
    lane: lane({ boards: ['#9fdcf2', '#b6e6f6', '#a7e0f4'], mark: '#1f6fa8', line: '#1f6fa8' }),
    pin: roundPin(y => (y > 0.33 ? '#ffffff' : y > 0.226 && y < 0.258 ? RED : y < 0.02 ? '#7fc4e2' : '#d5f1fb')),
    ball: roundBall((y, a) => (Math.sin(a * 3 + y * 40) > 0.55 ? '#6fc3e8' : DEEP), '#0c2f4a'),
    sweep: sweepBar(DEEP, SNOW),
    moving: spots.map(([x, at], i) => ({
      shapes: bird,
      // They waddle on the spot, and jump when all the pins go down.
      move: (time, { burst }) => [
        [x, burst === null ? 0 : Math.abs(Math.sin(burst * 7 + i)) * 0.3, at],
        [0, x > 0 ? 0.7 : -0.7, Math.sin(time * 3 + i * 2) * 0.09],
      ],
    })),
  };
}

export default {
  id: 'frozen',
  name: 'Frozen Peak',
  words: { strike: 'Ice one!', spare: 'Cool!', gutter: 'Brrr!' },
  ui: { floor: '#a7e0f4', ink: '#eefaff', panel: '#0e2f50e6', accent: '#ffb35c', 'on-accent': '#0e2f50', font: "'Trebuchet MS', 'Avenir Next', sans-serif" },
  sound: { wave: 'sine', pin: 1500, ring: 0.16, noise: 0.35, roll: 520, strike: [76, 79, 83, 88, 91], spare: [79, 83, 86], gutter: [67, 62] },
  sky: { top: '#0b1d4d', middle: '#1c4f86', bottom: '#8fd6d9', fog: '#a9dbe6', haze: 0.013, aurora: 1, stars: 0.9 },
  light: { from: [-0.5, 1, -0.6], colour: '#8d9aa0', above: '#8fa3ba', below: '#5c7a9a' },
  gloss: { pin: 1, ball: 1, lane: 0.5 },
  guide: '#1f6fa8',
  particles: { count: 260, size: 0.045, colours: ['#ffffff'] },
  party: ['#ffffff', '#a9ddf0', '#ff9a2e', '#5cffb0'],
  build,
};
