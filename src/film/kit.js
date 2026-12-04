// The scenes' common tools: the layers a frame is drawn in, text set once and kept, planes, and small
// functions of time. Pure.
import { Batch } from '../gl/batch.js';
import { setLine } from '../type/set.js';
import { SIDE, SPACE, GLYPHS } from '../type/font.js';
import { LYRICS } from '../data/lyrics.js';
import { smooth, clamp } from '../ease.js';

// ---- layers, from the back of the picture to the front
//   far    add   the far lights: strokes that have travelled on, the saxophone's line
//   glow   add   soft light: beams, fronts, halos
//   bands  over  bands and boxes of colour that cover what is behind them
//   cut    over  dark strokes cut out of the bands
//   type   max   the bright letters (strokes that cross do not add up)
//   rise   max   bright letters that are hidden below a height of the frame (the word on the horizon)
//   top    add   sparks and heads of light over everything
export const LAYER_ORDER = [
  ['far', 'add'],
  ['glow', 'add'],
  ['bands', 'over'],
  ['cut', 'over'],
  ['type', 'max'],
  ['rise', 'max'],
  ['top', 'add'],
];

export class Layers {
  constructor() {
    for (const [name] of LAYER_ORDER) this[name] = new Batch(name === 'far' || name === 'type' ? 2048 : 256);
    this.clip = { rise: [-1, 1] };
  }

  // all the layers as one batch for the renderer
  merge() {
    const out = new Batch(Math.max(64, LAYER_ORDER.reduce((n, [name]) => n + this[name].n, 0)));
    for (const [name, blend] of LAYER_ORDER) {
      out.layer(name, blend, 1, this.clip[name] || null);
      out.append(this[name]);
    }
    return out.done();
  }
}

// ---- text
const SETS = new Map();
// a line of text set in the piece's letters (type/set.js setLine), made once
export function set(text, tracking = 0) {
  const key = `${tracking}|${text}`;
  let s = SETS.get(key);
  if (!s) {
    s = setLine(text, { tracking });
    SETS.set(key, s);
  }
  return s;
}

// a word of the lyrics: line number, word number -> { w, t0, t1, c }
export const word = (line, i) => LYRICS[line].words[i];
export const words = (line, from, to) => LYRICS[line].words.slice(from, to + 1);

const LETTER = /[A-Za-z’']/;
// when each character of a sung word begins: the letters at the alignment's times, punctuation just
// after the last letter
// A held note closes its last consonant only when it ends ("go----ne"), seconds after the word began; in
// the picture the word does not wait for that: a letter comes at most HOLD after the one before it.
const HOLD = 0.42;
const FOLLOW = 0.13;
export function charTimes(wd) {
  const out = [];
  let li = 0;
  let last = wd.t0;
  for (const ch of wd.w) {
    if (LETTER.test(ch) && li < wd.c.length) {
      const c = wd.c[li++];
      last = c - last > HOLD ? last + FOLLOW : c;
      out.push(last);
    } else {
      out.push(last + 0.16);
    }
  }
  return out;
}

// Words side by side on one baseline -> [{ word, set, x, h }]: x the left end of each word's skeleton,
// h its x-height, the row centred on cx (or starting there with align 'l').
//   sizes: { index in the list: times h }; track: extra room between letters (x-heights)
export function layRow(list, { h, cx = 0, track = 0, sizes = null, align = 'c', gap = 1 }) {
  const items = list.map((wd, k) => ({ word: wd, h: h * ((sizes && sizes[k]) || 1), set: set(wd.w, track) }));
  let x = 0;
  items.forEach((it, k) => {
    if (k > 0) {
      const a = items[k - 1];
      const ga = GLYPHS[a.word.w[a.word.w.length - 1]];
      const gb = GLYPHS[it.word.w[0]];
      x += SIDE[ga.r] * a.h + SIDE[gb.l] * it.h + (SPACE + track * 1.6) * gap * Math.max(a.h, it.h) * (a.h === it.h ? 1 : 0.8);
    }
    it.x = x;
    x += it.set.width * it.h;
  });
  const x0 = align === 'l' ? cx : align === 'r' ? cx - x : cx - x / 2;
  items.forEach((it) => {
    it.x += x0;
  });
  items.width = x;
  return items;
}

// ---- planes
// a plane { o, x, y, s } moved by (dx, dy) of its own units and dz along its normal (toward the viewer
// of a plane that faces the camera), with a new unit size
export function shifted(p, dx = 0, dy = 0, dz = 0, s = p.s) {
  const n = [p.x[1] * p.y[2] - p.x[2] * p.y[1], p.x[2] * p.y[0] - p.x[0] * p.y[2], p.x[0] * p.y[1] - p.x[1] * p.y[0]];
  return {
    o: [p.o[0] + (p.x[0] * dx + p.y[0] * dy) * p.s + n[0] * dz, p.o[1] + (p.x[1] * dx + p.y[1] * dy) * p.s + n[1] * dz, p.o[2] + (p.x[2] * dx + p.y[2] * dy) * p.s + n[2] * dz],
    x: p.x,
    y: p.y,
    s,
  };
}

// a plane turned in itself by rot radians about the point (px, py) of its own units
export function turned(p, px, py, rot) {
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  const x = [p.x[0] * c + p.y[0] * sn, p.x[1] * c + p.y[1] * sn, p.x[2] * c + p.y[2] * sn];
  const y = [p.y[0] * c - p.x[0] * sn, p.y[1] * c - p.x[1] * sn, p.y[2] * c - p.x[2] * sn];
  const k = p.s;
  return { o: [p.o[0] + ((p.x[0] - x[0]) * px + (p.y[0] - y[0]) * py) * k, p.o[1] + ((p.x[1] - x[1]) * px + (p.y[1] - y[1]) * py) * k, p.o[2] + ((p.x[2] - x[2]) * px + (p.y[2] - y[2]) * py) * k], x, y, s: k };
}

// a plane swung about its own vertical line through (px, 0): its right side away from the viewer for a
// positive angle
export function swung(p, px, ang) {
  const n = [p.x[1] * p.y[2] - p.x[2] * p.y[1], p.x[2] * p.y[0] - p.x[0] * p.y[2], p.x[0] * p.y[1] - p.x[1] * p.y[0]];
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  const x = [p.x[0] * c - n[0] * sn, p.x[1] * c - n[1] * sn, p.x[2] * c - n[2] * sn];
  const k = p.s;
  return { o: [p.o[0] + (p.x[0] - x[0]) * px * k, p.o[1] + (p.x[1] - x[1]) * px * k, p.o[2] + (p.x[2] - x[2]) * px * k], x, y: p.y, s: k };
}

// the world point of a plane's (x, y)
export function at(p, x, y) {
  return [p.o[0] + (p.x[0] * x + p.y[0] * y) * p.s, p.o[1] + (p.x[1] * x + p.y[1] * y) * p.s, p.o[2] + (p.x[2] * x + p.y[2] * y) * p.s];
}

// ---- time
// 0 before a, 1 after b, straight between
export const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
// 0 outside [a, d], 1 inside [b, c], eased at both ends
export const window4 = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
export const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
export const easeIn = (x) => x * x * x;
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export { smooth, clamp };
