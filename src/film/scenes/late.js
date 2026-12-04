// "soft and late from a day long gone."
//
// "soft" is never sharp: its planes swell out of a blur and stay a little out of focus. "late" is light
// still coming in: rays that close up into its pieces only as it is sung. "gone" does what it says: it
// stands for a moment, and while the note is still held its letters leave one after another for the
// far lights, so that the word is gone before the voice has finished saying it.
import { stagePlane, eyeAt } from '../world.js';
import { words, smooth } from '../kit.js';
import { letterPose, poseIn, drawPose, sendOff, mixBuild, BUILDS } from '../pieces.js';
import { layPhrase, phrasePose, sendPhrase, drawPhrase, homeXY, seed, sungNow } from '../phrase.js';
import { C } from '../palette.js';

const OUT = 85.9;
const plane = stagePlane(82);
const VP = [0.0, 0.62]; // the far place the rays come from, as in "the slow light comes"
const WARM = [C.gold, C.cream, C.amber, C.rose];
const SMALL = [C.cream, C.gold];

const phrase = layPhrase(
  plane,
  [
    { words: words(7, 0, 0), h: 0.25, y: 0.3, cx: -0.86, track: 0.3, tag: 'soft' },
    { words: words(7, 1, 1), h: 0.05, y: 0.36, cx: -0.02, track: 0.34, pal: SMALL }, // and
    { words: words(7, 2, 2), h: 0.25, y: 0.3, cx: 0.88, track: 0.3, tag: 'late' },
    { words: words(7, 3, 6), h: 0.05, y: -0.1, cx: -0.6, track: 0.34, pal: SMALL }, // from a day long
    { words: words(7, 7, 7), h: 0.3, y: -0.6, cx: 0.5, track: 0.36, tag: 'gone' },
  ],
  WARM,
);
const SOFT_B = mixBuild(BUILDS.solid, BUILDS.discs, 0.3);
const LATE_B = mixBuild(BUILDS.solid, BUILDS.stems, 0.5);
const GONE_B = { stem: 0.12, bar: 0.05, diag: 0.07, arc: 0.03, fill: 0.5 };

// "gone": each letter leaves this long after the word began
const goneAt = (p) => 83.28 + 0.7 + 0.5 * p.gi;

const sc = {
  build: (p) => (p.tag === 'soft' ? SOFT_B : p.tag === 'late' ? LATE_B : p.tag === 'gone' ? GONE_B : BUILDS.hair),
  into(p) {
    if (p.tag === 'soft') {
      const L = letterPose(p, SOFT_B, 0);
      return { ...L, len: L.len * 1.25, w: L.w * 1.3, soft: 0.16 };
    }
    if (p.tag === 'late') {
      const h = homeXY(p, plane);
      const dx = h[0] - VP[0];
      const dy = h[1] - VP[1];
      const d = Math.hypot(dx, dy) || 1;
      const out = 1.3 + 1.1 * p.r1;
      return poseIn(plane, h[0] + (dx / d) * out, h[1] + (dy / d) * out, Math.atan2(dy, dx), 1.0 + 0.8 * p.r2, 0.004, { gain: 0.55 });
    }
    return seed(p);
  },
  outof: (p) => sc.into(p),
  dA: (p) => (p.tag === 'soft' ? 0.6 : p.tag === 'late' ? 1.5 : 0.28),
  pre: (p) => (p.tag === 'late' ? 1.2 : 0),
  tR: (p) => (p.tag === 'gone' ? 1e9 : OUT + p.order * 0.012),
  dR: (p) => (p.tag === 'late' ? 1.2 : 0.01),
  tFar: (p) => (p.tag === 'gone' ? goneAt(p) : OUT + p.order * 0.012 + (p.tag === 'late' ? 0.5 : 0)),
  gain: (p, t) => (p.tag === 'soft' ? 0.55 + 0.35 * sungNow(p, t) : p.tag === 'late' ? 0.6 + 0.3 * sungNow(p, t) : p.tag === 'gone' ? 0.75 + 0.4 * sungNow(p, t) : 1.05 + 0.5 * sungNow(p, t)),
};
// "soft" keeps a little of its blur for as long as it stands
function softPose(p, t) {
  const pose = phrasePose(p, t, sc);
  if (pose) pose.soft = Math.max(pose.soft || 0, 0.022 * (1 - 0.4 * smooth(p.tOn, p.tOn + 3, t)));
  return pose;
}
for (const p of phrase.pieces) {
  const t = sc.tFar(p);
  const pose = p.tag === 'soft' ? softPose(p, t) : phrasePose(p, t, sc);
  if (pose) sendOff(p, pose, t, eyeAt(t), p.tag === 'gone' ? { drift: [0.02, 0.1], apart: 0.03, far: [45, 90] } : { drift: [0, 0.06] });
}
const planes = phrase.pieces.filter((p) => p.tag === 'soft' || p.tag === 'late' || p.tag === 'gone');
const small = phrase.pieces.filter((p) => !p.tag);

export const late = {
  id: 'late',
  from: 76.5,
  to: OUT + 3,
  pieces: phrase.pieces,
  draw(L, t) {
    for (const p of planes) {
      if (t >= p.far.t) continue;
      const pose = p.tag === 'soft' ? softPose(p, t) : phrasePose(p, t, sc);
      if (pose) drawPose(L.glow, pose, p.col);
    }
    drawPhrase(L.type, small, t, sc);
  },
};
