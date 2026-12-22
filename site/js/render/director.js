import { DECK_END, HEADPIN_Z } from '../core/physics/dimensions.js';
import { toLaunch } from '../core/throws.js';
import { clamp, ease, mix } from '../util/math.js';

const START_Z = -2.7;
const EYE_Y = 1.6;
const LOOK_Y = -0.5; // low enough to keep the ball above the hint
const PIN_VIEW_Z = 15.95;

// Decides what the camera sees, from the state of the game.
export class Director {
  constructor(renderer) {
    this.renderer = renderer;
    this.time = 0;
    this.goalEye = [0, EYE_Y, START_Z];
    this.goalLook = [0, LOOK_Y, 7];
    this.frame = { eye: [...this.goalEye], look: [...this.goalLook], fov: 0.72 };
  }

  aimAt(eye, look) {
    this.goalEye = eye;
    this.goalLook = look;
  }

  behindBall(x, panel) {
    // The step-by-step panel would cover the ball, so look lower to lift it up the screen.
    this.aimAt([x * 0.6, EYE_Y, START_Z - (panel ? 0.5 : 0)], [x * 0.3, panel ? -1.5 : LOOK_Y, 7]);
  }

  follow(ball) {
    const z = clamp(ball.z - 2.6, START_Z, PIN_VIEW_Z);
    const near = ease((z - 8) / (PIN_VIEW_Z - 8));
    this.aimAt([mix(ball.x * 0.6, 0, near), mix(EYE_Y, 0.67, near), z], [mix(ball.x * 0.3, 0, near), mix(LOOK_Y, 0.2, near), mix(z + 9.7, HEADPIN_Z + 0.4, near)]);
  }

  wander(calm) {
    const t = calm ? 0 : this.time * 0.12;
    this.aimAt([Math.sin(t) * 0.9, 1.5 + Math.sin(t * 0.7) * 0.25, 9 + Math.sin(t * 0.5) * 5], [Math.sin(t * 0.6) * 0.5, 0.75, DECK_END]);
  }

  // Returns how quickly the camera should close the gap to its goal, per second.
  choose({ phase, clock, sim, calm }, panel) {
    if (phase === 'aim') { this.behindBall(sim.ball.x, panel); return 7; }
    if (phase === 'roll') { this.follow(sim.ball); return sim.ball.z > 14 ? 9 : 14; }
    if (phase === 'reveal') return 9;
    if (phase === 'reset') { if (clock > 1.5) this.behindBall(0, panel); return 6; }
    this.wander(calm);
    return 1.2;
  }

  draw(game, dt, { values, mode }) {
    if (!game.paused) this.time += dt;
    const { frame } = this;
    const close = 1 - Math.exp(-this.choose(game, mode === 'steps') * dt);
    for (let i = 0; i < 3; i++) {
      frame.eye[i] += (this.goalEye[i] - frame.eye[i]) * close;
      frame.look[i] += (this.goalLook[i] - frame.look[i]) * close;
    }
    frame.time = game.calm ? 0 : this.time;
    frame.calm = game.calm;
    frame.pins = game.sim.pins;
    frame.ball = game.sim.ball;
    frame.sweep = game.sweep;
    frame.burst = game.calm ? null : game.sinceCleared;
    frame.guide = game.phase === 'aim' ? toLaunch(values) : null;
    this.renderer.render(frame);
  }
}
