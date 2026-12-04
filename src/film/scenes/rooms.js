// "I keep one room for old weather, / the sound of the rain at night. /
//  The machines hum low in the hallway, / counting the distance in light."
//
// One room: a single frame of light in the dark. Rain falls inside it and nowhere else: thin slanting
// lines, and some of them stop falling and are the letters of "rain". "sound" is rings: its o keeps
// sending out a ring at every stroke of the brushes on the drum.
//
// The room's frame then opens out and repeats inward, frame inside frame, and is a hallway seen end
// on. The words stand down it one behind another, each smaller. "hum" shivers, and its m goes on down
// the corridor as a row of arches, a hum drawn as a line. At the far end figures count: the distance
// light has gone since the song began, in kilometres, too fast to read the last places.
import { stagePlane, eyeAt } from '../world.js';
import { words, set, shifted, smooth, at as planeAt } from '../kit.js';
import { letterPose, mixPose, poseIn, drawPose, scaledAbout, piecesOf, sendOff, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { NOTES, recent, level } from '../sound.js';
import { hash21 } from '../../ease.js';
import { C } from '../palette.js';

const plane = stagePlane(158);
const SMALL = [C.moon, C.ice];
const ROOM = { cx: -0.62, cy: 0.04, hw: 0.6, hh: 0.5 };
const HALL = { cx: 0, cy: 0, hw: 1.68, hh: 0.93 };
const ROOM_ON = 151.5;
const OPEN = 159.45; // the room opens into the hallway
const RAIN_OUT = 159.3;
const HALL_OUT = 167.6;

// the frame at t: the room, then the hallway's outermost frame
function frameAt(t) {
  const e = smooth(OPEN, OPEN + 0.75, t);
  const m = (k) => ROOM[k] + (HALL[k] - ROOM[k]) * e;
  return { cx: m('cx'), cy: m('cy'), hw: m('hw'), hh: m('hh') };
}

// ---- rain
const RAIN = [C.ice, C.peri, C.moon];
const rainWord = layPhrase(plane, [{ words: words(16, 4, 4), h: 0.22, y: ROOM.cy - 0.3, cx: ROOM.cx, track: 0.36 }], RAIN);
const SLANT = -0.22; // the rain's lean, radians from straight down
const fallAng = -Math.PI / 2 + SLANT;
const rainSc = {
  build: () => 0.04,
  // a falling line above the letter's place
  into(p, t) {
    const h = homeXY(p, plane);
    const up = 0.75 + 0.5 * p.r1;
    return poseIn(plane, h[0] - Math.cos(fallAng) * up, h[1] - Math.sin(fallAng) * up, fallAng, 0.16 + 0.1 * p.r2, 0.0035, { gain: 0.9 });
  },
  outof(p, t) {
    const h = homeXY(p, plane);
    const dn = 0.6 + 0.5 * p.r1;
    return poseIn(plane, h[0] + Math.cos(fallAng) * dn, h[1] + Math.sin(fallAng) * dn, fallAng, 0.16, 0.0035, { gain: 0.6 });
  },
  dA: () => 0.5,
  pre: () => 0.25,
  tR: (p) => RAIN_OUT + p.order * 0.02,
  dR: () => 0.6,
  tFar: (p) => RAIN_OUT + p.order * 0.02 + 0.5,
  gain: (p, t) => 1.1 + 0.6 * sungNow(p, t),
};
sendPhrase(rainWord.pieces, rainSc, { drift: [0.02, -0.02], apart: 0.1 });

// the rain that is only rain: lines that fall through the room, each on its own track
const DROPS = 46;
function drawRain(L, t) {
  const on = smooth(153.5, 154.6, t) * (1 - smooth(OPEN - 0.3, OPEN + 0.5, t));
  if (on <= 0) return;
  const top = ROOM.cy + ROOM.hh;
  const bot = ROOM.cy - ROOM.hh;
  for (let i = 0; i < DROPS; i++) {
    const x0 = ROOM.cx - ROOM.hw + 2 * ROOM.hw * hash21(i, 1) + 0.12;
    const speed = 1.5 + 1.2 * hash21(i, 2);
    const len = 0.1 + 0.12 * hash21(i, 3);
    const span = 2 * ROOM.hh + len;
    const y = top + len - ((t * speed + hash21(i, 4) * span) % span);
    // the part of the drop that is inside the room
    const ya = Math.min(y, top);
    const yb = Math.max(y - len, bot);
    if (ya <= yb) continue;
    const xa = x0 + (y - ya) * Math.tan(SLANT) + (top - y) * Math.tan(SLANT);
    const xb = x0 + (y - yb) * Math.tan(SLANT) + (top - y) * Math.tan(SLANT);
    if (Math.min(xa, xb) < ROOM.cx - ROOM.hw || Math.max(xa, xb) > ROOM.cx + ROOM.hw) continue;
    L.type.line(plane, xa, ya, xb, yb, 0.0022, RAIN[i % 3], { gain: 0.55 * on });
  }
}

// "sound": rings, and a ring from its o at every stroke of the brushes
const soundWord = layPhrase(plane, [{ words: words(16, 1, 1), h: 0.15, y: 0.34, cx: 0.92, track: 0.34 }], [C.peri, C.ice, C.moon]);
const SOUND_B = { stem: 0.035, bar: 0.035, diag: 0.035, arc: 0.03, fill: 0.3 };
const soundSc = { build: () => SOUND_B, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.3, tR: (p) => RAIN_OUT + p.order * 0.01, dR: () => 0.01, tFar: (p) => RAIN_OUT + p.order * 0.01, gain: (p, t) => 0.9 + 0.5 * sungNow(p, t) };
sendPhrase(soundWord.pieces, soundSc, { drift: [0.05, 0.05] });
const oAt = (() => {
  const o = soundWord.pieces.find((p) => p.ch === 'o');
  const f = o.f;
  return planeAt(f, o.seg.cx, o.seg.cy);
})();
const SOUND_T = words(16, 1, 1)[0].t0;
function drawRings(L, t) {
  if (t < SOUND_T || t > OPEN + 1.5) return;
  const f = { o: oAt, x: plane.x, y: plane.y, s: 1 };
  const [a, b] = recent(NOTES.drums, t, 2.6);
  for (let i = a; i < b; i++) {
    const n = NOTES.drums[i];
    if (n[0] < SOUND_T) continue;
    const age = t - n[0];
    const r = 0.08 + 0.42 * age;
    L.type.arc(f, 0, 0, r, 0, 2 * Math.PI, 0.0018, C.ice, { gain: (0.25 + 0.75 * n[1]) * Math.exp(-age / 0.9) * (1 - smooth(OPEN, OPEN + 1, t)) });
  }
}

const roomSmall = layPhrase(
  plane,
  [
    { words: words(15, 0, 3), h: 0.05, y: 0.68, cx: ROOM.cx, track: 0.34 }, // I keep one room
    { words: words(15, 4, 6), h: 0.05, y: -0.64, cx: ROOM.cx, track: 0.34 }, // for old weather,
    { words: words(16, 0, 0), h: 0.05, y: 0.56, cx: 0.5, track: 0.34 }, // the
    { words: words(16, 2, 3), h: 0.05, y: 0.16, cx: 0.92, track: 0.34 }, // of the
    { words: words(16, 5, 6), h: 0.05, y: -0.36, cx: 0.66, track: 0.34 }, // at night.
  ],
  SMALL,
);
const roomSmallSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: (p) => RAIN_OUT + p.order * 0.006, dR: () => 0.01, tFar: (p) => RAIN_OUT + p.order * 0.006, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) };
sendPhrase(roomSmall.pieces, roomSmallSc, { drift: [0, 0.08] });

// ---- the hallway
const DEPTH = 0.66; // each frame is this much smaller than the one before
const VP = planeAt(plane, HALL.cx, HALL.cy);
const COOL = [C.teal, C.moon, C.ice, C.teal];
// the words down the hallway: each at its own depth (0 the nearest frame)
const hallRows = [
  { ws: words(17, 0, 1), h: 0.115, y: 0.56, cx: -0.34, depth: 0, tag: 'big' }, // The machines
  { ws: words(17, 2, 2), h: 0.2, y: -0.52, cx: 0.4, depth: 0.55, tag: 'hum' }, // hum
  { ws: words(17, 3, 3), h: 0.2, y: -0.55, cx: -0.62, depth: 1.5, tag: 'big' }, // low
  { ws: words(17, 4, 6), h: 0.14, y: 0.6, cx: 0.4, depth: 1.25, tag: 'big' }, // in the hallway,
];
const hall = layPhrase(plane, hallRows.map((r) => ({ words: r.ws, h: r.h, y: r.y, cx: r.cx, track: 0.32, tag: r.tag })), COOL);
for (const p of hall.pieces) p.depth = hallRows[p.row].depth;
const HALL_B = { stem: 0.13, bar: 0.045, diag: 0.07, arc: 0.03, fill: 0.25 };
const hallSc = {
  build: () => HALL_B,
  into: (p) => seed(p, HALL_B),
  // away down the hallway
  outof(p) {
    const Lp = letterPose(p, HALL_B, 0.3);
    return scaledAbout(Lp, VP, 0.04);
  },
  dA: () => 0.3,
  tR: (p) => HALL_OUT - 1.3 + 0.25 * p.depth + p.order * 0.004,
  dR: () => 1.2,
  tFar: (p) => HALL_OUT + 0.15 * p.r1,
  gain: (p, t) => 0.72 + 0.4 * sungNow(p, t),
};
const HUM = words(17, 2, 2)[0];
function hallPose(p, t) {
  const pose = phrasePose(p, t, hallSc);
  if (!pose) return null;
  let q = scaledAbout(pose, VP, DEPTH ** p.depth);
  if (p.tag === 'hum') {
    // it shivers while the voice hums and a while after
    const on = smooth(HUM.t0, HUM.t0 + 0.1, t) * (1 - smooth(HUM.t1 + 1.6, HUM.t1 + 3, t));
    const j = 0.0045 * on * Math.sin(t * 52 + p.id * 2.1);
    q = { ...q, c: [q.c[0] + plane.y[0] * j, q.c[1] + plane.y[1] * j, q.c[2] + plane.y[2] * j] };
  }
  return q;
}
for (const p of hall.pieces) {
  const t = hallSc.tFar(p);
  sendOff(p, hallPose(p, t), t, eyeAt(t), { drift: [0, 0.04], apart: 0.2, far: [20, 60] });
}
// the hum as a line: arches going on from the m of "hum", down the corridor
function drawHum(L, t) {
  const on = smooth(HUM.t0 + 0.25, HUM.t0 + 1.1, t) * (1 - smooth(HALL_OUT - 1.2, HALL_OUT - 0.2, t));
  if (on <= 0) return;
  const s = DEPTH ** 0.55;
  const r = 0.2 * 0.41 * s; // the m's arch
  const x0 = HALL.cx + (0.4 + 0.42) * s + 0.2;
  const y0 = HALL.cy + (-0.52 + 0.2 * 0.59) * s;
  const lv = 0.6 + 0.8 * level('loud', t);
  for (let k = 0; k < 14; k++) {
    const shrink = 0.93 ** k;
    const x = x0 + 2 * r * k * 0.97;
    const reach = smooth(HUM.t0 + 0.25 + 0.07 * k, HUM.t0 + 0.6 + 0.07 * k, t);
    if (reach <= 0) break;
    const wob = 1 + 0.25 * Math.sin(t * 9 - k * 0.9);
    L.type.arc(plane, x, y0, r * shrink * wob, Math.PI, 0, 0.004, COOL[k % 2 ? 0 : 2], { gain: 0.7 * on * lv * 0.9 ** k, t1: reach });
  }
}

// ---- counting: the distance light has gone since the song began
const C_KM = 299792.458; // kilometres a second
const DIGITS = 8;
const CH = 0.13;
const CSLOT = 0.36 * CH * 2.9;
const countPlane = (() => {
  const s = DEPTH ** 3.6;
  const o = planeAt(plane, HALL.cx, HALL.cy);
  return { o, x: plane.x, y: plane.y, s: plane.s * s * 3.2 };
})();
const cSlot = (j) => shifted(countPlane, (j - (DIGITS - 1) / 2) * CSLOT - 0.4 * CH + (j >= 2 ? 0.035 : 0) + (j >= 5 ? 0.035 : 0) - 0.035, -0.09, 0, CH * countPlane.s);
const FIG = { stem: 0.085, bar: 0.045, diag: 0.045, arc: 0.045 };
const FIGS = Array.from({ length: DIGITS }, (_, j) => Array.from('0123456789', (d) => piecesOf({ word: { t0: 0, t1: 0, times: [0] }, set: set(d), f: cSlot(j) }, { pal: [C.teal] }).map((p) => letterPose(p, FIG, 1))));
const COUNT_ON = words(18, 2, 2)[0].t0 - 0.25; // "distance"
const countSmall = layPhrase(
  plane,
  [
    { words: words(18, 0, 1), h: 0.042, y: 0.13, cx: 0, track: 0.34 }, // counting the
    { words: words(18, 2, 2), h: 0.042, y: -0.2, cx: -0.21, track: 0.34 }, // distance
    { words: words(18, 3, 4), h: 0.042, y: -0.2, cx: 0.27, track: 0.34 }, // in light.
  ],
  [C.cream, C.teal],
);
const countSc = { build: () => BUILDS.hair, into: (p) => seed(p), outof: (p) => seed(p), dA: () => 0.28, tR: (p) => HALL_OUT + p.order * 0.006, dR: () => 0.01, tFar: (p) => HALL_OUT + p.order * 0.006, gain: (p, t) => 1.05 + 0.5 * sungNow(p, t) };
sendPhrase(countSmall.pieces, countSc, { drift: [0, 0.08] });
function drawCount(L, t) {
  if (t < COUNT_ON || t > HALL_OUT + 0.8) return;
  const km = Math.floor(C_KM * t);
  const prev = Math.floor(C_KM * (t - 1 / 30));
  const str = String(km).padStart(DIGITS, '0').slice(-DIGITS);
  const was = String(prev).padStart(DIGITS, '0').slice(-DIGITS);
  const gone = smooth(HALL_OUT - 0.2, HALL_OUT + 0.7, t);
  for (let j = 0; j < DIGITS; j++) {
    const on = smooth(COUNT_ON + 0.05 * j, COUNT_ON + 0.05 * j + 0.3, t) * (1 - gone);
    if (on <= 0) continue;
    const A = FIGS[j][Number(was[j])];
    const B = FIGS[j][Number(str[j])];
    // a figure that changes more than a few times a second is caught between two
    const fast = j >= 3;
    for (let i = 0; i < 4; i++) {
      const a = A[i] || (A[0] && { ...A[0], len: 0.0001, w: 0.0001, gain: 0 });
      const b = B[i] || (B[0] && { ...B[0], len: 0.0001, w: 0.0001, gain: 0 });
      if (!a || !b) continue;
      const pose = fast ? mixPose(a, b, 0.5) : b;
      drawPose(L.type, { ...pose, gain: pose.gain * on * (fast ? 0.8 : 1.2) }, j < 2 ? C.cream : C.teal);
    }
  }
}

export const rooms = {
  id: 'rooms',
  from: ROOM_ON,
  to: HALL_OUT + 3,
  pieces: [...rainWord.pieces, ...soundWord.pieces, ...roomSmall.pieces, ...hall.pieces, ...countSmall.pieces],
  draw(L, t) {
    // the frame, and the frames inside it once it is a hallway
    const F = frameAt(t);
    const on = smooth(ROOM_ON, ROOM_ON + 0.5, t) * (1 - smooth(HALL_OUT, HALL_OUT + 1.2, t));
    if (on > 0) {
      L.type.box(plane, F.cx, F.cy, F.hw, F.hh, C.moon, { outline: 0.003, gain: 0.9 * on, t1: smooth(ROOM_ON, ROOM_ON + 0.9, t) });
      if (t < OPEN + 0.3) L.glow.box(plane, F.cx, F.cy, F.hw, F.hh, C.amber, { gain: 0.035 * on * (1 - smooth(OPEN - 0.5, OPEN + 0.3, t)) });
      for (let k = 1; k <= 7; k++) {
        const born = OPEN + 0.25 + 0.11 * k;
        const e = smooth(born, born + 0.4, t);
        if (e <= 0) break;
        const s = DEPTH ** k;
        L.type.box(plane, HALL.cx, HALL.cy, HALL.hw * s, HALL.hh * s, k % 2 ? C.teal : C.moon, { outline: 0.003 * Math.max(s, 0.35), gain: 0.75 * on * e * 0.88 ** k });
      }
      // the hallway's four long edges, to the far end
      const edge = smooth(OPEN + 0.5, OPEN + 1.4, t);
      if (edge > 0) {
        const s7 = DEPTH ** 7;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L.type.line(plane, HALL.cx + sx * HALL.hw, HALL.cy + sy * HALL.hh, HALL.cx + sx * HALL.hw * s7, HALL.cy + sy * HALL.hh * s7, 0.0016, C.moon, { gain: 0.4 * on, t1: edge });
      }
    }
    drawRain(L, t);
    drawRings(L, t);
    drawPhrase(L.type, rainWord.pieces, t, rainSc);
    drawPhrase(L.type, soundWord.pieces, t, soundSc);
    drawPhrase(L.type, roomSmall.pieces, t, roomSmallSc);
    for (const p of hall.pieces) {
      if (t >= p.far.t) continue;
      const pose = hallPose(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
    drawHum(L, t);
    drawCount(L, t);
    drawPhrase(L.type, countSmall.pieces, t, countSc);
  },
};
