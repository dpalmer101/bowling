// Regulation sizes, in metres. x runs across the lane, y up, and z from the foul line towards the pins.
export const LANE_HALF = 0.527;
export const GUTTER_WIDTH = 0.235;
export const GUTTER_DEPTH = 0.09;
export const WALL_X = LANE_HALF + GUTTER_WIDTH;
export const HEADPIN_Z = 18.288;
export const DECK_END = HEADPIN_Z + 1.05;
export const PIT_END = DECK_END + 0.9;
export const PIT_DEPTH = 0.3;
export const BALL_RADIUS = 0.108;
export const PIN_COM = 0.147; // height of a pin's centre of mass

const SPACING = 0.3048;
const ROW = SPACING * Math.sqrt(3) / 2;
export const PIN_SPOTS = [];
for (let row = 0; row < 4; row++) {
  for (let k = 0; k <= row; k++) PIN_SPOTS.push([(k - row / 2) * SPACING, HEADPIN_Z + row * ROW]);
}

// Pin outline as [height, radius], shared by the collision shape and the drawn mesh.
export const PIN_PROFILE = [
  [0, 0.0257], [0.019, 0.0358], [0.057, 0.0498], [0.086, 0.0575], [0.114, 0.0605], [0.149, 0.0565],
  [0.184, 0.0437], [0.219, 0.0297], [0.254, 0.0229], [0.276, 0.0239], [0.299, 0.0275], [0.343, 0.0324],
  [0.362, 0.0285], [0.375, 0.0175], [0.381, 0],
];
