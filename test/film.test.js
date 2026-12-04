// The film as a pure function of time: the same t always gives the same frame, every number in a frame
// is a number, every sung word is somewhere in the picture, and every piece of a word travels on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameState, clampT, cutTimes, MARKS, MARK_STARTS } from '../src/film/film.js';
import { SCENES, PIECES } from '../src/film/scenes/index.js';
import { LYRICS } from '../src/data/lyrics.js';
import { DUR } from '../src/music.js';
import { VIDEO_END, CARD, CARD_TEXT } from '../src/card.js';
import { project } from '../src/math.js';
import { STRIDE } from '../src/gl/batch.js';
import { charTimes } from '../src/film/kit.js';
import { letterPose, mixPose, piecesOf, farPose } from '../src/film/pieces.js';
import { setLine } from '../src/type/set.js';
import { GLYPHS } from '../src/type/font.js';
import { travelled, horizonAt, flowed, GROUND, STAGE, eyeAt, journeyAt, cameraAt, stageCamera, stagePlane } from '../src/film/world.js';
import { fieldsAt, TILE } from '../src/film/plain.js';
import { ripplesAt, flashes, MAX_RINGS } from '../src/film/ripples.js';
import * as SOUND from '../src/film/sound.js';
import * as MUSIC from '../src/data/music.js';

const WIDE = 16 / 9;

test('the lyrics: every word has a start, an end after it, and a time for each letter, in order', () => {
  let last = 0;
  for (const line of LYRICS) {
    for (const w of line.words) {
      assert.ok(w.t0 >= last - 1e-9, `${w.w} starts at ${w.t0}, before the word before it (${last})`);
      assert.ok(w.t1 > w.t0, `${w.w} ends (${w.t1}) after it starts (${w.t0})`);
      assert.ok(w.t1 <= DUR);
      assert.equal(w.c.length, w.w.replace(/[^A-Za-z’']/g, '').length, `${w.w}: a time for each letter`);
      for (let i = 1; i < w.c.length; i++) assert.ok(w.c[i] >= w.c[i - 1], `${w.w}: letters in order`);
      last = w.t0;
    }
  }
});

test('the letters: every character of the lyrics and the title can be set', () => {
  const text = LYRICS.map((l) => l.text).join(' ') + ' Slow Light 0123456789';
  for (const ch of text) if (ch !== ' ') assert.ok(Object.hasOwn(GLYPHS, ch), `no glyph for ${JSON.stringify(ch)}`);
  const s = setLine('slow light');
  assert.ok(s.width > 8 && s.width < 12, `"slow light" is ${s.width} x-heights wide`);
  assert.equal(s.glyphs.length, 9);
});

test('a held word does not make its last letters wait for the end of the note', () => {
  const gone = LYRICS[7].words[7];
  assert.equal(gone.w, 'gone.');
  const t = charTimes(gone);
  assert.equal(t.length, 5);
  assert.ok(gone.c[2] - gone.c[1] > 1, 'in the voice the n comes seconds after the o');
  assert.ok(t[4] - t[0] < 1, `in the picture the word is whole within a second (${t})`);
});

test('pieces: a letter built as a pose, and poses mixed', () => {
  const f = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], s: 2 };
  const ps = piecesOf({ word: { t0: 1, t1: 2, times: [1] }, set: setLine('d'), f }, { pal: [[1, 1, 1], [0, 1, 1]] });
  assert.equal(ps.length, 2, 'd is a bowl and a stem');
  const bowl = letterPose(ps[0], 0.06, 1);
  // the bowl's middle lies on its circle (radius 0.5 x-heights about (0.5, 0.5)), in world units
  assert.ok(Math.abs(Math.hypot(bowl.c[0] - 1, bowl.c[1] - 1) - 1) < 1e-9);
  assert.ok(Math.abs(bowl.len - 2 * Math.PI) < 1e-9, 'a whole circle of radius 1');
  assert.ok(Math.abs(Math.abs(bowl.k) - 1) < 1e-9);
  const stem = letterPose(ps[1], 0.06, 1);
  assert.equal(stem.k, 0);
  assert.ok(Math.abs(stem.len - (1.72 + 0.12) * 2) < 1e-9, 'the stem stands half a thickness past both lines');
  // a filled bowl keeps its outer edge
  const disc = letterPose(ps[0], { arc: 0.03, fill: 1 }, 1);
  assert.ok(Math.abs(1 / Math.abs(disc.k) + disc.w - (0.5 + 0.06) * 2) < 1e-9);
  const half = mixPose(bowl, stem, 0.5);
  assert.ok(Math.abs(half.len - (bowl.len + stem.len) / 2) < 1e-9);
  assert.equal(mixPose(bowl, stem, 0), bowl);
  assert.equal(mixPose(bowl, stem, 1), stem);
});

test('the camera: it only ever travels on, and the horizon stays in or near the frame', () => {
  let last = -1;
  for (let t = 0; t <= VIDEO_END; t += 0.5) {
    const z = travelled(t);
    assert.ok(z >= last, `the camera goes back at ${t}`);
    last = z;
    const h = horizonAt(t);
    assert.ok(h > -1.2 && h < 1, `the horizon at ${t}: ${h}`);
  }
});

test('the marks: the start and every line, in order', () => {
  assert.equal(MARKS.length, LYRICS.length + 1);
  for (let i = 1; i < MARK_STARTS.length; i++) assert.ok(MARK_STARTS[i] > MARK_STARTS[i - 1]);
  assert.deepEqual(cutTimes(), [DUR]);
  assert.equal(clampT(NaN), 0);
  assert.equal(clampT(1e9), VIDEO_END);
});

test('every frame: the same for the same time, and nothing in it that is not a number', () => {
  const bytes = (s) => Buffer.from(s.batch.data.buffer, 0, s.batch.n * STRIDE * 4);
  for (let t = 0; t < VIDEO_END; t += 0.37) {
    const s = frameState(t);
    const d = s.batch.data;
    for (let i = 0; i < s.batch.n * STRIDE; i++) assert.ok(Number.isFinite(d[i]), `t=${t.toFixed(2)}: stroke ${Math.floor(i / STRIDE)}, value ${i % STRIDE} is ${d[i]}`);
    assert.equal(s.batch.layers.reduce((n, l) => n + l.count, 0), s.batch.n);
    for (const v of [...s.back.top, ...s.back.mid, ...s.back.bot, ...s.back.glow, ...s.back.glowColor, ...s.cam.viewProj]) assert.ok(Number.isFinite(v));
  }
  for (const t of [3.2, 21.4, 46.6, 74.9, 89.3, 104.4, 126, 148.6, 157.3, 165.2, 170.5, 182.4, 205]) {
    assert.ok(bytes(frameState(t)).equals(bytes(frameState(t))), `t=${t}: two frames differ`);
    assert.ok(frameState(t).batch.n > 0, `t=${t}: an empty frame`);
  }
});

test("the end card: the title as \"arriving\" was, the credit lines as \"almost\" was, in the piece's own letters and with no glow", () => {
  const lines = [CARD_TEXT.title, ...CARD_TEXT.lines];
  assert.ok(CARD_TEXT.lines.length >= 1 && CARD_TEXT.lines.some((l) => l.includes(CARD_TEXT.name)), 'the lines under the title name the author');
  for (const ch of lines.join('')) if (ch !== ' ') assert.ok(Object.hasOwn(GLYPHS, ch), `no glyph for ${JSON.stringify(ch)}`);
  // every line, arc and dot of the letters is a piece of its own, a stroke of the frame: the title's
  // first (each may trail a hair line back along the ray it came in on), then the credit lines'
  const count = lines.map((text) => setLine(text).strokes.reduce((m, st) => m + st.segs.length, 0));
  const parts = count.reduce((x, y) => x + y, 0);
  const whole = frameState(DUR + CARD.in + 1);
  assert.equal(whole.card.a, 1);
  const n = whole.batch.n;
  assert.ok(n >= parts && n <= parts + count[0], `${n} strokes for ${parts} pieces, ${count[0]} of them the title's`);
  assert.equal(whole.batch.layers.find((l) => l.name === 'type').count, n, 'in the layer of the bright letters');
  const titleN = n - (parts - count[0]);
  // on black, through an open lens that adds no glow round the letters
  assert.equal(whole.lens.fade, 0);
  assert.equal(whole.lens.bloom, 0);
  assert.equal(whole.lens.veil, 0);
  assert.ok(frameState(DUR - 3).lens.bloom > 0, 'the film itself keeps its glow');
  assert.deepEqual([...whole.back.top, ...whole.back.mid, ...whole.back.bot], Array(9).fill(0));
  assert.deepEqual(whole.fields, []);
  const stroke = (s, i) => s.batch.data.subarray(i * STRIDE, (i + 1) * STRIDE);
  // where strokes from..to lie in the frame (-1 .. 1 both ways): the box of their centres
  const box = (s, from = 0, to = s.batch.n) => {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (let i = from; i < to; i++) {
      const [x, y, w] = project(s.cam, [...stroke(s, i).subarray(0, 3)]);
      assert.ok(w > 0, 'in front of the camera');
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y);
      b.y1 = Math.max(b.y1, y);
    }
    return b;
  };
  // the letters (the title's pieces, then after its hair lines the credit lines') are a block in the
  // middle of the frame; the hair lines reach out of it, up and to the sides
  const join = (p, q) => ({ x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), y0: Math.min(p.y0, q.y0), y1: Math.max(p.y1, q.y1) });
  const letters = (s) => join(box(s, 0, count[0]), box(s, titleN));
  const b = letters(whole);
  assert.ok(Math.abs(b.x0 + b.x1) < 0.03, `centred left to right (${b.x0} .. ${b.x1})`);
  assert.ok(Math.abs(b.y0 + b.y1) < 0.15, `and top to bottom (${b.y0} .. ${b.y1})`);
  assert.ok(b.x1 - b.x0 > 0.2 && b.x1 - b.x0 < 1.3 && b.y1 - b.y0 > 0.1 && b.y1 - b.y0 < 1, `a block in the middle (${b.x1 - b.x0} by ${b.y1 - b.y0})`);
  const all = box(whole);
  assert.ok(all.x0 > -0.9 && all.x1 < 0.9 && all.y0 > -0.9 && all.y1 < 0.9, 'and the hair lines keep well inside the frame');
  // the title: pieces in several colours, far heavier than the credit lines' hair lines
  const hue = (i) => {
    const c = stroke(whole, i).subarray(15, 18);
    const m = Math.max(c[0], c[1], c[2]);
    return [0, 1, 2].map((k) => Math.round((c[k] / m) * 20)).join(',');
  };
  const half = (i) => stroke(whole, i)[10]; // half a stroke's thickness
  const titleHues = new Set();
  let heavy = 0;
  for (let i = 0; i < titleN; i++) {
    titleHues.add(hue(i));
    heavy = Math.max(heavy, half(i));
  }
  assert.ok(titleHues.size >= 3, `the title's pieces have ${titleHues.size} colours`);
  const lineHues = new Set();
  let hair = 0;
  for (let i = titleN; i < n; i++) {
    lineHues.add(hue(i));
    hair = Math.max(hair, half(i));
  }
  assert.equal(lineHues.size, 2, 'the credit lines take two colours in turn');
  assert.ok(hair > 0 && heavy > 4 * hair, `the title's heaviest piece is ${heavy} thick, the credit lines' ${hair}`);
  // the title above the credit lines; each credit line centred by itself, under the one before it
  let from = titleN;
  let above = box(whole, 0, titleN);
  assert.ok(Math.abs(above.x0 + above.x1) < 0.05, `the title centred (${above.x0} .. ${above.x1})`);
  count.slice(1).forEach((m, k) => {
    const l = box(whole, from, from + m);
    assert.ok(Math.abs(l.x0 + l.x1) < 0.02, `line ${k + 1} centred (${l.x0} .. ${l.x1})`);
    assert.ok(l.y1 < above.y0, `line ${k + 1} lies under what is above it`);
    above = l;
    from += m;
  });
  // still arriving: the title's pieces are on their way all the time the card is there, and do not get
  // there; the credit lines stand
  const later = frameState(DUR + CARD.in + 2.4);
  assert.equal(later.batch.n, n);
  let crept = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(...[0, 1, 2].map((k) => stroke(later, i)[k] - stroke(whole, i)[k]));
    if (i < titleN) crept = Math.max(crept, d);
    else assert.ok(d < 1e-6, 'a letter of the credit lines has moved');
  }
  assert.ok(crept > 0.002 && crept < 0.1, `in 1.4 s the title's pieces have come ${crept} nearer`);
  // in a narrower frame the card is smaller: the same part of the frame's width
  const sq = letters(frameState(DUR + CARD.in + 1, 1));
  assert.ok(Math.abs(sq.x0 + sq.x1) < 0.03 && Math.abs(sq.x1 - b.x1) < 0.01 && Math.abs(sq.y0 + sq.y1) < 0.15, `in a square frame: ${sq.x0} .. ${sq.x1}`);
  // it comes and goes as cardAt says: nothing at the cut, dimmer on the way in, nothing once it has gone
  const light = (s) => s.batch.data[15] + s.batch.data[16] + s.batch.data[17];
  assert.equal(frameState(DUR).batch.n, 0);
  const coming = frameState(DUR + CARD.in / 2);
  assert.equal(coming.batch.n, n);
  assert.ok(light(coming) > 0 && light(coming) < light(whole), `coming in: ${light(coming)} of ${light(whole)}`);
  assert.equal(frameState(DUR + CARD.in + CARD.hold + CARD.out + 0.1).batch.n, 0);
  assert.equal(frameState(VIDEO_END).batch.n, 0);
});

test('every sung word is in the picture', () => {
  const sungAt = new Set(PIECES.map((p) => p.t0));
  // words that are in the picture as something other than pieces that travel on
  const other = new Set([
    '1:2', // comes: cut out of the second band
    '3:0', '3:1', '3:2', '3:3', '3:4', // the lights of the world: lamps on the plain
    '8:0', // Oh: the ring (its h is a piece, at the same time)
    '10:2', // evening: punched out of every plaque
    '14:0', '14:1', '14:2', '14:3', '14:4', '14:5', // the trains run empty and bright: the windows
    '22:1', // day: the word on the horizon
  ]);
  LYRICS.forEach((line, li) => {
    line.words.forEach((w, wi) => {
      if (other.has(`${li}:${wi}`)) return;
      assert.ok(sungAt.has(w.t0), `line ${li} "${w.w}" (${w.t0} s) is in no scene`);
    });
  });
});

test('every piece of a word travels on, after it was sung, and scenes are drawn while their words are sung', () => {
  for (const p of PIECES) {
    assert.ok(p.far, `a piece of the word at ${p.t0} never travels on`);
    assert.ok(p.far.t >= p.t0, `a piece of the word at ${p.t0} leaves (${p.far.t}) before it is sung`);
    for (const v of [...p.far.pose.c, ...p.far.dir, p.far.dist, p.far.T, p.far.pose.len, p.far.pose.w]) assert.ok(Number.isFinite(v));
  }
  for (const s of SCENES) {
    assert.ok(s.to > s.from);
    for (const p of s.pieces) assert.ok(p.tOn >= s.from - 1e-9 && p.far.t <= s.to + 1e-9, `${s.id}: a piece (sung ${p.tOn}, leaving ${p.far.t}) outside the scene's time ${s.from} .. ${s.to}`);
  }
});

test('the instruments: only when a note begins, never how high it is', () => {
  assert.equal(SOUND.pitch, undefined, 'the film reads no pitch');
  for (const k of Object.keys(MUSIC)) assert.ok(!/pitch/i.test(k), `the sound's data holds ${k}`);
  for (const [name, list] of Object.entries(SOUND.NOTES)) {
    assert.ok(list.length > 20, `${name}: ${list.length} notes`);
    for (let i = 0; i < list.length; i++) {
      assert.ok(list[i].length === (name === 'drums' ? 3 : 2), `${name}: a note is a time and a strength`);
      assert.ok(i === 0 || list[i][0] >= list[i - 1][0], `${name}: notes in order`);
      assert.ok(list[i][1] >= 0 && list[i][1] <= 1);
    }
  }
});

test('ripples: none before the band enters, some while the saxophone leads, each a place, a radius and a strength', () => {
  const live = (t) => {
    const r = ripplesAt(t);
    assert.equal(r.length, 4 * MAX_RINGS);
    let n = 0;
    for (let k = 0; k < MAX_RINGS; k++) {
      for (let j = 0; j < 4; j++) assert.ok(Number.isFinite(r[4 * k + j]));
      assert.ok(r[4 * k + 3] >= 0 && r[4 * k + 3] <= 1.01);
      if (r[4 * k + 3] > 0.01) {
        n++;
        assert.ok(r[4 * k + 2] > 0, 'a ring has a radius');
        assert.ok(r[4 * k + 1] < -travelled(t) + 1, 'a ring lies ahead of the camera');
      }
    }
    return n;
  };
  for (let t = 0; t < 19.5; t += 0.5) assert.equal(live(t), 0, `a ring at ${t}, before the band has entered`);
  let most = 0;
  for (let t = 110; t < 141; t += 0.25) most = Math.max(most, live(t));
  assert.ok(most >= 3, `the interlude has at most ${most} rings at once`);
  let any = 0;
  for (let t = 190; t < 205; t += 0.25) any += live(t);
  assert.ok(any > 10, 'the last minute has rings');
  // the far lights answer the saxophone only where it leads
  assert.equal(flashes(50), null);
  let flashed = 0;
  for (let t = 110; t < 141; t += 0.1) {
    const f = flashes(t);
    if (f) for (let id = 0; id < 200; id++) flashed += f(id) > 0.2 ? 1 : 0;
  }
  assert.ok(flashed > 50, `far lights flashed ${flashed} times in the interlude`);
});

// ---- the plain's flow and the camera's own moves

// a point of the world's horizon, very far off, ahead of the camera's journey: side < 0 to the left
const horizonPoint = (t, side = 0) => [side * 1e7, 0, -travelled(t) - 1e7];
// where the far background stands across the frame at t, in half heights of the frame
const backgroundX = (t) => project(cameraAt(t, WIDE), horizonPoint(t))[0] * WIDE;
const FLIGHT = [110, 142]; // the interlude: the camera flies over the plain and banks

test('the plain flows: it streams toward the camera all the time, and its tiles, the rings and the words written on it go with it', () => {
  assert.equal(flowed(0), 0);
  for (let t = 0; t < DUR - 1; t += 1) {
    const flow = flowed(t + 1) - flowed(t);
    assert.ok(flow > 0, `the plain stands still at ${t}`);
    // over the ground: the camera's own travel and the plain's stream together, units a second
    const ground = flow + travelled(t + 1) - travelled(t);
    assert.ok(ground >= 2 && ground <= 14, `at ${t} the ground passes at ${ground} units a second`);
  }
  // the tiles keep to the plain's own grid as it streams, and reach from behind the camera to the haze
  for (const t of [25, 47, 60, 100, 125, 150, 200, 226]) {
    const tiles = fieldsAt(t);
    assert.ok(tiles.length > 20);
    let near = -Infinity;
    let far = Infinity;
    for (const f of tiles) {
      const z = f.model[14];
      const k = (flowed(t) - z) / TILE.d;
      assert.ok(Math.abs(k - Math.round(k)) < 1e-3, `t=${t}: a tile at ${z} is off the plain's grid (${k})`);
      near = Math.max(near, z);
      far = Math.min(far, z - TILE.d);
    }
    assert.ok(near >= -travelled(t), `t=${t}: the plain begins ahead of the camera (${near})`);
    assert.ok(far <= -travelled(t) - 2000, `t=${t}: the plain ends ${-travelled(t) - far} units ahead`);
  }
  // a ring that has fallen on the plain is carried along with it
  let carried = 0;
  for (let t = 20; t < 215; t += 0.5) {
    const a = ripplesAt(t);
    const b = ripplesAt(t + 0.25);
    const dz = flowed(t + 0.25) - flowed(t);
    for (let i = 0; i < MAX_RINGS; i++) {
      if (!(a[4 * i + 3] > 0.01)) continue;
      for (let j = 0; j < MAX_RINGS; j++) {
        if (!(b[4 * j + 3] > 0) || b[4 * j] !== a[4 * i] || !(b[4 * j + 2] > a[4 * i + 2])) continue;
        assert.ok(Math.abs(b[4 * j + 1] - a[4 * i + 1] - dz) < 2e-3, `t=${t}: a ring moved ${b[4 * j + 1] - a[4 * i + 1]}, the plain ${dz}`);
        carried++;
      }
    }
  }
  assert.ok(carried > 100, `${carried} rings followed from one moment to the next`);
  // "the lights of the world", written in lamps on the plain: its letters lie down there, in the layer
  // of the bright letters, and go with the plain
  const lamps = (t) => {
    const s = frameState(t);
    const l = s.batch.layers.find((x) => x.name === 'type');
    const out = [];
    for (let i = l.start; i < l.start + l.count; i++) {
      const c = s.batch.data.subarray(i * STRIDE, i * STRIDE + 3);
      if (c[1] < -GROUND / 2) out.push([...c]);
    }
    return out;
  };
  const a = lamps(49);
  const b = lamps(51);
  assert.ok(a.length > 15 && a.length === b.length, `${a.length} strokes of the words on the plain, then ${b.length}`);
  const dz = flowed(51) - flowed(49);
  a.forEach((c, i) => {
    assert.ok(Math.abs(b[i][0] - c[0]) < 1e-3 && Math.abs(b[i][1] - c[1]) < 1e-3, 'a lamp of the words keeps its row');
    assert.ok(Math.abs(b[i][2] - c[2] - dz) < 2e-3, `a lamp of the words moved ${b[i][2] - c[2]}, the plain ${dz}`);
  });
});

test('the camera: where eyeAt says, level, on its journey; it walks slowly round the words, which stay in the middle', () => {
  let left = 0;
  let right = 0;
  for (let t = 0; t <= DUR; t += 0.25) {
    const cam = cameraAt(t, WIDE);
    const eye = eyeAt(t);
    assert.deepEqual(cam.eye, eye);
    assert.deepEqual(journeyAt(t), [0, 0, -travelled(t)]);
    // to the side of its journey only: never above or below it (the horizon is the world's), never ahead
    assert.equal(eye[1], 0);
    assert.equal(eye[2], -travelled(t));
    left = Math.min(left, eye[0]);
    right = Math.max(right, eye[0]);
    // the middle of the stage (where the words of this moment are set) stays in the middle of the frame
    if (t < FLIGHT[0] || t > FLIGHT[1]) {
      const mid = project(cam, stagePlane(t).o);
      assert.ok(Math.abs(mid[0]) < 0.02 && Math.abs(mid[1]) < 0.02, `t=${t}: the stage's middle is at ${mid[0]}, ${mid[1]}`);
    }
    // the stage camera is the camera as it was before it had moves of its own: on the journey, looking ahead
    const base = stageCamera(t, WIDE);
    assert.deepEqual(base.eye, journeyAt(t));
    assert.ok(Math.abs(project(base, horizonPoint(t))[0]) < 0.03);
  }
  assert.ok(left <= -0.2 && right >= 0.2, `the camera stands from ${left} to ${right} beside its journey`);
  assert.ok(left >= -0.45 && right <= 0.45, `the camera stands from ${left} to ${right} beside its journey`);
});

test('the camera is never at rest and never hurried: the far background slides across the frame all the time, slowly', () => {
  for (let t = 0; t + 4 <= DUR; t += 1) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let u = 0; u <= 4; u += 0.25) {
      const x = backgroundX(t + u);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    assert.ok(hi - lo > 0.003, `from ${t} to ${t + 4} the background has moved ${hi - lo} of the frame's half height`);
  }
  // between two turning points the background covers ground: a good twentieth of the frame's height at
  // least in every twenty seconds (the least in the last minute, as day comes)
  for (let t = 0; t + 20 <= DUR; t += 2) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let u = 0; u <= 20; u += 0.5) {
      const x = backgroundX(t + u);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    assert.ok(hi - lo > 0.12, `from ${t} to ${t + 20} the background has moved ${hi - lo} of the frame's half height`);
  }
  for (let t = 0; t + 0.5 <= DUR; t += 0.5) {
    const v = Math.abs(backgroundX(t + 0.5) - backgroundX(t)) / 0.5;
    const flying = t >= FLIGHT[0] && t <= FLIGHT[1];
    assert.ok(v < (flying ? 0.2 : 0.08), `at ${t} the background crosses ${v} half heights a second`);
  }
});

test("the horizon: level and where horizonAt says, but in the flight, where the camera banks and the picture's ground banks with it", () => {
  const horizonLine = (s, t) => [-1, 1].map((side) => {
    const [x, y] = project(s.cam, horizonPoint(t, side * 0.3));
    return [x * WIDE, y];
  });
  let bank = 0;
  for (let t = 0; t < DUR; t += 0.25) {
    const s = frameState(t);
    const [l, r] = horizonLine(s, t);
    const roll = s.back.roll;
    assert.ok(Number.isFinite(roll), `t=${t}: the ground's roll is ${roll}`);
    // the ground of the picture (shaders.js BACK_FRAG) puts its horizon where x sin(roll) + y cos(roll)
    // is back.horizon[0], x and y in half heights of the frame: the world's horizon lies there
    for (const [x, y] of [l, r]) {
      assert.ok(Math.abs(x * Math.sin(roll) + y * Math.cos(roll) - s.back.horizon[0]) < 2e-3, `t=${t}: the world's horizon passes ${x}, ${y}; the ground's is at ${s.back.horizon[0]}, rolled ${roll}`);
    }
    if (t < FLIGHT[0] || t > FLIGHT[1]) {
      assert.equal(roll, 0, `t=${t}: the camera is rolled outside the flight`);
      assert.ok(Math.abs(l[1] - horizonAt(t)) < 1e-3 && Math.abs(r[1] - horizonAt(t)) < 1e-3, `t=${t}: the horizon runs from ${l[1]} to ${r[1]}, not at ${horizonAt(t)}`);
    }
    bank = Math.max(bank, Math.abs(roll));
  }
  assert.ok(bank > (2 * Math.PI) / 180 && bank < (7 * Math.PI) / 180, `the camera banks ${(bank * 180) / Math.PI} degrees at most`);
  // the end card is no part of the world: it is seen by the stage camera, whatever the camera was doing
  assert.equal(frameState(DUR + 1).back.roll, 0);
  assert.deepEqual(frameState(DUR + 1).cam.eye, journeyAt(DUR));
});

test("the camera's moves leave every sung letter where it was set, or near it, and in the frame", () => {
  let most = 0;
  for (const p of PIECES) {
    const t = p.tOn + 0.1;
    const c = letterPose(p, 0.06, 1).c;
    const was = project(stageCamera(t, WIDE), c);
    const is = project(cameraAt(t, WIDE), c);
    // what lies much nearer than the stage (the words that close up at our feet, over.js) slides
    // more than this for the same step aside: the camera keeps to its journey then, below
    if (was[2] < STAGE / 2) continue;
    const moved = Math.hypot((is[0] - was[0]) * WIDE, is[1] - was[1]);
    most = Math.max(most, moved);
    assert.ok(moved < 0.2, `a letter of the word at ${p.t0} is ${moved} half heights from where it was set`);
    if (Math.abs(was[0]) < 0.97 && Math.abs(was[1]) < 0.97) assert.ok(Math.abs(is[0]) < 1 && Math.abs(is[1]) < 1, `a letter of the word at ${p.t0} has left the frame (${is[0]}, ${is[1]})`);
  }
  assert.ok(most > 0.01, 'the camera is somewhere else than the stage camera while words are sung');
  for (let t = 93; t <= 95.5; t += 0.1) assert.ok(Math.abs(eyeAt(t)[0]) < 0.1, `at ${t}, while words close up at our feet, the camera stands ${eyeAt(t)[0]} beside its journey`);
});

test("a far light travels on with the camera's journey, not with its arc: it keeps its own place sideways", () => {
  let aside = 0;
  let seen = 0;
  for (const p of PIECES) {
    const F = p.far;
    const t = F.t + 12;
    if (t >= DUR - 2) continue;
    assert.deepEqual(F.from, journeyAt(F.t), 'it remembers where the journey was when it left');
    const pose = farPose(p, t, journeyAt(t));
    const off = (camAt) => {
      // what is left of its way once its camera's way and its own way (along dir) are taken out
      const r = [0, 1, 2].map((k) => pose.c[k] - F.pose.c[k] - (camAt(t)[k] - camAt(F.t)[k]));
      const along = r[0] * F.dir[0] + r[1] * F.dir[1] + r[2] * F.dir[2];
      return Math.hypot(r[0] - along * F.dir[0], r[1] - along * F.dir[1], r[2] - along * F.dir[2]);
    };
    assert.ok(off(journeyAt) < 1e-6, `the far light of the word at ${p.t0} is ${off(journeyAt)} off its way`);
    aside = Math.max(aside, off(eyeAt));
    // and the frame draws it there (a straight piece's stroke has its middle where the piece's is)
    if (seen < 40 && F.pose.k === 0) {
      seen++;
      const s = frameState(t);
      const l = s.batch.layers.find((x) => x.name === 'far');
      let found = false;
      for (let i = l.start; i < l.start + l.count && !found; i++) {
        const c = s.batch.data.subarray(i * STRIDE, i * STRIDE + 3);
        found = Math.abs(c[0] - pose.c[0]) < 1e-3 && Math.abs(c[1] - pose.c[1]) < 1e-3 && Math.abs(c[2] - pose.c[2]) < 1e-3;
      }
      assert.ok(found, `the far light of the word at ${p.t0} is not in the frame at ${t} where its way puts it`);
    }
  }
  assert.ok(aside > 0.1, `the camera has moved ${aside} aside of some far light's way: this test can tell the two apart`);
});
