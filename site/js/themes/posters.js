import { PIN_PROFILE } from '../core/physics/dimensions.js';
import { rect, writing } from './lettering.js';

const RED = '#c8202f';
const INK = '#2a1a14';
const CREAM = '#fbf0d4';

const oval = (x, y, rx, ry = rx) => Array.from({ length: 20 }, (_, i) => [x + Math.cos(i * Math.PI / 10) * rx, y + Math.sin(i * Math.PI / 10) * ry]);
const pin = PIN_PROFILE.slice(1).map(([y1, r1], i) => {
  const [y0, r0] = PIN_PROFILE[i];
  return [[-r0, y0], [r0, y0], [r1, y1], [-r1, y1]].map(([x, y]) => [x * 1.6, y * 1.6 - 0.3]);
});

// Pictures are layers of [colour, ...outlines] around the middle of the poster, back to front.
export const POSTERS = [
  { paper: '#f3d9a0', title: 'WANTED', lines: ['FOR STANDING', 'AROUND ALL DAY'], art: [
    ['#fffaf0', ...pin], [RED, rect(-0.045, 0.1, 0.09, 0.02), rect(-0.045, 0.14, 0.09, 0.02)],
  ] },
  { paper: '#9ad9d2', title: 'BANANA SPLIT', lines: ['SERVED AS A', '7-10. SORRY.'], art: [
    ['#ffd23f', oval(0, 0, 0.36, 0.26)], ['#9ad9d2', oval(0, 0.12, 0.37, 0.24)], [INK, rect(-0.37, 0.04, 0.05, 0.08), rect(0.32, 0.04, 0.05, 0.08)],
  ] },
  { paper: '#ffcf56', title: 'SHOE HIRE', lines: ['THEY SMELLED', 'WHEN WE GOT THEM'], art: [
    [RED, oval(0.12, -0.12, 0.24, 0.12)], ['#fffaf0', rect(-0.26, -0.22, 0.24, 0.3)], [INK, rect(-0.28, -0.26, 0.64, 0.06)],
    ['#6fae4a', oval(-0.2, 0.18, 0.05), oval(-0.1, 0.25, 0.07), oval(0.04, 0.2, 0.05)],
  ] },
  { paper: CREAM, title: 'STAFF STAR', lines: ['THE MOP', 'NEVER LATE. OFTEN WET.'], art: [
    ['#ffd166', oval(0, 0, 0.3)], ['#8a5a2b', rect(-0.02, -0.1, 0.04, 0.42)],
    ['#fffaf0', ...[-2, 0, 2].map(i => oval(i * 0.05, -0.17, 0.035, 0.12))], ['#d5dde0', ...[-1, 1].map(i => oval(i * 0.05, -0.17, 0.035, 0.12))],
  ] },
  { paper: '#ff9d7a', title: 'LOST', lines: ['ONE MARBLE', 'QUITE HEAVY'], art: [
    ['#2b3a8c', oval(0, 0, 0.27)], [INK, oval(-0.02, 0.15, 0.028), oval(0.08, 0.14, 0.028), oval(0.04, 0.05, 0.028)],
  ] },
  { paper: '#bfe3f5', title: 'NO LIFEGUARD', lines: ['GUTTER BALLS SWIM', 'AT THEIR OWN RISK'], art: [
    [RED, oval(0, 0, 0.28)], ['#fffaf0', rect(-0.05, -0.28, 0.1, 0.56), rect(-0.28, -0.05, 0.56, 0.1)], ['#bfe3f5', oval(0, 0, 0.15)],
  ] },
];

// Hangs poster number `index` with its middle at `at`. `turn` is the wall's angle: 0 faces the foul line.
export function poster(s, index, [x, y, z], turn = 0) {
  const { paper, title, lines, art } = POSTERS[index % POSTERS.length];
  // Layers are almost flat, or seen from the side the front ones would slide out of line.
  const paint = (layer, colour, outlines) => {
    const gap = layer * 0.0015;
    const at = [x - Math.sin(turn) * gap, y, z - Math.cos(turn) * gap];
    for (const outline of outlines) s.cutout(outline, colour, { at, turn: [0, turn, 0], glow: 0.55 });
  };
  paint(0, INK, [rect(-0.54, -0.74, 1.08, 1.48)]);
  paint(1, paper, [rect(-0.5, -0.7, 1, 1.4)]);
  art.forEach(([colour, ...outlines], i) => paint(2 + i, colour, outlines));
  paint(2, RED, writing(title, 0.62, 0.2));
  paint(2, INK, [...writing(lines[0], -0.36, 0.11), ...writing(lines[1], -0.52, 0.11)]);
}
