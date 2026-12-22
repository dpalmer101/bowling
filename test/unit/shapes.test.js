import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookInto, mat4, multiply, perspective, placed } from '../../site/js/util/math.js';
import { Shapes } from '../../site/js/render/shapes.js';
import { THEMES } from '../../site/js/themes/index.js';
import { POSTERS, poster } from '../../site/js/themes/posters.js';

// Faces are culled by winding, so every triangle must agree with its normals.
// Returns the sum of the triangles' areas by direction, which cancels out if the shape has no holes.
function checkWinding(shapes, name) {
  const v = i => shapes.points.slice(i * 10, i * 10 + 6);
  let wrong = 0;
  const total = [0, 0, 0];
  for (let i = 0; i < shapes.indices.length; i += 3) {
    const [a, b, c] = shapes.indices.slice(i, i + 3).map(v);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    // The world is left-handed, which reverses the usual cross product.
    const n = [u[2] * w[1] - u[1] * w[2], u[0] * w[2] - u[2] * w[0], u[1] * w[0] - u[0] * w[1]];
    const facing = [3, 4, 5].reduce((sum, k) => sum + n[k - 3] * (a[k] + b[k] + c[k]), 0);
    if (facing < -1e-9) wrong++;
    n.forEach((value, k) => { total[k] += value; });
  }
  assert.equal(wrong, 0, `${name}: ${wrong} triangles face the wrong way`);
  return total;
}

test('shapes face outwards', () => {
  checkWinding(new Shapes().box(1, 2, 3, '#ffffff'), 'box');
  checkWinding(new Shapes().ball(1, '#ffffff'), 'ball');
  checkWinding(new Shapes().cylinder(1, 2, '#ffffff'), 'cylinder');
  checkWinding(new Shapes().cone(1, 2, '#ffffff', { flat: true }), 'cone');
  checkWinding(new Shapes().floor(0, 0, 1, 1, 0, '#ffffff'), 'floor');
  checkWinding(new Shapes().cutout([[0, 0], [1, 0], [0, 1]], '#ffffff', { depth: 1 }), 'cutout');
});

for (const theme of THEMES) {
  test(`${theme.name} builds valid meshes`, () => {
    const { moving, ...meshes } = theme.build();
    for (const [name, shapes] of [...Object.entries(meshes), ...moving.map((m, i) => [`moving ${i}`, m.shapes])]) {
      assert.ok(shapes.indices.length > 0, name);
      assert.ok(shapes.points.every(Number.isFinite), `${name} has only real numbers`);
      const total = checkWinding(shapes, name);
      if (name === 'pin' || name === 'ball') assert.ok(Math.hypot(...total) < 1e-6, `${name} has a hole`);
      const { vertices, indices } = shapes.pack();
      assert.ok(indices.every(i => i < vertices.byteLength / 20));
    }
  });
}

test('posters stay inside their frames and lie flat', () => {
  POSTERS.forEach(({ title }, index) => {
    const s = new Shapes();
    poster(s, index, [0, 0, 0]);
    const furthest = axis => s.points.filter((_, i) => i % 10 === axis).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    assert.ok(furthest(0) <= 0.54 && furthest(1) <= 0.74, `${title} is cut off`);
    assert.ok(furthest(2) < 0.02, `${title} is too thick`);
  });
});

test('the camera puts right on the right and far things further away', () => {
  const m = multiply(mat4(), perspective(mat4(), 1, 1, 0.1, 50), lookInto(mat4(), [0, 1, 0], [0, 1, 5]));
  assert.ok(m.every(Number.isFinite));
  const view = mat4();
  lookInto(view, [0, 1, 0], [0, 1, 5]);
  const see = (x, y, z) => [0, 1, 2].map(r => view[r] * x + view[r + 4] * y + view[r + 8] * z + view[r + 12]);
  assert.deepEqual(see(2, 3, 5).map(v => Math.round(v * 1e6) / 1e6), [2, 2, -5]);
});

test('placing turns and moves', () => {
  const m = placed(mat4(), [1, 2, 3], [0, Math.PI / 2, 0]);
  assert.deepEqual([...m.slice(12, 15)], [1, 2, 3]);
  assert.ok(Math.abs(m[8] - 1) < 1e-6, 'forwards turns to the right');
});
