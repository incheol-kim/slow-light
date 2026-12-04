// What the instruments do to the picture when they play without words: a note beginning is a drop
// falling on the plain of lamps. A ring spreads from where it fell, and the lamps it passes (the words
// lying down there) light up for a moment, lit ones brighter and unlit ones out of the dark. And up in
// the sky a few of the far lights answer each note with a flash. A ring lies on the plain and is carried
// along as the plain streams toward the camera.
// Only the moment a note begins is used, and how strong it is; never its pitch. Pure.
import { NOTES, recent } from './sound.js';
import { GROUND, STAGE, travelled, flowed, horizonAt, keyed } from './world.js';
import { hash21, smooth } from '../ease.js';

export const MAX_RINGS = 14;

// How much each instrument's notes count, over the song. The saxophone only where it leads (the band's
// first entry, its answer after "lets go", the interlude, the last minute); the piano all along, lightly.
const LEAD = [[19.6, 0], [20.4, 1], [37.4, 1], [38.8, 0], [64.8, 0], [65.5, 1], [69.3, 1], [70.1, 0], [109.2, 0], [110.2, 1], [141.6, 1], [143, 0], [188.9, 0], [189.6, 1], [208, 1], [224, 0.25]];
const PIANO = [[19.6, 0], [20.6, 0.45], [108, 0.45], [112, 0.7], [141, 0.7], [144, 0.4], [200, 0.4], [222, 0.1]];

const SOURCES = [
  { name: 'sax', gain: (t) => keyed(LEAD, t), life: 3.3, speed: 30, fade: 1.25, max: 9, seed: 31 },
  { name: 'piano', gain: (t) => keyed(PIANO, t), life: 1.9, speed: 17, fade: 0.7, max: 5, seed: 57 },
];

// where a note's drop falls (as the plain lies when the note begins): on the part of the plain the
// frame shows then, a little ahead
function dropAt(tn, i, seed) {
  const down = Math.atan(1 / STAGE) + Math.atan(horizonAt(tn) / STAGE); // the frame's bottom edge, below level
  const near = GROUND / Math.tan(Math.max(down, 0.06));
  const d = near * (1.08 + 2.1 * hash21(i, seed) ** 2);
  return [(hash21(i, seed + 1) - 0.5) * d * 0.84, -(travelled(tn) + d)];
}

// The rings on the plain at t -> Float32Array(4 * MAX_RINGS): x, z (the ring's middle on the plain),
// radius, strength (0: none), for the renderer's fields. The middle is where the plain has carried the
// drop's place since the note began.
export function ripplesAt(t) {
  const out = new Float32Array(4 * MAX_RINGS);
  let k = 0;
  for (const S of SOURCES) {
    const g = S.gain(t);
    if (g <= 0) continue;
    const list = NOTES[S.name];
    const [a, b] = recent(list, t, S.life);
    for (let i = Math.max(a, b - S.max); i < b && k < MAX_RINGS; i++) {
      const [tn, strength] = list[i];
      // a note that began before its instrument counted leaves no ring
      const gn = S.gain(tn);
      if (gn <= 0) continue;
      const age = t - tn;
      const c = dropAt(tn, i, S.seed);
      out[4 * k] = c[0];
      out[4 * k + 1] = c[1] + flowed(t) - flowed(tn);
      out[4 * k + 2] = 2 + S.speed * age ** 0.88;
      out[4 * k + 3] = gn * (0.45 + 0.55 * strength) * Math.exp(-age / S.fade) * smooth(0, 0.07, age) * (1 - smooth(S.life * 0.75, S.life, age));
      k++;
    }
  }
  return out;
}

// How much a far light (a piece that has travelled on, by its id) flashes at t: each note of the leading
// saxophone picks a few of them.
export function flashes(t) {
  const g = keyed(LEAD, t);
  const list = NOTES.sax;
  const [a, b] = g > 0 ? recent(list, t, 1.6) : [0, 0];
  if (b <= a) return null;
  const hits = [];
  for (let i = Math.max(a, b - 8); i < b; i++) {
    const [tn, strength] = list[i];
    const age = t - tn;
    hits.push([i, g * (0.5 + 0.5 * strength) * Math.exp(-age / 0.42) * smooth(0, 0.05, age)]);
  }
  return (id) => {
    let s = 0;
    for (const [i, v] of hits) if (hash21(id, i * 13 + 7) < 0.1) s += v;
    return s;
  };
}

// The rings themselves, as hair lines lying on the plain, into a batch: the front of each ripple, so
// that it can be followed across the dark between the lamps.
const COOL = [0.85, 0.9, 1.0];
export function drawRipples(batch, rings) {
  for (let k = 0; k < MAX_RINGS; k++) {
    const s = rings[4 * k + 3];
    if (s < 0.02) continue;
    const f = { o: [rings[4 * k], -GROUND + 0.3, rings[4 * k + 1]], x: [1, 0, 0], y: [0, 0, -1], s: 1 };
    batch.arc(f, 0, 0, rings[4 * k + 2], 0, 2 * Math.PI, 0.13, COOL, { gain: 0.42 * s });
  }
}
