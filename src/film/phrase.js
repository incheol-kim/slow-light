// A phrase of the lyrics as pieces: its words laid on a plane, each piece with a life in four parts:
//   a shape   it is in the picture as a plane or a line, where the scene puts it (`into`);
//   a letter  it falls into its place in its word as its letter is sung, built as the scene says;
//   a shape   when the phrase lets go it becomes a shape again (`outof`);
//   a far light   and travels on (pieces.js sendOff).
// Pure: built once from the lyrics' times; the pose of every piece is a function of t.
import { letterPose, mixPose, piecesOf, sendOff, drawPose } from './pieces.js';
import { layRow, shifted, smooth, clamp } from './kit.js';
import { eyeAt } from './world.js';
import { level } from './sound.js';

const outQuart = (x) => 1 - (1 - x) ** 4;
const inOut = (x) => x * x * (3 - 2 * x);

// The words of rows laid on a plane as pieces.
//   plane: world.js stagePlane (stage units: the frame is 2 high)
//   rows:  [{ words: [word, ...] (lyrics words: kit.js words()), h, y, cx, track, sizes, align, gap, tag }]
//   pal:   the colours the pieces take in turn
// -> { pieces, items: [{ word, set, f, x, h, y, row, pieces }] }
export function layPhrase(plane, rows, pal) {
  const counter = { c: 0, n: 0 };
  const items = [];
  const pieces = [];
  rows.forEach((row, ri) => {
    for (const it of layRow(row.words, row)) {
      const f = shifted(plane, it.x, row.y, 0, it.h * plane.s);
      const ps = piecesOf({ word: it.word, set: it.set, f }, { pal: row.pal || pal, counter });
      for (const p of ps) {
        p.row = ri;
        p.tag = row.tag || '';
        p.h = it.h;
      }
      items.push({ ...it, f, y: row.y, row: ri, pieces: ps });
      pieces.push(...ps);
    }
  });
  return { pieces, items, plane };
}

// The pose of a piece of a phrase at t, or null while it is not in the picture.
//   sc: the scene's way with its pieces; every entry a function of (piece, t) unless said otherwise
//     build    how the letter is built (pieces.js build): planes, lines, discs
//     into     the pose it has as a shape before it becomes a letter
//     outof    the pose it has as a shape after
//     dA(p)    how long it takes to fall into place (it is in place when its letter is sung)
//     pre(p)   how long before that it is in the picture as a shape
//     tR(p)    when it lets go of its letter; dR(p) how long it takes to become a shape again
//     tFar(p)  when it travels on
//     gain     its brightness as a letter (default: 1, a little more while its word is sung)
export function phrasePose(p, t, sc) {
  const dA = sc.dA(p);
  const tA = p.tOn - dA;
  const tS = tA - (sc.pre ? sc.pre(p) : 0);
  if (t < tS) return null;
  const tR = sc.tR(p);
  const g = sc.gain ? sc.gain(p, t) : 1 + 0.5 * sungNow(p, t);
  if (t < tR) {
    const L = letterPose(p, sc.build(p, t), g);
    const e = t >= p.tOn ? 1 : outQuart(clamp((t - tA) / dA, 0, 1));
    const pose = e >= 1 ? L : mixPose(sc.into(p, t), L, e);
    if (t < tS + 0.5) pose.gain *= smooth(tS, tS + 0.5, t);
    return pose;
  }
  const L = letterPose(p, sc.build(p, t), g);
  const e = inOut(clamp((t - tR) / sc.dR(p), 0, 1));
  return e <= 0 ? L : mixPose(L, sc.outof(p, t), e);
}

// how much the voice is in a piece's word at t: up as the word starts, down after its sound ends
export function sungNow(p, t) {
  if (t < p.t0 - 0.1 || t > p.t1 + 0.8) return 0;
  return smooth(p.t0 - 0.1, p.t0 + 0.05, t) * (1 - smooth(p.t1, p.t1 + 0.8, t)) * (0.5 + 0.5 * level('voice', t));
}

// Every piece is told where it travels on from: its pose at sc.tFar (so the far light starts exactly
// where the scene left the shape).
export function sendPhrase(pieces, sc, o = {}) {
  for (const p of pieces) {
    const t = sc.tFar(p);
    const pose = phrasePose(p, t, sc);
    if (pose) sendOff(p, pose, t, eyeAt(t), o);
  }
}

// the pieces of a phrase that have not travelled on yet, into a batch
export function drawPhrase(batch, pieces, t, sc, o = {}) {
  for (const p of pieces) {
    if (p.far && t >= p.far.t) continue;
    const pose = phrasePose(p, t, sc);
    if (pose) drawPose(batch, pose, (o.col && o.col(p, t)) || p.col, o.opt ? o.opt(p, t, pose) : undefined);
  }
}

// where a piece's middle lies in its word, in the units of a plane (the phrase's stage plane): [x, y]
export function homeXY(p, plane) {
  if (!p.home) {
    const f = p.f;
    const seg = p.seg;
    const am = seg.k === 'a' ? (seg.a1 + seg.a2) / 2 : 0;
    const cx = seg.k === 'l' ? (seg.x1 + seg.x2) / 2 : seg.k === 'a' ? seg.cx + seg.r * Math.cos(am) : seg.x;
    const cy = seg.k === 'l' ? (seg.y1 + seg.y2) / 2 : seg.k === 'a' ? seg.cy + seg.r * Math.sin(am) : seg.y;
    const w = [f.o[0] + (f.x[0] * cx + f.y[0] * cy) * f.s - plane.o[0], f.o[1] + (f.x[1] * cx + f.y[1] * cy) * f.s - plane.o[1], f.o[2] + (f.x[2] * cx + f.y[2] * cy) * f.s - plane.o[2]];
    p.home = [(w[0] * plane.x[0] + w[1] * plane.x[1] + w[2] * plane.x[2]) / plane.s, (w[0] * plane.y[0] + w[1] * plane.y[1] + w[2] * plane.y[2]) / plane.s];
  }
  return p.home;
}

// a shape for the small words: the piece as a point where it will lie, so that it grows out of its own
// middle as its letter is sung
export function seed(p, b = 0.028) {
  const L = letterPose(p, b, 1);
  return { ...L, len: p.seg.k === 'd' ? 0 : L.len * 0.02, w: L.w * 0.5, gain: 0 };
}
