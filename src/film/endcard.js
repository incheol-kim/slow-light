// The end card: the title and the credit lines under it (src/card.js), in the piece's own letters, on
// the plane the journey's camera faces at the audio's end; nothing here is drawn with a typeface.
//
// The title is drawn as "arriving" was in the film (scenes/day.js): every line and curve of its letters
// is a piece of its own, in a colour of its own, a little short of its place on the ray it came in on,
// and still creeping; it may trail a hair line back along that ray. It comes most of its way as the card
// comes, and for as long as the card is there it does not arrive. The credit lines are drawn as "almost"
// was: hair lines, widely spaced, in two colours in turn. The card goes through a lens that adds no glow
// (film.js). How all this looks is card.js CARD_LOOK. Pure.
import { DUR } from '../music.js';
import { CARD_TEXT, CARD_INK, CARD_LEN, CARD_LOOK } from '../card.js';
import { hash11, smooth } from '../ease.js';
import { layRow } from './kit.js';
import { layPhrase, homeXY } from './phrase.js';
import { letterPose, scaledAbout, drawPose } from './pieces.js';
import { stagePlane } from './world.js';
import { C, hex } from './palette.js';

const INK = hex(CARD_INK);
const colour = (name) => (name === 'ink' ? INK : C[name]);
// an opacity as the earlier pieces' cards had it (of a display value) -> how much of the light
const asLight = (a) => a ** 2.2;
// the frame the card is laid out for; in a narrower one it is smaller, the same part of the width
const WIDE = 16 / 9;
const PLANE = stagePlane(DUR);
// a hair line's half thickness, in x-heights of the title (the film's tails: 0.0018 of an "arriving"
// 0.15 high)
const HAIR = 0.012;

// a line of text as words that are never sung
const wordsOf = (text) => text.split(' ').map((w) => ({ w, t0: 0, t1: 0, times: new Array(w.length).fill(0) }));

// where the ink of a row of words lies about the row's own start and baseline (stage units)
function inkOf(words, h, track) {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const it of layRow(words, { h, cx: 0, track, align: 'l' })) {
    for (const st of it.set.strokes) {
      b.x0 = Math.min(b.x0, it.x + st.x0 * h);
      b.x1 = Math.max(b.x1, it.x + st.x1 * h);
      b.y0 = Math.min(b.y0, st.y0 * h);
      b.y1 = Math.max(b.y1, st.y1 * h);
    }
  }
  return b;
}

// A look (card.js CARD_LOOK) laid out -> { look, title: [piece], lines: [piece] }. Each line is centred
// left to right by its own ink, and the lines together, as one block of ink, top to bottom. The credit
// lines hang from the title's baseline: the first a gap under it (to the top of its ink), the others a
// leading apart.
function layOut(look) {
  const T = look.title;
  const L = look.line;
  const rows = [{ words: wordsOf(CARD_TEXT.title), h: T.h, track: T.tracking }, ...CARD_TEXT.lines.map((text) => ({ words: wordsOf(text), h: L.h, track: L.tracking }))];
  rows.forEach((row, k) => {
    row.ink = inkOf(row.words, row.h, row.track);
    row.y = k === 0 ? 0 : k === 1 ? -(look.gap + row.ink.y1) : rows[1].y - (k - 1) * look.leading;
  });
  const last = rows[rows.length - 1];
  const lift = -(rows[0].ink.y1 + last.y + last.ink.y0) / 2;
  const phrase = layPhrase(
    PLANE,
    rows.map((row) => ({ words: row.words, h: row.h, y: row.y + lift, cx: -(row.ink.x0 + row.ink.x1) / 2, track: row.track, align: 'l' })),
    [INK],
  );
  // each piece's luck and colour by its own number on the card, so that a look is the same whatever
  // else the film has made pieces of: the colours in turn, never the one of the piece before
  let c = 0;
  let row = -1;
  phrase.pieces.forEach((p, k) => {
    for (let j = 1; j <= 4; j++) p[`r${j}`] = hash11(k * 7 + j + 0.5);
    const pal = p.row === 0 ? T.pal : L.pal;
    if (p.row !== row) c = 0;
    row = p.row;
    c = (c + 1 + Math.floor(hash11(k * 3 + 1.5) * (pal.length - 1))) % pal.length;
    p.col = colour(pal[c]);
  });
  // the title's rays: every piece comes in along the line from a point over (or under) the title's
  // middle through its own place, from the far side
  const from = [0, lift + T.from * T.h];
  const title = phrase.pieces.filter((p) => p.row === 0);
  for (const p of title) {
    const home = homeXY(p, PLANE);
    const dx = home[0] - from[0];
    const dy = home[1] - from[1];
    const d = Math.hypot(dx, dy) || 1;
    const out = (T.reach[0] + (T.reach[1] - T.reach[0]) * p.r1) * T.h * PLANE.s;
    p.ray = { dir: [0, 1, 2].map((i) => (PLANE.x[i] * dx + PLANE.y[i] * dy) / d), out, ang: Math.atan2(dy, dx) };
  }
  return { look, title, lines: phrase.pieces.filter((p) => p.row > 0) };
}

const LAID = layOut(CARD_LOOK);

// How much of its way a title's piece still has to go, v seconds into the card: it comes most of the
// way while the card comes, then creeps, and has not arrived when the card is gone.
function leftOf(p, v, T) {
  const creep = T.short[0] + (T.short[1] - T.short[0]) * smooth(0, CARD_LEN, v);
  return (creep + 0.03 * p.r3) * (1 + 3 * Math.exp(-Math.max(v, 0) / 0.45));
}

// The card into a batch: v seconds after the picture's end, at the text's opacity a (card.js cardAt:
// 0 .. 1), for a frame of this shape.
export function drawEndCard(batch, a, v, aspect = WIDE) {
  if (!(a > 0)) return;
  const { look, title, lines } = LAID;
  const T = look.title;
  const fit = Math.min(1, aspect / WIDE);
  const sized = (pose) => (fit === 1 ? pose : scaledAbout(pose, PLANE.o, fit));
  const gain = asLight(a);
  const tails = [];
  for (const p of title) {
    const pose = letterPose(p, T.build, 0.9 * gain);
    const way = p.ray.out * leftOf(p, v, T);
    pose.c = [pose.c[0] + p.ray.dir[0] * way, pose.c[1] + p.ray.dir[1] * way, pose.c[2] + p.ray.dir[2] * way];
    drawPose(batch, sized(pose), p.col);
    if (T.tail > 0) {
      // the hair line it trails: from the piece back along its ray, toward where it came from
      const len = Math.min(p.ray.out - way, T.tail * T.h * PLANE.s);
      const mid = [0, 1, 2].map((i) => pose.c[i] + p.ray.dir[i] * len * 0.5);
      tails.push([sized({ c: mid, x: PLANE.x, y: PLANE.y, ang: p.ray.ang, len, k: 0, w: HAIR * T.h * PLANE.s, gain: 0.5 * pose.gain }), p.col]);
    }
  }
  for (const [pose, col] of tails) drawPose(batch, pose, col, { tail: 1 });
  const L = look.line;
  for (const p of lines) drawPose(batch, sized(letterPose(p, L.weight, 1.05 * asLight(a * L.opacity))), p.col);
}
