// The title, over the piano's opening before the voice.
// Each piano note lets one more plane of light into the dark: broad, soft, close to the lens, a shape
// and nothing else. Then they all fall back together, away from us, and for a moment the shapes are
// two words, "Slow Light"; and they go on falling back, into the first far lights of the film.
// (Parallax and construction: what looked like light near the lens was the title all along.)
import { stagePlane, eyeAt } from '../world.js';
import { set, shifted, smooth } from '../kit.js';
import { piecesOf, letterPose, mixPose, nearer, drawPose, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { NOTES } from '../sound.js';
import { C } from '../palette.js';

const FROM = 0.6;
const GATHER = 3.7; // the planes begin to fall back
const WORD = 4.9; // they are the title
const OUT = 5.75; // and travel on
const H = 0.17;
const plane = stagePlane(5.2);
const text = set('Slow Light', 0.2);
const f = shifted(plane, (-text.width * H) / 2, -0.05, 0, H * plane.s);
const pieces = piecesOf({ word: { t0: WORD, t1: OUT, times: Array.from('Slow Light', () => WORD) }, set: text, f }, { pal: [C.moon, C.peri, C.violet, C.ice, C.rose] });

// the piano's notes before the gathering, shared out over the pieces in their order: a note lets one
// or two planes in
const notes = NOTES.piano.filter((n) => n[0] >= FROM && n[0] <= GATHER - 0.3).map((n) => n[0]);
pieces.forEach((p, i) => {
  const at = pieces.length > 1 ? i / (pieces.length - 1) : 0;
  p.note = notes.length > 1 ? notes[Math.round(at * (notes.length - 1))] + 0.04 * (i % 2) : FROM + at * (GATHER - 0.4 - FROM);
  p.q = 0.6 + 0.26 * p.r1; // how near the lens it hangs: on the screen 2.5 to 7 times its size in the title
});

const BUILD = mixBuild(BUILDS.solid, BUILDS.stems, 0.3);

function poseAt(p, t) {
  if (t < p.note) return null;
  const eye = eyeAt(t);
  const L = letterPose(p, BUILD, 0.62);
  // near the lens: large, soft, drifting a little
  const q = p.q * (1 - 0.04 * Math.sin(t * 0.5 + p.id));
  const N = nearer(L, eye, q);
  N.soft = 0.006 * (1 + 3 * p.r2);
  N.gain = 0.1 + 0.1 * p.r3;
  N.ang += (p.r4 - 0.5) * 0.9;
  N.ang += 0.05 * (t - p.note) * (p.r3 - 0.5);
  const sx = (p.r2 - 0.5) * 0.5 + 0.012 * (t - p.note) * (p.r4 - 0.5);
  const sy = (p.r3 - 0.5) * 0.3 + 0.01 * (t - p.note) * (p.r1 - 0.5);
  N.c = [N.c[0] + plane.x[0] * sx + plane.y[0] * sy, N.c[1] + plane.x[1] * sx + plane.y[1] * sy, N.c[2] + plane.x[2] * sx + plane.y[2] * sy];
  const e = smooth(GATHER + 0.25 * p.r2, WORD - 0.1 + 0.1 * p.r2, t);
  const pose = mixPose(N, L, e * e * (3 - 2 * e));
  pose.gain *= smooth(p.note, p.note + 0.9, t);
  return pose;
}

for (const p of pieces) {
  const t = OUT + p.order * 0.02;
  sendOff(p, poseAt(p, t), t, eyeAt(t), { drift: [0, 0.13], apart: 0.3, gain: 0.7 });
}

export const title = {
  id: 'title',
  from: FROM,
  to: OUT + 2,
  pieces,
  draw(L, t) {
    for (const p of pieces) {
      if (t >= p.far.t) continue;
      const pose = poseAt(p, t);
      if (pose) drawPose(L.glow, pose, p.col);
    }
  },
};
