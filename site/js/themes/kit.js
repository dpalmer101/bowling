import {
  BALL_RADIUS, DECK_END, GUTTER_DEPTH, HEADPIN_Z, LANE_HALF, PIN_PROFILE, PIT_DEPTH, PIT_END, WALL_X,
} from '../core/physics/dimensions.js';
import { Shapes } from '../render/shapes.js';

const LANE_START = -4;
const BOARDS = 13;

// Steady pseudo-random numbers, so scenery is laid out the same way every time.
export function dice(seed) {
  let s = seed;
  return (lo = 0, hi = 1) => {
    s = (s * 48271) % 2147483647;
    return lo + (s / 2147483647) * (hi - lo);
  };
}

export function lane({ boards, mark, line, glow = 0 }) {
  const s = new Shapes();
  const width = (LANE_HALF * 2) / BOARDS;
  for (let i = 0; i < BOARDS; i++) {
    const x = -LANE_HALF + i * width;
    // Short lengths keep fog and shading smooth over the long lane.
    for (let z = LANE_START; z < DECK_END; z += 2) s.floor(x, z, x + width, Math.min(z + 2, DECK_END), 0, boards[i % boards.length]);
  }
  s.floor(-LANE_HALF, -0.03, LANE_HALF, 0.03, 0.002, line, { glow });
  for (let i = -3; i <= 3; i++) {
    const x = i * width * 1.8;
    const z = 4.7 - Math.abs(i) * 0.28;
    s.add([[x - 0.035, 0.002, z, 0, 1, 0, mark], [x + 0.035, 0.002, z, 0, 1, 0, mark], [x, 0.002, z + 0.42, 0, 1, 0, mark]], [0, 1, 2], { glow });
  }
  for (const x of [-4, -3, -2, 2, 3, 4]) s.floor(x * 0.09 - 0.01, 2, x * 0.09 + 0.01, 2.09, 0.002, mark, { glow });
  return s;
}

// The parts every alley has: gutters, dividers, the pin deck's walls and the pit.
export function alley(s, { gutter, rim, wall, pit, floor, floorGlow = 0, rimGlow = 0, halfWidth = 7, approach = floor }) {
  for (const side of [-1, 1]) {
    const span = (a, b) => (side > 0 ? [a, b] : [-b, -a]);
    const strip = (a, b, z0, z1, y, colour, glow) => {
      const [x0, x1] = span(a, b);
      s.floor(x0, z0, x1, z1, y, colour, { glow });
    };
    strip(LANE_HALF, WALL_X, 0, DECK_END, -GUTTER_DEPTH, gutter);
    // A sloping inner face makes the gutter read as a channel.
    const [near, far] = [LANE_HALF * side, (LANE_HALF + 0.06) * side];
    const slope = [[near, 0, 0], [far, -GUTTER_DEPTH + 0.002, 0], [far, -GUTTER_DEPTH + 0.002, DECK_END], [near, 0, DECK_END]];
    s.add(slope.map(p => [...p, side * 0.7, 0.7, 0, gutter]), side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    s.box(0.07, 0.13, DECK_END, rim, { at: [side * (WALL_X + 0.035), -0.09, DECK_END / 2], glow: rimGlow });
    s.box(0.07, 0.85, PIT_END - HEADPIN_Z + 0.7, wall, { at: [side * (WALL_X + 0.035), -0.05, (PIT_END + HEADPIN_Z - 0.7) / 2] });
    for (let z = -4; z < 30; z += 2) strip(WALL_X + 0.07, halfWidth, z, z + 2, -0.002, z < 0 ? approach : floor, floorGlow);
    strip(LANE_HALF, WALL_X + 0.07, LANE_START, 0, -0.002, approach);
  }
  s.floor(-WALL_X, DECK_END, WALL_X, PIT_END, -PIT_DEPTH, pit);
  s.add([[-WALL_X, -PIT_DEPTH, PIT_END, 0, 0, -1, pit], [WALL_X, -PIT_DEPTH, PIT_END, 0, 0, -1, pit], [WALL_X, 0.8, PIT_END, 0, 0, -1, pit], [-WALL_X, 0.8, PIT_END, 0, 0, -1, pit]], [0, 1, 2, 0, 2, 3]);
  return s;
}

// The panel above the pins, which hides the pinsetter.
export function hood(s, colour, trim, { glow = 0, y = 0.72, height = 0.55 } = {}) {
  const z = HEADPIN_Z - 0.35;
  s.box(WALL_X * 2 + 0.28, height, 0.12, colour, { at: [0, y, z] });
  s.box(WALL_X * 2 + 0.34, 0.05, 0.16, trim, { at: [0, y - 0.02, z], glow });
  s.box(WALL_X * 2 + 0.34, 0.05, 0.16, trim, { at: [0, y + height, z], glow });
}

export const roundPin = (colour, options = {}) => new Shapes().lathe([[0, 0], ...refine(PIN_PROFILE)], 18, colour, options);

// Smooths the outline, and adds enough rings for painted stripes to keep crisp edges.
function refine(outline) {
  const rows = [];
  const slope = i => {
    const [y0, r0] = outline[Math.max(0, i - 1)];
    const [y1, r1] = outline[Math.min(outline.length - 1, i + 1)];
    return (r1 - r0) / (y1 - y0);
  };
  for (let i = 1; i < outline.length; i++) {
    const [y0, r0] = outline[i - 1];
    const [y1, r1] = outline[i];
    const n = Math.max(1, Math.round((y1 - y0) / 0.0085));
    const m0 = slope(i - 1) * (y1 - y0);
    const m1 = slope(i) * (y1 - y0);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const r = (2 * t ** 3 - 3 * t ** 2 + 1) * r0 + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * r1 + (t ** 3 - t ** 2) * m1;
      rows.push([y0 + (y1 - y0) * t, Math.max(0, r)]);
    }
  }
  rows.push(outline.at(-1));
  return rows;
}

export function roundBall(colour, holes, options = {}) {
  const s = new Shapes().ball(BALL_RADIUS, colour, { sides: 28, rings: 20, ...options });
  if (holes) for (const [a, b] of [[0.12, 0.2], [0.12, -0.2], [0.62, 0]]) {
    const x = Math.sin(b);
    const y = Math.cos(a) * Math.cos(b);
    const z = -Math.sin(a) * Math.cos(b);
    s.ball(0.0125, holes, { sides: 10, rings: 6, at: [x, y, z].map(v => v * (BALL_RADIUS - 0.004)) });
  }
  return s;
}

export function sweepBar(colour, trim) {
  return new Shapes().box(WALL_X * 2 - 0.04, 0.16, 0.05, colour, { at: [0, 0.02, 0] })
    .box(WALL_X * 2 - 0.04, 0.03, 0.055, trim, { at: [0, 0.085, 0] });
}
