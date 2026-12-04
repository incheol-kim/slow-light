// Reading the sound's data (src/data/music.js) at a time. Pure. The picture takes two things from the
// sound: how loud a part is, and the moments at which its notes begin. Never how high a note is.
import * as M from '../data/music.js';

function bytes(b64) {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

const CURVES = { voice: bytes(M.voice), sax: bytes(M.sax), loud: bytes(M.loud) };

// a loudness curve ('voice', 'sax', 'loud') at t -> 0 .. 1 (the bottom 60 dB), between the grid's points
export function level(name, t) {
  const a = CURVES[name];
  const x = Math.min(Math.max(t / M.HOP, 0), a.length - 1);
  const i = Math.floor(x);
  const j = Math.min(i + 1, a.length - 1);
  return (a[i] + (a[j] - a[i]) * (x - i)) / 255;
}

export const GRID = M.HOP;
// the moments at which notes begin: [time, strength 0 .. 1] (the drums' also a brightness)
export const NOTES = { sax: M.saxNotes, piano: M.piano, bass: M.bass, drums: M.drums };

// the notes of a list that began in (t - back, t], newest last: [index from, index to)
export function recent(list, t, back) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (list[m][0] <= t) lo = m + 1;
    else hi = m;
  }
  const to = lo;
  lo = 0;
  hi = to;
  const from = t - back;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (list[m][0] <= from) lo = m + 1;
    else hi = m;
  }
  return [lo, to];
}
