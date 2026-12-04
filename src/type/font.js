// The piece's own letters: a geometric alphabet in which every letter is a few separate strokes, each
// a straight line, an arc of a circle, or a dot. The picture never fills an outline: it draws these
// strokes one by one, as light (src/type/set.js places them, src/film/ animates them).
//
// Units: the x-height is 1 (from the baseline, y = 0, to the middle of a stroke lying under the
// x-height line); x runs right, y up. A stroke is given by its centre line; its thickness comes later
// (the weight, a half-width w). The bowls are circles of radius R = 0.5.
//
// A glyph: { w, l, r, strokes }
//   w        the width of its skeleton (centre lines), from x = 0
//   l, r     what its left and right sides are for spacing: 's' a straight stem, 'r' a round bowl,
//            'o' open or slanted, 'n' nothing (punctuation that sets its own gap)
//   strokes  the strokes in the order a hand would write them; each a list of segments drawn in one
//            movement, end to start:
//              { k: 'l', x1, y1, x2, y2, c1, c2 }  a line; c1 / c2 the caps at its start / end:
//                                                 'b' cut flat, 'q' cut flat half a thickness further
//                                                 (a stem standing on the baseline), 'r' round
//              { k: 'a', cx, cy, r, a1, a2 }      an arc from angle a1 to a2 (radians, 0 = +x,
//                                                 counter-clockwise positive; a2 < a1 runs clockwise)
//              { k: 'd', x, y }                   a dot
import { DEG } from '../math.js';

export const R = 0.5; // the bowls' radius
export const ASC = 1.72; // ascenders
export const DESC = -0.7; // descenders
export const CAP = 1.46; // capitals and figures
export const DOT_Y = 1.44; // the dots of i and j

const L = (x1, y1, x2, y2, caps = 'bb') => ({ k: 'l', x1, y1, x2, y2, c1: caps[0], c2: caps[1] });
const A = (cx, cy, r, a1, a2) => ({ k: 'a', cx, cy, r, a1: a1 * DEG, a2: a2 * DEG });
const D = (x, y) => ({ k: 'd', x, y });
const G = (w, l, r, ...strokes) => ({ w, l, r, strokes: strokes.map((s) => (Array.isArray(s) ? s : [s])) });

// half the capitals' height: the radius of C, G, O, Q
const H = CAP / 2;

export const GLYPHS = {
  // ---- lower case
  a: G(1, 'r', 's', A(R, R, R, 0, 360), L(1, 1, 1, 0, 'qq')),
  b: G(1, 's', 'r', L(0, ASC, 0, 0, 'qq'), A(R, R, R, 180, -180)),
  c: G(0.86, 'r', 'o', A(R, R, R, 45, 315)),
  d: G(1, 'r', 's', A(R, R, R, 0, 360), L(1, ASC, 1, 0, 'qq')),
  e: G(1, 'r', 'r', L(0, R, 1, R), A(R, R, R, 0, 315)),
  f: G(0.62, 'o', 'o', [A(0.52, ASC - 0.3, 0.3, 55, 180), L(0.22, ASC - 0.3, 0.22, 0, 'bq')], L(0, 1, 0.56, 1)),
  g: G(1, 'r', 's', A(R, R, R, 0, 360), [L(1, 1, 1, DESC + R, 'qb'), A(R, DESC + R, R, 0, -150)]),
  h: G(1, 's', 's', L(0, ASC, 0, 0, 'qq'), [A(R, R, R, 180, 0), L(1, R, 1, 0, 'bq')]),
  i: G(0, 's', 's', L(0, 1, 0, 0, 'qq'), D(0, DOT_Y)),
  j: G(0.3, 'o', 's', [L(0.3, 1, 0.3, DESC + 0.3, 'qb'), A(0, DESC + 0.3, 0.3, 0, -110)], D(0.3, DOT_Y)),
  k: G(0.74, 's', 'o', L(0, ASC, 0, 0, 'qq'), L(0, 0.42, 0.7, 1, 'br'), L(0.26, 0.635, 0.74, 0, 'br')),
  l: G(0, 's', 's', L(0, ASC, 0, 0, 'qq')),
  m: G(1.64, 's', 's', L(0, 1, 0, 0, 'qq'), [A(0.41, 0.59, 0.41, 180, 0), L(0.82, 0.59, 0.82, 0, 'bq')], [A(1.23, 0.59, 0.41, 180, 0), L(1.64, 0.59, 1.64, 0, 'bq')]),
  n: G(1, 's', 's', L(0, 1, 0, 0, 'qq'), [A(R, R, R, 180, 0), L(1, R, 1, 0, 'bq')]),
  o: G(1, 'r', 'r', A(R, R, R, 90, 450)),
  p: G(1, 's', 'r', L(0, 1, 0, DESC, 'qq'), A(R, R, R, 180, -180)),
  q: G(1, 'r', 's', A(R, R, R, 0, 360), L(1, 1, 1, DESC, 'qq')),
  r: G(0.66, 's', 'o', L(0, 1, 0, 0, 'qq'), A(0.38, 0.62, 0.38, 180, 38)),
  s: G(0.5, 'o', 'o', [A(0.25, 0.75, 0.25, 30, 270), A(0.25, 0.25, 0.25, 90, -150)]),
  t: G(0.62, 'o', 'o', [L(0.22, DOT_Y, 0.22, 0.3, 'qb'), A(0.52, 0.3, 0.3, 180, 300)], L(0, 1, 0.56, 1)),
  u: G(1, 's', 's', [L(0, 1, 0, R, 'qb'), A(R, R, R, 180, 360)], L(1, 1, 1, 0, 'qq')),
  v: G(0.88, 'o', 'o', L(0, 1, 0.44, 0, 'br'), L(0.88, 1, 0.44, 0, 'br')),
  w: G(1.36, 'o', 'o', L(0, 1, 0.34, 0, 'br'), L(0.68, 1, 0.34, 0, 'rr'), L(0.68, 1, 1.02, 0, 'rr'), L(1.36, 1, 1.02, 0, 'br')),
  x: G(0.8, 'o', 'o', L(0, 1, 0.8, 0), L(0.8, 1, 0, 0)),
  y: G(0.88, 'o', 'o', L(0, 1, 0.44, 0, 'br'), L(0.88, 1, 0.132, DESC)),
  z: G(0.78, 'o', 'o', L(0, 1, 0.78, 1, 'br'), L(0.78, 1, 0, 0, 'rr'), L(0, 0, 0.78, 0, 'rb')),

  // ---- capitals
  A: G(1.2, 'o', 'o', L(0, 0, 0.6, CAP, 'br'), L(1.2, 0, 0.6, CAP, 'br'), L(0.197, 0.48, 1.003, 0.48)),
  B: G(0.84, 's', 'r', L(0, CAP, 0, 0, 'qq'), [L(0, CAP, 0.46, CAP), A(0.46, CAP - 0.35, 0.35, 90, -90), L(0.46, CAP - 0.7, 0, CAP - 0.7)], [L(0, 0.76, 0.46, 0.76), A(0.46, 0.38, 0.38, 90, -90), L(0.46, 0, 0, 0)]),
  C: G(1.25, 'r', 'o', A(H, H, H, 45, 315)),
  D: G(1.2, 's', 'r', L(0, CAP, 0, 0, 'qq'), [L(0, CAP, 0.47, CAP), A(0.47, H, H, 90, -90), L(0.47, 0, 0, 0)]),
  E: G(0.8, 's', 'o', L(0, CAP, 0, 0, 'qq'), L(0, CAP, 0.8, CAP), L(0, 0.76, 0.7, 0.76), L(0, 0, 0.8, 0)),
  F: G(0.76, 's', 'o', L(0, CAP, 0, 0, 'qq'), L(0, CAP, 0.76, CAP), L(0, 0.76, 0.66, 0.76)),
  G: G(1.46, 'r', 's', A(H, H, H, 45, 360), L(CAP, H, 0.86, H)),
  H: G(1.1, 's', 's', L(0, CAP, 0, 0, 'qq'), L(0, 0.76, 1.1, 0.76), L(1.1, CAP, 1.1, 0, 'qq')),
  I: G(0, 's', 's', L(0, CAP, 0, 0, 'qq')),
  J: G(0.6, 'o', 's', [L(0.6, CAP, 0.6, 0.32, 'qb'), A(0.28, 0.32, 0.32, 0, -160)]),
  K: G(0.95, 's', 'o', L(0, CAP, 0, 0, 'qq'), L(0, 0.62, 0.9, CAP, 'br'), L(0.3, 0.9, 0.95, 0, 'br')),
  L: G(0.72, 's', 'o', L(0, CAP, 0, 0, 'qq'), L(0, 0, 0.72, 0)),
  M: G(1.5, 's', 's', L(0, 0, 0, CAP, 'qr'), L(0, CAP, 0.75, 0.1, 'rr'), L(1.5, CAP, 0.75, 0.1, 'rr'), L(1.5, CAP, 1.5, 0, 'rq')),
  N: G(1.14, 's', 's', L(0, 0, 0, CAP, 'qr'), L(0, CAP, 1.14, 0, 'rr'), L(1.14, 0, 1.14, CAP, 'rq')),
  O: G(CAP, 'r', 'r', A(H, H, H, 90, 450)),
  P: G(0.82, 's', 'r', L(0, CAP, 0, 0, 'qq'), [L(0, CAP, 0.44, CAP), A(0.44, CAP - 0.38, 0.38, 90, -90), L(0.44, CAP - 0.76, 0, CAP - 0.76)]),
  Q: G(CAP, 'r', 'r', A(H, H, H, 90, 450), L(0.9, 0.4, CAP, -0.12, 'rr')),
  R: G(0.9, 's', 'o', L(0, CAP, 0, 0, 'qq'), [L(0, CAP, 0.44, CAP), A(0.44, CAP - 0.38, 0.38, 90, -90), L(0.44, CAP - 0.76, 0, CAP - 0.76)], L(0.38, 0.7, 0.9, 0, 'br')),
  S: G(0.76, 'o', 'o', [A(0.39, CAP - 0.365, 0.365, 30, 270), A(0.39, 0.365, 0.365, 90, -150)]),
  T: G(1, 'o', 'o', L(0, CAP, 1, CAP), L(0.5, CAP, 0.5, 0, 'bq')),
  U: G(1.1, 's', 's', [L(0, CAP, 0, 0.55, 'qb'), A(0.55, 0.55, 0.55, 180, 360), L(1.1, 0.55, 1.1, CAP, 'bq')]),
  V: G(1.2, 'o', 'o', L(0, CAP, 0.6, 0, 'br'), L(1.2, CAP, 0.6, 0, 'br')),
  W: G(1.8, 'o', 'o', L(0, CAP, 0.45, 0, 'br'), L(0.9, CAP, 0.45, 0, 'rr'), L(0.9, CAP, 1.35, 0, 'rr'), L(1.8, CAP, 1.35, 0, 'br')),
  X: G(1, 'o', 'o', L(0, CAP, 1, 0), L(1, CAP, 0, 0)),
  Y: G(1.1, 'o', 'o', L(0, CAP, 0.55, 0.66, 'br'), L(1.1, CAP, 0.55, 0.66, 'br'), L(0.55, 0.66, 0.55, 0, 'rq')),
  Z: G(1, 'o', 'o', L(0, CAP, 1, CAP, 'br'), L(1, CAP, 0, 0, 'rr'), L(0, 0, 1, 0, 'rb')),

  // ---- figures, all 0.8 wide so that a counter does not shake as it counts
  0: G(0.8, 'r', 'r', [A(0.4, CAP - 0.4, 0.4, 180, 0), L(0.8, CAP - 0.4, 0.8, 0.4), A(0.4, 0.4, 0.4, 0, -180), L(0, 0.4, 0, CAP - 0.4)]),
  1: G(0.8, 'r', 'r', L(0.14, CAP - 0.3, 0.44, CAP, 'br'), L(0.44, CAP, 0.44, 0, 'rq')),
  2: G(0.8, 'r', 'r', [A(0.4, CAP - 0.4, 0.4, 160, -45), L(0.683, 0.777, 0, 0, 'br')], L(0, 0, 0.8, 0, 'rb')),
  3: G(0.8, 'r', 'r', [A(0.4, 1.11, 0.35, 150, -90), A(0.4, 0.38, 0.38, 90, -150)]),
  4: G(0.8, 'r', 'r', L(0.62, CAP, 0, 0.42, 'rr'), L(0, 0.42, 0.82, 0.42, 'rb'), L(0.62, CAP, 0.62, 0, 'rq')),
  5: G(0.8, 'r', 'r', L(0.74, CAP, 0.08, CAP, 'br'), [L(0.08, CAP, 0.08, 0.78, 'rb'), A(0.36, 0.44, 0.44, 129.5, -150)]),
  6: G(0.8, 'r', 'r', L(0.453, CAP, 0.0375, 0.569, 'bb'), A(0.4, 0.4, 0.4, 155, -205)),
  7: G(0.8, 'r', 'r', L(0, CAP, 0.8, CAP, 'br'), L(0.8, CAP, 0.26, 0, 'rb')),
  8: G(0.8, 'r', 'r', A(0.4, 1.11, 0.35, -90, 270), A(0.4, 0.38, 0.38, 90, -270)),
  9: G(0.8, 'r', 'r', A(0.4, CAP - 0.4, 0.4, -25, 335), L(0.7625, 0.891, 0.347, 0, 'bb')),

  // ---- punctuation
  '.': G(0, 'n', 'n', D(0, 0)),
  ',': G(0, 'n', 'n', L(0.03, 0.05, -0.07, -0.26, 'rr')),
  ':': G(0, 'n', 'n', D(0, 0.86), D(0, 0)),
  '…': G(0.72, 'n', 'n', D(0, 0), D(0.36, 0), D(0.72, 0)),
  '’': G(0, 'n', 'n', L(0.03, ASC, -0.05, ASC - 0.3, 'rr')),
  // quotation marks: the apostrophe's stroke twice; in lines of one thickness the opening and the
  // closing mark are the same shape
  '“': G(0.2, 'n', 'n', L(0.03, ASC, -0.05, ASC - 0.3, 'rr'), L(0.23, ASC, 0.15, ASC - 0.3, 'rr')),
  '”': G(0.2, 'n', 'n', L(0.03, ASC, -0.05, ASC - 0.3, 'rr'), L(0.23, ASC, 0.15, ASC - 0.3, 'rr')),
  '"': G(0.2, 'n', 'n', L(0.03, ASC, -0.05, ASC - 0.3, 'rr'), L(0.23, ASC, 0.15, ASC - 0.3, 'rr')),
  '-': G(0.46, 'n', 'n', L(0, R, 0.46, R)),
  '–': G(0.9, 'n', 'n', L(0, R, 0.9, R)),
  '/': G(0.62, 'o', 'o', L(0.62, ASC, 0, DESC * 0.4)),
};

// the gap a side leaves beside itself, in x-heights; two neighbours' gaps add up
export const SIDE = { s: 0.2, r: 0.11, o: 0.07, n: 0.13 };
// the space between words, added to the room the two letters beside it keep anyway
export const SPACE = 0.5;

// the length of a segment's centre line
export function segLength(s) {
  if (s.k === 'l') return Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  if (s.k === 'a') return Math.abs(s.a2 - s.a1) * s.r;
  return 0;
}

// the point at u (0 .. 1) along a segment, and the direction of travel there (a unit vector)
export function segPoint(s, u) {
  if (s.k === 'l') {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const n = Math.hypot(dx, dy) || 1;
    return { x: s.x1 + dx * u, y: s.y1 + dy * u, tx: dx / n, ty: dy / n };
  }
  if (s.k === 'a') {
    const a = s.a1 + (s.a2 - s.a1) * u;
    const dir = Math.sign(s.a2 - s.a1) || 1;
    return { x: s.cx + s.r * Math.cos(a), y: s.cy + s.r * Math.sin(a), tx: -Math.sin(a) * dir, ty: Math.cos(a) * dir };
  }
  return { x: s.x, y: s.y, tx: 0, ty: 1 };
}

export function hasGlyph(ch) {
  return Object.hasOwn(GLYPHS, ch);
}
