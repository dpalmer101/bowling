// A roll is stored as a bitmask of the pins still standing after it (bit 0 is pin 1), plus GUTTER if the
// ball left the lane. Everything else, from the score to split counts, is derived from that.
export const FULL = 0b1111111111;
export const GUTTER = 1 << 10;
export const FRAMES = 10;

export const count = mask => {
  let n = 0;
  for (let m = mask & FULL; m; m &= m - 1) n++;
  return n;
};
export const standing = roll => roll & FULL;
export const pinsIn = mask => Array.from({ length: 10 }, (_, i) => i + 1).filter(pin => mask & (1 << (pin - 1)));

const isTenth = index => index === FRAMES - 1;

// Adds the rack each roll was aimed at; clearing the pins in the tenth frame sets up a fresh one.
// `fresh` is needed as well as the rack: after a miss, ten pins stand but clearing them is a spare.
export function balls(frame) {
  let rack = FULL;
  let fresh = true;
  return frame.map(roll => {
    const after = standing(roll);
    const ball = { rack, fresh, after, down: count(rack) - count(after), gutter: Boolean(roll & GUTTER) };
    fresh = after === 0;
    rack = after || FULL;
    return ball;
  });
}

export function frameDone(frame, index) {
  if (!frame.length) return false;
  const cleared = standing(frame[0]) === 0 || (frame.length > 1 && standing(frame[1]) === 0);
  if (isTenth(index) && cleared) return frame.length === 3;
  return frame.length === 2 || cleared;
}

export const nextRack = frame => frame.length ? standing(frame.at(-1)) || FULL : FULL;

const AHEAD = new Map(); // pin index -> pins that touch it diagonally behind, or sit directly behind it
for (let row = 0, i = 0; row < 4; row++) {
  for (let k = 0; k <= row; k++, i++) {
    const behind = [];
    if (row < 3) behind.push(i + row + 1, i + row + 2);
    if (row < 2) behind.push(i + 2 * row + 4);
    AHEAD.set(i, behind);
  }
}

// The headpin is down, and a pin is missing either between those left or directly in front of two of them.
export function isSplit(mask) {
  if (mask & 1 || count(mask) < 2) return false;
  for (const [i, [left, right]] of AHEAD) {
    if (left && !(mask & (1 << i)) && mask & (1 << left) && mask & (1 << right)) return true;
  }
  let group = mask & -mask;
  for (let grown = 0; grown !== group;) {
    grown = group;
    for (const [i, behind] of AHEAD) {
      for (const j of behind) {
        const pair = (1 << i) | (1 << j);
        if ((mask & pair) === pair && group & pair) group |= pair;
      }
    }
  }
  return group !== mask;
}

const symbol = n => (n ? String(n) : '-');

function marksFor(frame) {
  return balls(frame).map(({ fresh, after, down }) => ({
    text: after ? symbol(down) : fresh ? 'X' : '/',
    split: fresh && isSplit(after),
  }));
}

// Running totals stay null until the bonus balls that decide them have been thrown.
export function scoreFrames(frames) {
  const downs = frames.map(f => balls(f).map(b => b.down));
  const flat = downs.flat();
  let start = 0;
  let total = 0;
  return frames.map((frame, i) => {
    let score = null;
    if (frameDone(frame, i)) {
      const cleared = standing(frame.at(-1)) === 0;
      const needed = isTenth(i) ? frame.length : cleared ? 3 : 2;
      const used = flat.slice(start, start + needed);
      if (used.length === needed) score = used.reduce((a, b) => a + b, 0);
    }
    start += frame.length;
    total = score === null || total === null ? null : total + score;
    return { marks: marksFor(frame), score, total };
  });
}

export const gameDone = frames => frames.length === FRAMES && frames.every(frameDone);
export const currentScore = frames => scoreFrames(frames).findLast(f => f.total !== null)?.total ?? 0;

// Guards saved and imported data, which anyone can edit.
export function validFrames(frames) {
  if (!Array.isArray(frames) || frames.length !== FRAMES) return false;
  let unfinished = false;
  return frames.every((frame, index) => {
    if (!Array.isArray(frame) || (unfinished && frame.length)) return false;
    const played = [];
    for (const roll of frame) {
      if (!Number.isInteger(roll) || roll < 0 || roll > (FULL | GUTTER)) return false;
      const rack = nextRack(played);
      if (frameDone(played, index) || standing(roll) & ~rack) return false;
      if (roll & GUTTER && standing(roll) !== rack) return false;
      played.push(roll);
    }
    if (!frameDone(frame, index)) unfinished = true;
    return true;
  });
}
