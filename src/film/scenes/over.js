// "Oh, nothing is ever over, / the light goes traveling on,"
//
// "Oh": the O is a ring as large as the frame, drawn all the way round for as long as the note is held.
// Inside it turns a second ring that is made of the next sentence: every piece of "nothing is ever
// over" is bent to the ring's curve and lies on it. As each word is sung its pieces leave the ring,
// straighten, and are the word in the middle; when the sentence is over they bend back onto the ring,
// which never stopped turning. Nothing is over: a ring has no end.
//
// Then the rings open outward past the edges of the frame, and "the light goes traveling on" lies on a
// floor that runs away from us: each word closes up out of streaks at our feet as it is sung, and
// travels on up the floor into the distance without ever stopping.
import { stagePlane, eyeAt } from '../world.js';
import { words, smooth, clamp } from '../kit.js';
import { letterPose, mixPose, poseIn, drawPose, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { layPhrase, sendPhrase, drawPhrase, seed, sungNow } from '../phrase.js';
import { level } from '../sound.js';
import { C } from '../palette.js';

const plane = stagePlane(89.2);
const CX = 0;
const CY = 0.0;
const R1 = 0.84; // the O
const R2 = 0.68; // the ring of the sentence
const OH = words(8, 0, 0)[0];
const OPEN = 91.45; // the rings open outward
const TURN = 0.3; // radians a second
const HOT = [C.gold, C.coral, C.cream, C.amber, C.rose];

// ---- the sentence on its ring
const inner = layPhrase(
  plane,
  [
    { words: words(8, 1, 1), h: 0.135, y: 0.2, cx: 0, track: 0.3 }, // nothing
    { words: words(8, 2, 3), h: 0.135, y: -0.08, cx: 0, track: 0.3 }, // is ever
    { words: words(8, 4, 4), h: 0.135, y: -0.36, cx: 0, track: 0.3 }, // over,
  ],
  HOT,
);
const N = inner.pieces.length;
const WORD_B = mixBuild(BUILDS.stems, BUILDS.rings, 0.4);
// how far the rings have opened at t: 1 at rest, large when they have passed the frame
const opened = (t) => 1 + 4.5 * smooth(OPEN, OPEN + 1.5, t) ** 2;
function onRing(p, t) {
  const a = (p.order / N) * 2 * Math.PI + Math.PI / 2 - TURN * (t - 86);
  const r = R2 * opened(t);
  const L = letterPose(p, WORD_B, 1);
  const len = Math.max(L.len / plane.s, 0.03);
  // lying along the ring, bent to it, a band as thick as a ring's
  return poseIn(plane, CX + r * Math.cos(a), CY + r * Math.sin(a), a + Math.PI / 2, len, 0.022, { k: 1 / r, gain: 0.62 });
}
const END = words(8, 4, 4)[0].t1; // "over," ends
const innerSc = {
  build: () => WORD_B,
  into: onRing,
  outof: onRing,
  dA: () => 0.5,
  pre: (p) => Math.max(p.tOn - 0.5 - (86.5 + 1.1 * (p.order / N)), 0.2),
  tR: (p) => END - 0.1 + 0.25 * (p.order / N),
  dR: () => 0.7,
  tFar: (p) => OPEN + 0.85 + 0.2 * p.r1,
  gain: (p, t) => 0.8 + 0.5 * sungNow(p, t),
};
sendPhrase(inner.pieces, innerSc, { drift: [0, 0.02], apart: 0.02 });

// ---- "the light goes traveling on": a floor that runs away
const ROAD_OUT = 96.5;
const TILT = (9 * Math.PI) / 180;
const n = [plane.x[1] * plane.y[2] - plane.x[2] * plane.y[1], plane.x[2] * plane.y[0] - plane.x[0] * plane.y[2], plane.x[0] * plane.y[1] - plane.x[1] * plane.y[0]]; // toward the camera
const away = [-n[0] * Math.cos(TILT) + plane.y[0] * Math.sin(TILT), -n[1] * Math.cos(TILT) + plane.y[1] * Math.sin(TILT), -n[2] * Math.cos(TILT) + plane.y[2] * Math.sin(TILT)];
const floor = { o: [plane.o[0] - plane.y[0] * 0.58 + n[0] * 0.75, plane.o[1] - plane.y[1] * 0.58 + n[1] * 0.75, plane.o[2] - plane.y[2] * 0.58 + n[2] * 0.75], x: plane.x, y: away, s: 1 };
// how far the floor has carried a word that was sung at t0, by t
const run = (t) => (t <= 93 ? 0 : 1.5 * (t - 93) ** 1.3);
const ROWS = [words(9, 0, 1), words(9, 2, 2), words(9, 3, 3), words(9, 4, 4)]; // the light / goes / traveling / on,
const road = layPhrase(
  floor,
  ROWS.map((ws) => ({ words: ws, h: 0.24, y: -run(ws[0].t0), cx: 0, track: 0.32 })),
  HOT,
);
const ROAD_B = mixBuild(BUILDS.solid, BUILDS.stems, 0.45);
function roadPose(p, t) {
  const dA = 0.55;
  if (t < p.tOn - dA - 0.35) return null;
  const L = letterPose(p, ROAD_B, 0.7 + 0.4 * sungNow(p, t));
  // a streak along the floor, behind the word's place, before it closes up into its piece
  const S = { ...L, c: [L.c[0] - away[0] * (0.9 + 0.8 * p.r1), L.c[1] - away[1] * (0.9 + 0.8 * p.r1), L.c[2] - away[2] * (0.9 + 0.8 * p.r1)], ang: Math.PI / 2, len: 0.9 + 0.7 * p.r2, k: 0, w: 0.006, gain: 0.5 };
  const e = clamp((t - (p.tOn - dA)) / dA, 0, 1);
  const pose = e >= 1 ? L : mixPose(S, L, 1 - (1 - e) ** 4);
  const d = run(t);
  pose.c = [pose.c[0] + away[0] * d, pose.c[1] + away[1] * d, pose.c[2] + away[2] * d];
  pose.gain *= smooth(p.tOn - dA - 0.35, p.tOn - dA, t);
  return pose;
}
for (const p of road.pieces) {
  const t = ROAD_OUT + 0.3 * (p.order / road.pieces.length);
  sendOff(p, roadPose(p, t), t, eyeAt(t), { drift: [0, 0.03], apart: 0.02, far: [30, 70] });
}

// ---- "h," beside the O
const hs = layPhrase(plane, [{ words: [{ w: 'h,', t0: OH.t0, t1: OH.t1, times: [OH.c[1], OH.c[1] + 0.2] }], h: 0.05, y: -0.62, cx: 0.86, track: 0.34 }], [C.cream]);
const hSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: () => OPEN, dR: () => 0.01, tFar: () => OPEN, gain: () => 1.1 };
sendPhrase(hs.pieces, hSc, { drift: [0.1, 0] });

export const over = {
  id: 'over',
  from: 86,
  to: ROAD_OUT + 3,
  pieces: [...inner.pieces, ...road.pieces, ...hs.pieces],
  draw(L, t) {
    // the O: drawn round while "Oh" is held, swelling with the voice
    if (t < OPEN + 1.6) {
      const drawn = smooth(OH.t0 - 0.05, OH.t0 + 1.75, t);
      const k = opened(t);
      const gone = smooth(OPEN + 0.5, OPEN + 1.6, t);
      const v = level('voice', t);
      const w = 0.03 + 0.03 * v * (1 - smooth(OH.t1, OH.t1 + 1, t));
      L.glow.arc(plane, CX, CY, R1 * k, Math.PI / 2, Math.PI / 2 - 2 * Math.PI, w * k, C.gold, { gain: 0.75 * (1 - gone), t1: drawn, head: drawn < 1 ? 1.5 : 0 });
      L.type.arc(plane, CX, CY, (R1 + 0.075) * k, Math.PI / 2, Math.PI / 2 - 2 * Math.PI, 0.0025 * k, C.cream, { gain: 0.9 * (1 - gone), t1: smooth(OH.t0 + 0.2, OH.t0 + 1.9, t) });
    }
    drawPhrase(L.glow, inner.pieces, t, innerSc);
    drawPhrase(L.type, hs.pieces, t, hSc);
    for (const p of road.pieces) {
      if (t >= p.far.t) continue;
      const pose = roadPose(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
  },
};
