// Pieces: the planes and lines the words are made of. A letter is never set as type here: each line and
// each curve of its skeleton (src/type/font.js) is a piece of its own, a bar, a band, a disc, an arc, a
// hair line, with a pose that changes all the time. Pieces drift through the picture as shapes, fall
// into place as a word while it is sung, and go on as shapes again.
//
// A pose says where a piece is and what it looks like:
//   c       its middle (a world point)
//   x, y    the plane it lies in (two unit vectors at right angles)
//   ang     its direction in that plane (radians from x)
//   len     its length along its centre line (world units)
//   k       its curvature (1 / radius, world units; 0 straight; positive bends to its left)
//   w       half its thickness (world units): a hair line, or a plane when it is large
//   gain    its brightness
//   soft    how far out of focus it is (a blur radius, world units; usually absent)
// Two poses can be mixed, so a straight bar can bend into a letter's bowl, a ring can open into a line,
// a hair line can swell into a plane. Pure.
import { segLength } from '../type/font.js';
import { BASE } from '../type/set.js';
import { hash11 } from '../ease.js';
import { charTimes } from './kit.js';
import { journeyAt } from './world.js';

let seq = 0; // a running number: every piece's own randomness

// how a skeleton is built into pieces: half widths (x-heights) for upright, level and slanted lines and
// for curves; fill, how far the curves are filled in toward their centres; dot, the dots' radius
export function build(b) {
  if (typeof b === 'number') return { stem: b, bar: b, diag: b, arc: b, fill: 0, dot: 1.35 * b };
  const stem = b.stem ?? BASE;
  return { stem, bar: b.bar ?? stem, diag: b.diag ?? stem, arc: b.arc ?? BASE, fill: b.fill ?? 0, dot: b.dot ?? 1.35 * Math.max(BASE, Math.min(stem, 0.14)) };
}
export function mixBuild(a, b, e) {
  const A = build(a);
  const B = build(b);
  const m = (k) => A[k] + (B[k] - A[k]) * e;
  return { stem: m('stem'), bar: m('bar'), diag: m('diag'), arc: m('arc'), fill: m('fill'), dot: m('dot') };
}
export const BUILDS = {
  hair: 0.028,
  line: 0.06,
  stems: { stem: 0.23, bar: 0.035, diag: 0.035, arc: 0.03 },
  bars: { stem: 0.03, bar: 0.2, diag: 0.03, arc: 0.03 },
  discs: { stem: 0.035, bar: 0.035, diag: 0.035, arc: 0.03, fill: 1 },
  blocks: { stem: 0.19, bar: 0.19, diag: 0.19, arc: 0.19 },
  solid: { stem: 0.2, bar: 0.16, diag: 0.16, arc: 0.03, fill: 1 },
  rings: { stem: 0.03, bar: 0.03, diag: 0.03, arc: 0.03, fill: 0.45 },
};

// The pieces of one word set on its own plane.
//   item: { word, set, f }: the word's times ({ w, t0, t1, c } of the lyrics, or { t0, t1, times: one
//         per character }), its setting (kit.js set), its plane (origin at the left end of the
//         baseline, s the x-height in world units)
//   o:    pal: the colours the pieces take in turn; counter: { c, n } shared by a phrase's words
// A piece: { id, seg, f, kind, col, tOn (when its letter is sung), t0, t1 (its word), gi, order, n }
export function piecesOf(item, o = {}) {
  const { word, set, f } = item;
  const pal = o.pal;
  const counter = o.counter || { c: 0, n: 0 };
  const times = word.times || charTimes(word);
  const glyphT = set.glyphs.map((g) => times[g.ci]);
  const out = [];
  for (const st of set.strokes) {
    const tg = glyphT[st.gi];
    const next = st.gi + 1 < glyphT.length ? glyphT[st.gi + 1] : tg + 0.3;
    st.segs.forEach((seg, k) => {
      const id = seq++;
      // a colour of the palette, never the one of the piece before
      counter.c = (counter.c + 1 + Math.floor(hash11(id * 3 + 1) * (pal.length - 1))) % pal.length;
      let kind = 'arc';
      if (seg.k === 'd') kind = 'dot';
      else if (seg.k === 'l') {
        const l = segLength(seg);
        kind = Math.abs(seg.x2 - seg.x1) / l < 0.02 ? 'stem' : Math.abs(seg.y2 - seg.y1) / l < 0.02 ? 'bar' : 'diag';
      }
      // an ellipsis's dots come one by one through the held note
      const late = st.ch === '…' ? 0.25 + 0.5 * st.si : 0;
      out.push({
        id,
        seg,
        f,
        kind,
        ch: st.ch,
        col: pal[counter.c],
        tOn: tg + late + Math.min(0.05 * (st.si + k), Math.max(next - tg, 0.06) * 0.6),
        t0: word.t0,
        t1: word.t1,
        gi: st.gi,
        order: counter.n++,
        r1: hash11(id * 7 + 1),
        r2: hash11(id * 7 + 2),
        r3: hash11(id * 7 + 3),
        r4: hash11(id * 7 + 4),
      });
    });
  }
  return out;
}

// The pose of a piece as part of its letter, built as b says (build()).
export function letterPose(p, b, gain = 1) {
  const B = build(b);
  const f = p.f;
  const s = f.s;
  const seg = p.seg;
  let cx;
  let cy;
  let ang;
  let len;
  let k = 0;
  let w;
  if (seg.k === 'd') {
    cx = seg.x;
    cy = seg.y;
    ang = 0;
    len = 0;
    w = B.dot;
  } else if (seg.k === 'l') {
    let { x1, y1, x2, y2 } = seg;
    const l = segLength(seg);
    const ux = (x2 - x1) / l;
    const uy = (y2 - y1) / l;
    // a stem stands half a base thickness past the baseline and the x-height, whatever its own weight
    if (seg.c1 === 'q') {
      x1 -= ux * BASE;
      y1 -= uy * BASE;
    }
    if (seg.c2 === 'q') {
      x2 += ux * BASE;
      y2 += uy * BASE;
    }
    cx = (x1 + x2) / 2;
    cy = (y1 + y2) / 2;
    ang = Math.atan2(uy, ux);
    len = Math.hypot(x2 - x1, y2 - y1);
    w = B[p.kind];
  } else {
    // the curve keeps its outer edge and grows inward
    const outer = seg.r + BASE;
    w = B.arc + (outer / 2 - B.arc) * B.fill;
    const rc = outer - w;
    const sweep = seg.a2 - seg.a1;
    const dir = Math.sign(sweep) || 1;
    const am = (seg.a1 + seg.a2) / 2;
    cx = seg.cx + rc * Math.cos(am);
    cy = seg.cy + rc * Math.sin(am);
    ang = Math.atan2(Math.cos(am) * dir, -Math.sin(am) * dir);
    len = Math.abs(sweep) * rc;
    k = dir / rc;
  }
  return {
    c: [f.o[0] + (f.x[0] * cx + f.y[0] * cy) * s, f.o[1] + (f.x[1] * cx + f.y[1] * cy) * s, f.o[2] + (f.x[2] * cx + f.y[2] * cy) * s],
    x: f.x,
    y: f.y,
    ang,
    len: len * s,
    k: k / s,
    w: w * s,
    gain,
  };
}

const lerp = (a, b, e) => a + (b - a) * e;

// the pose a part e of the way from a to b; a piece turns the short way round
export function mixPose(a, b, e) {
  if (e <= 0) return a;
  if (e >= 1) return b;
  let da = b.ang - a.ang;
  da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
  let x = a.x;
  let y = a.y;
  if (a.x !== b.x || a.y !== b.y) {
    x = [lerp(a.x[0], b.x[0], e), lerp(a.x[1], b.x[1], e), lerp(a.x[2], b.x[2], e)];
    const xl = Math.hypot(x[0], x[1], x[2]) || 1;
    x = [x[0] / xl, x[1] / xl, x[2] / xl];
    y = [lerp(a.y[0], b.y[0], e), lerp(a.y[1], b.y[1], e), lerp(a.y[2], b.y[2], e)];
    const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    y = [y[0] - x[0] * d, y[1] - x[1] * d, y[2] - x[2] * d];
    const yl = Math.hypot(y[0], y[1], y[2]) || 1;
    y = [y[0] / yl, y[1] / yl, y[2] / yl];
  }
  return {
    c: [lerp(a.c[0], b.c[0], e), lerp(a.c[1], b.c[1], e), lerp(a.c[2], b.c[2], e)],
    x,
    y,
    ang: a.ang + da * e,
    len: lerp(a.len, b.len, e),
    k: lerp(a.k, b.k, e),
    w: lerp(a.w, b.w, e),
    gain: lerp(a.gain, b.gain, e),
    soft: lerp(a.soft || 0, b.soft || 0, e),
  };
}

// a pose made s times as large about a world point P (its place, length and thickness; the plane stays)
export function scaledAbout(p, P, s) {
  return { c: [P[0] + (p.c[0] - P[0]) * s, P[1] + (p.c[1] - P[1]) * s, P[2] + (p.c[2] - P[2]) * s], x: p.x, y: p.y, ang: p.ang, len: p.len * s, k: p.k / s, w: p.w * s, gain: p.gain, soft: (p.soft || 0) * s };
}

// a pose brought toward a world point E (the eye) by the part q of the way, keeping its own size: on
// the screen it stays where it was and grows 1 / (1 - q) times
export function nearer(p, E, q) {
  return { ...p, c: [p.c[0] + (E[0] - p.c[0]) * q, p.c[1] + (E[1] - p.c[1]) * q, p.c[2] + (E[2] - p.c[2]) * q] };
}

// a pose in a plane { o, x, y, s } at the plane's (px, py): a helper for the scenes' own shapes
export function poseIn(plane, px, py, ang, len, w, o = {}) {
  const s = plane.s;
  return {
    c: [plane.o[0] + (plane.x[0] * px + plane.y[0] * py) * s, plane.o[1] + (plane.x[1] * px + plane.y[1] * py) * s, plane.o[2] + (plane.x[2] * px + plane.y[2] * py) * s],
    x: plane.x,
    y: plane.y,
    ang,
    len: len * s,
    k: (o.k || 0) / s,
    w: w * s,
    gain: o.gain ?? 1,
  };
}

// A pose into a batch, in colour col.
//   o: t0, t1 (the part of its length that is there), soft, head, tail, dash, alpha, caps (round ends)
export function drawPose(batch, pose, col, o = {}) {
  if (!(pose.gain > 0) || !(pose.w > 0)) return;
  const f = { o: pose.c, x: pose.x, y: pose.y, s: 1 };
  const opt = { ...o, gain: pose.gain * (o.gain ?? 1) };
  if (pose.soft) opt.soft = pose.soft + (o.soft || 0);
  if (pose.len <= 1e-9) {
    batch.dot(f, 0, 0, pose.w, col, opt);
    return;
  }
  const ca = Math.cos(pose.ang);
  const sa = Math.sin(pose.ang);
  const bend = pose.k * pose.len; // the angle it turns through
  if (Math.abs(bend) < 0.004) {
    const h = pose.len / 2;
    batch.line(f, -ca * h, -sa * h, ca * h, sa * h, pose.w, col, opt);
    return;
  }
  const r = 1 / Math.abs(pose.k);
  const sgn = Math.sign(pose.k);
  // the centre lies to the left of the direction for a positive curvature
  const ox = -sa * r * sgn;
  const oy = ca * r * sgn;
  const am = Math.atan2(-oy, -ox);
  const half = Math.min(Math.abs(bend), 2 * Math.PI) / 2;
  batch.arc(f, ox, oy, r, am - half * sgn, am + half * sgn, Math.min(pose.w, r), col, opt);
}

// the pose moved by a world vector, turned by rot in its plane and sized by scale (length and
// thickness; its curvature follows)
export function movedPose(p, d, rot = 0, scale = 1) {
  return { c: [p.c[0] + d[0], p.c[1] + d[1], p.c[2] + d[2]], x: p.x, y: p.y, ang: p.ang + rot, len: p.len * scale, k: p.k / scale, w: p.w * scale, gain: p.gain };
}

// ---- travelling on
// A piece that has let go travels on into the depth of the picture and stays there as a small far
// light for the rest of the song: the night sky of the film is made of the words already sung
// ("nothing is ever over, the light goes traveling on").

// The piece leaves from pose at time t (eye: the camera's place then): along its own line of sight, so
// on the screen it shrinks where it was, drifting by o.drift ([x, y] of its plane) and a little apart
// from the others. It remembers where the camera's journey was then (from): it travels on with the
// journey, and keeps its own place sideways while the camera walks its arcs.
export function sendOff(p, pose, t, eye, o = {}) {
  const v = [pose.c[0] - eye[0], pose.c[1] - eye[1], pose.c[2] - eye[2]];
  const vl = Math.hypot(v[0], v[1], v[2]) || 1;
  const drift = o.drift || [0, 0.03];
  const apart = o.apart ?? 0.05;
  const jx = drift[0] + (p.r1 - 0.5) * apart;
  const jy = drift[1] + (p.r2 - 0.5) * apart;
  const d = [v[0] / vl + pose.x[0] * jx + pose.y[0] * jy, v[1] / vl + pose.x[1] * jx + pose.y[1] * jy, v[2] / vl + pose.x[2] * jx + pose.y[2] * jy];
  const dl = Math.hypot(d[0], d[1], d[2]);
  const far = o.far || [26, 78];
  p.far = {
    pose,
    t,
    from: journeyAt(t),
    dir: [d[0] / dl, d[1] / dl, d[2] / dl],
    dist: far[0] + (far[1] - far[0]) * p.r3,
    T: 5.5 + 4 * p.r4,
    spin: (p.r1 - 0.5) * 1.6,
    gain: o.gain ?? 0.9,
  };
}

// the pose of a piece that has let go, at t (at: where the camera's journey is now, world.js journeyAt)
export function farPose(p, t, at) {
  const F = p.far;
  const tau = t - F.t;
  const g = 1 - Math.exp(-tau / F.T);
  const start = (tau * tau) / (tau * tau + 0.5);
  const dist = F.dist * g * start;
  // once it is far it keeps its place ahead of the journey: it travels with us
  const follow = tau >= 2.5 ? 1 : (tau / 2.5) * (tau / 2.5) * (3 - (2 * tau) / 2.5);
  const tw = 0.8 + 0.2 * Math.sin(t * (0.5 + 1.3 * p.r2) + p.id);
  const lit = F.pose.gain + (F.gain - F.pose.gain) * Math.min(tau / 3, 1);
  return {
    c: [F.pose.c[0] + (at[0] - F.from[0]) * follow + F.dir[0] * dist, F.pose.c[1] + (at[1] - F.from[1]) * follow + F.dir[1] * dist, F.pose.c[2] + (at[2] - F.from[2]) * follow + F.dir[2] * dist],
    x: F.pose.x,
    y: F.pose.y,
    ang: F.pose.ang + F.spin * g * start,
    len: F.pose.len,
    k: F.pose.k,
    w: F.pose.w,
    gain: lit * tw,
  };
}

// every piece that has let go by t, into the batch (at: where the camera's journey is now); flash(id),
// if given, says how much more a far light shines just now (ripples.js: the far lights answer the notes)
export function drawFarPieces(batch, pieces, t, at, gain = 1, flash = null) {
  for (const p of pieces) {
    if (!p.far || t < p.far.t) continue;
    drawPose(batch, farPose(p, t, at), p.col, { gain: flash ? gain * (1 + 3.2 * flash(p.id)) : gain });
  }
}

// ---- glass
// A pose drawn as a pane of glass: only its edge is bright, its face a faint sheen.
//   o: edge (the edge's half thickness, world units), sheen (the face's brightness, of the edge's), and
//   the batch's options
export function drawPane(batch, pose, col, o = {}) {
  if (!(pose.gain > 0) || !(pose.w > 0)) return;
  const edge = o.edge ?? 0.0035;
  const sheen = o.sheen ?? 0.1;
  const f = { o: pose.c, x: pose.x, y: pose.y, s: 1 };
  const opt = { gain: pose.gain * (o.gain ?? 1), soft: pose.soft || 0 };
  const face = { gain: opt.gain * sheen, soft: opt.soft };
  if (pose.len <= 1e-9) {
    batch.arc(f, 0, 0, Math.max(pose.w - edge, edge), 0, 2 * Math.PI, edge, col, opt);
    batch.dot(f, 0, 0, pose.w, col, face);
    return;
  }
  const bend = pose.k * pose.len;
  if (Math.abs(bend) < 0.004) {
    batch.box(f, 0, 0, pose.len / 2 - edge, pose.w - edge, col, { ...opt, rot: pose.ang, outline: edge });
    batch.box(f, 0, 0, pose.len / 2, pose.w, col, { ...face, rot: pose.ang });
    return;
  }
  const ca = Math.cos(pose.ang);
  const sa = Math.sin(pose.ang);
  const r = 1 / Math.abs(pose.k);
  const sgn = Math.sign(pose.k);
  const ox = -sa * r * sgn;
  const oy = ca * r * sgn;
  const am = Math.atan2(-oy, -ox);
  const half = Math.min(Math.abs(bend), 2 * Math.PI) / 2;
  const w = Math.min(pose.w, r);
  const a1 = am - half;
  const a2 = am + half;
  batch.arc(f, ox, oy, r + w - edge, a1, a2, edge, col, opt);
  if (r - w > 2 * edge) batch.arc(f, ox, oy, r - w + edge, a1, a2, edge, col, opt);
  if (half < Math.PI - 0.01) {
    for (const a of [a1, a2]) batch.line(f, ox + Math.cos(a) * Math.max(r - w, 0), oy + Math.sin(a) * Math.max(r - w, 0), ox + Math.cos(a) * (r + w), oy + Math.sin(a) * (r + w), edge, col, opt);
  }
  batch.arc(f, ox, oy, r, a1, a2, w, col, face);
}

// the pose mirrored in its plane about the level line through the world point P (a reflection in a floor)
export function mirrored(p, P) {
  const d = (p.c[0] - P[0]) * p.y[0] + (p.c[1] - P[1]) * p.y[1] + (p.c[2] - P[2]) * p.y[2];
  return { ...p, c: [p.c[0] - 2 * d * p.y[0], p.c[1] - 2 * d * p.y[1], p.c[2] - 2 * d * p.y[2]], ang: -p.ang, k: -p.k };
}
