// The WebGL2 renderer. It draws a frame state (src/film/film.js frameState): the ground of the
// picture, the fields (sets of strokes that never change, such as the lights far below), the frame's
// own strokes layer by layer, then the lens (bloom) and the print (exposure, shoulder, vignette,
// grain). It draws no text: the film's words and the end card's are strokes like everything else
// (src/type/, src/film/endcard.js). For the video a frame can be the average of several
// sub-frames, each at its own time and shifted by a part of a pixel; they are averaged as light,
// before the lens.
import { STRIDE } from './gl/batch.js';
import { STROKE_VERT, STROKE_FRAG, FULL_VERT, BACK_FRAG, COPY_FRAG, DOWN_FRAG, UP_FRAG, FINAL_FRAG } from './gl/shaders.js';

const LEVELS = 7; // bloom: the picture halved this many times
const SPREAD = 0.62; // how much of each smaller level is carried up into the next
const VEIL_LEVEL = 3; // the wide veil is the bloom from this level down

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const NO_RINGS = new Float32Array(4 * 14);

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`shader: ${log}`);
  }
  return s;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

function rendererName(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('this browser has no WebGL2');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('this GPU cannot draw into floating-point pictures (EXT_color_buffer_float)');
  const floatBlend = !!gl.getExtension('EXT_float_blend');
  const size = { w: canvas.width, h: canvas.height };
  let calls = 0;
  let drawn = 0;

  const P = {
    stroke: program(gl, STROKE_VERT, STROKE_FRAG),
    back: program(gl, FULL_VERT, BACK_FRAG),
    copy: program(gl, FULL_VERT, COPY_FRAG),
    down: program(gl, FULL_VERT, DOWN_FRAG),
    up: program(gl, FULL_VERT, UP_FRAG),
    final: program(gl, FULL_VERT, FINAL_FRAG),
  };

  // ---- geometry: one quad, instanced
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const emptyVao = gl.createVertexArray();

  // a vertex array over an instance buffer laid out as batch.js says
  function instanceVao(buffer) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const B = STRIDE * 4;
    const attr = (loc, n, off) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, B, off * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    attr(1, 3, 0); // centre
    attr(2, 3, 3); // x axis
    attr(3, 3, 6); // y axis
    attr(4, 4, 9); // shape
    attr(5, 2, 13); // trim
    attr(6, 4, 15); // colour
    attr(7, 4, 19); // kind, soft, head, tail
    attr(8, 4, 24); // dashes / uv
    attr(9, 1, 23); // caps
    gl.bindVertexArray(null);
    return vao;
  }

  const dynBuf = gl.createBuffer();
  let dynCap = 0;
  const dynVao = instanceVao(dynBuf);
  const fields = new Map(); // name -> { vao, buf, n }

  // ---- pictures to draw into
  const T = { scene: null, sum: null, down: [], up: [] };
  function target(w, h, { float32 = false, filter = gl.LINEAR } = {}) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, float32 ? gl.RGBA32F : gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) throw new Error(`a ${w}x${h} picture could not be made on this GPU`);
    return { tex, fb, w, h };
  }
  const drop = (t) => {
    if (!t) return;
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fb);
  };
  function makeTargets() {
    drop(T.scene);
    drop(T.sum);
    T.sum = null;
    T.down.forEach(drop);
    T.up.forEach(drop);
    T.scene = target(size.w, size.h);
    T.down = [];
    T.up = [];
    let w = size.w;
    let h = size.h;
    for (let i = 0; i < LEVELS; i++) {
      w = Math.max(1, Math.round(w / 2));
      h = Math.max(1, Math.round(h / 2));
      T.down.push(target(w, h));
      T.up.push(target(w, h));
    }
  }

  // ---- a text atlas for pictures of text in the scene (batch.tex); a 1 x 1 white picture until one is set
  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));

  function full(prog, to, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.p);
    gl.bindVertexArray(emptyVao);
  }
  const tri = () => {
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    calls++;
  };
  const bindTex = (unit, tex, loc) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  };

  function setBlend(mode) {
    gl.enable(gl.BLEND);
    if (mode === 'max') {
      gl.blendEquation(gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
    } else if (mode === 'over') {
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE);
    }
  }

  // The scene of one state into T.scene, as light, shifted by jitter ([dx, dy] pixels).
  function drawScene(state, jitter) {
    const { back, cam, batch } = state;
    gl.disable(gl.BLEND);
    full(P.back, T.scene.fb, size.w, size.h);
    let u = P.back.u;
    gl.uniform3fv(u.uTop, back.top);
    gl.uniform3fv(u.uMid, back.mid);
    gl.uniform3fv(u.uBot, back.bot);
    gl.uniform4f(u.uHorizon, back.horizon[0], back.horizon[1], back.horizon[2], 0);
    gl.uniform1f(u.uRoll, back.roll || 0);
    gl.uniform4fv(u.uGlow, back.glow);
    gl.uniform4fv(u.uGlowColor, back.glowColor);
    gl.uniform1f(u.uAspect, size.w / size.h);
    tri();

    gl.useProgram(P.stroke.p);
    u = P.stroke.u;
    gl.uniformMatrix4fv(u.uViewProj, false, cam.viewProj);
    gl.uniform2f(u.uViewport, size.w, size.h);
    gl.uniform2f(u.uJitter, jitter[0], jitter[1]);
    gl.uniform1f(u.uProjF, cam.f);
    bindTex(0, atlas, u.uTex);

    if ((state.fields || []).length) gl.uniform4fv(u['uRings[0]'], state.rings || NO_RINGS);
    for (const f of state.fields || []) {
      const F = fields.get(f.name);
      if (!F || !(f.gain > 0)) continue;
      setBlend(f.blend || 'add');
      gl.uniformMatrix4fv(u.uModel, false, f.model || IDENTITY);
      gl.uniform1f(u.uGain, f.gain);
      gl.uniform2f(u.uClip, -1, 1e9);
      gl.uniform4f(u.uField, f.time || 0, f.twinkle ? f.twinkle[0] : 0, f.twinkle ? f.twinkle[1] : 0, f.lit ?? 1);
      gl.uniform2f(u.uFieldAir, 1, f.air || 0);
      gl.bindVertexArray(F.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, F.n);
      calls++;
      drawn += F.n;
    }

    if (batch.n > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      const view = batch.data.subarray(0, batch.n * STRIDE);
      if (batch.n > dynCap) {
        dynCap = Math.max(batch.n, dynCap * 2, 2048);
        gl.bufferData(gl.ARRAY_BUFFER, dynCap * STRIDE * 4, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, view);
      gl.uniformMatrix4fv(u.uModel, false, IDENTITY);
      gl.uniform4f(u.uField, 0, 0, 0, 1);
      gl.uniform2f(u.uFieldAir, 0, 0);
      gl.bindVertexArray(dynVao);
      for (const l of batch.layers) {
        if (l.count <= 0) continue;
        setBlend(l.blend);
        gl.uniform1f(u.uGain, l.gain);
        // a layer's clip: [from, to] heights of the frame, -1 (bottom) .. 1 (top)
        if (l.clip) gl.uniform2f(u.uClip, (l.clip[0] * 0.5 + 0.5) * size.h + jitter[1], (l.clip[1] * 0.5 + 0.5) * size.h + jitter[1]);
        else gl.uniform2f(u.uClip, -1, 1e9);
        drawLayer(l.start, l.count);
      }
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  // WebGL2 has no base instance: the layer's first instance is reached by moving the attributes' start
  function drawLayer(start, count) {
    const B = STRIDE * 4;
    const base = start * B;
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    const attr = (loc, n, off) => gl.vertexAttribPointer(loc, n, gl.FLOAT, false, B, base + off * 4);
    attr(1, 3, 0);
    attr(2, 3, 3);
    attr(3, 3, 6);
    attr(4, 4, 9);
    attr(5, 2, 13);
    attr(6, 4, 15);
    attr(7, 4, 19);
    attr(8, 4, 24);
    attr(9, 1, 23);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    calls++;
    drawn += count;
  }

  // The lens and the print over a picture of light (src), onto the canvas.
  function develop(src, state) {
    const lens = state.lens;
    gl.disable(gl.BLEND);
    let from = src;
    for (let i = 0; i < LEVELS; i++) {
      const to = T.down[i];
      full(P.down, to.fb, to.w, to.h);
      bindTex(0, from.tex, P.down.u.uTex);
      gl.uniform2f(P.down.u.uTexel, 1 / from.w, 1 / from.h);
      tri();
      from = to;
    }
    // the smallest level is its own bloom; each larger one adds the widened smaller one
    let small = T.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      const to = T.up[i];
      full(P.up, to.fb, to.w, to.h);
      bindTex(0, small.tex, P.up.u.uTex);
      bindTex(1, T.down[i].tex, P.up.u.uBase);
      gl.uniform2f(P.up.u.uTexel, 1 / small.w, 1 / small.h);
      gl.uniform1f(P.up.u.uSpread, SPREAD);
      tri();
      small = to;
    }
    // a flat picture comes back as itself: the levels' weights add up to these
    const weight = (from0) => (1 - SPREAD ** (LEVELS - from0)) / (1 - SPREAD);
    full(P.final, null, size.w, size.h);
    const u = P.final.u;
    bindTex(0, src.tex, u.uTex);
    bindTex(1, T.up[0].tex, u.uBloom);
    bindTex(2, T.up[VEIL_LEVEL].tex, u.uVeil);
    gl.uniform4f(u.uLens, lens.bloom / weight(0), lens.veil / weight(VEIL_LEVEL), lens.exposure, lens.vignette);
    const seed = Math.floor(state.t * 30 + 1e-6);
    gl.uniform4f(u.uFilm, lens.grain, (seed * 0.61803398875) % 1, (seed * 0.41421356237) % 1, lens.fade || 0);
    gl.uniform3fv(u.uTint, lens.tint || [1, 1, 1]);
    gl.uniform2f(u.uSize, size.w, size.h);
    tri();
  }

  function summing() {
    if (!T.sum) T.sum = target(size.w, size.h, { float32: floatBlend, filter: gl.NEAREST });
  }

  function drawOne(state) {
    drawScene(state, [0, 0]);
    develop(T.scene, state);
  }

  function drawSum(states, jitters) {
    summing();
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.sum.fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    states.forEach((state, k) => {
      drawScene(state, jitters[k]);
      full(P.copy, T.sum.fb, size.w, size.h);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE);
      bindTex(0, T.scene.tex, P.copy.u.uTex);
      gl.uniform1f(P.copy.u.uK, 1 / states.length);
      tri();
      gl.disable(gl.BLEND);
    });
    develop(T.sum, states[0]);
  }

  const sync = () => {
    gl.finish();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  };

  makeTargets();

  return {
    render(state) {
      calls = 0;
      drawn = 0;
      drawOne(state);
    },
    // the average of the sub-frames states[k], each shifted by jitters[k] ([dx, dy], canvas pixels)
    renderAveraged(states, jitters) {
      calls = 0;
      drawn = 0;
      drawSum(states, jitters);
    },
    // a set of strokes that never changes (a Float32Array laid out as batch.js says), drawn by the
    // frame states that name it in their fields
    setField(name, data) {
      let F = fields.get(name);
      if (!F) {
        const buf = gl.createBuffer();
        F = { buf, vao: instanceVao(buf), n: 0 };
        fields.set(name, F);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, F.buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      F.n = data.length / STRIDE;
    },
    // every program has drawn once before the first frame is shown
    warm(state) {
      drawSum([state], [[0, 0]]);
      drawOne(state);
      sync();
    },
    resize(pxW, pxH) {
      const w = Math.max(1, Math.round(pxW));
      const h = Math.max(1, Math.round(pxH));
      if (w === size.w && h === size.h && canvas.width === w && canvas.height === h) return;
      size.w = w;
      size.h = h;
      canvas.width = w;
      canvas.height = h;
      makeTargets();
    },
    finish() {
      sync();
    },
    lost() {
      return gl.isContextLost();
    },
    error() {
      return gl.getError();
    },
    info() {
      return {
        gpu: rendererName(gl),
        maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        width: size.w,
        height: size.h,
        calls,
        strokes: drawn,
        floatBlend,
        averaging: T.sum ? [T.sum.w, T.sum.h] : null,
      };
    },
  };
}
