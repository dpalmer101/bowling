const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const LIGHTING = `
uniform vec3 uEye, uSun, uSunColour, uAbove, uBelow, uFogColour;
uniform vec3 uLook; // gloss, fog density, brightness
vec3 lit(vec3 base, float glow, vec3 n, vec3 world) {
  vec3 view = normalize(uEye - world);
  float d = dot(n, uSun);
  // Blends smooth shading with a hard cartoon step.
  float light = mix(clamp(d, 0.0, 1.0), smoothstep(0.05, 0.16, d), 0.55);
  vec3 c = base * (mix(uBelow, uAbove, n.y * 0.5 + 0.5) + uSunColour * light);
  float shine = pow(max(dot(reflect(-uSun, n), view), 0.0), 40.0);
  c += uLook.x * (smoothstep(0.25, 0.5, shine) * 0.55 + pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.25) * uSunColour;
  return mix(c * uLook.z, base * 1.15, glow);
}
vec3 fogged(vec3 c, vec3 world) {
  float d = distance(uEye, world) * uLook.y;
  return mix(uFogColour, c, exp(-d * d));
}
`;

export const SOLID = [`${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColour;
uniform mat4 uView, uModel;
uniform float uMirror;
out vec3 vWorld, vNormal;
out vec4 vColour;
void main() {
  vec4 w = uModel * vec4(aPosition, 1.0);
  vWorld = w.xyz;
  vNormal = mat3(uModel) * aNormal;
  vColour = aColour;
  w.y *= uMirror;
  gl_Position = uView * w;
}`, `${HEAD}${LIGHTING}
uniform float uMirror;
in vec3 vWorld, vNormal;
in vec4 vColour;
out vec4 colour;
void main() {
  if (uMirror < 0.0 && vWorld.y < 0.0) discard;
  vec3 c = lit(vColour.rgb, vColour.a, normalize(vNormal), vWorld);
  colour = vec4(fogged(c, vWorld), 1.0);
}`];

export const LANE = [SOLID[0], `${HEAD}${LIGHTING}
uniform float uPolish;
in vec3 vWorld, vNormal;
in vec4 vColour;
out vec4 colour;
void main() {
  vec3 c = lit(vColour.rgb, vColour.a, vec3(0.0, 1.0, 0.0), vWorld);
  float grazing = 1.0 - normalize(uEye - vWorld).y;
  float mirror = uPolish * (0.25 + 0.75 * pow(grazing, 3.0));
  colour = vec4(fogged(c, vWorld), 1.0 - mirror);
}`];

export const SKY = [`${HEAD}
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(vAt, 0.9999, 1.0);
}`, `${HEAD}
uniform vec3 uTop, uMiddle, uBottom;
uniform vec4 uCamera; // tan(fov/2) * aspect, tan(fov/2), pitch, yaw
uniform float uTime, uAurora, uStars, uBands;
in vec2 vAt;
out vec4 colour;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 a = vec2(atan(vAt.x * uCamera.x) + uCamera.w, atan(vAt.y * uCamera.y) + uCamera.z);
  float h = clamp(a.y / 0.6, 0.0, 1.0);
  if (uBands > 0.0) h = floor(h * uBands) / uBands;
  vec3 c = h < 0.35 ? mix(uBottom, uMiddle, h / 0.35) : mix(uMiddle, uTop, (h - 0.35) / 0.65);
  vec2 cell = floor(a * 90.0);
  float star = hash(cell);
  c += uStars * step(0.985, star) * smoothstep(0.5, 0.1, length(fract(a * 90.0) - 0.5)) * (0.6 + 0.4 * sin(uTime * 2.0 + star * 900.0)) * smoothstep(0.02, 0.2, a.y);
  if (uAurora > 0.0) {
    for (int i = 0; i < 3; i++) {
      float f = float(i);
      float line = 0.26 + 0.07 * f + 0.05 * sin(a.x * 5.0 + uTime * 0.25 + f * 2.1) + 0.02 * sin(a.x * 13.0 - uTime * 0.4 + f);
      float band = smoothstep(0.0, 0.02, a.y - line) * exp(-(a.y - line) * 11.0);
      band *= 0.7 + 0.3 * sin(a.x * 60.0 + f * 4.0 + uTime * 0.6);
      c += uAurora * band * (i == 0 ? vec3(0.2, 0.9, 0.55) : i == 1 ? vec3(0.2, 0.65, 0.95) : vec3(0.6, 0.35, 0.9)) * 0.6;
    }
  }
  colour = vec4(c, 1.0);
}`];

export const SHADOW = [`${HEAD}
uniform mat4 uView;
uniform vec4 uSpot; // x, y, z, radius
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  gl_Position = uView * vec4(uSpot.x + vAt.x * uSpot.w, uSpot.y, uSpot.z + vAt.y * uSpot.w, 1.0);
}`, `${HEAD}
uniform float uDark;
in vec2 vAt;
out vec4 colour;
void main() { colour = vec4(0.0, 0.0, 0.0, uDark * smoothstep(1.0, 0.25, length(vAt))); }`];

// Positions come from the vertex number and the time, so particles need no buffers or per-frame work.
export const PARTICLES = [`${HEAD}
uniform mat4 uView;
uniform vec3 uEye;
uniform float uTime, uBurst, uSize;
uniform vec3 uColours[4];
out vec4 vColour;
float hash(float n) { return fract(sin(n * 78.233) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  vec3 r = vec3(hash(id), hash(id + 0.31), hash(id + 0.77));
  vec3 p;
  float alpha = 1.0;
  if (uBurst >= 0.0) {
    float t = uBurst;
    vec3 v = vec3((r.x - 0.5) * 5.0, 2.2 + r.y * 3.2, (r.z - 0.65) * 4.0);
    p = vec3(0.0, 0.3, 18.6) + v * t / (1.0 + t * 0.7) + vec3(sin(t * 6.0 + id) * 0.05, -1.7 * t * t, 0.0);
    alpha = clamp(2.6 - t, 0.0, 1.0);
  } else {
    p = vec3((r.x - 0.5) * 9.0 + sin(uTime * 0.6 + id) * 0.25, fract(r.y - uTime * (0.05 + r.x * 0.05)) * 4.5, uEye.z + 0.6 + r.z * 14.0);
    alpha = 0.85;
  }
  vColour = vec4(uColours[gl_VertexID & 3], alpha);
  gl_Position = uView * vec4(p, 1.0);
  gl_PointSize = clamp(uSize / gl_Position.w * (0.6 + r.y * 0.8), 1.0, uSize * 0.25);
}`, `${HEAD}
uniform float uSquare;
in vec4 vColour;
out vec4 colour;
void main() {
  float a = max(uSquare, smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5)));
  colour = vec4(vColour.rgb, vColour.a * a);
}`];

export const PIXELS = [`${HEAD}
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0);
}`, `${HEAD}
uniform sampler2D uImage;
in vec2 vAt;
out vec4 colour;
void main() { colour = vec4(floor(texture(uImage, vAt).rgb * 7.0 + 0.5) / 7.0, 1.0); }`];
