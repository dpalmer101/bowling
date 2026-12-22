import { clamp } from '../util/math.js';

export const MAX_X = 0.4; // metres from the middle of the lane
export const MAX_ANGLE = 0.045; // radians
export const SPEED_RANGE = [5, 11]; // metres per second

// Inputs all produce the same shape: position, direction and spin from -1 to 1, power from 0 to 1.
export const toLaunch = ({ position, direction, power, spin }) => ({
  x: clamp(position, -1, 1) * MAX_X,
  angle: clamp(direction, -1, 1) * MAX_ANGLE,
  speed: SPEED_RANGE[0] + clamp(power, 0, 1) * (SPEED_RANGE[1] - SPEED_RANGE[0]),
  spin: clamp(spin, -1, 1),
});

const WOBBLE = 0.012; // fingers rarely move in one direction only; of the screen height
const MIN_LENGTH = 0.09; // of the screen height
const SLOWEST = 0.0005; // screen heights per millisecond
const FASTEST = 0.0032;
const AIM_GAIN = 0.11 / MAX_ANGLE;
const CURVE_GAIN = 7;
const CURVE_IGNORED = 0.018; // nobody swipes perfectly straight

// Takes [{ x, y, t }] in pixels and milliseconds. Returns null if it was not a throw.
export function readSwipe(points, height) {
  if (points.length < 2) return null;
  const end = points.at(-1);
  // Only the final upward stroke counts, so pulling back first or repositioning is ignored.
  const wobble = height * WOBBLE;
  let start = points.length - 1;
  let lowest = end.y;
  for (let i = start; i >= 0 && points[i].y > lowest - wobble && end.t - points[i].t < 700; i--) lowest = Math.max(lowest, points[i].y);
  while (start > 0 && points[start].y < lowest - wobble) start--;
  const stroke = points.slice(start);
  const from = stroke[0];
  const dx = end.x - from.x;
  const dy = from.y - end.y;
  const length = Math.hypot(dx, dy);
  const time = Math.max(1, end.t - from.t);
  const pace = length / height / time;
  if (dy < MIN_LENGTH * height || Math.abs(dx) > dy * 1.2 || pace < SLOWEST) return null;

  // The furthest the path strays from a straight line gives the spin.
  let bow = 0;
  let widest = from;
  for (const p of stroke) {
    const off = ((p.x - from.x) * dy + (p.y - from.y) * dx) / length;
    if (Math.abs(off) > Math.abs(bow)) { bow = off; widest = p; }
  }
  const curve = bow / length;
  const curved = Math.abs(curve) > CURVE_IGNORED;
  // A curved swipe sets off in the direction it started, not towards where it finished.
  const [ax, ay] = curved ? [widest.x - from.x, from.y - widest.y] : [dx, dy];
  return {
    direction: clamp(Math.atan2(ax, ay) * AIM_GAIN, -1, 1),
    power: clamp((pace - SLOWEST) / (FASTEST - SLOWEST), 0, 1),
    spin: curved ? clamp(-(curve - Math.sign(curve) * CURVE_IGNORED) * CURVE_GAIN, -1, 1) : 0,
  };
}

export const STEPS = ['position', 'direction', 'power', 'spin'];
const HOLD_RATE = { position: 0.8, direction: 0.55, power: 0.6, spin: 1.1 };
const TIMER_PERIOD = { power: 1.9, spin: 2.6 };

const wave = t => 1 - Math.abs(((t % 1) * 2) - 1); // 0 to 1 and back

// Sets the four parts of a throw one at a time, for the keyboard and the on-screen buttons.
export class StepThrow {
  constructor({ timed = true } = {}) {
    this.timed = timed;
    this.values = { position: 0, direction: 0, power: 0.55, spin: 0 };
    this.reset();
  }

  // Position and direction carry over, because players usually make small changes between balls.
  reset() {
    this.index = 0;
    this.clock = 0;
    this.values.power = 0.55;
    this.values.spin = 0;
  }

  get step() { return STEPS[this.index]; }

  get moving() { return this.timed && this.step in TIMER_PERIOD; }

  // `held` is -1, 0 or 1.
  tick(dt, held) {
    const { step, values } = this;
    if (this.moving) {
      this.clock += dt;
      const w = wave(this.clock / TIMER_PERIOD[step] + (step === 'spin' ? 0.25 : 0));
      values[step] = step === 'spin' ? w * 2 - 1 : w;
    } else if (held) {
      values[step] = clamp(values[step] + held * HOLD_RATE[step] * dt, step === 'power' ? 0 : -1, 1);
    }
  }

  // Returns the finished throw after the last step, otherwise null.
  confirm() {
    if (this.index < STEPS.length - 1) {
      this.index++;
      this.clock = 0;
      return null;
    }
    // The middle of the spin meter is forgiving, so a straight ball is possible.
    const spin = Math.abs(this.values.spin) < 0.08 ? 0 : this.values.spin;
    return { ...this.values, spin };
  }

  back() {
    if (!this.index) return;
    this.index--;
    this.clock = 0;
  }
}
