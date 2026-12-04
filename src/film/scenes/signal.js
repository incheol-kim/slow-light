// "A signal crosses the dark, / touches me once, and lets go."
//
// One point of light crosses the frame on a straight line, and the line it leaves is the sentence:
// where the point passes, a stretch of the line lifts off, bends, and is a letter. The point is at each
// letter exactly as it is sung, so the line is drawn at the speed of the voice. (Metamorphosis: a line
// becomes the words that say what it is.)
//
// "me" stands below, dark: two letters of unlit glass. The point comes back, touches the first of them,
// and one wave of light runs through the panes, once, and fades. Then the point lets go and drifts off,
// and "go" (a ring and a ring with a tail) floats up after it.
import { stagePlane, eyeAt } from '../world.js';
import { words, smooth, clamp } from '../kit.js';
import { letterPose, mixPose, nearer, poseIn, drawPose, drawPane, sendOff, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { C } from '../palette.js';

const plane = stagePlane(57.5);
const LINE_Y = 0.42;
const LEFT = -2.2;
const RIGHT = 2.2;
const LINE_OUT = 58.25; // the letters fall back into the line

// ---- the line that is a sentence
const sentence = layPhrase(plane, [{ words: words(4, 0, 4), h: 0.085, y: LINE_Y + 0.07, cx: 0, track: 0.38 }], [C.moon, C.ice, C.peri]);
// where the point is at t: at every letter when it is sung, straight between
const knots = (() => {
  const seen = new Map();
  for (const p of sentence.pieces) {
    const key = `${p.t0}:${p.gi}`;
    const x = homeXY(p, plane)[0];
    const k = seen.get(key);
    if (!k) seen.set(key, [p.tOn, x]);
    else k[0] = Math.min(k[0], p.tOn);
  }
  const ks = [...seen.values()].sort((a, b) => a[0] - b[0]);
  // never backwards
  for (let i = 1; i < ks.length; i++) ks[i][1] = Math.max(ks[i][1], ks[i - 1][1] + 0.01);
  return [[53.75, LEFT], ...ks, [57.7, RIGHT]];
})();
function pointX(t) {
  if (t <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    if (t <= knots[i][0]) {
      const [t0, x0] = knots[i - 1];
      const [t1, x1] = knots[i];
      return x0 + ((x1 - x0) * (t - t0)) / (t1 - t0);
    }
  }
  return RIGHT;
}
const lineSc = {
  build: () => 0.03,
  // a stretch of the line under the letter's place
  into(p) {
    const h = homeXY(p, plane);
    const L = letterPose(p, 0.03, 1);
    return poseIn(plane, h[0], LINE_Y, 0, Math.max(L.len / plane.s, 0.02), 0.0026, { gain: 1 });
  },
  outof: (p) => lineSc.into(p),
  dA: () => 0.34,
  pre: () => 0,
  tR: (p) => LINE_OUT + p.order * 0.006,
  dR: () => 0.45,
  tFar: (p) => LINE_OUT + p.order * 0.006 + 0.7,
  gain: (p, t) => 1.1 + 0.6 * sungNow(p, t),
};
sendPhrase(sentence.pieces, lineSc, { drift: [0.05, 0.05], apart: 0.1 });

// ---- "me": unlit glass, then touched
const ME_OUT = 65.5;
const me = layPhrase(plane, [{ words: words(5, 1, 1), h: 0.4, y: -0.52, cx: -0.1, track: 0.4 }], [C.rose, C.amber, C.moon, C.rose]);
const PANE = { stem: 0.2, bar: 0.1, diag: 0.12, arc: 0.03, fill: 0.5 };
const TOUCH_T = words(5, 1, 1)[0].t0; // "me"
// the point of the first pane the signal touches: the top of the m's first stem
const touchAt = (() => {
  const L = letterPose(me.pieces[0], PANE, 1);
  const h = L.len / 2;
  return [L.c[0] + plane.y[0] * h, L.c[1] + plane.y[1] * h, L.c[2] + plane.y[2] * h];
})();
function adrift(p, t, sign) {
  const L = letterPose(p, PANE, 0.45);
  const N = nearer(L, eyeAt(t), sign * (0.12 + 0.24 * p.r1) * (p.r2 > 0.5 ? 1 : -0.8));
  N.ang += (p.r3 - 0.5) * 1.2;
  const sx = (p.r4 - 0.5) * 0.5;
  N.c = [N.c[0] + plane.x[0] * sx, N.c[1] + plane.x[1] * sx + (p.r2 - 0.5) * 0.3, N.c[2] + plane.x[2] * sx];
  N.soft = 0.01;
  return N;
}
const meSc = {
  build: () => PANE,
  into: (p, t) => adrift(p, t, 1),
  outof: (p, t) => adrift(p, t, -1),
  dA: () => 1.1,
  pre: () => 0.5,
  tR: (p) => ME_OUT + p.order * 0.03,
  dR: () => 1.5,
  tFar: (p) => ME_OUT + p.order * 0.03 + 1.0,
  gain: () => 1,
};
sendPhrase(me.pieces, meSc, { drift: [0, 0.06], apart: 0.12 });
// the wave of light through a pane: it starts when the touch has travelled to it
function lit(p, t) {
  const L = letterPose(p, PANE, 1);
  const d = Math.hypot(L.c[0] - touchAt[0], L.c[1] - touchAt[1], L.c[2] - touchAt[2]);
  const tau = t - (TOUCH_T + d / 2.4);
  return tau <= 0 ? 0 : (0.85 * Math.exp(-tau / 1.3) + 0.1) * smooth(0, 0.12, tau) * (1 - smooth(ME_OUT - 0.5, ME_OUT + 0.5, t));
}

// ---- the small words, and "go"
const SMALL = [C.moon, C.rose];
const small = layPhrase(
  plane,
  [
    { words: words(5, 0, 0), h: 0.05, y: 0.02, cx: -0.95, track: 0.34 }, // touches
    { words: words(5, 2, 2), h: 0.05, y: -0.74, cx: 0.98, track: 0.34 }, // once,
    { words: words(5, 3, 4), h: 0.05, y: 0.0, cx: 0.92, track: 0.34 }, // and lets
  ],
  SMALL,
);
const smallSc = {
  build: () => BUILDS.hair,
  into: (p) => seed(p),
  outof: (p) => seed(p),
  dA: () => 0.28,
  tR: (p) => ME_OUT + p.order * 0.01,
  dR: () => 0.01,
  tFar: (p) => ME_OUT + p.order * 0.01,
  gain: (p, t) => 1.05 + 0.5 * sungNow(p, t),
};
sendPhrase(small.pieces, smallSc, { drift: [0, 0.08] });

const GO = words(5, 5, 5)[0];
const go = layPhrase(plane, [{ words: [GO], h: 0.2, y: -0.06, cx: 1.36, track: 0.3 }], [C.amber, C.rose, C.gold]);
const GO_BUILD = { stem: 0.035, bar: 0.035, diag: 0.035, arc: 0.03, fill: 0.42 };
// it floats up and comes apart while its note is held
function goPose(p, t) {
  const e = smooth(p.tOn - 0.3, p.tOn, t);
  if (e <= 0) return null;
  const L = letterPose(p, GO_BUILD, 0.7 + 0.4 * sungNow(p, t));
  const up = smooth(GO.t0 + 0.25, GO.t1 + 1.2, t);
  const rise = 0.5 * up * up * (1 + p.r1);
  const side = (p.r2 - 0.4) * 0.35 * up * up;
  L.c = [L.c[0] + plane.y[0] * rise + plane.x[0] * side, L.c[1] + plane.y[1] * rise + plane.x[1] * side, L.c[2] + plane.y[2] * rise + plane.x[2] * side];
  L.ang += (p.r3 - 0.5) * 1.4 * up;
  return e >= 1 ? L : mixPose({ ...L, len: L.len * 0.03, w: L.w * 0.3, gain: 0 }, L, e);
}
for (const p of go.pieces) {
  const t = GO.t1 + 0.6 + 0.25 * p.r4;
  sendOff(p, goPose(p, t), t, eyeAt(t), { drift: [0.04, 0.12], apart: 0.1 });
}

// ---- the point itself: on the line, back to the touch, and away
function pointAt(t) {
  const P = (x, y) => [plane.o[0] + (plane.x[0] * x + plane.y[0] * y) * plane.s, plane.o[1] + (plane.x[1] * x + plane.y[1] * y) * plane.s, plane.o[2] + (plane.x[2] * x + plane.y[2] * y) * plane.s];
  if (t < 57.7) return { c: P(pointX(t), LINE_Y), g: 1 };
  const A = P(2.3, 0.86);
  const tIn = TOUCH_T - 0.85;
  if (t < tIn) return null;
  if (t < 62.95) {
    // in to the touch, slowing; then resting on the pane
    const u = clamp((t - tIn) / 0.85, 0, 1);
    const e = 1 - (1 - u) ** 3;
    return { c: [A[0] + (touchAt[0] - A[0]) * e, A[1] + (touchAt[1] - A[1]) * e - 0.25 * Math.sin(Math.PI * e) * 0.5, A[2] + (touchAt[2] - A[2]) * e], g: 0.9 + 0.5 * Math.exp(-Math.max(t - TOUCH_T, 0) / 0.5) };
  }
  // letting go: up and away, smaller and smaller
  const u = t - 62.95;
  const far = u * u * 2.2;
  const eye = eyeAt(t);
  const B = [touchAt[0] + plane.x[0] * (0.25 * u + 0.05 * u * u) + plane.y[0] * (0.12 * u + 0.04 * u * u), touchAt[1] + plane.x[1] * 0.25 * u + plane.y[1] * (0.12 * u + 0.04 * u * u), touchAt[2] + plane.x[2] * 0.25 * u];
  const v = [B[0] - eye[0], B[1] - eye[1], B[2] - eye[2]];
  const vl = Math.hypot(v[0], v[1], v[2]);
  return { c: [B[0] + (v[0] / vl) * far, B[1] + (v[1] / vl) * far, B[2] + (v[2] / vl) * far], g: 0.9 };
}

export const signal = {
  id: 'signal',
  from: 53.6,
  to: 70,
  pieces: [...sentence.pieces, ...me.pieces, ...small.pieces, ...go.pieces],
  draw(L, t) {
    // the line the point has drawn so far
    if (t < LINE_OUT + 1.2) {
      const head = t < 57.7 ? pointX(t) : RIGHT;
      const gone = smooth(LINE_OUT + 0.1, LINE_OUT + 1.1, t);
      L.type.line(plane, LEFT, LINE_Y, RIGHT, LINE_Y, 0.002, C.moon, { gain: 0.75 * (1 - gone), t0: gone, t1: (head - LEFT) / (RIGHT - LEFT) });
    }
    drawPhrase(L.type, sentence.pieces, t, lineSc);
    // "me": the panes, and the light that runs through them once
    for (const p of me.pieces) {
      if (t >= p.far.t) continue;
      const pose = phrasePose(p, t, meSc);
      if (!pose) continue;
      const l = lit(p, t);
      drawPane(L.type, pose, p.col, { sheen: 0.07, gain: 0.55 + 0.6 * l });
      if (l > 0.01) drawPose(L.glow, { ...pose, gain: l }, p.col);
    }
    drawPhrase(L.type, small.pieces, t, smallSc);
    for (const p of go.pieces) {
      if (t >= p.far.t) continue;
      const pose = goPose(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
    const pt = pointAt(t);
    if (pt && t < 68.5) {
      const f = { o: pt.c, x: plane.x, y: plane.y, s: 1 };
      const fade = 1 - smooth(66.5, 68.5, t);
      L.top.dot(f, 0, 0, 0.016, C.cream, { gain: 3.2 * pt.g * fade });
      L.top.dot(f, 0, 0, 0.05, C.ice, { gain: 0.35 * pt.g * fade, soft: 0.03 });
    }
  },
};
