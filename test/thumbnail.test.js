// The thumbnail for the video (src/film/thumbnail.js; tools/thumbnail.mjs renders it): a frame of the
// film with the title over it in the piece's own letters. Not part of the film.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THUMB, thumbTitle, thumbnailState } from '../src/film/thumbnail.js';
import { frameState } from '../src/film/film.js';
import { SCENES } from '../src/film/scenes/index.js';
import { CARD_TEXT } from '../src/card.js';
import { project } from '../src/math.js';
import { STRIDE } from '../src/gl/batch.js';
import { setLine } from '../src/type/set.js';
import { DUR } from '../src/music.js';

const WIDE = 16 / 9;
const bytes = (s) => Buffer.from(s.batch.data.buffer, s.batch.data.byteOffset, s.batch.n * STRIDE * 4);
const TITLE_PIECES = setLine(CARD_TEXT.title).strokes.reduce((n, st) => n + st.segs.length, 0);

test("the thumbnail: the film's title over a moment of the film at which no word is sung", () => {
  assert.ok(THUMB.t > 0 && THUMB.t < DUR - 2, `at ${THUMB.t} s`);
  assert.equal(THUMB.rows.map((r) => r[0]).join(' '), CARD_TEXT.title);
  // no scene is drawing its words then: the title is the only text in the picture
  for (const s of SCENES) for (const p of s.pieces) assert.ok(!(p.tOn - 2 < THUMB.t && THUMB.t < p.far.t), `a word of the scene ${s.id} is in the picture at ${THUMB.t}`);
});

test('the thumbnail is the frame of the film at its moment, with nothing taken away and only the title added', () => {
  const s = thumbnailState(WIDE);
  const film = frameState(THUMB.t, WIDE);
  const added = thumbTitle(WIDE);
  for (let i = 0; i < s.batch.n * STRIDE; i++) assert.ok(Number.isFinite(s.batch.data[i]), 'a value that is not a number');
  assert.equal(s.t, film.t);
  assert.deepEqual([...s.cam.viewProj], [...film.cam.viewProj], "the film's camera");
  assert.equal(s.fields.length, film.fields.length);
  assert.deepEqual(s.back, film.back);
  assert.deepEqual(s.lens, film.lens);
  assert.equal(s.batch.n, film.batch.n + added.length, `${film.batch.n} strokes of the film and ${added.length} of the title`);
  assert.equal(s.batch.layers.reduce((n, l) => n + l.count, 0), s.batch.n);
  // the film's own strokes are all there, layer by layer, before what was added
  for (const l of film.batch.layers) {
    const m = s.batch.layers.find((x) => x.name === l.name);
    assert.ok(m.count >= l.count);
    const a = film.batch.data.subarray(l.start * STRIDE, (l.start + l.count) * STRIDE);
    const b = s.batch.data.subarray(m.start * STRIDE, (m.start + l.count) * STRIDE);
    assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), `the film's strokes of the layer ${l.name}`);
  }
  // the same every time
  assert.ok(bytes(thumbnailState(WIDE)).equals(bytes(s)));
});

test("the title: every piece of its letters, large, in the middle, inside the frame and clear of the corner where a player writes the video's length", () => {
  const cam = thumbnailState(WIDE).cam;
  const added = thumbTitle(WIDE);
  const letters = added.filter((a) => a.part === 'title');
  assert.equal(letters.length, TITLE_PIECES, `a piece for every line and curve of "${CARD_TEXT.title}"`);
  // under every piece a dark shape of its own, so that the picture behind does not shine through it
  assert.equal(added.filter((a) => a.part === 'under').length, TITLE_PIECES);
  assert.equal(added.length, 2 * TITLE_PIECES);
  assert.ok(new Set(letters.map((a) => a.col.join())).size >= 3, 'the pieces in several colours');
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const a of added) {
    const [x, y, w] = project(cam, a.pose.c);
    assert.ok(w > 0);
    assert.ok(Math.abs(x) < 0.95 && Math.abs(y) < 0.92, `a piece at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    assert.ok(!(x > 0.62 && y < -0.62), "a piece in the corner of the video's length");
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
  }
  // read at a glance in a small picture: more than two thirds of the frame's width, centred
  assert.ok(x1 - x0 > 1.35, `the title is ${(((x1 - x0) / 2) * 100).toFixed(0)} % of the frame's width`);
  assert.ok(Math.abs(x0 + x1) < 0.1, `the title's middle is at ${((x0 + x1) / 2).toFixed(2)}`);
});

test('the film itself is the same with and without what a thumbnail adds: frameState draws nothing more unless asked', () => {
  const a = frameState(75.3, WIDE);
  let seen = null;
  const b = frameState(75.3, WIDE, (L, cam) => {
    seen = cam;
    L.top.dot({ o: cam.eye, x: cam.right, y: cam.up, s: 1 }, 0, 0, 0.01, [1, 1, 1]);
  });
  assert.equal(b.batch.n, a.batch.n + 1);
  assert.deepEqual(seen.eye, a.cam.eye);
  assert.ok(bytes(frameState(75.3, WIDE)).equals(bytes(a)));
});
