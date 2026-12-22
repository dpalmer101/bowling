import { ease } from '../util/math.js';
import { DECK_END, HEADPIN_Z } from './physics/dimensions.js';
import { STEP, Sim } from './physics/sim.js';
import { FULL, balls } from './rules/frames.js';
import { recordBall, turn } from './rules/match.js';
import { toLaunch } from './throws.js';

const SLOW_MOTION = { from: 0.03, to: 0.5, rate: 0.35 };
const REVEAL = 0.9;
const CELEBRATE = 1.6;
const RESET = 2.1;
const SWAP = 1.2; // when the pinsetter has cleared the old pins
const LIFT = 0.8;
const SWEEP_Z = HEADPIN_Z - 0.28;

// Runs a match: aim, roll, reveal the result, reset the pins. Has no knowledge of the screen or the input.
// `on` receives: turn, thrown, impact, result, reset and over.
export class Game {
  constructor(on) {
    this.on = on;
    this.calm = false;
    this.speedUp = 1; // tests use this to play quickly
    this.leave();
  }

  play(match) {
    this.match = match;
    this.paused = false;
    this.nextTurn();
  }

  leave() {
    this.match = null;
    this.paused = false;
    this.setRack(new Sim());
    this.enter('idle');
  }

  enter(phase) {
    this.phase = phase;
    this.clock = 0;
  }

  setRack(sim) {
    this.sim = sim;
    this.sweep = null;
    this.sinceCleared = null;
  }

  nextTurn() {
    const now = turn(this.match);
    if (!now) {
      this.setRack(new Sim());
      this.enter('over');
      this.on.over(this.match);
      return;
    }
    this.setRack(new Sim({ rack: now.rack, bumpers: this.match.players[now.player].bumpers }));
    this.enter('aim');
    this.on.turn(now);
  }

  aimFrom(throwing) {
    if (this.phase === 'aim') this.sim.ball.x = toLaunch(throwing).x;
  }

  throwBall(throwing) {
    if (this.phase !== 'aim' || this.paused) return;
    const launch = toLaunch(throwing);
    this.launch = launch;
    this.sim.throw(launch);
    this.owed = 0;
    this.enter('roll');
    this.on.thrown(launch);
  }

  skip() {
    if (this.phase === 'reveal' && this.clock > 0.25) this.clock = CELEBRATE;
    else if (this.phase === 'reset') this.clock = Math.max(this.clock, SWAP + 0.4);
  }

  tick(seconds) {
    if (this.paused) return;
    const dt = seconds * this.speedUp;
    this.clock += dt;
    if (this.sinceCleared !== null) this.sinceCleared += dt;
    if (this.phase === 'roll') this.roll(dt);
    else if (this.phase === 'reveal' && this.clock >= (this.standing ? REVEAL : CELEBRATE)) {
      this.enter('reset');
      this.on.reset?.();
    } else if (this.phase === 'reset') this.reset();
  }

  roll(dt) {
    const { sim } = this;
    const since = sim.reachedPins === null ? 0 : sim.time - sim.reachedPins;
    const slow = !this.calm && !sim.gutter && since > SLOW_MOTION.from && since < SLOW_MOTION.to;
    this.owed += dt * (slow ? SLOW_MOTION.rate : 1);
    for (; this.owed >= STEP && sim.phase === 'rolling'; this.owed -= STEP) sim.step();
    for (const event of sim.events) this.on.impact?.(event);
    sim.events.length = 0;
    if (sim.phase === 'done') this.score();
  }

  score() {
    const now = turn(this.match);
    const standing = this.sim.standing() & now.rack;
    this.standing = standing;
    this.next = recordBall(this.match, { standing, gutter: this.sim.gutter !== 0, launch: this.launch });
    const ball = balls(this.match.players[now.player].frames[now.frame]).at(-1);
    const kind = standing ? (ball.gutter ? 'gutter' : 'pins') : ball.fresh ? 'strike' : 'spare';
    if (!standing) this.sinceCleared = 0;
    this.enter('reveal');
    this.on.result({ ...now, ...ball, standing, kind });
  }

  // Lifts the standing pins, sweeps the rest away, then lowers the next rack.
  reset() {
    const t = this.clock;
    if (t < SWAP) {
      const z = SWEEP_Z + ease((t - 0.65) / 0.5) * (DECK_END - SWEEP_Z);
      this.sweep = { y: 0.75 * (1 - ease(t / 0.3)), z };
      this.sim.pins.forEach((pin, i) => {
        if (this.standing & (1 << i)) pin.lift = LIFT * ease((t - 0.25) / 0.4);
        else if (t > 0.65) pin.z = Math.max(pin.z, z + 0.05);
        if (pin.z > DECK_END) pin.gone = true;
      });
      return;
    }
    if (this.sim.phase === 'done') {
      this.sim = new Sim({ rack: this.next?.rack ?? FULL });
      this.sim.ball.gone = true;
    }
    this.sweep = { y: 0.75 * ease((t - 1.65) / 0.3), z: DECK_END - ease((t - SWAP) / 0.4) * (DECK_END - SWEEP_Z) };
    for (const pin of this.sim.pins) pin.lift = LIFT * (1 - ease((t - 1.3) / 0.45));
    if (t >= RESET) this.nextTurn();
  }
}
