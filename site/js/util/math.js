// Column-major 4x4 matrices. Everything writes into `out` so drawing a frame allocates nothing.
export const mat4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function multiply(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const x = b[c * 4];
    const y = b[c * 4 + 1];
    const z = b[c * 4 + 2];
    const w = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * x + a[r + 4] * y + a[r + 8] * z + a[r + 12] * w;
  }
  return out;
}

export function perspective(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = 2 * far * near / (near - far);
  return out;
}

// Views the scene with +x on the right. The world is left-handed (x right, y up, z forwards).
export function lookInto(out, [ex, ey, ez], [tx, ty, tz]) {
  let fx = tx - ex;
  let fy = ty - ey;
  let fz = tz - ez;
  const f = 1 / Math.hypot(fx, fy, fz);
  fx *= f; fy *= f; fz *= f;
  const flat = 1 / Math.hypot(fx, fz);
  const rx = fz * flat;
  const rz = -fx * flat;
  const ux = -fy * fx * flat;
  const uy = (fx * fx + fz * fz) * flat;
  const uz = -fy * fz * flat;
  out[0] = rx; out[4] = 0; out[8] = rz; out[12] = -(rx * ex + rz * ez);
  out[1] = ux; out[5] = uy; out[9] = uz; out[13] = -(ux * ex + uy * ey + uz * ez);
  out[2] = -fx; out[6] = -fy; out[10] = -fz; out[14] = fx * ex + fy * ey + fz * ez;
  out[3] = out[7] = out[11] = 0;
  out[15] = 1;
  return out;
}

export function pose(out, x, y, z, qx, qy, qz, qw, s = 1) {
  out[0] = s * (1 - 2 * (qy * qy + qz * qz));
  out[1] = s * 2 * (qx * qy + qw * qz);
  out[2] = s * 2 * (qx * qz - qw * qy);
  out[3] = 0;
  out[4] = s * 2 * (qx * qy - qw * qz);
  out[5] = s * (1 - 2 * (qx * qx + qz * qz));
  out[6] = s * 2 * (qy * qz + qw * qx);
  out[7] = 0;
  out[8] = s * 2 * (qx * qz + qw * qy);
  out[9] = s * 2 * (qy * qz - qw * qx);
  out[10] = s * (1 - 2 * (qx * qx + qy * qy));
  out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

// Rotates about x, then y, then z.
export function placed(out, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], s = 1) {
  const cx = Math.cos(rx / 2);
  const sx = Math.sin(rx / 2);
  const cy = Math.cos(ry / 2);
  const sy = Math.sin(ry / 2);
  const cz = Math.cos(rz / 2);
  const sz = Math.sin(rz / 2);
  return pose(out, x, y, z,
    sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz, s);
}

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
