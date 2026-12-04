// The thumbnail for the video: a moment of the film at which no word is sung (the night sky of far
// lights over the plain, just before the flight) with the title "Slow Light" over it, set in the piece's
// own letters as the film sets its words: pieces of light, built and coloured as the film's "slow light"
// is. No typeface. Not part of the film: the page draws it with ?thumb=1, and tools/thumbnail.mjs
// renders it to files. The author chose it of eight candidates on 2026-12-04.
// Pure: thumbnailState() is a frame state like the film's (film.js frameState).
import { CARD_TEXT } from '../card.js';
import { frameState } from './film.js';
import { cameraAt, STAGE } from './world.js';
import { layCaption } from './caption.js';
import { letterPose, drawPose, mixBuild, BUILDS } from './pieces.js';
import { C } from './palette.js';

// t: the moment of the film. rows: [[text, x-height, baseline], ...] in the frame's own units (1 = half
// the frame's height, 0 its middle), each centred. track: the room between letters (x-heights). pal: the
// colours the pieces take in turn (the film's "slow light"). gain: the pieces' brightness. under: how
// dark the shape under each piece is, so that the picture behind does not shine through it (0 .. 1).
export const THUMB = {
  t: 112.9,
  rows: [[CARD_TEXT.title, 0.25, 0.02]],
  track: 0.26,
  pal: [C.gold, C.amber, C.cream, C.rose, C.gold, C.amber],
  gain: 0.8,
  under: 0.92,
};
const DARK = [0.004, 0.004, 0.008];
// the letters built as the film's "slow light": planes for the stems, discs for the bowls
const build = (p) => mixBuild(BUILDS.solid, p.kind === 'arc' ? BUILDS.discs : BUILDS.stems, 0.35);

// the plane that faces a camera at the stage's distance: its units are the frame's own
const screenPlane = (cam) => ({ o: [0, 1, 2].map((i) => cam.eye[i] + cam.forward[i] * STAGE), x: cam.right, y: cam.up, s: 1 });

// What the thumbnail adds to its frame, for the camera of that frame -> [{ part, layer, pose, col, opt }]:
// for every piece of the title's letters the dark shape under it ('under'), then the piece ('title').
function added(cam) {
  const pieces = layCaption(screenPlane(cam), THUMB.rows.map(([text, h, y]) => ({ text, h, y, track: THUMB.track, pal: THUMB.pal })));
  const out = [];
  for (const p of pieces) {
    const pose = letterPose(p, build(p), THUMB.gain);
    out.push({ part: 'under', layer: 'cut', pose: { ...pose, gain: 1 }, col: DARK, opt: { alpha: THUMB.under } });
    out.push({ part: 'title', layer: 'top', pose, col: p.col });
  }
  return out;
}

// what the thumbnail adds to the film's frame (see added), for a frame of this shape
export function thumbTitle(aspect = 16 / 9) {
  return added(cameraAt(THUMB.t, aspect));
}

// the thumbnail as a frame state: the film's frame at its moment, with the title drawn over it
export function thumbnailState(aspect = 16 / 9) {
  return frameState(THUMB.t, aspect, (L, cam) => {
    for (const a of added(cam)) drawPose(L[a.layer], a.pose, a.col, a.opt);
  });
}
