// The end card: when the picture ends, at the audio's end (DUR, music.js), the screen is black and
// the title with the credit lines under it (CARD_TEXT) come and go, with the timing of the end cards of
// the owner's earlier pieces (Echolocation, Fractal, Through the Wheat), in the piece's own letters
// (src/type/font.js), as the film's words are: no typeface. The title is drawn as "arriving" was in the
// film and the credit lines as "almost" was, with no glow round them. The video ends when the card does
// (VIDEO_END).
// Pure: constants and cardAt, the time to the card's state (called by src/film/film.js frameState only);
// src/film/endcard.js draws the card from the constants that say how it looks (CARD_LOOK).

import { cubicBezier } from './ease.js';
import { DUR } from './music.js';

// Echolocation's timing, seconds: the text comes in, holds, goes, then black alone
export const CARD = { in: 0.6, hold: 2.5, out: 1.5, black: 0.4 };
export const CARD_LEN = CARD.in + CARD.hold + CARD.out + CARD.black;
// the video's end, seconds: the picture to the audio's end, then the card (film.js clampT, the
// page's clock in main.js)
export const VIDEO_END = DUR + CARD_LEN;

// title: the piece's (also the video file's title and the pause screen's first line); lines: the credit
// lines under it, top to bottom; name: the author's, as it stands in them (the export looks for it in a
// video file's metadata, where no person's name belongs: tools/export_video.mjs)
export const CARD_TEXT = {
  title: 'Slow Light',
  lines: ['a cover of the piano improvisation', '“Through the Wheat” by Incheol Kim'],
  name: 'Incheol Kim',
};
// ivory, as a display sRGB value: the colour of the page's controls, and 'ink' in a look's colours
export const CARD_INK = '#f6ecd6';
// the same as channels 0..255 (the page's controls take it as CSS, src/ui.js)
export const CARD_INK_RGB = [1, 3, 5].map((i) => parseInt(CARD_INK.slice(i, i + 2), 16));
// How the card looks (src/film/endcard.js draws it): the look the author chose of six on 2026-12-04.
// Lengths in stage units (a 16:9 frame is 2 high) unless said otherwise.
//   title: drawn as "arriving" was in the film (src/film/scenes/day.js), in the colours of the song's
//     last word ("day"). h, its x-height; tracking, the room added between its letters (x-heights);
//     build, how its letters are built into pieces (src/film/pieces.js build; the film's "arriving");
//     pal, the colours its pieces take in turn (src/film/palette.js names, or 'ink'); from, where its
//     pieces' rays start, in x-heights over (+) or under (-) its baseline: a piece comes in along the
//     line from there through its own place, from the far side (here from above, its hair line trailing
//     up and out); reach, how far off along that line it comes from (x-heights, least and most); short,
//     the part of that way it has still to go when the card comes and when it goes (it never arrives);
//     tail, the hair line it trails back along its ray: its greatest length in x-heights, 0 for none.
//   line: the credit lines, drawn as "almost" was: h; tracking; weight, half the thickness of their
//     strokes (x-heights); pal, two colours in turn; opacity, how they stand against the title (as the
//     earlier cards' name did, a display value): 1, which the author asked for after seeing 0.9 ("a
//     tenth brighter": measured in a still, the lines' pixels are 1.10 times as bright).
//   gap: from the title's baseline down to the top of the first credit line; leading: from one credit
//     line's baseline to the next.
export const CARD_LOOK = {
  title: { h: 0.13, tracking: 0.4, build: { stem: 0.07, bar: 0.04, diag: 0.05, arc: 0.03, fill: 0.3 }, pal: ['gold', 'coral', 'cream', 'amber', 'rose'], from: -4.8, reach: [6.7, 12], short: [0.085, 0.04], tail: 2.6 },
  line: { h: 0.046, tracking: 0.4, weight: 0.03, pal: ['cream', 'amber'], opacity: 1 },
  gap: 0.22,
  leading: 0.13,
};

// The face of the page's own text (the pause screen's centre line, the loading notice): HTML over the
// canvas, never in its pixels, so not in the video. A Google font (github.com/google/fonts, its licence
// beside it) in assets/fonts/<file>, loaded by main.js: Cormorant Garamond Italic (a variable font).
export const PAGE_FONT = { family: 'Cormorant Garamond', file: 'cormorant-garamond/CormorantGaramond-Italic-wght.ttf', weight: 500, style: 'italic' };

// CSS's ease (the text coming in, as Echolocation's 0.6 s CSS transition) and ease-in-out (going)
const EASE = cubicBezier(0.25, 0.1, 0.25, 1);
const EASE_IN_OUT = cubicBezier(0.42, 0, 0.58, 1);
// a time this close to one of the card's boundaries is on it (the float rounding of t - end)
const EDGE = 1e-9;

// The text's opacity v seconds after it starts to come in (Echolocation's SR.endCardOpacity): 0 up to
// 0, EASE(v / in) while it comes in, 1 to in + hold, then 1 - EASE_IN_OUT of the way out, exactly 0
// from in + hold + out on.
function textAt(v) {
  const { in: rise, hold, out } = CARD;
  if (v <= EDGE) return 0;
  if (v < rise - EDGE) return EASE(v / rise);
  if (v <= rise + hold + EDGE) return 1;
  if (v >= rise + hold + out - EDGE) return 0;
  return 1 - EASE_IN_OUT((v - rise - hold) / out);
}

// The end card at t for a picture that ends at end -> { black, a }: black, the opacity of the black
// over the whole frame; a, the text's. Nothing (0, 0) before end; from end on all black (a cut), the
// text starting there.
export function cardAt(t, end) {
  const u = t - end;
  if (u < 0) return { black: 0, a: 0 };
  return { black: 1, a: textAt(u) };
}
