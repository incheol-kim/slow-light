// "I stand in a room of glass, / the lights of the world far below."
//
// Glass: the pieces are panes. A pane has no colour of its own, only an edge that catches the light and
// a faint sheen; they hang in the air at different depths, turned this way and that, and for a moment
// line up as a room and as the word "glass" (parallax: only from here, only now), with their reflection
// in the floor. "I" is one tall pane standing in it.
//
// Then the look goes down. Far below, among the lamps of the plain, some lamps move and close up into
// rows: "the lights of the world" is written down there in lamps, on the ground, the way a town is seen
// from a height, and they pass under us with the plain as it streams. A plumb line drops down the frame:
// "far" at its top, "below." at its foot.
import { stagePlane, eyeAt, travelled, flowed, GROUND } from '../world.js';
import { words, smooth, clamp, swung } from '../kit.js';
import { letterPose, nearer, poseIn, drawPose, drawPane, mirrored, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { C } from '../palette.js';

// ---- the room of glass
const OUT = 43.3;
const plane = stagePlane(41.3);
const PANES = [C.ice, C.moon, C.peri, C.ice, C.moon];
const SMALL = [C.moon, C.ice];
const room = layPhrase(
  plane,
  [
    { words: words(2, 0, 0), h: 0.36, y: -0.42, cx: -1.12, tag: 'pane' }, // I
    { words: words(2, 1, 1), h: 0.05, y: -0.58, cx: -1.12, track: 0.34, pal: SMALL }, // stand
    { words: words(2, 2, 5), h: 0.05, y: 0.66, cx: 0.2, track: 0.34, pal: SMALL }, // in a room of
    { words: words(2, 6, 6), h: 0.33, y: -0.16, cx: 0.26, track: 0.42, tag: 'pane' }, // glass,
  ],
  PANES,
);
const PANE = { stem: 0.19, bar: 0.09, diag: 0.12, arc: 0.03, fill: 0.5, dot: 0.12 };
const FLOOR_Y = -0.5;

// a pane adrift: nearer or farther than its place, turned, a little aside
function adrift(p, t, sign) {
  const L = letterPose(p, PANE, 0.5);
  const q = sign * (0.16 + 0.3 * p.r1) * (p.r2 > 0.5 ? 1 : -0.7);
  const N = nearer(L, eyeAt(t), q);
  N.ang += (p.r3 - 0.5) * 1.5 + 0.06 * (t - p.tOn) * (p.r4 - 0.5);
  const sx = (p.r4 - 0.5) * 0.7;
  const sy = (p.r2 - 0.5) * 0.4;
  N.c = [N.c[0] + plane.x[0] * sx + plane.y[0] * sy, N.c[1] + plane.x[1] * sx + plane.y[1] * sy, N.c[2] + plane.x[2] * sx + plane.y[2] * sy];
  N.soft = 0.004 + 0.012 * Math.abs(q);
  return N;
}
const sc = {
  build: (p) => (p.tag === 'pane' ? PANE : BUILDS.hair),
  into: (p, t) => (p.tag === 'pane' ? adrift(p, t, 1) : seed(p)),
  outof: (p, t) => (p.tag === 'pane' ? adrift(p, t, -1) : seed(p)),
  dA: (p) => (p.tag === 'pane' ? 0.95 : 0.28),
  pre: (p) => (p.tag === 'pane' ? clamp(p.tOn - 0.95 - 37.9, 0.4, 3) : 0),
  tR: (p) => OUT + p.order * 0.014,
  dR: (p) => (p.tag === 'pane' ? 1.5 : 0.01),
  tFar: (p) => OUT + p.order * 0.014 + (p.tag === 'pane' ? 0.9 : 0),
  gain: (p, t) => (p.tag === 'pane' ? 1 + 0.6 * sungNow(p, t) : 1.05 + 0.5 * sungNow(p, t)),
};
sendPhrase(room.pieces, sc, { drift: [0, 0.07], apart: 0.12 });
const panes = room.pieces.filter((p) => p.tag === 'pane');
const small = room.pieces.filter((p) => p.tag !== 'pane');
const floor = (() => {
  const s = plane.s;
  return [plane.o[0] + plane.y[0] * FLOOR_Y * s, plane.o[1] + plane.y[1] * FLOOR_Y * s, plane.o[2] + plane.y[2] * FLOOR_Y * s];
})();

// the room's walls: three great panes, the side ones swung back
const WALLS = [
  { f: plane, cx: 0.2, cy: 0.1, hw: 1.28, hh: 0.74, t: 38.3 },
  { f: swung(plane, -1.08, -1.05), cx: -1.75, cy: 0.1, hw: 0.67, hh: 0.74, t: 38.0 },
  { f: swung(plane, 1.48, 1.05), cx: 2.15, cy: 0.1, hw: 0.67, hh: 0.74, t: 38.6 },
];

function drawRoom(L, t) {
  for (const w of WALLS) {
    const on = smooth(w.t, w.t + 1.6, t) * (1 - smooth(OUT + 0.4, OUT + 2.2, t));
    if (on <= 0) continue;
    L.type.box(w.f, w.cx, w.cy, w.hw, w.hh, C.peri, { outline: 0.003, gain: 0.5 * on, t1: smooth(w.t, w.t + 1.3, t) });
    L.glow.box(w.f, w.cx, w.cy, w.hw, w.hh, C.peri, { gain: 0.02 * on });
  }
  for (const p of panes) {
    if (t >= p.far.t) continue;
    const pose = phrasePose(p, t, sc);
    if (!pose) continue;
    drawPane(L.type, pose, p.col, { sheen: 0.09 + 0.25 * sungNow(p, t) });
    // its reflection in the floor
    const m = mirrored(pose, floor);
    m.gain *= 0.2;
    drawPane(L.type, m, p.col, { sheen: 0.06 });
  }
  drawPhrase(L.type, small, t, sc);
}

// ---- the lights of the world, on the plain
const BELOW_OUT = 52.2;
const DIST = 205; // how far ahead of the camera the words lie, at BELOW_AT
const BELOW_AT = 46.5;
const TILT = (24 * Math.PI) / 180;
const ground = { o: [0, -GROUND, -(travelled(BELOW_AT) + DIST)], x: [1, 0, 0], y: [0, Math.sin(TILT), -Math.cos(TILT)], s: 1 };
const LAMP = [C.cream, C.gold, C.amber, C.cream, C.ice];
const lights = layPhrase(
  ground,
  [
    { words: words(3, 0, 1), h: 8.6, y: 15, cx: 0, track: 0.3 }, // the lights
    { words: words(3, 2, 4), h: 8.6, y: -3.5, cx: 0, track: 0.3 }, // of the world
  ],
  LAMP,
);
const lampSc = {
  build: () => 0.085,
  // a lamp of the plain somewhere near, before it joins its row
  into(p) {
    const h = homeXY(p, ground);
    return poseIn(ground, h[0] + (p.r1 - 0.5) * 70, h[1] + (p.r2 - 0.5) * 34, 0, 0, 0.5, { gain: 0.9 });
  },
  outof: (p) => lampSc.into(p),
  dA: () => 0.9,
  pre: () => 2.4,
  tR: (p) => BELOW_OUT + p.order * 0.02,
  dR: () => 2.2,
  tFar: () => 1e9,
  gain: (p, t) => (1.5 + 1.2 * sungNow(p, t)) * (1 - 0.75 * smooth(BELOW_OUT + 2, BELOW_OUT + 9, t)),
};

// "far below.": a plumb line and two small words
const stage = stagePlane(47.2);
const far = layPhrase(
  stage,
  [
    { words: words(3, 5, 5), h: 0.05, y: 0.56, cx: 1.34, track: 0.34 }, // far
    { words: words(3, 6, 6), h: 0.05, y: -0.5, cx: 1.42, track: 0.34 }, // below.
  ],
  SMALL,
);
const farSc = {
  build: () => BUILDS.hair,
  into: (p) => seed(p),
  outof: (p) => seed(p),
  dA: () => 0.28,
  tR: (p) => BELOW_OUT - 0.6 + p.order * 0.01,
  dR: () => 0.01,
  tFar: (p) => BELOW_OUT - 0.6 + p.order * 0.01,
  gain: (p, t) => 1.05 + 0.5 * sungNow(p, t),
};
sendPhrase(far.pieces, farSc, { drift: [0, 0.08] });
const PLUMB_X = 1.16;

function drawBelow(L, t) {
  // the lamps lie on the plain: where its stream has carried them from where they lay at BELOW_AT
  const carried = flowed(t) - flowed(BELOW_AT);
  for (const p of lights.pieces) {
    const pose = phrasePose(p, t, lampSc);
    if (!pose) continue;
    drawPose(L.type, { ...pose, c: [pose.c[0], pose.c[1], pose.c[2] + carried] }, p.col, pose.len > 0.4 ? { dash: [3.4, 0.46] } : undefined);
  }
  const drop = smooth(45.3, 46.9, t);
  const gone = smooth(BELOW_OUT - 0.5, BELOW_OUT + 0.8, t);
  if (drop > 0 && gone < 1) {
    L.type.line(stage, PLUMB_X, 0.62, PLUMB_X, -0.56, 0.0022, C.moon, { gain: 0.9 * (1 - gone), t1: drop, t0: gone });
    L.type.dot(stage, PLUMB_X, 0.62 - 1.18 * drop, 0.011, C.moon, { gain: 1.4 * (1 - gone) });
  }
  drawPhrase(L.type, far.pieces, t, farSc);
}

export const glass = {
  id: 'glass',
  from: 37.6,
  to: BELOW_OUT + 10,
  pieces: [...room.pieces, ...far.pieces],
  draw(L, t) {
    if (t < OUT + 3.5) drawRoom(L, t);
    if (t > 43.5) drawBelow(L, t);
  },
};
