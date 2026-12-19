/**
 * glFeatherCompositor.js — WebGL2 feathered-cutout renderer for the
 * Together Overlay.
 *
 * Scope is deliberately narrow: it produces ONE participant's feathered
 * cutout (video colour × feathered, temporally-smoothed mask alpha) into
 * that participant's existing cutout canvas. Scene composition (background,
 * canonical seats, shadows, name tags, placement math) stays in
 * MergeCompositor's Canvas2D path, so layout/orientation behaviour is
 * identical across tiers and any GL failure falls back per-frame to the
 * Wave 1 destination-in cutout.
 *
 * Mirror rule: both feeds are mirrored (togetherLayout rule 2). The
 * temporal pass stores the mask already mirrored (output space); the
 * composite pass mirrors the video sample to match.
 */

const VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Pass 1: temporal EMA of the mask alpha, stored mirrored (output space).
const TEMPORAL_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMask;
uniform sampler2D uPrev;
uniform float uAlpha;   // weight of current frame (1 = no smoothing)
uniform float uMirror;  // 1.0 = mirror X
void main() {
  vec2 srcUv = vec2(mix(vUv.x, 1.0 - vUv.x, uMirror), vUv.y);
  float cur = texture(uMask, srcUv).a;
  float prev = texture(uPrev, vUv).a;
  float a = mix(prev, cur, uAlpha);
  outColor = vec4(1.0, 1.0, 1.0, a);
}`;

// Pass 2: video colour × feathered mask alpha. Feather = weighted 3x3 tap
// ring at uFeatherPx (in mask texels) + smoothstep window, which removes
// the hard sticker edge without a full blur pyramid.
const COMPOSITE_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uVideo;
uniform sampler2D uMask;      // temporally smoothed, output space
uniform vec2 uTexel;          // 1 / mask size
uniform float uFeatherPx;
uniform float uMirror;
uniform float uThresholdLow;
uniform float uThresholdHigh;
float maskAt(vec2 uv) { return texture(uMask, uv).a; }
void main() {
  vec2 stepUv = uTexel * uFeatherPx;
  float a = maskAt(vUv) * 4.0;
  a += maskAt(vUv + vec2(stepUv.x, 0.0)) * 2.0;
  a += maskAt(vUv - vec2(stepUv.x, 0.0)) * 2.0;
  a += maskAt(vUv + vec2(0.0, stepUv.y)) * 2.0;
  a += maskAt(vUv - vec2(0.0, stepUv.y)) * 2.0;
  a += maskAt(vUv + stepUv);
  a += maskAt(vUv - stepUv);
  a += maskAt(vUv + vec2(stepUv.x, -stepUv.y));
  a += maskAt(vUv + vec2(-stepUv.x, stepUv.y));
  a /= 16.0;
  a = smoothstep(uThresholdLow, uThresholdHigh, a);
  vec2 vidUv = vec2(mix(vUv.x, 1.0 - vUv.x, uMirror), vUv.y);
  vec3 rgb = texture(uVideo, vidUv).rgb;
  // Premultiplied output (default WebGL canvas alpha mode) avoids fringing
  // when the cutout canvas is drawn onto the scene.
  outColor = vec4(rgb * a, a);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function program(gl, fragSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

export class GlFeatherCompositor {
  /** Returns an instance with .available=false instead of throwing. */
  constructor({ onFailure } = {}) {
    this.available = false;
    this.failed = false;
    this.onFailure = onFailure || null;
    this.participants = new Map(); // id -> { w, h, tex: [t0, t1], fbo: [f0, f1], read: 0, primed }
    try {
      this.canvas = document.createElement('canvas');
      const gl = this.canvas.getContext('webgl2', {
        alpha: true, antialias: false, depth: false, stencil: false,
        preserveDrawingBuffer: false, powerPreference: 'low-power',
      });
      if (!gl) return;
      this.gl = gl;
      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this._fail();
      });

      this.temporalProg = program(gl, TEMPORAL_FRAG);
      this.compositeProg = program(gl, COMPOSITE_FRAG);
      if (!this.temporalProg || !this.compositeProg) return;

      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      this.videoTex = this._makeTex();
      this.maskTex = this._makeTex();
      this.available = true;
    } catch {
      this.available = false;
    }
  }

  _fail() {
    if (this.failed) return;
    this.failed = true;
    this.available = false;
    if (this.onFailure) this.onFailure();
  }

  _makeTex() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  _participantState(id, w, h) {
    const gl = this.gl;
    let s = this.participants.get(id);
    if (s && (s.w !== w || s.h !== h)) {
      s.tex.forEach((t) => gl.deleteTexture(t));
      s.fbo.forEach((f) => gl.deleteFramebuffer(f));
      s = null;
    }
    if (!s) {
      const tex = [this._makeTex(), this._makeTex()];
      const fbo = tex.map((t) => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return f;
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      s = { w, h, tex, fbo, read: 0, primed: false };
      this.participants.set(id, s);
    }
    return s;
  }

  _upload(tex, source) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  /**
   * Render one feathered cutout into outCanvas (sized to the video frame).
   * Returns true on success; false means caller must use the Canvas2D path.
   */
  renderCutout(id, video, maskCanvas, outCanvas, opts = {}) {
    if (!this.available || this.failed) return false;
    const gl = this.gl;
    try {
      const vidW = video.videoWidth || outCanvas.width;
      const vidH = video.videoHeight || outCanvas.height;
      if (!vidW || !vidH || !maskCanvas.width || !maskCanvas.height) return false;
      if (this.canvas.width !== vidW || this.canvas.height !== vidH) {
        this.canvas.width = vidW;
        this.canvas.height = vidH;
      }
      const mirror = opts.mirrorX ? 1.0 : 0.0;
      const state = this._participantState(id, maskCanvas.width, maskCanvas.height);

      this._upload(this.maskTex, maskCanvas);

      // Pass 1: temporal smoothing into the write FBO.
      const write = 1 - state.read;
      gl.bindFramebuffer(gl.FRAMEBUFFER, state.fbo[write]);
      gl.viewport(0, 0, state.w, state.h);
      gl.useProgram(this.temporalProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.uniform1i(gl.getUniformLocation(this.temporalProg, 'uMask'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, state.tex[state.read]);
      gl.uniform1i(gl.getUniformLocation(this.temporalProg, 'uPrev'), 1);
      gl.uniform1f(gl.getUniformLocation(this.temporalProg, 'uAlpha'),
        state.primed ? (opts.temporalAlpha ?? 0.65) : 1.0);
      gl.uniform1f(gl.getUniformLocation(this.temporalProg, 'uMirror'), mirror);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      state.read = write;
      state.primed = true;

      // Pass 2: feathered composite to the GL canvas, then blit out.
      this._upload(this.videoTex, video);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, vidW, vidH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.compositeProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uVideo'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, state.tex[state.read]);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uMask'), 1);
      gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uTexel'),
        1 / state.w, 1 / state.h);
      // Feather is specified in video pixels; convert to mask texels.
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uFeatherPx'),
        (opts.featherPx ?? 6) * (state.w / vidW));
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uMirror'), mirror);
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uThresholdLow'), opts.thresholdLow ?? 0.08);
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uThresholdHigh'), opts.thresholdHigh ?? 0.92);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const outCtx = outCanvas.getContext('2d');
      outCtx.clearRect(0, 0, outCanvas.width, outCanvas.height);
      outCtx.drawImage(this.canvas, 0, 0, outCanvas.width, outCanvas.height);
      return true;
    } catch {
      this._fail();
      return false;
    }
  }

  removeParticipant(id) {
    const s = this.participants.get(id);
    if (!s || !this.gl) return;
    s.tex.forEach((t) => this.gl.deleteTexture(t));
    s.fbo.forEach((f) => this.gl.deleteFramebuffer(f));
    this.participants.delete(id);
  }

  dispose() {
    if (this.gl) {
      for (const id of [...this.participants.keys()]) this.removeParticipant(id);
      const lose = this.gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
    this.available = false;
  }
}

// Exported for shader sanity tests (no DOM needed to import this module
// only if document is untouched at module scope — it is).
export const _shaders = { VERT, TEMPORAL_FRAG, COMPOSITE_FRAG };
