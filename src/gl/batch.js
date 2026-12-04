// The strokes of one frame, packed for the GPU. Pure (typed arrays only; no WebGL): the film fills a
// Batch for a time t, the renderer draws it, and the tests read it.
//
// A stroke lies on a plane in space, given as a frame { o, x, y, s }: o its origin, x and y two unit
// vectors at right angles, s the size of one of the plane's units in world units. Positions, lengths
// and widths passed to line / arc / dot / box are in the plane's units.
//
// One instance is STRIDE floats:
//   0-2   centre (world)        3-5 the stroke's x axis (unit)    6-8 its y axis (unit)
//   9-12  shape: line (half length, half width, -, -); arc (radius, half width, angle 1, angle 2);
//         box (half width, half height, corner radius, outline half width or 0 for filled);
//         text picture (half width, half height, -, -)
//   13-14 trim: the part of the stroke that is there, from t0 to t1 along it (0 .. 1)
//   15-18 colour (linear light, may exceed 1) and alpha (only 'over' layers use it)
//   19    kind: 0 line, 1 arc, 2 box, 3 text picture
//   20    soft: a blur radius (world units), for strokes out of focus
//   21    head: how much brighter the stroke is at its growing end
//   22    tail: how far it fades toward its other end (0 not at all, 1 to nothing)
//   23    caps: 1 a round start, 2 a round end (0: cut flat)
//   24-27 dashes: period, the part of it that is drawn, phase (plane units along the stroke), -;
//         or, for a text picture, its place in the atlas (u0, v0, u1, v1)
export const STRIDE = 28;

export const KIND = { line: 0, arc: 1, box: 2, tex: 3 };
const NO_DASH = [0, 0, 0, 0];

export const frame = (o = [0, 0, 0], x = [1, 0, 0], y = [0, 1, 0], s = 1) => ({ o, x, y, s });

export class Batch {
  constructor(capacity = 4096) {
    this.data = new Float32Array(capacity * STRIDE);
    this.n = 0;
    this.layers = [];
  }

  reset() {
    this.n = 0;
    this.layers.length = 0;
    return this;
  }

  // Everything added from here on is drawn together: blend 'add' (light adds up), 'max' (strokes that
  // cross do not get brighter: the letters), or 'over' (covers what is behind by its alpha).
  // clip: [from, to], heights of the frame (-1 the bottom, 1 the top) outside which the layer is not drawn
  layer(name, blend = 'add', gain = 1, clip = null) {
    const last = this.layers[this.layers.length - 1];
    if (last) last.count = this.n - last.start;
    this.layers.push({ name, blend, gain, clip, start: this.n, count: 0 });
    return this;
  }

  // another batch's strokes added to the current layer
  append(other) {
    const need = (this.n + other.n) * STRIDE;
    while (need > this.data.length) this._grow();
    this.data.set(other.data.subarray(0, other.n * STRIDE), this.n * STRIDE);
    this.n += other.n;
    return this;
  }

  // the layers with their counts filled in
  done() {
    const last = this.layers[this.layers.length - 1];
    if (last) last.count = this.n - last.start;
    return this;
  }

  _grow() {
    const d = new Float32Array(this.data.length * 2);
    d.set(this.data);
    this.data = d;
  }

  _put(cx, cy, cz, ax, ay, sh0, sh1, sh2, sh3, kind, col, o, aux) {
    if ((this.n + 1) * STRIDE > this.data.length) this._grow();
    const d = this.data;
    let i = this.n * STRIDE;
    d[i++] = cx;
    d[i++] = cy;
    d[i++] = cz;
    d[i++] = ax[0];
    d[i++] = ax[1];
    d[i++] = ax[2];
    d[i++] = ay[0];
    d[i++] = ay[1];
    d[i++] = ay[2];
    d[i++] = sh0;
    d[i++] = sh1;
    d[i++] = sh2;
    d[i++] = sh3;
    d[i++] = o.t0 ?? 0;
    d[i++] = o.t1 ?? 1;
    const g = o.gain ?? 1;
    d[i++] = col[0] * g;
    d[i++] = col[1] * g;
    d[i++] = col[2] * g;
    d[i++] = o.alpha ?? 1;
    d[i++] = kind;
    d[i++] = o.soft ?? 0;
    d[i++] = o.head ?? 0;
    d[i++] = o.tail ?? 0;
    d[i++] = o.caps ?? 0;
    d[i++] = aux[0];
    d[i++] = aux[1];
    d[i++] = aux[2];
    d[i++] = aux[3];
    this.n++;
  }

  // a line from (x1, y1) to (x2, y2) of half width w
  line(f, x1, y1, x2, y2, w, col, o = {}) {
    const s = f.s;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const ux = len > 0 ? dx / len : 1;
    const uy = len > 0 ? dy / len : 0;
    const mx = (x1 + x2) * 0.5 * s;
    const my = (y1 + y2) * 0.5 * s;
    const X = f.x;
    const Y = f.y;
    const ax = [X[0] * ux + Y[0] * uy, X[1] * ux + Y[1] * uy, X[2] * ux + Y[2] * uy];
    const ay = [Y[0] * ux - X[0] * uy, Y[1] * ux - X[1] * uy, Y[2] * ux - X[2] * uy];
    const dash = o.dash ? [o.dash[0] * s, o.dash[1], (o.dash[2] ?? 0) * s, 0] : NO_DASH;
    this._put(f.o[0] + X[0] * mx + Y[0] * my, f.o[1] + X[1] * mx + Y[1] * my, f.o[2] + X[2] * mx + Y[2] * my, ax, ay, len * 0.5 * s, w * s, 0, 0, KIND.line, col, o, dash);
  }

  // an arc of a circle about (cx, cy), from angle a1 to a2 (radians; a2 < a1 runs clockwise)
  arc(f, cx, cy, r, a1, a2, w, col, o = {}) {
    const s = f.s;
    const X = f.x;
    const Y = f.y;
    const px = cx * s;
    const py = cy * s;
    const dash = o.dash ? [o.dash[0] * s, o.dash[1], (o.dash[2] ?? 0) * s, 0] : NO_DASH;
    this._put(f.o[0] + X[0] * px + Y[0] * py, f.o[1] + X[1] * px + Y[1] * py, f.o[2] + X[2] * px + Y[2] * py, X, Y, r * s, w * s, a1, a2, KIND.arc, col, o, dash);
  }

  // a round dot of radius r
  dot(f, x, y, r, col, o = {}) {
    const s = f.s;
    const X = f.x;
    const Y = f.y;
    const px = x * s;
    const py = y * s;
    this._put(f.o[0] + X[0] * px + Y[0] * py, f.o[1] + X[1] * px + Y[1] * py, f.o[2] + X[2] * px + Y[2] * py, X, Y, 0, r * s, 0, 0, KIND.line, col, { ...o, caps: 3 }, NO_DASH);
  }

  // a box about (cx, cy), hw by hh (half sizes), turned by o.rot radians; filled, or with o.outline (a
  // half width) only its edge; o.corner rounds its corners
  box(f, cx, cy, hw, hh, col, o = {}) {
    const s = f.s;
    let X = f.x;
    let Y = f.y;
    if (o.rot) {
      const c = Math.cos(o.rot);
      const sn = Math.sin(o.rot);
      const X2 = [X[0] * c + Y[0] * sn, X[1] * c + Y[1] * sn, X[2] * c + Y[2] * sn];
      Y = [Y[0] * c - X[0] * sn, Y[1] * c - X[1] * sn, Y[2] * c - X[2] * sn];
      X = X2;
    }
    const px = cx * s;
    const py = cy * s;
    const dash = o.dash ? [o.dash[0] * s, o.dash[1], (o.dash[2] ?? 0) * s, 0] : NO_DASH;
    this._put(f.o[0] + f.x[0] * px + f.y[0] * py, f.o[1] + f.x[1] * px + f.y[1] * py, f.o[2] + f.x[2] * px + f.y[2] * py, X, Y, hw * s, hh * s, (o.corner ?? 0) * s, (o.outline ?? 0) * s, KIND.box, col, o, dash);
  }

  // a picture of text from the atlas: uv = [u0, v0, u1, v1]
  tex(f, cx, cy, hw, hh, uv, col, o = {}) {
    const s = f.s;
    const px = cx * s;
    const py = cy * s;
    this._put(f.o[0] + f.x[0] * px + f.y[0] * py, f.o[1] + f.x[1] * px + f.y[1] * py, f.o[2] + f.x[2] * px + f.y[2] * py, f.x, f.y, hw * s, hh * s, 0, 0, KIND.tex, col, o, uv);
  }
}
