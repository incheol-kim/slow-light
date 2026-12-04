// "And still it comes, the slow light comes,"
// Light that left long ago is still on its way. Long thin rays lie across the dark, all pointing at one
// far place; each ray slides in along its own line, shortens, swells and bends, and is a piece of a
// letter: "slow light" is built out of arriving light, slowly, a piece to a sound. The small words are
// hair lines that ride in on the same rays. (Brownie's metamorphosis: a line of light becomes a letter.)
import { stagePlane } from '../world.js';
import { words, smooth } from '../kit.js';
import { layPhrase, sendPhrase, drawPhrase, sungNow } from '../phrase.js';
import { poseIn, mixBuild, BUILDS } from '../pieces.js';
import { C } from '../palette.js';

const T0 = 70.34; // "And"
const OUT = 77.5; // the phrase lets go
const plane = stagePlane(74.2);
const VP = [0.0, 0.62]; // where the rays come from (stage units)

const HERO = [C.gold, C.amber, C.cream, C.rose, C.gold, C.amber];
const SMALL = [C.cream, C.gold];

const phrase = layPhrase(
  plane,
  [
    { words: words(6, 0, 3), h: 0.062, y: 0.6, cx: -0.72, track: 0.3, pal: SMALL, tag: 'small' }, // And still it comes,
    { words: words(6, 4, 4), h: 0.062, y: 0.17, cx: -1.32, track: 0.3, pal: SMALL, tag: 'small' }, // the
    { words: words(6, 5, 6), h: 0.27, y: -0.2, cx: 0.0, track: 0.26, gap: 1.1, tag: 'hero' }, // slow light
    { words: words(6, 7, 7), h: 0.062, y: -0.62, cx: 1.1, track: 0.3, pal: SMALL, tag: 'small' }, // comes,
  ],
  HERO,
);

const sc = {
  // the hero's pieces arrive as planes and thin out a little once the word has been sung
  build(p, t) {
    if (p.tag !== 'hero') return BUILDS.hair;
    const e = smooth(p.t1 + 0.3, p.t1 + 2.2, t);
    const b = p.kind === 'arc' ? BUILDS.discs : BUILDS.stems;
    return mixBuild(mixBuild(BUILDS.solid, b, 0.35), BUILDS.rings, e * 0.5);
  },
  // a ray: a long thin line through the piece's place, pointing at the far place the light comes from,
  // still far out along it
  into(p, t) {
    const lp = phrasePoseLetter(p);
    const dx = lp[0] - VP[0];
    const dy = lp[1] - VP[1];
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const out = p.tag === 'hero' ? 1.6 + 1.2 * p.r1 : 0.5 + 0.4 * p.r1;
    const len = p.tag === 'hero' ? 1.1 + 0.9 * p.r2 : 0.3;
    return poseIn(plane, lp[0] + ux * out, lp[1] + uy * out, Math.atan2(uy, ux), len, 0.004, { gain: 0.55 });
  },
  outof(p, t) {
    return sc.into(p, t);
  },
  dA: (p) => (p.tag === 'hero' ? 1.5 : 0.5),
  pre: (p) => (p.tag === 'hero' ? 1.6 : 0.3),
  tR: (p) => OUT + p.order * 0.012,
  dR: () => 1.4,
  tFar: (p) => OUT + p.order * 0.012 + 0.55,
  gain: (p, t) => (p.tag === 'hero' ? 0.62 + 0.3 * sungNow(p, t) : 1.1 + 0.4 * sungNow(p, t)),
};

// a piece's place in its word on the stage (stage units), for the ray through it
function phrasePoseLetter(p) {
  if (!p.home) {
    const f = p.f;
    const seg = p.seg;
    const cx = seg.k === 'l' ? (seg.x1 + seg.x2) / 2 : seg.k === 'a' ? seg.cx + seg.r * Math.cos((seg.a1 + seg.a2) / 2) : seg.x;
    const cy = seg.k === 'l' ? (seg.y1 + seg.y2) / 2 : seg.k === 'a' ? seg.cy + seg.r * Math.sin((seg.a1 + seg.a2) / 2) : seg.y;
    const w = [f.o[0] + (f.x[0] * cx + f.y[0] * cy) * f.s - plane.o[0], f.o[1] + (f.x[1] * cx + f.y[1] * cy) * f.s - plane.o[1], f.o[2] + (f.x[2] * cx + f.y[2] * cy) * f.s - plane.o[2]];
    p.home = [(w[0] * plane.x[0] + w[1] * plane.x[1] + w[2] * plane.x[2]) / plane.s, (w[0] * plane.y[0] + w[1] * plane.y[1] + w[2] * plane.y[2]) / plane.s];
  }
  return p.home;
}

sendPhrase(phrase.pieces, sc, { drift: [0, 0.05] });
const hero = phrase.pieces.filter((p) => p.tag === 'hero');
const small = phrase.pieces.filter((p) => p.tag !== 'hero');

export const comes = {
  id: 'comes',
  from: T0 - 3.5,
  to: OUT + 3,
  pieces: phrase.pieces,
  draw(L, t) {
    drawPhrase(L.glow, hero, t, sc);
    drawPhrase(L.type, small, t, sc);
  },
};
