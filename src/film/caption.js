// Text that is not sung, laid on a plane as pieces: the end card's lines (endcard.js), a thumbnail's
// title (thumbnail.js). Each line is centred left to right by its own ink; every piece has a luck and a
// colour of its own that depend only on its number in the caption, so a caption looks the same whatever
// else has been made into pieces. Pure.
import { hash11 } from '../ease.js';
import { layRow } from './kit.js';
import { layPhrase } from './phrase.js';

// a line of text as words that are never sung
export const wordsOf = (text) => text.split(' ').map((w) => ({ w, t0: 0, t1: 0, times: new Array(w.length).fill(0) }));

// where the ink of a row of words lies about the row's own start and baseline (the plane's units)
export function inkOf(words, h, track) {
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

// rows: [{ text, h (x-height), y (baseline), cx (where its ink's middle lies; 0), track, pal: [colour] }]
// -> the pieces of all rows in order (p.row: its row's number), each with r1 .. r4 and col set here: the
// row's colours in turn, never the one of the piece before.
export function layCaption(plane, rows) {
  const laid = rows.map((row) => {
    const words = wordsOf(row.text);
    const ink = inkOf(words, row.h, row.track);
    return { words, h: row.h, y: row.y, cx: (row.cx || 0) - (ink.x0 + ink.x1) / 2, track: row.track, align: 'l' };
  });
  const { pieces } = layPhrase(plane, laid, rows[0].pal);
  let c = 0;
  let row = -1;
  pieces.forEach((p, k) => {
    for (let j = 1; j <= 4; j++) p[`r${j}`] = hash11(k * 7 + j + 0.5);
    const pal = rows[p.row].pal;
    if (p.row !== row) c = 0;
    row = p.row;
    c = (c + 1 + Math.floor(hash11(k * 3 + 1.5) * (pal.length - 1))) % pal.length;
    p.col = pal[c];
  });
  return pieces;
}
