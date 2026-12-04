// The film: for a time t, everything the renderer draws (src/renderer.js). Pure: no DOM, no WebGL, no
// clock; the same t always gives the same frame.
import { DUR } from '../music.js';
import { VIDEO_END, cardAt } from '../card.js';
import { LYRICS } from '../data/lyrics.js';
import { Layers } from './kit.js';
import { cameraAt, stageCamera, journeyAt } from './world.js';
import { backAt, lensAt } from './sky.js';
import { SCENES, PIECES } from './scenes/index.js';
import { drawFarPieces } from './pieces.js';
import { FIELDS as PLAIN_FIELDS, fieldsAt } from './plain.js';
import { ripplesAt, flashes, drawRipples } from './ripples.js';
import { drawEndCard } from './endcard.js';
import { keyed } from './world.js';
import { smooth } from '../ease.js';

// any number -> a time of the video: 0 for anything odd, never past the video's end
export function clampT(t) {
  return Number.isFinite(t) ? Math.min(Math.max(t, 0), VIDEO_END) : 0;
}

// the times at which the picture changes all at once: a frame's sub-frames never cross one
// (src/subframes.js). Here only the cut to the end card's black.
export function cutTimes() {
  return [DUR];
}

// the sets of strokes that never change (the renderer keeps each on the GPU): name -> Float32Array
export const FIELDS = PLAIN_FIELDS;

// the places `,` and `.` step between: the start, and every line of the lyrics
export const MARKS = [{ t: 0, name: 'start' }, ...LYRICS.map((l) => ({ t: Math.max(l.words[0].t0 - 1.5, 0), name: l.text }))];
export const MARK_STARTS = MARKS.map((m) => m.t).filter((t) => t > 0);

export function markAt(t) {
  let i = 0;
  while (i + 1 < MARKS.length && MARKS[i + 1].t <= t) i++;
  return i;
}

// how bright the far lights are: they swell where the song says the light travels on, and go out as
// day comes
const FAR_GAIN = [[0, 1], [84, 1], [90, 1.5], [104, 1.5], [110, 1], [190, 1], [215, 0.35], [227, 0.15]];

const BLACK = { top: [0, 0, 0], mid: [0, 0, 0], bot: [0, 0, 0], horizon: [0, 1, 1], roll: 0, glow: [0, 0, 1, 1], glowColor: [0, 0, 0, 2] };

// extra(L, cam, t), if given, draws more into the frame's layers over the film's own strokes (a
// thumbnail's title: thumbnail.js); the film and the video are drawn without it
export function frameState(tIn, aspect = 16 / 9, extra = null) {
  const t = clampT(tIn);
  const card = cardAt(t, DUR);
  // the end card is no part of the world: it is seen by the journey's camera, whatever the camera was
  // doing when the picture ended
  const cam = card.black ? stageCamera(DUR, aspect) : cameraAt(t, aspect);
  const L = new Layers();
  const rings = ripplesAt(t);
  if (!card.black) {
    drawRipples(L.far, rings);
    const ctx = { cam, eye: cam.eye, aspect };
    for (const s of SCENES) if (t >= s.from && t < s.to) s.draw(L, t, ctx);
    drawFarPieces(L.far, PIECES, t, journeyAt(t), keyed(FAR_GAIN, t), flashes(t));
    if (extra) extra(L, cam, t);
  } else {
    // the end card: nothing but its lines, in the piece's letters, on black
    drawEndCard(L.type, card.a, t - DUR, aspect);
  }
  const lens = lensAt(t);
  // the picture goes down with the last chord, into the end card's black; the card's own letters are
  // light again, through the open lens, which adds no glow round them (no bloom, no veil)
  lens.fade = card.black ? 0 : smooth(DUR - 1.6, DUR - 0.05, t);
  if (card.black) {
    lens.bloom = 0;
    lens.veil = 0;
  }
  return {
    t,
    cam,
    back: card.black ? BLACK : backAt(t),
    batch: L.merge(),
    fields: card.black ? [] : fieldsAt(t),
    rings,
    lens,
    card,
  };
}
