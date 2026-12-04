// "still arriving... / almost day..." and the band's last minute.
//
// "arriving" does not finish arriving: its pieces come in along their rays, as "slow light" did, but
// stop short, each still stretched toward where it came from, and creep. The word can be read and is
// not yet there.
//
// "day" is the sun: a word standing behind the horizon, of which only the top shows. Its tall stroke
// comes up first, then the rims of its discs. It rises through the whole of the band's last minute and
// is never all the way up: the song stops at "almost". Below it the lamps of the plain go out; above it
// the far lights fade (film.js).
import { stagePlane, eyeAt, horizonAt, keyed } from '../world.js';
import { words, smooth } from '../kit.js';
import { letterPose, mixPose, poseIn, drawPose, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { layPhrase, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { level, NOTES, recent } from '../sound.js';
import { C } from '../palette.js';

// ---- still arriving
const planeA = stagePlane(182.5);
const A_OUT = 185.6;
const VP = [0.0, 0.7];
const arriving = layPhrase(planeA, [{ words: words(21, 1, 1), h: 0.15, y: -0.02, cx: 0.2, track: 0.4 }], [C.moon, C.peri, C.rose, C.ice]);
const ARR_B = { stem: 0.07, bar: 0.04, diag: 0.05, arc: 0.03, fill: 0.3 };
function ray(p) {
  const h = homeXY(p, planeA);
  const dx = h[0] - VP[0];
  const dy = h[1] - VP[1];
  const d = Math.hypot(dx, dy) || 1;
  const out = 1.0 + 0.8 * p.r1;
  return poseIn(planeA, h[0] + (dx / d) * out, h[1] + (dy / d) * out, Math.atan2(dy, dx), 0.8 + 0.6 * p.r2, 0.004, { gain: 0.6 });
}
// A piece has its shape before it has its place: it comes in along its ray, is most of the way by the
// time its letter is sung, and then only creeps. It never gets there.
function arrivePose(p, t) {
  const start = p.tOn - 1.6;
  if (t < start) return null;
  const R = ray(p);
  const Lp = letterPose(p, ARR_B, 0.9 + 0.4 * sungNow(p, t));
  const shape = smooth(start + 0.3, p.tOn - 0.25, t);
  const u = smooth(start, p.tOn, t);
  // what is left of its way: a tenth or so when its letter is sung, less and less after
  const left = 1 - (0.9 - 0.05 * p.r3) * (1 - (1 - u) ** 3) - 0.05 * smooth(p.tOn, A_OUT, t);
  const pose = mixPose(R, Lp, shape);
  pose.c = [Lp.c[0] + (R.c[0] - Lp.c[0]) * left, Lp.c[1] + (R.c[1] - Lp.c[1]) * left, Lp.c[2] + (R.c[2] - Lp.c[2]) * left];
  pose.gain *= smooth(start, start + 0.5, t);
  return pose;
}
// the rest of its way, as a hair line from the piece back toward where it came from
function tailOf(p, t, pose) {
  const R = ray(p);
  const d = [R.c[0] - pose.c[0], R.c[1] - pose.c[1], R.c[2] - pose.c[2]];
  const l = Math.hypot(d[0], d[1], d[2]);
  if (l < 0.01) return null;
  const len = Math.min(l, 0.5);
  return { c: [pose.c[0] + (d[0] / l) * len * 0.5, pose.c[1] + (d[1] / l) * len * 0.5, pose.c[2] + (d[2] / l) * len * 0.5], x: R.x, y: R.y, ang: R.ang, len, k: 0, w: 0.0018, gain: 0.5 * pose.gain };
}
for (const p of arriving.pieces) {
  const t = A_OUT + p.order * 0.02;
  sendOff(p, arrivePose(p, t), t, eyeAt(t), { drift: [0, 0.06], apart: 0.08 });
}
const stillWord = layPhrase(planeA, [{ words: words(21, 0, 0), h: 0.05, y: 0.34, cx: -1.0, track: 0.34 }], [C.moon, C.peri]);
const hairSc = (out) => ({ build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: (p) => out + p.order * 0.006, dR: () => 0.01, tFar: (p) => out + p.order * 0.006, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) });
const stillSc = hairSc(A_OUT);
sendPhrase(stillWord.pieces, stillSc, { drift: [0, 0.08] });

// ---- almost day
const REF = 200;
const planeD = stagePlane(REF);
const HZ = horizonAt(REF);
const DAY = words(22, 1, 1)[0];
const DH = 0.52;
const day = layPhrase(planeD, [{ words: [DAY], h: DH, y: HZ, cx: 0, track: 0.3 }], [C.gold, C.coral, C.rose, C.amber, C.coral]);
const DAY_B = mixBuild(BUILDS.solid, BUILDS.discs, 0.35);
// how far the word has risen: its baseline, in x-heights below the horizon
const SUNK = [[DAY.t0 - 0.6, 1.95], [DAY.t0 + 0.4, 1.5], [DAY.t1, 1.12], [205, 0.86], [222, 0.66], [227.1, 0.62]];
const almost = layPhrase(planeD, [{ words: words(22, 0, 0), h: 0.05, y: HZ + 0.62, cx: -0.02, track: 0.4 }], [C.cream, C.rose]);
const almostSc = hairSc(210);
sendPhrase(almost.pieces, almostSc, { drift: [0, 0.1] });

export const dayScene = {
  id: 'day',
  from: 178.2,
  to: 227.2,
  pieces: [...arriving.pieces, ...stillWord.pieces, ...almost.pieces],
  draw(L, t) {
    for (const p of arriving.pieces) {
      if (t >= p.far.t) continue;
      const pose = arrivePose(p, t);
      if (!pose) continue;
      drawPose(L.glow, pose, p.col);
      const tail = tailOf(p, t, pose);
      if (tail) drawPose(L.type, tail, p.col, { tail: 1 });
    }
    drawPhrase(L.type, stillWord.pieces, t, stillSc);
    if (t < DAY.t0 - 0.6) return;
    // the word stands on the plane's own horizon line (a line of the world: it stays on the horizon
    // as the camera's look moves); only what is above the horizon in the frame is drawn
    const hz = horizonAt(t);
    const lift = -keyed(SUNK, t) * DH;
    const D = [planeD.y[0] * lift, planeD.y[1] * lift, planeD.y[2] * lift];
    L.clip.rise = [hz + 0.004, 1];
    const glow = 0.5 + 0.3 * smooth(195, 225, t) + 0.25 * level('voice', t) * (1 - smooth(DAY.t1, DAY.t1 + 2, t));
    for (const p of day.pieces) {
      const pose = letterPose(p, DAY_B, glow);
      pose.c = [pose.c[0] + D[0], pose.c[1] + D[1], pose.c[2] + D[2]];
      drawPose(L.rise, pose, p.col);
    }
    // every note of the saxophone sends an arc of light out from the word, over the sky
    const [na, nb] = t > 189 ? recent(NOTES.sax, t, 3.2) : [0, 0];
    for (let i = Math.max(na, nb - 4); i < nb; i++) {
      const [tn, strength] = NOTES.sax[i];
      if (tn < 189) continue;
      const age = t - tn;
      const g = (0.16 + 0.34 * strength) * Math.exp(-age / 0.95) * smooth(0, 0.08, age) * (1 - smooth(214, 225, t));
      if (g > 0.004) L.rise.arc(planeD, 0, HZ, 0.34 + 0.5 * age, 0, Math.PI, 0.0016, i % 2 ? C.cream : C.gold, { gain: g });
    }
    // the line of the horizon itself, catching the light
    L.type.line(planeD, -2.6, HZ, 2.6, HZ, 0.0016, C.cream, { gain: 0.5 * smooth(DAY.t0, DAY.t0 + 2, t) });
    drawPhrase(L.type, almost.pieces, t, almostSc);
  },
};
