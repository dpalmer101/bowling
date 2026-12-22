const SAMPLE = 90; // frames
const WARM_UP = 30; // the first frames after a change are often slow
const SLOW = 1 / 50; // seconds per frame
const LOW = 0.6;
const MIDDLE = 0.8;

// Lowers the drawing resolution on devices that cannot keep up.
export class Quality {
  constructor() { this.restart(); }

  restart() {
    this.scale = 1;
    this.done = false;
    this.samples = [];
  }

  measure(seconds) {
    if (this.done || this.samples.push(seconds) < SAMPLE) return;
    const typical = this.samples.slice(WARM_UP).sort((a, b) => a - b)[(SAMPLE - WARM_UP) / 2];
    this.samples = [];
    // Tries the lowest first, because frames wait for the screen and a small cut may not show any gain.
    if (this.scale === 1) {
      this.full = typical;
      if (typical > SLOW) this.scale = LOW;
      else this.done = true;
    } else if (this.scale === LOW) {
      this.scale = MIDDLE;
      if (typical > this.full * 0.9) {
        this.scale = 1; // something else sets the pace, such as a phone saving power
        this.done = true;
      }
    } else {
      if (typical > SLOW) this.scale = LOW;
      this.done = true;
    }
  }
}
