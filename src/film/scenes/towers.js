// "Out there the towers are dreaming, / the trains run empty and bright."
//
// Towers: a skyline of upright bars stands on the horizon as the flight ends. The bars are the pieces
// of the words: each tower shortens, bends and is a piece of "towers", of "dreaming" (which never comes
// quite into focus, and sways, slowly, asleep); and they stand up again as towers when the words are
// over. A hair line and two small words point at them: "Out there".
//
// Trains: a row of lit windows runs across the frame, one window to a letter; the letters are the dark
// in the windows, the gaps between words are windows with nothing in them (empty and bright). Each
// word's windows pass the middle of the frame as it is sung. A second, empty train runs the other way,
// far off.
import { stagePlane, eyeAt, horizonAt } from '../world.js';
import { words, set, shifted, smooth, clamp } from '../kit.js';
import { letterPose, poseIn, drawPose, piecesOf, sendOff, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { LYRICS } from '../../data/lyrics.js';
import { C, hex } from '../palette.js';

const plane = stagePlane(146);
const HZ = horizonAt(146);
const OUT = 147.15;
const SKY_OUT = 152.2;
const COOL = [C.peri, C.violet, C.ice, C.moon];
const SMALL = [C.moon, C.peri];

// ---- towers
const hero = layPhrase(
  plane,
  [
    { words: words(13, 3, 3), h: 0.21, y: 0.3, cx: -0.72, track: 0.3, tag: 'towers' },
    { words: words(13, 5, 5), h: 0.2, y: -0.12, cx: 0.5, track: 0.3, tag: 'dream' },
  ],
  COOL,
);
const TOWER_B = { stem: 0.15, bar: 0.05, diag: 0.07, arc: 0.03, fill: 0.35 };
const DREAM_B = { stem: 0.09, bar: 0.05, diag: 0.06, arc: 0.03, fill: 0.6 };
// a tower on the horizon: under the piece's own place, as tall as its luck
function tower(p) {
  const h = homeXY(p, plane);
  const tall = 0.16 + 0.75 * p.r1 * p.r1;
  const x = h[0] * 1.35 + (p.r2 - 0.5) * 0.25;
  return poseIn(plane, x, HZ + tall / 2, Math.PI / 2, tall, 0.012 + 0.03 * p.r3, { gain: 0.5 });
}
const sc = {
  build: (p) => (p.tag === 'towers' ? TOWER_B : DREAM_B),
  into: tower,
  outof: tower,
  dA: () => 0.6,
  pre: (p) => clamp(p.tOn - 0.6 - (139.6 + 2.2 * p.r4), 0.3, 6),
  tR: (p) => OUT + p.order * 0.012,
  dR: () => 1.3,
  tFar: (p) => SKY_OUT + 0.6 * p.r2,
  gain: (p, t) => 0.62 + 0.35 * sungNow(p, t),
};
// dreaming: never quite sharp, and swaying
function heroPose(p, t) {
  const pose = phrasePose(p, t, sc);
  if (!pose) return null;
  if (p.tag === 'dream' && t < OUT + 1.3) {
    const on = smooth(p.tOn - 0.2, p.tOn + 0.4, t) * (1 - smooth(OUT, OUT + 1.3, t));
    const bob = 0.022 * Math.sin(t * 1.3 + p.gi * 0.9) * on;
    pose.c = [pose.c[0] + plane.y[0] * bob, pose.c[1] + plane.y[1] * bob, pose.c[2] + plane.y[2] * bob];
    pose.soft = (pose.soft || 0) + 0.014 * on * (0.6 + 0.4 * Math.sin(t * 0.9 + p.gi));
  }
  return pose;
}
for (const p of hero.pieces) {
  const t = sc.tFar(p);
  sendOff(p, heroPose(p, t), t, eyeAt(t), { drift: [0, 0.1], apart: 0.1 });
}

const small = layPhrase(
  plane,
  [
    { words: words(13, 0, 1), h: 0.05, y: 0.7, cx: -1.3, track: 0.34 }, // Out there
    { words: words(13, 2, 2), h: 0.05, y: 0.38, cx: -1.42, track: 0.34 }, // the
    { words: words(13, 4, 4), h: 0.05, y: -0.06, cx: -0.12, track: 0.34 }, // are
  ],
  SMALL,
);
const smallSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: (p) => OUT + p.order * 0.01, dR: () => 0.01, tFar: (p) => OUT + p.order * 0.01, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) };
sendPhrase(small.pieces, smallSc, { drift: [0, 0.08] });

// ---- trains
const LINE = LYRICS[14];
const NIGHT = hex('#05060f');
const WIN = { w: 0.19, h: 0.25, gap: 0.034 };
const TRAIN_Y = -0.14;
const H = 0.1;
// the train: a window for every character of the line (a space is an empty window), each with the
// letter's pieces in it
const cars = [];
{
  let k = 0;
  LINE.words.forEach((wd, wi) => {
    const letters = wd.w.replace(/[,.…]/g, '');
    for (let i = 0; i < letters.length; i++) {
      const s = set(letters[i]);
      const x = k * (WIN.w + WIN.gap);
      const f = shifted(plane, x - (s.width * H) / 2, TRAIN_Y - 0.05, 0, H * plane.s);
      const t = wd.c[Math.min(i, wd.c.length - 1)];
      const tOn = i > 0 && t - wd.c[i - 1] > 0.42 ? wd.c[i - 1] + 0.13 : t;
      const pieces = piecesOf({ word: { t0: wd.t0, t1: wd.t1, times: [tOn] }, set: s, f }, { pal: [C.amber] }).map((p) => letterPose(p, { stem: 0.15, bar: 0.11, diag: 0.12, arc: 0.12 }, 1));
      cars.push({ x, tOn, wi, pieces });
      k++;
    }
    if (wi < LINE.words.length - 1) cars.push({ x: k++ * (WIN.w + WIN.gap), tOn: null, wi, pieces: [] });
  });
}
// where the train is: each word's windows are at the middle of the frame while it is sung
const knots = (() => {
  const ks = [[LINE.words[0].t0 - 1.5, 2.6]];
  LINE.words.forEach((wd, wi) => {
    const mine = cars.filter((c) => c.wi === wi && c.tOn !== null);
    const mid = (mine[0].x + mine[mine.length - 1].x) / 2;
    ks.push([(wd.t0 + Math.min(wd.t1, wd.t0 + 0.5)) / 2, -mid]);
  });
  const last = ks[ks.length - 1];
  ks.push([last[0] + 1.9, last[1] - 4.2]);
  return ks;
})();
function trainX(t) {
  if (t <= knots[0][0]) return knots[0][1] + (knots[0][0] - t) * 3;
  for (let i = 1; i < knots.length; i++) {
    if (t <= knots[i][0]) {
      const [t0, x0] = knots[i - 1];
      const [t1, x1] = knots[i];
      return x0 + ((x1 - x0) * (t - t0)) / (t1 - t0);
    }
  }
  return knots[knots.length - 1][1] - (t - knots[knots.length - 1][0]) * 3;
}
const WARM = [C.cream, C.gold, C.amber, C.cream];

function drawTrains(L, t) {
  if (t < knots[0][0] - 0.5 || t > knots[knots.length - 1][0] + 0.6) return;
  const dx = trainX(t);
  const D = [plane.x[0] * dx * plane.s, plane.x[1] * dx * plane.s, plane.x[2] * dx * plane.s];
  L.type.line(plane, -2.2, TRAIN_Y - WIN.h / 2 - 0.02, 2.2, TRAIN_Y - WIN.h / 2 - 0.02, 0.0018, C.gold, { gain: 0.5 });
  cars.forEach((car, k) => {
    const x = car.x + dx;
    if (x < -2.1 || x > 2.1) return;
    L.bands.box(plane, x, TRAIN_Y, WIN.w / 2, WIN.h / 2, WARM[k % WARM.length], { corner: 0.02, gain: 0.88, alpha: 0.95 });
    if (car.tOn === null) return;
    const open = smooth(car.tOn - 0.14, car.tOn + 0.06, t);
    if (open <= 0) return;
    for (const pose of car.pieces) drawPose(L.cut, { ...pose, c: [pose.c[0] + D[0], pose.c[1] + D[1], pose.c[2] + D[2]], w: pose.w * open }, NIGHT, { alpha: 1 });
  });
  // the other train: far off, the other way, nobody in it
  const far = -trainX(t) * 0.32 - 0.6;
  for (let k = 0; k < 26; k++) {
    const x = far + k * 0.056;
    if (x > -2 && x < 2) L.glow.box(plane, x, HZ + 0.075, 0.021, 0.012, C.amber, { gain: 0.7 });
  }
}

export const towers = {
  id: 'towers',
  from: 139.4,
  to: SKY_OUT + 3,
  pieces: [...hero.pieces, ...small.pieces],
  draw(L, t) {
    for (const p of hero.pieces) {
      if (t >= p.far.t) continue;
      const pose = heroPose(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
    drawPhrase(L.type, small.pieces, t, smallSc);
    // "Out there": a line from the words down to the towers
    const on = smooth(143.2, 143.9, t) * (1 - smooth(OUT, OUT + 0.6, t));
    if (on > 0) L.type.line(plane, -1.06, 0.66, -0.55, HZ + 0.5, 0.0018, C.moon, { gain: 0.8 * on, t1: smooth(143.25, 144.1, t) });
    drawTrains(L, t);
  },
};
