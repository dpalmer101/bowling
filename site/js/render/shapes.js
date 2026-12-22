import { mat4, placed } from '../util/math.js';

export const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

// Collects coloured triangles into one vertex buffer, so a whole scene is a single draw call.
// Options on every shape: at, turn (radians), size (scale), glow (0 to 1, how much it lights itself).
export class Shapes {
  constructor() {
    this.points = [];
    this.indices = [];
    this.matrix = mat4();
  }

  get count() { return this.points.length / 10; }

  // Vertices arrive as [x, y, z, nx, ny, nz, colour]
  add(vertices, triangles, { at, turn, size = 1, glow = 0 } = {}) {
    const m = placed(this.matrix, at, turn);
    const base = this.count;
    for (const [x, y, z, nx, ny, nz, colour] of vertices) {
      const [r, g, b] = hex(colour);
      this.points.push(
        (m[0] * x + m[4] * y + m[8] * z) * size + m[12],
        (m[1] * x + m[5] * y + m[9] * z) * size + m[13],
        (m[2] * x + m[6] * y + m[10] * z) * size + m[14],
        m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz,
        r, g, b, glow * 255,
      );
    }
    for (const i of triangles) this.indices.push(base + i);
    return this;
  }

  // A flat polygon in the xy plane, listed anticlockwise when seen from the foul line, pulled back by `depth`.
  cutout(points, colour, { depth = 0, ...place } = {}) {
    const n = points.length;
    const front = points.map(([x, y]) => [x, y, 0, 0, 0, -1, colour]);
    const tris = [];
    for (let i = 1; i < n - 1; i++) tris.push(0, i, i + 1);
    if (!depth) return this.add(front, tris, place);
    const vertices = [...front, ...points.map(([x, y]) => [x, y, depth, 0, 0, 1, colour])];
    for (let i = 1; i < n - 1; i++) tris.push(n, n + i + 1, n + i);
    points.forEach(([x, y], i) => {
      const [x2, y2] = points[(i + 1) % n];
      const l = Math.hypot(x2 - x, y2 - y) || 1;
      const v = vertices.length;
      const nx = (y2 - y) / l;
      const ny = -(x2 - x) / l;
      vertices.push([x, y, 0, nx, ny, 0, colour], [x2, y2, 0, nx, ny, 0, colour], [x2, y2, depth, nx, ny, 0, colour], [x, y, depth, nx, ny, 0, colour]);
      tris.push(v, v + 3, v + 2, v, v + 2, v + 1);
    });
    return this.add(vertices, tris, place);
  }

  // Centred on x and z, standing on y = 0.
  box(w, h, d, colour, place) {
    const x = w / 2;
    const z = d / 2;
    const faces = [
      [[-x, 0, -z], [x, 0, -z], [x, h, -z], [-x, h, -z], [0, 0, -1]],
      [[x, 0, z], [-x, 0, z], [-x, h, z], [x, h, z], [0, 0, 1]],
      [[-x, 0, z], [-x, 0, -z], [-x, h, -z], [-x, h, z], [-1, 0, 0]],
      [[x, 0, -z], [x, 0, z], [x, h, z], [x, h, -z], [1, 0, 0]],
      [[-x, h, -z], [x, h, -z], [x, h, z], [-x, h, z], [0, 1, 0]],
      [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], [0, -1, 0]],
    ];
    const vertices = faces.flatMap(f => f.slice(0, 4).map(p => [...p, ...f[4], colour]));
    return this.add(vertices, faces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)), place);
  }

  // Spins a [height, radius] outline round the y axis. `colour` may be a function of (height, angle).
  lathe(outline, sides, colour, { flat = false, ...place } = {}) {
    const vertices = [];
    const tris = [];
    const tint = typeof colour === 'function' ? colour : () => colour;
    const strip = (rows, a0, a1, normalAt) => {
      const v = vertices.length;
      rows.forEach(([y, r], i) => {
        for (const a of [a0, a1]) {
          const [nr, ny] = normalAt(i);
          const na = flat ? (a0 + a1) / 2 : a;
          vertices.push([Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(na) * nr, ny, Math.sin(na) * nr, tint(y, (a0 + a1) / 2)]);
        }
        if (i) tris.push(v + i * 2 - 2, v + i * 2 + 1, v + i * 2, v + i * 2 - 2, v + i * 2 - 1, v + i * 2 + 1);
      });
    };
    const slope = (p, q) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[0] - p[0]) / l, -(q[1] - p[1]) / l];
    };
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      if (flat) {
        for (let i = 1; i < outline.length; i++) strip([outline[i - 1], outline[i]], a0, a1, () => slope(outline[i - 1], outline[i]));
      } else {
        strip(outline, a0, a1, i => slope(outline[Math.max(0, i - 1)], outline[Math.min(outline.length - 1, i + 1)]));
      }
    }
    return this.add(vertices, tris, place);
  }

  ball(r, colour, { sides = 16, rings = 10, squash = 1, ...place } = {}) {
    const outline = Array.from({ length: rings + 1 }, (_, i) => {
      const a = -Math.PI / 2 + (i / rings) * Math.PI;
      return [Math.sin(a) * r * squash, Math.max(0, Math.cos(a) * r)];
    });
    return this.lathe(outline, sides, colour, place);
  }

  cylinder(r, h, colour, { sides = 12, top = r, ...place } = {}) {
    return this.lathe([[0, r], [h, top]], sides, colour, place)
      .lathe([[h, top], [h, 0]], sides, colour, place)
      .lathe([[0, 0], [0, r]], sides, colour, place);
  }

  cone(r, h, colour, { sides = 12, ...place } = {}) {
    return this.lathe([[0, 0], [0, r]], sides, colour, place).lathe([[0, r], [h, 0]], sides, colour, place);
  }

  // A horizontal rectangle from (x0, z0) to (x1, z1).
  floor(x0, z0, x1, z1, y, colour, place) {
    return this.add([[x0, y, z0, 0, 1, 0, colour], [x1, y, z0, 0, 1, 0, colour], [x1, y, z1, 0, 1, 0, colour], [x0, y, z1, 0, 1, 0, colour]],
      [0, 1, 2, 0, 2, 3], place);
  }

  // Interleaved: 3 floats position, 4 signed bytes normal, 4 bytes colour and glow.
  pack() {
    const n = this.count;
    const buffer = new ArrayBuffer(n * 20);
    const floats = new Float32Array(buffer);
    const signed = new Int8Array(buffer);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < n; i++) {
      const p = i * 10;
      for (let k = 0; k < 3; k++) {
        floats[i * 5 + k] = this.points[p + k];
        signed[i * 20 + 12 + k] = Math.round(this.points[p + 3 + k] * 127);
      }
      for (let k = 0; k < 4; k++) bytes[i * 20 + 16 + k] = this.points[p + 6 + k];
    }
    return { vertices: buffer, indices: n < 65536 ? new Uint16Array(this.indices) : new Uint32Array(this.indices) };
  }
}
