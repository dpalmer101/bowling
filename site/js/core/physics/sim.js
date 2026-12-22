import {
  BALL_RADIUS, DECK_END, GUTTER_DEPTH, GUTTER_WIDTH, HEADPIN_Z, LANE_HALF, PIN_COM, PIN_SPOTS, PIT_DEPTH, PIT_END, WALL_X,
} from './dimensions.js';

export const STEP = 1 / 480;
const ITERATIONS = 6;
const G = 9.81;

const BALL_MASS = 7.2;
const PIN_MASS = 1.53;
const PIN_SPIN_INERTIA = 0.0018;
const PIN_TILT_INERTIA = 0.0115;

// Each pin collides as a stack of spheres [height, radius], plus points round its flat base.
const SPHERES = [
  [0.05, 0.0455], [0.082, 0.056], [0.114, 0.0605], [0.15, 0.056], [0.186, 0.0425],
  [0.222, 0.0292], [0.258, 0.0232], [0.3, 0.0275], [0.3475, 0.0325],
];
const PIN_REACH = 0.47; // two pins further apart than this cannot touch
const BASE_RADIUS = 0.0257;
const BASE_POINTS = Array.from({ length: 8 }, (_, i) => [
  Math.round(Math.cos(i * Math.PI / 4) * 1e6) / 1e6 * BASE_RADIUS,
  Math.round(Math.sin(i * Math.PI / 4) * 1e6) / 1e6 * BASE_RADIUS,
]);

const BALL_PIN = { bounce: 0.65, grip: 0.12 };
const PIN_PIN = { bounce: 0.8, grip: 0.12 };
const PIN_FLOOR = { bounce: 0.35, grip: 0.32 };
const PIN_WALL = { bounce: 0.7, grip: 0.2 };
const PIN_PIT = { bounce: 0.05, grip: 0.9 };

// Oil covers the first part of the lane, so a spinning ball slides first and hooks late.
const OIL_END = 11;
const OIL_GRIP = 0.05;
const DRY_GRIP = 0.3;
const MAX_SPIN = 45;

const SETTLE_LIMIT = 5;
const HARD_LIMIT = 16;

const body = (mass, spin, tilt) => ({
  x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
  ux: 0, uy: 1, uz: 0, // the pin's own long axis in world space
  im: 1 / mass, is: 1 / spin, it: 1 / tilt,
  awake: false, still: 0, gone: false, sunk: false, lift: 0, spheres: new Float64Array(SPHERES.length * 3),
});

// A fallen pin that is barely rolling will not knock anything else over.
const settled = p => p.gone || !p.awake || (p.uy < 0.4 && p.vx ** 2 + p.vy ** 2 + p.vz ** 2 < 0.12);

function turnBody(b, dt) {
  const { qx, qy, qz, qw } = b;
  const hx = b.wx * dt / 2;
  const hy = b.wy * dt / 2;
  const hz = b.wz * dt / 2;
  b.qx = qx + hx * qw + hy * qz - hz * qy;
  b.qy = qy + hy * qw + hz * qx - hx * qz;
  b.qz = qz + hz * qw + hx * qy - hy * qx;
  b.qw = qw - hx * qx - hy * qy - hz * qz;
  const n = 1 / Math.sqrt(b.qx * b.qx + b.qy * b.qy + b.qz * b.qz + b.qw * b.qw);
  b.qx *= n; b.qy *= n; b.qz *= n; b.qw *= n;
  b.ux = 2 * (b.qx * b.qy - b.qw * b.qz);
  b.uy = 1 - 2 * (b.qx * b.qx + b.qz * b.qz);
  b.uz = 2 * (b.qy * b.qz + b.qw * b.qx);
}

function push(b, jx, jy, jz, rx, ry, rz) {
  b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im;
  const tx = ry * jz - rz * jy;
  const ty = rz * jx - rx * jz;
  const tz = rx * jy - ry * jx;
  const along = (tx * b.ux + ty * b.uy + tz * b.uz) * (b.is - b.it);
  b.wx += tx * b.it + b.ux * along;
  b.wy += ty * b.it + b.uy * along;
  b.wz += tz * b.it + b.uz * along;
}

// How easily an impulse along n at offset r moves the body.
function ease(b, rx, ry, rz, nx, ny, nz) {
  const tx = ry * nz - rz * ny;
  const ty = rz * nx - rx * nz;
  const tz = rx * ny - ry * nx;
  const along = tx * b.ux + ty * b.uy + tz * b.uz;
  return b.im + b.it * (tx * tx + ty * ty + tz * tz) + (b.is - b.it) * along * along;
}

const emptyContact = () => ({
  a: null, b: null, nx: 0, ny: 0, nz: 0, sx: 0, sy: 0, sz: 0, tx: 0, ty: 0, tz: 0,
  ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, grip: 0, target: 0, mn: 0, ms: 0, mt: 0, jn: 0, js: 0, jt: 0,
});

export class Sim {
  constructor({ rack = 1023, bumpers = false } = {}) {
    this.bumpers = bumpers;
    this.time = 0;
    this.phase = 'ready';
    this.reachedPins = null;
    this.gutter = 0; // -1 or 1 once the ball drops into that side
    this.events = [];
    this.contacts = [];
    this.used = 0;
    this.ball = body(BALL_MASS, 0.4 * BALL_MASS * BALL_RADIUS ** 2, 0.4 * BALL_MASS * BALL_RADIUS ** 2);
    this.ball.y = BALL_RADIUS;
    this.ball.awake = true;
    this.pins = PIN_SPOTS.map(([x, z], i) => {
      const p = body(PIN_MASS, PIN_SPIN_INERTIA, PIN_TILT_INERTIA);
      p.x = x; p.y = PIN_COM; p.z = z;
      p.gone = !(rack & (1 << i));
      this.placeSpheres(p);
      return p;
    });
  }

  // spin runs from -1 (hooks left) to 1 (hooks right).
  throw({ x = 0, angle = 0, speed = 8, spin = 0 }) {
    const b = this.ball;
    b.x = x; b.z = 0;
    b.vx = Math.sin(angle) * speed;
    b.vz = Math.cos(angle) * speed;
    // Released sliding, with less forward roll than a true roll.
    b.wx = 0.6 * b.vz / BALL_RADIUS;
    // The square root keeps gentle spin easy to control, while full spin crosses the whole lane.
    b.wz = -0.6 * b.vx / BALL_RADIUS - spin * Math.sqrt(Math.abs(spin)) * MAX_SPIN;
    this.phase = 'rolling';
  }

  placeSpheres(p) {
    for (let i = 0; i < SPHERES.length; i++) {
      const h = SPHERES[i][0] - PIN_COM;
      p.spheres[i * 3] = p.x + p.ux * h;
      p.spheres[i * 3 + 1] = p.y + p.uy * h;
      p.spheres[i * 3 + 2] = p.z + p.uz * h;
    }
  }

  emit(type, strength, x) {
    if (this.events.length < 40) this.events.push({ type, strength, x });
  }

  // The normal points from b (or the world) towards a.
  touch(a, b, nx, ny, nz, px, py, pz, depth, { bounce, grip }) {
    if (a !== this.ball && !a.awake) { a.awake = true; a.still = 0; }
    if (b && !b.awake) { b.awake = true; b.still = 0; }
    const c = this.contacts[this.used] ??= emptyContact();
    this.used++;
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.grip = grip;
    c.ax = px - a.x; c.ay = py - a.y; c.az = pz - a.z;
    if (b) { c.bx = px - b.x; c.by = py - b.y; c.bz = pz - b.z; }
    // Any two directions at right angles to the normal, for friction.
    if (Math.abs(ny) > 0.7) {
      const l = 1 / Math.sqrt(ny * ny + nz * nz);
      c.sx = 0; c.sy = nz * l; c.sz = -ny * l;
    } else {
      const l = 1 / Math.sqrt(nx * nx + nz * nz);
      c.sx = nz * l; c.sy = 0; c.sz = -nx * l;
    }
    c.tx = ny * c.sz - nz * c.sy; c.ty = nz * c.sx - nx * c.sz; c.tz = nx * c.sy - ny * c.sx;
    const both = (x, y, z) => 1 / (ease(a, c.ax, c.ay, c.az, x, y, z) + (b ? ease(b, c.bx, c.by, c.bz, x, y, z) : 0));
    c.mn = both(nx, ny, nz);
    c.ms = both(c.sx, c.sy, c.sz);
    c.mt = both(c.tx, c.ty, c.tz);
    c.jn = c.js = c.jt = 0;
    const approach = this.slip(c, nx, ny, nz);
    c.target = Math.min(1.5, Math.max(0, depth - 0.0006) * 0.12 / STEP);
    if (approach < -0.35) c.target = Math.max(c.target, -bounce * approach);
    return approach;
  }

  slip(c, x, y, z) {
    const { a, b } = c;
    let v = (a.vx + a.wy * c.az - a.wz * c.ay) * x + (a.vy + a.wz * c.ax - a.wx * c.az) * y + (a.vz + a.wx * c.ay - a.wy * c.ax) * z;
    if (b) v -= (b.vx + b.wy * c.bz - b.wz * c.by) * x + (b.vy + b.wz * c.bx - b.wx * c.bz) * y + (b.vz + b.wx * c.by - b.wy * c.bx) * z;
    return v;
  }

  hit(c, j, x, y, z) {
    push(c.a, j * x, j * y, j * z, c.ax, c.ay, c.az);
    if (c.b) push(c.b, -j * x, -j * y, -j * z, c.bx, c.by, c.bz);
  }

  rollBall() {
    const b = this.ball;
    if (b.gone) return;
    const deck = b.z < DECK_END;
    if (this.gutter) {
      const centre = this.gutter * (LANE_HALF + GUTTER_WIDTH / 2);
      b.vx += ((centre - b.x) * 60 - b.vx * 9) * STEP;
      const floor = (deck ? -GUTTER_DEPTH : -PIT_DEPTH) + BALL_RADIUS;
      b.vy -= G * STEP;
      if (b.y <= floor && b.vy < 0) { b.vy = 0; b.y = floor; }
      b.wx = b.vz / BALL_RADIUS;
      b.wz = -b.vx / BALL_RADIUS;
    } else if (deck) {
      b.vy = 0;
      b.y = BALL_RADIUS;
      const sx = b.vx + b.wz * BALL_RADIUS;
      const sz = b.vz - b.wx * BALL_RADIUS;
      const slip = Math.sqrt(sx * sx + sz * sz);
      if (slip > 1e-6) {
        const grip = b.z < OIL_END ? OIL_GRIP : DRY_GRIP;
        // 3.5/m is how fast a unit impulse at the contact point removes slip from a solid sphere.
        const j = Math.min(grip * G * STEP * BALL_MASS, slip * BALL_MASS / 3.5);
        push(b, -j * sx / slip, 0, -j * sz / slip, 0, -BALL_RADIUS, 0);
      }
      if (Math.abs(b.x) > LANE_HALF - (this.bumpers ? BALL_RADIUS : 0)) {
        const side = Math.sign(b.x);
        if (this.bumpers) {
          b.x = side * (LANE_HALF - BALL_RADIUS);
          if (b.vx * side > 0) {
            this.emit('bumper', Math.abs(b.vx), b.x);
            b.vx *= -0.7;
            b.wz *= -0.3;
          }
        } else {
          this.gutter = side;
          this.emit('gutter', b.vz, b.x);
        }
      }
    } else {
      b.vy -= G * STEP;
      if (b.y < BALL_RADIUS - PIT_DEPTH) { b.y = BALL_RADIUS - PIT_DEPTH; b.vy = 0; b.vx *= 0.99; b.vz *= 0.99; }
    }
    if (b.z > PIT_END - BALL_RADIUS) {
      b.gone = true;
      this.emit('pit', b.vz, b.x);
    }
  }

  pinAgainstWorld(p) {
    const floorAt = (x, z) => (z > DECK_END ? -PIT_DEPTH : Math.abs(x) > LANE_HALF ? -GUTTER_DEPTH : 0);
    const surface = p.z > DECK_END ? PIN_PIT : PIN_FLOOR;
    for (let i = 0; i < SPHERES.length; i++) {
      const r = SPHERES[i][1];
      const x = p.spheres[i * 3];
      const y = p.spheres[i * 3 + 1];
      const z = p.spheres[i * 3 + 2];
      const side = Math.sign(x);
      const floor = floorAt(x, z);
      // The end of the deck and the sides of the lane are walls to a pin that has dropped below them.
      const end = y < (Math.abs(x) > LANE_HALF ? -GUTTER_DEPTH : 0) ? r + DECK_END - z : 0;
      const edge = y < 0 && z < DECK_END ? r + LANE_HALF - Math.abs(x) : 0;
      const atEnd = end > 0 && end < 2 * r;
      const atEdge = !atEnd && edge > 0 && edge < 2 * r;
      if (atEnd) this.touch(p, null, 0, 0, 1, x, y, DECK_END, end, PIN_PIT);
      if (atEdge) this.touch(p, null, side, 0, 0, side * LANE_HALF, y, z, edge, PIN_FLOOR);
      if (y - r < floor && (y > floor || !(atEnd || atEdge))) {
        const speed = this.touch(p, null, 0, 1, 0, x, floor, z, floor - y + r, surface);
        if (speed < -1.2) this.emit('floor', -speed, x);
      }
      if (Math.abs(x) + r > WALL_X) {
        const speed = this.touch(p, null, -side, 0, 0, side * WALL_X, y, z, Math.abs(x) + r - WALL_X, PIN_WALL);
        if (speed < -1) this.emit('wall', -speed, x);
      }
      if (z + r > PIT_END) this.touch(p, null, 0, 0, -1, x, y, PIT_END, z + r - PIT_END, PIN_PIT);
    }
    // World positions of the pin's local x and z axes, to place the base points.
    const { qx, qy, qz, qw } = p;
    const xx = 1 - 2 * (qy * qy + qz * qz);
    const xy = 2 * (qx * qy + qw * qz);
    const xz = 2 * (qx * qz - qw * qy);
    const zx = 2 * (qx * qz + qw * qy);
    const zy = 2 * (qy * qz - qw * qx);
    const zz = 1 - 2 * (qx * qx + qy * qy);
    for (const [a, b] of BASE_POINTS) {
      const x = p.x - p.ux * PIN_COM + xx * a + zx * b;
      const y = p.y - p.uy * PIN_COM + xy * a + zy * b;
      const z = p.z - p.uz * PIN_COM + xz * a + zz * b;
      const floor = floorAt(x, z);
      if (y < floor && y > floor - 0.03) this.touch(p, null, 0, 1, 0, x, floor, z, floor - y, surface);
    }
  }

  ballAgainstPin(p) {
    const b = this.ball;
    if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 > 0.12) return;
    let best = 0;
    let at = -1;
    for (let i = 0; i < SPHERES.length; i++) {
      const dx = b.x - p.spheres[i * 3];
      const dy = b.y - p.spheres[i * 3 + 1];
      const dz = b.z - p.spheres[i * 3 + 2];
      const depth = BALL_RADIUS + SPHERES[i][1] - Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (depth > best) { best = depth; at = i; }
    }
    if (at < 0) return;
    const dx = b.x - p.spheres[at * 3];
    const dy = b.y - p.spheres[at * 3 + 1];
    const dz = b.z - p.spheres[at * 3 + 2];
    const n = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
    const r = SPHERES[at][1];
    const speed = this.touch(b, p, dx * n, dy * n, dz * n,
      p.spheres[at * 3] + dx * n * r, p.spheres[at * 3 + 1] + dy * n * r, p.spheres[at * 3 + 2] + dz * n * r, best, BALL_PIN);
    if (speed < -0.5) this.emit('hit', -speed, p.x);
  }

  pinAgainstPin(p, q) {
    if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 > PIN_REACH ** 2) return;
    let best = 0;
    let pi = -1;
    let qi = -1;
    for (let i = 0; i < SPHERES.length; i++) {
      const x = p.spheres[i * 3];
      const y = p.spheres[i * 3 + 1];
      const z = p.spheres[i * 3 + 2];
      for (let k = 0; k < SPHERES.length; k++) {
        const reach = SPHERES[i][1] + SPHERES[k][1];
        const dx = x - q.spheres[k * 3];
        const dy = y - q.spheres[k * 3 + 1];
        const dz = z - q.spheres[k * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= reach * reach) continue;
        const depth = reach - Math.sqrt(d2);
        if (depth > best) { best = depth; pi = i; qi = k; }
      }
    }
    if (pi < 0) return;
    let dx = p.spheres[pi * 3] - q.spheres[qi * 3];
    const dy = p.spheres[pi * 3 + 1] - q.spheres[qi * 3 + 1];
    const dz = p.spheres[pi * 3 + 2] - q.spheres[qi * 3 + 2];
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-9) { dx = 1; d = 1; }
    const r = SPHERES[qi][1];
    const speed = this.touch(p, q, dx / d, dy / d, dz / d,
      q.spheres[qi * 3] + dx / d * r, q.spheres[qi * 3 + 1] + dy / d * r, q.spheres[qi * 3 + 2] + dz / d * r, best, PIN_PIN);
    if (speed < -0.8) this.emit('clack', -speed, p.x);
  }

  solve() {
    for (let n = 0; n < ITERATIONS; n++) {
      for (let i = 0; i < this.used; i++) {
        const c = this.contacts[i];
        const jn = Math.max(0, c.jn + (c.target - this.slip(c, c.nx, c.ny, c.nz)) * c.mn);
        this.hit(c, jn - c.jn, c.nx, c.ny, c.nz);
        c.jn = jn;
        const limit = c.grip * jn;
        const js = Math.max(-limit, Math.min(limit, c.js - this.slip(c, c.sx, c.sy, c.sz) * c.ms));
        this.hit(c, js - c.js, c.sx, c.sy, c.sz);
        c.js = js;
        const jt = Math.max(-limit, Math.min(limit, c.jt - this.slip(c, c.tx, c.ty, c.tz) * c.mt));
        this.hit(c, jt - c.jt, c.tx, c.ty, c.tz);
        c.jt = jt;
      }
    }
  }

  step() {
    if (this.phase !== 'rolling') return;
    this.time += STEP;
    const { ball, pins } = this;
    this.rollBall();
    this.used = 0;
    if (this.reachedPins === null && (ball.gone || ball.z > HEADPIN_Z - 0.4)) this.reachedPins = this.time;

    if (this.reachedPins !== null) {
      for (const p of pins) if (p.awake && !p.gone) p.vy -= G * STEP;
      for (let i = 0; i < 10; i++) {
        const p = pins[i];
        if (p.gone) continue;
        if (!ball.gone && !this.gutter) this.ballAgainstPin(p);
        for (let k = i + 1; k < 10; k++) {
          const q = pins[k];
          if (!q.gone && (p.awake || q.awake)) this.pinAgainstPin(p, q);
        }
      }
      for (const p of pins) if (p.awake && !p.gone) this.pinAgainstWorld(p);
      this.solve();
      for (const p of pins) if (p.awake && !p.gone) this.movePin(p);
    }

    if (!ball.gone) {
      ball.x += ball.vx * STEP; ball.y += ball.vy * STEP; ball.z += ball.vz * STEP;
      turnBody(ball, STEP);
    }
    this.checkSettled();
  }

  movePin(p) {
    const drag = 1 - 0.5 * STEP;
    p.wx *= drag; p.wy *= drag; p.wz *= drag;
    p.x += p.vx * STEP; p.y += p.vy * STEP; p.z += p.vz * STEP;
    // Other pins can still throw a fallen one upwards, so once it is down it is held down.
    p.sunk ||= p.y < 0 && (p.z > DECK_END || Math.abs(p.x) > LANE_HALF);
    if (p.sunk && p.y > 0) { p.y = 0; p.vy = Math.min(0, p.vy); }
    turnBody(p, STEP);
    this.placeSpheres(p);
    const motion = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz + 0.02 * (p.wx * p.wx + p.wy * p.wy + p.wz * p.wz);
    p.still = motion < 0.004 ? p.still + STEP : 0;
    if (p.still > 0.35) {
      p.awake = false;
      p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0;
    }
  }

  checkSettled() {
    if (this.time > HARD_LIMIT) { this.phase = 'done'; return; }
    if (this.reachedPins === null) return;
    const since = this.time - this.reachedPins;
    if (since < 1 || !(this.ball.gone || this.ball.z > DECK_END)) return;
    if (since > SETTLE_LIMIT || this.pins.every(settled)) this.phase = 'done';
  }

  standing() {
    return this.pins.reduce((mask, p, i) =>
      (!p.gone && p.uy > 0.94 && p.y > PIN_COM - 0.02 && p.z < DECK_END ? mask | (1 << i) : mask), 0);
  }

  // Plays the throw to the end at once, for tests and tuning.
  finish() {
    while (this.phase === 'rolling') this.step();
    return { standing: this.standing(), gutter: this.gutter !== 0 };
  }
}
