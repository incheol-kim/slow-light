// "In a year without a name, / the evening comes the same."
//
// A year: four figures that will not settle. Their lines keep turning into other figures, one figure
// melting into the next, and at "without a name" each gives up and lies down flat: four dashes where a
// year would be written. (Metamorphosis: a figure is only a pose its lines hold for a moment.)
//
// The dashes grow into four long lines across the dark and swell into bands of evening colour. The word
// "evening" is not written on the band: it is cut out of it, hole by hole as it is sung, and the night
// shows through. (Revelation.) A second band comes in with "comes" cut out of it.
//
// "the same": the evening band is there again below itself, half the size, and again below that, and
// again, each on a note of the bass as the band comes in: every evening the same one, receding to the
// horizon.
import { stagePlane, eyeAt, horizonAt } from '../world.js';
import { set, shifted, words, smooth, at as planeAt } from '../kit.js';
import { piecesOf, letterPose, mixPose, poseIn, drawPose, scaledAbout, sendOff, BUILDS } from '../pieces.js';
import { layPhrase, sendPhrase, drawPhrase, seed, sungNow } from '../phrase.js';
import { NOTES, recent } from '../sound.js';
import { hash21 } from '../../ease.js';
import { C, hex } from '../palette.js';

const plane = stagePlane(14);
const NIGHT = hex('#05050f'); // what shows through a hole in a band

// ---- the year
const DH = 0.26; // the figures' x-height
const SLOT = 0.36; // from one figure to the next
const BASE_Y = -0.16;
const FIG = { stem: 0.085, bar: 0.03, diag: 0.03, arc: 0.03 };
const slotFrame = (j) => shifted(plane, (j - 1.5) * SLOT - 0.4 * DH, BASE_Y, 0, DH * plane.s);
const FIG_COL = [C.moon, C.peri, C.violet, C.moon];
// the poses of every figure's pieces in every slot
const FIGURES = [0, 1, 2, 3].map((j) =>
  Array.from('0123456789', (d) => piecesOf({ word: { t0: 0, t1: 0, times: [0] }, set: set(d), f: slotFrame(j) }, { pal: FIG_COL }).map((p) => letterPose(p, FIG, 1))),
);
const SHOW = 6.85; // the figures come
const QUIT = [8.62, 8.95, 9.3, 9.86]; // each slot gives up: "with-", "-out", "a", "name"
const CYCLE = [0.62, 0.47, 0.71, 0.53]; // how long each slot holds a figure
const N_PIECES = 4;

// the four bands of the evening (stage units): middle height, half height, colour; and where the
// year's dashes lie before they become them
const BANDS = [
  { y: 0.74, hh: 0.045, col: C.violet },
  { y: 0.16, hh: 0.36, col: C.rose },
  { y: -0.44, hh: 0.125, col: C.amber },
  { y: -0.7, hh: 0.03, col: C.gold },
];
const DASH_W = 0.2;
const GROW0 = 10.6; // the dashes begin to grow into lines
const GROW1 = 15.2; // long thin lines at the bands' heights
const SWELL = [16.25, 16.45, 17.85, 17.95]; // each line swells into its band
const ECHO0 = 19.15; // the evening band makes room for its echoes
const SINK0 = 24.3; // everything thins and sinks to the horizon
const SINK1 = 27.4;

// how hard line j has just been plucked: each of the piano's notes plucks one of the four lines, in a
// round that wanders (which line has nothing to do with the note's pitch)
const ROUND = [1, 3, 0, 2, 1, 2, 0, 3];
function plucked(j, t) {
  const [a, b] = recent(NOTES.piano, t, 1.4);
  let s = 0;
  for (let i = a; i < b; i++) {
    const n = NOTES.piano[i];
    if (ROUND[i % ROUND.length] === j) s = Math.max(s, (0.4 + 0.6 * n[1]) * Math.exp(-(t - n[0]) / 0.45));
  }
  return s;
}

// a slot's figure at t: [from digit, to digit, how far between]
function figureAt(j, t) {
  const k = Math.floor(t / CYCLE[j]);
  const u = t / CYCLE[j] - k;
  const d = (n) => Math.floor(hash21(n, j * 7 + 3) * 10);
  return [d(k), d(k + 1), smooth(0.45, 1, u)];
}

// the dash of slot j as it is at t: a short level bar, then a long line at its band's height
function dashPose(j, t, part, parts) {
  const g = smooth(GROW0 + 0.4 * j, GROW1 - 0.5 * (3 - j), t);
  const e = g * g * (3 - 2 * g);
  const x0 = (j - 1.5) * SLOT;
  const y0 = BASE_Y + 0.73 * DH;
  const halfLen = DASH_W / 2 + (2.6 - DASH_W / 2) * e;
  const cx = x0 * (1 - e);
  const cy = y0 + (BANDS[j].y - y0) * e;
  // the dash is `parts` pieces lying end to end
  const pl = (2 * halfLen) / parts;
  return poseIn(plane, cx - halfLen + pl * (part + 0.5), cy, 0, pl, 0.008, { gain: 1 });
}

function drawYear(L, t) {
  if (t < SHOW || t > SWELL[3] + 0.6) return;
  for (let j = 0; j < 4; j++) {
    const appear = smooth(SHOW + 0.18 * j, SHOW + 0.18 * j + 0.5, t);
    const quit = smooth(QUIT[j], QUIT[j] + 0.55, t);
    const [a, b, u] = figureAt(j, Math.min(t, QUIT[j]));
    const A = FIGURES[j][a];
    const B = FIGURES[j][b];
    const middle = planeAt(slotFrame(j), 0.4, 0.73);
    for (let i = 0; i < N_PIECES; i++) {
      // a figure with fewer pieces: the spare ones are points at its middle
      const point = (P) => ({ ...P, c: middle, len: 0.0001, w: 0.0001, k: 0, gain: 0 });
      const pa = A[i] || point(A[0]);
      const pb = B[i] || point(B[0]);
      let pose = mixPose(pa, pb, u);
      if (quit > 0) pose = mixPose(pose, dashPose(j, t, i, N_PIECES), quit * quit * (3 - 2 * quit));
      // the long lines are strings: a piano note plucks the one at its height
      const pl = plucked(j, t);
      pose.w *= 1 + 2.2 * pl * quit;
      // the line hands over to its band
      pose.gain *= appear * (1 - smooth(SWELL[j], SWELL[j] + 0.5, t)) * (0.7 + 1.6 * pl * quit);
      drawPose(L.type, pose, FIG_COL[(i + j) % FIG_COL.length]);
    }
  }
}

// ---- the words
const SMALL = [C.moon, C.peri];
const captions = layPhrase(
  plane,
  [
    { words: words(0, 0, 2), h: 0.05, y: 0.46, cx: -0.62, track: 0.34 }, // In a year
    { words: words(0, 3, 5), h: 0.05, y: -0.42, cx: 0.5, track: 0.34 }, // without a name,
    { words: words(1, 0, 0), h: 0.05, y: 0.66, cx: -1.42, track: 0.34, tag: 'eve' }, // the
    { words: words(1, 3, 4), h: 0.05, y: -0.3, cx: -1.18, track: 0.34, tag: 'same' }, // the same.
  ],
  SMALL,
);
const capSc = {
  build: () => BUILDS.hair,
  into: (p) => seed(p),
  outof: (p) => seed(p),
  dA: () => 0.28,
  tR: (p) => (p.tag === 'same' ? SINK0 + 0.4 : p.tag === 'eve' ? ECHO0 - 0.2 : 12.2) + p.order * 0.01,
  dR: () => 0.01,
  tFar: (p) => (p.tag === 'same' ? SINK0 + 0.4 : p.tag === 'eve' ? ECHO0 - 0.2 : 12.2) + p.order * 0.01,
  gain: (p, t) => 1.05 + 0.5 * sungNow(p, t),
};
sendPhrase(captions.pieces, capSc, { drift: [0, 0.08] });

// "evening" and "comes": cut out of their bands
const EH = 0.3;
const evening = layPhrase(plane, [{ words: words(1, 1, 1), h: EH, y: -0.02, cx: 0, track: 0.3 }], [C.rose, C.amber, C.gold]);
const comes = layPhrase(plane, [{ words: words(1, 2, 2), h: 0.115, y: -0.5, cx: 0.55, track: 0.34 }], [C.amber, C.gold]);
// the holes: slots for the stems, whole discs for the bowls, so the word is punched shapes and not type
const HOLE = { stem: 0.16, bar: 0.055, diag: 0.1, arc: 0.03, fill: 1 };
const HOLE_SMALL = { stem: 0.13, bar: 0.07, diag: 0.1, arc: 0.03, fill: 1 };

// the main band's rise to make room for its echoes: its middle and its size
const VP = () => [0, horizonAt(19)];
const ECHO_S = 0.5;
function mainLift(t) {
  const e = smooth(ECHO0, ECHO0 + 1.1, t);
  return { dy: 0.36 * e, s: 1 - 0.17 * e };
}
// the echoes come on the bass's first notes as the band enters
const bassIn = NOTES.bass.filter((n) => n[0] > 19.5).slice(0, 5).map((n) => n[0]);
const ECHO_T = [0, 1, 2, 3, 4].map((k) => bassIn[k] ?? 19.9 + 0.75 * k);

function bandPose(b, t, j) {
  const sw = smooth(SWELL[j], SWELL[j] + 0.7, t);
  const sink = smooth(SINK0 + 0.25 * j, SINK1 - 0.3 * (3 - j), t);
  let y = b.y;
  let hh = 0.004 + (b.hh - 0.004) * sw * sw;
  let x = 0;
  // "comes": the second band comes in from the left
  if (j === 2) x = -4.2 * (1 - smooth(17.75, 18.3, t)) ** 2;
  // the small bands leave as the echoes begin
  if (j !== 1) x += 4.6 * smooth(ECHO0 - 0.1 + 0.12 * j, ECHO0 + 0.9 + 0.12 * j, t) ** 2;
  hh *= 1 - sink;
  y += (horizonAt(t) + 0.02 * j - y) * sink * sink;
  return poseIn(plane, x, y, 0, 5.4, hh, { gain: 0.86 - 0.3 * sink });
}

// the pose of the main band's whole picture (band and holes) as echo k (0: itself)
function echoed(pose, t, k) {
  const m = mainLift(t);
  const vp = VP();
  const c0 = planeAt(plane, 0, BANDS[1].y);
  let p = scaledAbout(pose, c0, m.s);
  p = { ...p, c: [p.c[0] + plane.y[0] * m.dy, p.c[1] + plane.y[1] * m.dy, p.c[2] + plane.y[2] * m.dy] };
  if (k === 0) return p;
  return scaledAbout(p, planeAt(plane, vp[0], vp[1]), ECHO_S ** k);
}

function holePose(p, t, b) {
  const Lp = letterPose(p, b, 1);
  const e = smooth(p.tOn - 0.16, p.tOn + 0.1, t);
  if (e <= 0) return null;
  return e >= 1 ? Lp : mixPose({ ...Lp, len: Lp.len * 0.03, w: Lp.w * 0.2 }, Lp, e);
}

function drawEvening(L, t) {
  if (t < SWELL[0] - 0.1 || t > SINK1 + 0.2) return;
  const sinkAll = smooth(SINK0, SINK1 - 0.6, t);
  BANDS.forEach((b, j) => {
    const pose = bandPose(b, t, j);
    if (j !== 1) {
      drawPose(L.bands, pose, b.col, { alpha: 0.94 });
      return;
    }
    for (let k = 0; k <= 5; k++) {
      if (k > 0 && t < ECHO_T[k - 1]) break;
      const on = k === 0 ? 1 : smooth(ECHO_T[k - 1], ECHO_T[k - 1] + 0.5, t);
      const col = k === 0 ? b.col : [C.rose, C.coral, C.amber, C.gold, C.cream][k - 1];
      const P = echoed(pose, t, k);
      P.gain *= on * (1 - 0.1 * k);
      // an echo slides in from the side it will leave by
      if (k > 0) P.c = [P.c[0] + plane.x[0] * (1 - on) * (k % 2 ? 1.2 : -1.2), P.c[1], P.c[2] + plane.x[2] * (1 - on) * (k % 2 ? 1.2 : -1.2)];
      drawPose(L.bands, P, col, { alpha: 0.94 });
      if (sinkAll < 0.6) {
        for (const p of evening.pieces) {
          const h = holePose(p, t, HOLE);
          if (!h) continue;
          const H = echoed(h, t, k);
          if (k > 0) H.c = [H.c[0] + plane.x[0] * (1 - on) * (k % 2 ? 1.2 : -1.2), H.c[1], H.c[2] + plane.x[2] * (1 - on) * (k % 2 ? 1.2 : -1.2)];
          H.w *= 1 - sinkAll / 0.6;
          drawPose(L.cut, H, NIGHT, { alpha: 1 });
        }
      }
    }
  });
  // "comes", cut out of the second band, as long as that band is there
  if (t < ECHO0 + 1.2) {
    const slide = bandPose(BANDS[2], t, 2).c;
    const rest = planeAt(plane, 0, BANDS[2].y);
    const d = [slide[0] - rest[0], slide[1] - rest[1], slide[2] - rest[2]];
    for (const p of comes.pieces) {
      const h = holePose(p, t, HOLE_SMALL);
      if (!h) continue;
      h.c = [h.c[0] + d[0], h.c[1] + d[1], h.c[2] + d[2]];
      drawPose(L.cut, h, NIGHT, { alpha: 1 });
    }
  }
}

// the cut-out words travel on as light when their bands have thinned away
for (const p of evening.pieces) {
  const t = SINK0 + 0.5 + p.order * 0.03;
  const pose = echoed(letterPose(p, HOLE, 0.5), t, 0);
  sendOff(p, pose, t, eyeAt(t), { drift: [0, 0.07] });
}

export const eveningScene = {
  id: 'evening',
  from: SHOW,
  to: SINK1 + 2,
  pieces: [...captions.pieces, ...evening.pieces],
  draw(L, t) {
    drawYear(L, t);
    drawEvening(L, t);
    drawPhrase(L.type, captions.pieces, t, capSc);
  },
};
