// Setting a line of text in the piece's letters (src/type/font.js): where every stroke of every letter
// lies, in x-heights from the line's left end on the baseline. Pure.
//
//   setLine('slow light', { tracking })
//   -> { width, strokes: [{ ci, gi, si, ch, segs, len, x0, x1, y0, y1 }], glyphs: [{ ch, ci, x, w }] }
// ci is the character's index in the text, gi the glyph's number in the line (spaces not counted), si
// the stroke's number in its glyph; segs are the glyph's segments moved to the glyph's place; len is
// the stroke's whole length; x0 .. y1 the box of its centre lines.
import { GLYPHS, SIDE, SPACE, segLength, segPoint } from './font.js';

// a dot is written in a moment: it counts as this long a stroke
export const DOT_LEN = 0.25;

function moved(seg, dx) {
  if (seg.k === 'l') return { ...seg, x1: seg.x1 + dx, x2: seg.x2 + dx };
  if (seg.k === 'a') return { ...seg, cx: seg.cx + dx };
  return { ...seg, x: seg.x + dx };
}

function box(segs) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const s of segs) {
    const n = s.k === 'a' ? 12 : s.k === 'l' ? 1 : 0;
    for (let k = 0; k <= n; k++) {
      const p = segPoint(s, n ? k / n : 0);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
  }
  return { x0, x1, y0, y1 };
}

export function setLine(text, { tracking = 0 } = {}) {
  const glyphs = [];
  const strokes = [];
  let x = 0;
  let prev = null;
  let gap = 0; // the spaces since the last letter
  for (let ci = 0; ci < text.length; ci++) {
    const ch = text[ci];
    if (ch === ' ') {
      gap += SPACE + tracking;
      continue;
    }
    const g = GLYPHS[ch];
    if (!g) throw new Error(`setLine: the piece's letters have no ${JSON.stringify(ch)} (in ${JSON.stringify(text)})`);
    // each letter keeps its own side's room, also across a space
    if (prev) x += SIDE[prev.r] + SIDE[g.l] + tracking + gap;
    gap = 0;
    const gi = glyphs.length;
    glyphs.push({ ch, ci, x, w: g.w });
    g.strokes.forEach((st, si) => {
      const segs = st.map((s) => moved(s, x));
      const len = segs.reduce((a, s) => a + (s.k === 'd' ? DOT_LEN : segLength(s)), 0);
      strokes.push({ ci, gi, si, ch, segs, len, ...box(segs) });
    });
    x += g.w;
    prev = g;
  }
  return { width: x, strokes, glyphs };
}

// How a letter's skeleton is turned into pieces: the same skeleton can be hair lines, heavy bars, solid
// discs, or any mix of them, so the letters are pictures of planes and lines and not one typeface.
//   build: a number (every piece a line of that half width), or
//     { stem, bar, diag, arc   half widths (x-heights) of upright, level and slanted lines and of curves
//       fill                   0 .. 1: how far the curves are filled in toward their centres (1: a
//                              solid disc or sector)
//       dot                    the dots' radius
//       base                   the half width that fixes where the outer edges lie (0.06): a piece
//                              grows fat inward and sideways, never past the baseline or the x-height }
export const BASE = 0.06;
function weights(build) {
  if (typeof build === 'number') return { stem: build, bar: build, diag: build, arc: build, fill: 0, dot: 1.35 * build, base: build };
  const base = build.base ?? BASE;
  const stem = build.stem ?? base;
  return { stem, bar: build.bar ?? stem, diag: build.diag ?? stem, arc: build.arc ?? base, fill: build.fill ?? 0, dot: build.dot ?? 1.35 * Math.max(base, Math.min(stem, 0.14)), base };
}

// The part of a stroke from a to b of its length (0 .. 1) into the batch, on the plane f, built as
// `build` says (above), in colour col.
//   style 'flat': ends cut flat (stems reach half a base thickness past the baseline and the x-height);
//         'round': every end round
//   o: the batch's options (soft, head, tail, gain, dash, alpha)
export function drawStroke(batch, f, stroke, build, col, a = 0, b = 1, style = 'flat', o = {}) {
  if (b <= a) return;
  const W = weights(build);
  const total = stroke.len;
  let s = 0;
  for (const seg of stroke.segs) {
    if (seg.k === 'd') {
      const at = s / total;
      // the dot swells in as the stroke's end passes it
      const grow = Math.min(Math.max((b - at) / (DOT_LEN / total), 0), 1);
      if (grow > 0 && a <= at) batch.dot(f, seg.x, seg.y, W.dot * (grow * (2 - grow)), col, o);
      s += DOT_LEN;
      continue;
    }
    const l = segLength(seg);
    const ta = Math.min(Math.max((a * total - s) / l, 0), 1);
    const tb = Math.min(Math.max((b * total - s) / l, 0), 1);
    s += l;
    if (tb <= ta) continue;
    if (seg.k === 'l') {
      let { x1, y1, x2, y2 } = seg;
      const ux = (x2 - x1) / l;
      const uy = (y2 - y1) / l;
      const w = Math.abs(ux) < 0.02 ? W.stem : Math.abs(uy) < 0.02 ? W.bar : W.diag;
      let caps = 0;
      if (style === 'round') {
        caps = 3;
      } else {
        if (seg.c1 === 'q') {
          x1 -= ux * W.base;
          y1 -= uy * W.base;
        } else if (seg.c1 === 'r' && w <= W.base * 1.5) caps |= 1;
        if (seg.c2 === 'q') {
          x2 += ux * W.base;
          y2 += uy * W.base;
        } else if (seg.c2 === 'r' && w <= W.base * 1.5) caps |= 2;
      }
      batch.line(f, x1, y1, x2, y2, w, col, { ...o, t0: ta, t1: tb, caps });
    } else {
      // the curve keeps its outer edge and grows inward
      const outer = seg.r + W.base;
      const w = W.arc + ((outer / 2) - W.arc) * W.fill;
      batch.arc(f, seg.cx, seg.cy, outer - w, seg.a1, seg.a2, w, col, { ...o, t0: ta, t1: tb, caps: style === 'round' ? 3 : 0 });
    }
  }
}

// the point at u (0 .. 1) along a whole stroke, and the direction of travel there
export function strokePoint(stroke, u) {
  let s = 0;
  const at = Math.min(Math.max(u, 0), 1) * stroke.len;
  for (let k = 0; k < stroke.segs.length; k++) {
    const seg = stroke.segs[k];
    const l = seg.k === 'd' ? DOT_LEN : segLength(seg);
    if (at <= s + l || k === stroke.segs.length - 1) return segPoint(seg, l > 0 ? Math.min((at - s) / l, 1) : 0);
    s += l;
  }
  return { x: 0, y: 0, tx: 1, ty: 0 };
}
