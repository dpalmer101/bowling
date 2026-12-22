import { FULL, frameDone, nextRack } from '../../site/js/core/rules/frames.js';

// Knocks down `n` pins, always leaving the lowest-numbered ones standing.
export function leave(rack, n) {
  let mask = rack;
  for (let bit = 1 << 9; n > 0; bit >>= 1) if (mask & bit) { mask &= ~bit; n--; }
  return mask;
}

export function framesFrom(downs) {
  const frames = Array.from({ length: 10 }, () => []);
  let f = 0;
  for (const n of downs) {
    frames[f].push(leave(nextRack(frames[f]), n));
    if (frameDone(frames[f], f)) f++;
  }
  return frames;
}

export const mask = (...pins) => pins.reduce((m, p) => m | (1 << (p - 1)), 0);
export { FULL };
