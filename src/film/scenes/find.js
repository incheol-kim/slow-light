// "So let the slow light find me, / let it cross me, let it stay,"
//
// The light arrives as a front: an edge that moves across the frame from the left, slowly, with
// everything behind it lit. The words are there before it, unlit: panes of glass with nothing in them.
// As the front passes a pane it fills with light, so "slow light" is lit letter by letter by the thing
// it names, and the front reaches "me" as "me" is sung. It crosses it and goes on to the edge of the
// frame, and then the whole picture is inside the light. "stay": the planes swell a little and hold,
// and nothing moves until the band falls silent.
import { stagePlane, eyeAt, keyed } from '../world.js';
import { words, smooth } from '../kit.js';
import { letterPose, drawPose, drawPane, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { layPhrase, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { C } from '../palette.js';

const plane = stagePlane(173.5);
const OUT = 179.3;
const WARM = [C.gold, C.cream, C.amber, C.rose];
const SMALL = [C.cream, C.gold];
const W = (l, i) => words(l, i, i)[0];

// where the front is: at each word when it is sung; across "me" at "cross"; off the right edge for "stay"
const FRONT = [
  [167.2, -2.3],
  [W(19, 3).t0, -1.42], // slow
  [W(19, 4).t0, -0.62], // light
  [W(19, 5).t0, 0.18], // find
  [W(19, 6).t0, 0.86], // me
  [W(20, 2).t0, 1.0], // cross
  [W(20, 3).t0 + 0.3, 1.75], // me
  [W(20, 6).t0, 2.6], // stay
];
const frontX = (t) => keyed(FRONT, t);

const panes = layPhrase(
  plane,
  [
    { words: words(19, 3, 4), h: 0.2, y: 0.26, cx: -0.55, track: 0.34, tag: 'pane' }, // slow light
    { words: words(19, 6, 6), h: 0.36, y: -0.36, cx: 1.12, track: 0.4, tag: 'pane' }, // me,
  ],
  WARM,
);
const PANE = { stem: 0.19, bar: 0.09, diag: 0.12, arc: 0.03, fill: 0.55 };
// how lit a piece is: 0 before the front has reached it, 1 just after
const litBy = (p, t) => smooth(-0.04, 0.1, frontX(t) - homeXY(p, plane)[0]);
const PANES_ON = 167.2;
const paneOut = (p) => OUT + p.order * 0.015;
for (const p of panes.pieces) {
  const t = paneOut(p) + 0.6;
  sendOff(p, letterPose(p, PANE, 0.5), t, eyeAt(t), { drift: [0.04, 0.06], apart: 0.1 });
}

const stay = layPhrase(plane, [{ words: words(20, 6, 6), h: 0.3, y: -0.5, cx: -0.72, track: 0.36 }], [C.cream, C.gold, C.rose, C.amber]);
const STAY = W(20, 6);
const STAY_A = mixBuild(BUILDS.solid, BUILDS.stems, 0.4);
const STAY_B = { stem: 0.26, bar: 0.2, diag: 0.2, arc: 0.03, fill: 1 };
const staySc = {
  // it swells, slowly, for as long as the note is held
  build: (p, t) => mixBuild(STAY_A, STAY_B, smooth(STAY.t0, STAY.t1, t) * 0.8),
  into: (p) => seed(p, STAY_A),
  outof: (p) => ({ ...letterPose(p, BUILDS.hair, 0.6) }),
  dA: () => 0.35,
  tR: (p) => OUT - 0.2 + p.order * 0.03,
  dR: () => 1.6,
  tFar: (p) => OUT + 1.6 + p.order * 0.03,
  gain: (p, t) => 0.62 + 0.3 * sungNow(p, t),
};
sendPhrase(stay.pieces, staySc, { drift: [0, 0.07], apart: 0.1 });

const small = layPhrase(
  plane,
  [
    { words: words(19, 0, 2), h: 0.05, y: 0.7, cx: -1.3, track: 0.34 }, // So let the
    { words: words(19, 5, 5), h: 0.05, y: -0.02, cx: 0.34, track: 0.34 }, // find
    { words: words(20, 0, 2), h: 0.05, y: 0.36, cx: 1.12, track: 0.34 }, // let it cross
    { words: words(20, 3, 3), h: 0.05, y: -0.58, cx: 1.12, track: 0.34 }, // me,
    { words: words(20, 4, 5), h: 0.05, y: -0.04, cx: -0.86, track: 0.34 }, // let it
  ],
  SMALL,
);
const smallSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: (p) => OUT + p.order * 0.006, dR: () => 0.01, tFar: (p) => OUT + p.order * 0.006, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) };
sendPhrase(small.pieces, smallSc, { drift: [0, 0.08] });

export const find = {
  id: 'find',
  from: PANES_ON,
  to: OUT + 4,
  pieces: [...panes.pieces, ...stay.pieces, ...small.pieces],
  draw(L, t) {
    // the front: its lit side and its edge
    const x = frontX(t);
    const dim = 1 - smooth(OUT - 0.6, OUT + 2.2, t);
    if (x > -2.3 && dim > 0) {
      const w = (x + 2.6) / 2;
      L.glow.box(plane, x - w, 0, w, 1.3, C.amber, { gain: 0.085 * dim, soft: 0.02 });
      const edge = 1 - smooth(1.9, 2.5, x);
      L.glow.box(plane, x - 0.1, 0, 0.1, 1.3, C.gold, { gain: 0.16 * dim * edge, soft: 0.07 });
      L.type.line(plane, x, -1.2, x, 1.2, 0.002, C.cream, { gain: 0.9 * dim * edge });
    }
    for (const p of panes.pieces) {
      if (t >= p.far.t) continue;
      const on = smooth(PANES_ON + 0.4 * p.r1, PANES_ON + 0.4 * p.r1 + 0.9, t) * (1 - smooth(paneOut(p), paneOut(p) + 0.6, t));
      if (on <= 0) continue;
      const lit = litBy(p, t);
      const pose = letterPose(p, PANE, 1);
      drawPane(L.type, pose, p.col, { sheen: 0.05, gain: on * (0.4 + 0.5 * lit) });
      if (lit > 0) drawPose(L.glow, { ...pose, gain: on * lit * (0.5 + 0.35 * sungNow(p, t)) }, p.col);
    }
    drawPhrase(L.glow, stay.pieces, t, staySc);
    drawPhrase(L.type, small.pieces, t, smallSc);
  },
};
