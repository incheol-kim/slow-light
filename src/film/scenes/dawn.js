// "and every evening I was given / is somewhere now a dawn. / Still..."
//
// Every evening: the evening band of the beginning is back, small, and again, and again, a column of
// them down the frame, one for each beat of the line, each with its word punched out of it.
// "is somewhere now a dawn": the plaques turn over, one after another, rose to gold, and spread out
// into long thin strata of morning sky. In front of them "dawn" rises: its bowls are discs coming up
// from below like suns, and it goes on rising for as long as the note is held.
// "Still": all of it draws in to a single level line, and the word stands on that line, posts on a
// horizon, and for two seconds nothing in the picture moves at all.
import { stagePlane, eyeAt } from '../world.js';
import { words, smooth, at as planeAt } from '../kit.js';
import { letterPose, poseIn, drawPose, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { level } from '../sound.js';
import { C, hex, mixc } from '../palette.js';

const plane = stagePlane(102.5);
const NIGHT = hex('#0a0716');
const SMALL = [C.cream, C.gold];

// ---- every evening: a column of plaques
const NP = 7;
const EV = words(10, 2, 2)[0]; // "evening"
const T_EVERY = words(10, 1, 1)[0].t0;
const T_IS = words(11, 0, 0)[0].t0;
const DAWN = words(11, 4, 4)[0];
const STILL = words(12, 0, 0)[0];
const GATHER = STILL.t0 - 0.45; // everything draws in to one line
const LINE_Y = -0.12;
const STILL_OUT = 111.0;

// one plaque's picture, made once: a band and the word punched out of it, about (0, 0), 1 wide
const PLAQUE_H = 0.07; // the punched word's x-height (the plaque is 1.5 wide and 0.17 high)
const master = layPhrase(plane, [{ words: [EV], h: PLAQUE_H, y: -0.035, cx: 0, track: 0.3 }], [C.rose]);
const HOLE = { stem: 0.16, bar: 0.055, diag: 0.1, arc: 0.03, fill: 1 };
const masterHoles = master.pieces.map((p) => letterPose(p, HOLE, 1));
const centre = planeAt(plane, 0, 0);
const plaqueY = (k) => 0.74 - 0.235 * k;
const plaqueX = (k) => (k % 2 ? 0.2 : -0.2) + 0.05 * (k - 3);
const DUSK = [C.violet, C.rose, C.rose, C.coral, C.coral, C.amber, C.amber];
const MORN = [C.cream, C.gold, C.gold, C.amber, C.gold, C.cream, C.gold];

function drawPlaques(L, t) {
  if (t < T_EVERY - 0.3 || t > STILL_OUT + 1.5) return;
  const gather = smooth(GATHER, GATHER + 0.6, t);
  for (let k = 0; k < NP; k++) {
    const on = T_EVERY - 0.1 + 0.2 * k; // one after another through "every evening"
    const show = smooth(on, on + 0.22, t);
    if (show <= 0) continue;
    // it turns over: rose to gold, thin at the middle of the turn
    const flipAt = T_IS + 0.05 + 0.22 * k;
    const flip = smooth(flipAt, flipAt + 0.5, t);
    const edge = Math.abs(Math.cos(Math.PI * flip));
    // then it spreads into a long thin stratum
    const spread = smooth(flipAt + 0.45, flipAt + 1.6, t);
    const hw = 0.75 + (2.9 - 0.75) * spread * spread;
    const hh = (0.085 + (0.012 - 0.085) * spread) * Math.max(edge, 0.04) * (1 - 0.82 * gather);
    const x = plaqueX(k) * (1 - spread) + (1 - show) * (k % 2 ? 2.6 : -2.6);
    const y = plaqueY(k) + (LINE_Y - plaqueY(k)) * gather * gather + 0.05 * spread * smooth(DAWN.t0, DAWN.t1, t);
    const col = mixc(DUSK[k], MORN[k], smooth(0.45, 0.55, flip));
    const gone = smooth(STILL_OUT, STILL_OUT + 1.2, t);
    const g = (0.85 - 0.3 * spread) * (k === 3 || gather < 0.99 ? 1 : 0) * (1 - gone);
    if (g <= 0) continue;
    drawPose(L.bands, poseIn(plane, x, y, 0, 2 * hw, hh, { gain: g }), col, { alpha: 0.94 });
    // the word punched out of it, until it turns
    if (flip < 0.5) {
      const P = planeAt(plane, x, y);
      for (const h of masterHoles) {
        const m = { ...h, c: [h.c[0] - centre[0] + P[0], h.c[1] - centre[1] + P[1], h.c[2] - centre[2] + P[2]], w: h.w * edge };
        drawPose(L.cut, m, NIGHT, { alpha: 1 });
      }
    }
  }
}

// ---- the small words
const small = layPhrase(
  plane,
  [
    { words: words(10, 0, 1), h: 0.05, y: 0.62, cx: -1.3, track: 0.34 }, // and every
    { words: words(10, 3, 5), h: 0.05, y: 0.36, cx: 1.32, track: 0.34 }, // I was given
    { words: words(11, 0, 2), h: 0.05, y: 0.76, cx: -0.1, track: 0.34, tag: 'now' }, // is somewhere now
    { words: words(11, 3, 3), h: 0.05, y: -0.06, cx: -1.42, track: 0.34, tag: 'now' }, // a
  ],
  SMALL,
);
const smallOut = (p) => (p.tag === 'now' ? GATHER : T_IS + 0.9) + p.order * 0.008;
const smallSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: smallOut, dR: () => 0.01, tFar: smallOut, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) };
sendPhrase(small.pieces, smallSc, { drift: [0, 0.08] });

// ---- dawn: the word that rises
const dawn = layPhrase(plane, [{ words: [DAWN], h: 0.33, y: -0.4, cx: 0.0, track: 0.36 }], [C.gold, C.cream, C.amber, C.coral, C.gold]);
const DAWN_B = mixBuild(BUILDS.solid, BUILDS.discs, 0.25);
const dawnSc = {
  build: () => DAWN_B,
  // below the frame, under its own place: it comes up like a sun
  into(p) {
    const L = letterPose(p, DAWN_B, 0.3);
    const drop = 1.0 + 0.5 * p.r1;
    return { ...L, c: [L.c[0] - plane.y[0] * drop, L.c[1] - plane.y[1] * drop, L.c[2] - plane.y[2] * drop] };
  },
  outof: (p) => dawnSc.into(p),
  dA: () => 0.9,
  pre: () => 0.3,
  tR: () => 1e9,
  dR: () => 1,
  tFar: (p) => GATHER - 0.25 + 0.3 * (p.order / 12),
  gain: (p, t) => 0.6 + 0.45 * level('voice', t) * smooth(p.t0, p.t0 + 0.2, t),
};
// it goes on rising while the note is held
function dawnPose(p, t) {
  const pose = phrasePose(p, t, dawnSc);
  if (!pose) return null;
  const rise = 0.16 * smooth(DAWN.t0, DAWN.t1, t);
  pose.c = [pose.c[0] + plane.y[0] * rise, pose.c[1] + plane.y[1] * rise, pose.c[2] + plane.y[2] * rise];
  return pose;
}
for (const p of dawn.pieces) {
  const t = dawnSc.tFar(p);
  sendOff(p, dawnPose(p, t), t, eyeAt(t), { drift: [0, 0.1], apart: 0.08 });
}

// ---- Still: posts on a line
const still = layPhrase(plane, [{ words: [STILL], h: 0.15, y: LINE_Y + 0.009, cx: -0.1, track: 0.5 }], [C.moon]);
const STILL_B = { stem: 0.035, bar: 0.03, diag: 0.03, arc: 0.03, dot: 0.06 };
const stillSc = {
  build: () => STILL_B,
  // lying in the line, under its own place
  into(p) {
    const h = homeXY(p, plane);
    const L = letterPose(p, STILL_B, 1);
    return poseIn(plane, h[0], LINE_Y, 0, Math.max(L.len / plane.s, 0.01), 0.004, { gain: 1 });
  },
  outof: (p) => stillSc.into(p),
  dA: () => 0.3,
  pre: () => 0,
  tR: (p) => STILL_OUT + p.order * 0.02,
  dR: () => 0.6,
  tFar: (p) => STILL_OUT + p.order * 0.02 + 0.9,
  gain: () => 1.25,
};
sendPhrase(still.pieces, stillSc, { drift: [0, 0.05], apart: 0.1 });

export const dawnScene = {
  id: 'dawn',
  from: T_EVERY - 0.5,
  to: STILL_OUT + 3,
  pieces: [...small.pieces, ...dawn.pieces, ...still.pieces],
  draw(L, t) {
    drawPlaques(L, t);
    drawPhrase(L.type, small.pieces, t, smallSc);
    for (const p of dawn.pieces) {
      if (t >= p.far.t) continue;
      const pose = dawnPose(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
    drawPhrase(L.type, still.pieces, t, stillSc);
  },
};
