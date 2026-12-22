import { clamp } from '../util/math.js';
import { StepThrow, readSwipe } from '../core/throws.js';

const DRAG_LIMIT = 14; // pixels of upward travel before a drag becomes a swipe
const KEEP = 1000; // milliseconds of movement

// Turns pointer, keyboard and on-screen button input into throws. `onThrow` gets the finished throw.
export class Controls {
  constructor(surface, { onThrow, onSkip, onPause, blocked }) {
    this.surface = surface;
    this.enabled = false;
    this.steps = new StepThrow();
    this.mode = 'swipe'; // or 'steps', once the keyboard or the step buttons are used
    this.held = new Set();
    this.pointer = null;
    this.points = [];
    this.onThrow = onThrow;
    this.onSkip = onSkip;
    this.onPause = onPause;
    this.blocked = blocked; // returns true while something covers the lane

    surface.addEventListener('pointerdown', e => this.down(e));
    surface.addEventListener('pointermove', e => this.move(e));
    surface.addEventListener('pointerup', e => this.up(e));
    surface.addEventListener('pointercancel', e => { if (e.pointerId === this.pointer) this.pointer = null; });
    window.addEventListener('keydown', e => this.keyDown(e));
    window.addEventListener('keyup', e => this.held.delete(e.key));
    window.addEventListener('blur', () => this.held.clear());
  }

  get values() { return this.steps.values; }

  setButtons(only) {
    this.buttonsOnly = only;
    if (only) this.mode = 'steps';
  }

  enable() {
    this.enabled = true;
    this.pointer = null;
    this.steps.reset();
  }

  disable() {
    this.enabled = false;
    this.held.clear();
    this.pointer = null;
  }

  tick(dt) {
    if (!this.enabled || this.mode !== 'steps') return;
    const held = (this.held.has('ArrowRight') ? 1 : 0) - (this.held.has('ArrowLeft') ? 1 : 0);
    this.steps.tick(dt, held);
  }

  down(e) {
    if (e.button || this.pointer !== null) return;
    if (!this.enabled) { this.onSkip(); return; }
    this.surface.setPointerCapture?.(e.pointerId);
    if (this.buttonsOnly) return;
    this.pointer = e.pointerId;
    this.mode = 'swipe';
    this.points = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
    this.grab = { x: e.clientX, position: this.values.position, lowest: e.clientY };
  }

  move(e) {
    if (e.pointerId !== this.pointer || !this.enabled) return;
    // Browsers merge fast movements; the merged points are needed to measure the curve.
    const merged = e.getCoalescedEvents?.() ?? [];
    for (const p of merged.length ? merged : [e]) this.points.push({ x: p.clientX, y: p.clientY, t: p.timeStamp });
    while (this.points[0].t < e.timeStamp - KEEP) this.points.shift();
    this.grab.lowest = Math.max(this.grab.lowest, e.clientY);
    if (this.grab.lowest - e.clientY < DRAG_LIMIT) {
      const reach = Math.min(this.surface.clientWidth * 0.34, 170);
      this.values.position = clamp(this.grab.position + (e.clientX - this.grab.x) / reach, -1, 1);
    }
  }

  up(e) {
    if (e.pointerId !== this.pointer) return;
    this.pointer = null;
    if (!this.enabled) return;
    this.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const swipe = readSwipe(this.points, document.documentElement.clientHeight);
    if (swipe) this.onThrow({ position: this.values.position, ...swipe });
  }

  keyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || this.blocked()) return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault(); // or this same Escape press would close the pause dialog again
      if (!e.repeat) this.onPause();
      return;
    }
    // Leave Space and Enter alone when a button has the focus.
    const onButton = e.target instanceof Element && e.target.closest('button, input, a, summary');
    if (e.key === ' ' || e.key === 'Enter') {
      if (onButton) return;
      e.preventDefault();
      if (!e.repeat) this.press('confirm');
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.hold(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      this.press('back');
    }
  }

  hold(key) {
    if (!this.enabled) return;
    this.mode = 'steps';
    this.held.add(key);
  }

  press(action) {
    if (!this.enabled) { if (action === 'confirm') this.onSkip(); return; }
    if (this.mode !== 'steps') { this.mode = 'steps'; this.steps.reset(); return; }
    if (action === 'back') { this.steps.back(); return; }
    const throwing = this.steps.confirm();
    if (throwing) this.onThrow(throwing);
  }
}
