import { BALL_RADIUS, DECK_END, HEADPIN_Z, LANE_HALF, PIN_COM } from '../core/physics/dimensions.js';
import { clamp, lookInto, mat4, multiply, perspective, placed, pose } from '../util/math.js';
import { LANE, PARTICLES, PIXELS, SHADOW, SKY, SOLID } from './shaders.js';
import { Shapes, hex } from './shapes.js';

const PIXEL_ROWS = 220;
const IDENTITY = mat4();
const rgb = c => hex(c).map(v => v / 255);

function link(gl, [vertex, fragment]) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`Shader failed: ${gl.getProgramInfoLog(program)}\n${logs}`);
  }
  const at = {};
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(program, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
  }
  return { program, at };
}

// Chevrons on the lane that show where the ball will go.
function guide(colour) {
  const s = new Shapes();
  for (let i = 0; i < 9; i++) {
    const z = 0.75 + i * 0.62;
    const w = 0.07;
    s.add([[-w, 0, z], [0, 0, z + 0.14], [0, 0, z + 0.24], [-w, 0, z + 0.1], [w, 0, z], [w, 0, z + 0.1]].map(p => [...p, 0, 1, 0, colour]),
      [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2], { glow: 1 });
  }
  return s;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL2 is not available');
    this.view = mat4();
    this.projection = mat4();
    this.camera = mat4();
    this.model = mat4();
    this.local = mat4();
    this.meshes = [];
    this.lost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.meshes = [];
      this.start();
      if (this.theme) this.setTheme(this.theme);
    });
    this.start();
  }

  start() {
    const { gl } = this;
    this.solid = link(gl, SOLID);
    this.lane = link(gl, LANE);
    this.sky = link(gl, SKY);
    this.shadow = link(gl, SHADOW);
    this.particles = link(gl, PARTICLES);
    this.pixels = link(gl, PIXELS);
    this.empty = gl.createVertexArray();
    this.target = null;
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  upload(shapes) {
    const { gl } = this;
    const { vertices, indices } = shapes.pack();
    const vao = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    gl.bindVertexArray(null);
    const mesh = { vao, buffers, count: indices.length, type: indices.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
    this.meshes.push(mesh);
    return mesh;
  }

  freeTarget() {
    const { gl, target } = this;
    if (!target) return;
    gl.deleteFramebuffer(target.buffer);
    gl.deleteTexture(target.texture);
    gl.deleteRenderbuffer(target.depth);
    this.target = null;
  }

  setTheme(theme) {
    const { gl } = this;
    for (const m of this.meshes) {
      gl.deleteVertexArray(m.vao);
      for (const b of m.buffers) gl.deleteBuffer(b);
    }
    this.meshes = [];
    this.freeTarget();
    this.theme = theme;
    const built = theme.build();
    this.staticMesh = this.upload(built.scene);
    this.laneMesh = this.upload(built.lane);
    this.pinMesh = this.upload(built.pin);
    this.ballMesh = this.upload(built.ball);
    this.guideMesh = this.upload(guide(theme.guide));
    this.sweepMesh = this.upload(built.sweep);
    this.moving = built.moving.map(({ shapes, move }) => ({ mesh: this.upload(shapes), move }));
    const { light, sky, particles } = theme;
    const l = Math.hypot(...light.from);
    this.colours = {
      sun: light.from.map(v => v / l),
      sunColour: rgb(light.colour),
      above: rgb(light.above),
      below: rgb(light.below),
      fog: rgb(sky.fog),
      top: rgb(sky.top),
      middle: rgb(sky.middle),
      bottom: rgb(sky.bottom),
      drift: new Float32Array((particles?.colours ?? ['#ffffff']).concat(Array(3).fill(particles?.colours?.[0] ?? '#ffffff')).slice(0, 4).flatMap(rgb)),
      party: new Float32Array(theme.party.flatMap(rgb)),
    };
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  pixelTarget(w, h) {
    const { gl } = this;
    if (this.target?.w === w && this.target.h === h) return this.target;
    this.freeTarget();
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    this.target = { w, h, texture, depth, buffer };
    return this.target;
  }

  draw(mesh, matrix) {
    const { gl } = this;
    gl.uniformMatrix4fv(this.program.at.uModel, false, matrix);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
  }

  use(program, frame, mirror = 1) {
    const { gl, colours: c, theme } = this;
    const { at } = this.program = program;
    gl.useProgram(program.program);
    gl.uniformMatrix4fv(at.uView, false, this.camera);
    gl.uniform3f(at.uEye, frame.eye[0], frame.eye[1], frame.eye[2]);
    gl.uniform3fv(at.uSun, c.sun);
    gl.uniform3fv(at.uSunColour, c.sunColour);
    gl.uniform3fv(at.uAbove, c.above);
    gl.uniform3fv(at.uBelow, c.below);
    gl.uniform3fv(at.uFogColour, c.fog);
    gl.uniform3f(at.uLook, 0, theme.sky.haze, 1);
    gl.uniform1f(at.uMirror, mirror);
  }

  actors(frame) {
    const { gl, model, local, theme } = this;
    const look = (gloss, brightness = 1) => gl.uniform3f(this.program.at.uLook, gloss, theme.sky.haze, brightness);
    this.draw(this.staticMesh, IDENTITY);
    for (const { mesh, move } of this.moving) {
      placed(model, ...move(frame.time, frame));
      this.draw(mesh, model);
    }
    for (const p of frame.pins) {
      if (p.gone) continue;
      // Darker towards the back, or the rows blend into one crooked line from the far end of the lane.
      look(theme.gloss.pin, 1 - clamp((p.z - HEADPIN_Z) / 0.8, 0, 1) * 0.4);
      pose(model, p.x, p.y + p.lift, p.z, p.qx, p.qy, p.qz, p.qw);
      local[13] = -PIN_COM;
      multiply(this.view, model, local);
      this.draw(this.pinMesh, this.view);
    }
    look(theme.gloss.ball);
    const b = frame.ball;
    if (!b.gone) this.draw(this.ballMesh, pose(model, b.x, b.y, b.z, b.qx, b.qy, b.qz, b.qw));
    look(0);
    if (frame.sweep !== null) this.draw(this.sweepMesh, placed(model, [0, frame.sweep.y, frame.sweep.z]));
  }

  // frame: { eye, look, fov, pins, ball, sweep, time, burst, calm, guide }
  render(frame) {
    if (this.lost || !this.theme) return;
    const { gl, theme, colours: c } = this;
    this.resize();
    let { width: w, height: h } = this.canvas;
    const target = theme.pixelated ? this.pixelTarget(Math.max(1, Math.round(PIXEL_ROWS * w / h)), PIXEL_ROWS) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
    if (target) ({ w, h } = target);
    gl.viewport(0, 0, w, h);

    // A tall phone would only see a sliver of the scene, so narrow screens get a wider view.
    const aspect = w / h;
    const fov = 2 * Math.atan(Math.tan(frame.fov / 2) * Math.max(1, 0.62 / aspect));
    const { eye, look } = frame;
    perspective(this.projection, fov, aspect, 0.1, 90);
    lookInto(this.view, eye, look);
    multiply(this.camera, this.projection, this.view);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // The lane is a mirror: draw everything upside down below it, then the lane itself, slightly see-through.
    gl.depthMask(false);
    gl.useProgram(this.sky.program);
    const s = this.sky.at;
    gl.uniform3fv(s.uTop, c.top);
    gl.uniform3fv(s.uMiddle, c.middle);
    gl.uniform3fv(s.uBottom, c.bottom);
    const t = Math.tan(fov / 2);
    gl.uniform4f(s.uCamera, t * aspect, t, Math.atan2(look[1] - eye[1], Math.hypot(look[0] - eye[0], look[2] - eye[2])), Math.atan2(look[0] - eye[0], look[2] - eye[2]));
    gl.uniform1f(s.uTime, frame.calm ? 0 : frame.time);
    gl.uniform1f(s.uAurora, theme.sky.aurora ?? 0);
    gl.uniform1f(s.uStars, theme.sky.stars ?? 0);
    gl.uniform1f(s.uBands, theme.sky.bands ?? 0);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    gl.frontFace(gl.CW);
    this.use(this.solid, frame, -1);
    this.actors(frame);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.frontFace(gl.CCW);
    gl.enable(gl.BLEND);
    this.use(this.lane, frame);
    gl.uniform1f(this.lane.at.uPolish, theme.gloss.lane);
    this.draw(this.laneMesh, IDENTITY);
    if (frame.guide) this.draw(this.guideMesh, placed(this.model, [frame.guide.x, 0.004, 0], [0, frame.guide.angle, 0]));
    this.shadows(frame);
    gl.disable(gl.BLEND);
    this.use(this.solid, frame);
    this.actors(frame);
    this.drawParticles(frame, h);

    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.pixels.program);
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.CULL_FACE);
    }
  }

  shadows(frame) {
    const { gl } = this;
    const { at, program } = this.shadow;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.uView, false, this.camera);
    gl.bindVertexArray(this.empty);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    const spot = (x, z, r, dark) => {
      if (Math.abs(x) > LANE_HALF + 0.05 || z > DECK_END || dark <= 0) return;
      gl.uniform4f(at.uSpot, x, 0.003, z, r);
      gl.uniform1f(at.uDark, dark);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const b = frame.ball;
    if (!b.gone && b.y > 0) spot(b.x, b.z, BALL_RADIUS * 1.35, 0.5);
    for (const p of frame.pins) if (!p.gone) spot(p.x, p.z, 0.1, 0.4 - (p.y + p.lift - PIN_COM) * 0.8);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  drawParticles(frame, height) {
    const { gl, theme, colours: c } = this;
    const { at, program } = this.particles;
    const burst = frame.burst !== null && frame.burst < 2.6;
    const drift = theme.particles && !frame.calm;
    if (!burst && !drift) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.uView, false, this.camera);
    gl.uniform3f(at.uEye, frame.eye[0], frame.eye[1], frame.eye[2]);
    gl.uniform1f(at.uTime, frame.time);
    gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    if (drift) {
      gl.uniform1f(at.uBurst, -1);
      gl.uniform1f(at.uSize, theme.particles.size * height);
      gl.uniform1f(at.uSquare, theme.pixelated ? 1 : 0);
      gl.uniform3fv(at.uColours, c.drift);
      gl.drawArrays(gl.POINTS, 0, theme.particles.count);
    }
    if (burst) {
      gl.uniform1f(at.uBurst, frame.burst);
      gl.uniform1f(at.uSize, 0.05 * height);
      gl.uniform1f(at.uSquare, 1);
      gl.uniform3fv(at.uColours, c.party);
      gl.drawArrays(gl.POINTS, 0, 160);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
