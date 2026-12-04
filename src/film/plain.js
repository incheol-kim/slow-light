// The lights of the world, far below: a plain of lights that is made of the song's own words. Every
// line of the lyrics lies on the ground down there as a street of lamps (each letter's pieces drawn as
// rows of dots), tile after tile to the horizon. From the height of the glass room it is a city at
// night; when the camera leans down and flies over it in the interlude it can be read. The plain streams
// toward the camera all the time (world.js flowed): the land passes under us.
// Pure. FIELDS are built once (the renderer keeps them on the GPU); fieldsAt(t) says which tiles to draw.
import { Batch } from '../gl/batch.js';
import { LYRICS } from '../data/lyrics.js';
import { set } from './kit.js';
import { piecesOf, letterPose, drawPose } from './pieces.js';
import { GROUND, travelled, flowed, keyed } from './world.js';
import { hash21 } from '../ease.js';
import { C } from './palette.js';

const XH = 3.2; // the streets' letters: x-height, world units
const ROW = 12; // from one street to the next, away from us
const TILT = (24 * Math.PI) / 180; // the letters lean back from lying flat, so they can be read from above
const COLS = 3; // columns of text in a tile
const COL_W = 165;
export const TILE = { w: COLS * COL_W, d: LYRICS.length * ROW };

const NO_TIMES = new Array(256).fill(0); // the plain's letters are never sung
const LAMPS = [C.amber, C.gold, C.amber, C.cream, C.gold, C.amber, C.ice, C.rose];
const Y = [0, Math.sin(TILT), -Math.cos(TILT)];
const X = [1, 0, 0];

// the near tile: every letter's pieces, as rows of lamps
function nearTile() {
  const b = new Batch(8192);
  for (let col = 0; col < COLS; col++) {
    LYRICS.forEach((line, li) => {
      // each column starts the song at another line, so the columns do not look alike
      const row = (li + col * 8) % LYRICS.length;
      const text = set(line.text.replace(/[,.…]/g, ''), 0.12);
      const x0 = (col - COLS / 2) * COL_W + 8 + hash21(li, col + 5) * (COL_W - 16 - Math.min(text.width * XH, COL_W - 16));
      const f = { o: [x0, -GROUND, -row * ROW], x: X, y: Y, s: XH };
      const pieces = piecesOf({ word: { t0: 0, t1: 0, times: NO_TIMES }, set: text, f }, { pal: LAMPS });
      for (const p of pieces) {
        const pose = letterPose(p, 0.07, 0.75 + 0.5 * p.r1);
        drawPose(b, pose, p.col, p.seg.k === 'd' ? {} : { dash: [0.42 * XH, 0.42] });
      }
    });
  }
  return b.data.slice(0, b.n * 28);
}

// the far tile: a street is only a dotted line there
function farTile() {
  const b = new Batch(1024);
  for (let col = 0; col < COLS; col++) {
    LYRICS.forEach((line, li) => {
      const row = (li + col * 8) % LYRICS.length;
      const w = Math.min(set(line.text.replace(/[,.…]/g, ''), 0.12).width * XH, COL_W - 16);
      const x0 = (col - COLS / 2) * COL_W + 8 + hash21(li, col + 5) * (COL_W - 16 - w);
      const f = { o: [x0, -GROUND, -row * ROW], x: X, y: Y, s: 1 };
      b.line(f, 0, 1.4, w, 1.4, 0.75, LAMPS[(li + col) % LAMPS.length], { gain: 0.5, dash: [5.5, 0.5] });
    });
  }
  return b.data.slice(0, b.n * 28);
}

export const FIELDS = { plainNear: nearTile(), plainFar: farTile() };

const translate = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

// The part of the plain's lamps that are lit: none at first; they come on as the band enters; they go
// out, one by one, as day comes.
const LIT = [[0, 0], [19.6, 0], [34, 0.8], [44, 1], [196, 1], [224, 0.12], [228, 0.08]];
const GAIN = [[0, 0.9], [84, 0.9], [90, 0.5], [106, 0.5], [112, 1.1], [142, 1.1], [150, 0.8], [200, 0.8], [226, 0.5]];
const NEAR_ROWS = 4; // rows of tiles drawn letter by letter; beyond them streets are dotted lines
const FAR_ROWS = 6;

// the renderer's fields at t: the tiles of the plain from just behind the camera to the haze, each
// where the plain's stream has carried it
export function fieldsAt(t) {
  const lit = keyed(LIT, t);
  if (lit <= 0) return [];
  const gain = keyed(GAIN, t);
  const flow = flowed(t);
  const z = travelled(t) + flow; // how far over the plain the camera has come
  const first = Math.floor((z - 40) / TILE.d);
  const out = [];
  for (let r = 0; r < NEAR_ROWS + FAR_ROWS; r++) {
    const near = r < NEAR_ROWS;
    const dist = (first + r + 1) * TILE.d - z; // how far the tile's far edge is
    const cols = Math.min(Math.ceil((dist * 0.62 + 120) / TILE.w), 4);
    for (let c = -cols; c <= cols; c++) {
      out.push({ name: near ? 'plainNear' : 'plainFar', model: translate(c * TILE.w, 0, flow - (first + r) * TILE.d), gain, lit, air: 1 / 620, twinkle: [0.35, 1.3], time: t, blend: 'add' });
    }
  }
  return out;
}
