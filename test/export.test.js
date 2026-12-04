// The export's pure part (tools/export_lib.mjs), the sub-frames (src/subframes.js), the end card and
// the page's clock and controls, with this piece's numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DUR } from '../src/music.js';
import { VIDEO_END, CARD_LEN, CARD, cardAt, CARD_TEXT } from '../src/card.js';
import { FPS, subFrameTimes, subPixelJitter, jittersFor, averagingBytes } from '../src/subframes.js';
import { cutTimes } from '../src/film/film.js';
import { createClock } from '../src/clock.js';
import { seekTarget, noteStep, inAudio, fmtTime, keyAction, tapControl, END_GAP } from '../src/controls.js';
import { fitStage, lostNotice } from '../src/stage.js';
import { TITLE, EXPORT_DEFAULTS, frameAt, frameCount, audioSamples, chunks, wavInfo, pcmSlice, verifyFrames, nameProblem, sideFile, muxArgs, strayTags, SAMPLE_BYTES, RENDER_FILE, privateList } from '../tools/export_lib.mjs';

test('the video: 232.08 s, 13925 frames, 800 samples a frame', () => {
  assert.equal(DUR, 227.08);
  assert.equal(CARD_LEN, 5);
  assert.ok(Math.abs(VIDEO_END - 232.08) < 1e-9);
  assert.equal(frameCount(VIDEO_END), 13925);
  assert.equal(frameCount(DUR), 13625);
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(1 / 60), 1);
  assert.equal(frameAt(26), 1560);
  assert.equal(audioSamples(13925), 11140000);
  assert.equal(TITLE, CARD_TEXT.title);
  assert.equal(TITLE, 'Slow Light');
});

test('the chunks cover a passage once, in order', () => {
  const all = chunks();
  assert.equal(all.length, 24);
  assert.equal(all[0].k0, 0);
  assert.equal(all.at(-1).k1, 13924);
  all.forEach((c, i) => {
    assert.match(c.tag, /^\d{5}-\d{5}$/);
    if (i) assert.equal(c.k0, all[i - 1].k1 + 1);
  });
  assert.deepEqual(chunks(26, 27, 10), [{ tag: '01560-01619', k0: 1560, k1: 1619 }]);
  assert.deepEqual(chunks(300, 400), []);
});

test('the audio is the WAV\'s own 16-bit samples, sliced byte for byte and padded with silence', () => {
  assert.equal(SAMPLE_BYTES, 4, 'one stereo sample of 16-bit PCM');
  const samples = 5;
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(36 + samples * SAMPLE_BYTES, 4);
  head.write('WAVE', 8, 'ascii');
  head.write('fmt ', 12, 'ascii');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(48000 * SAMPLE_BYTES, 28);
  head.writeUInt16LE(SAMPLE_BYTES, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'ascii');
  head.writeUInt32LE(samples * SAMPLE_BYTES, 40);
  const data = Buffer.from(Array.from({ length: samples * SAMPLE_BYTES }, (_, i) => i + 1));
  const wav = Buffer.concat([head, data]);
  assert.deepEqual(wavInfo(wav), { rate: 48000, channels: 2, bits: 16, offset: 44, samples });
  const cut = pcmSlice(wav, 3, 4);
  assert.equal(cut.length, 16);
  assert.deepEqual([...cut.subarray(0, 8)], [...data.subarray(12, 20)]);
  assert.ok(cut.subarray(8).every((b) => b === 0), 'silence after the WAV has ended');
  assert.throws(() => wavInfo(Buffer.from('not a wav file at all')));
  // a WAV of another depth is refused, not played wrong
  const other = Buffer.from(wav);
  other.writeUInt16LE(24, 34);
  assert.throws(() => wavInfo(other), /16-bit/);
});

test('the export\'s defaults, names and arguments', () => {
  assert.deepEqual({ ...EXPORT_DEFAULTS }, { sub: 8, shutter: 0.5, jitter: true, tune: 'grain', crf4k: 14, crf1080: 14, chunk: 10, workers: 2, name: 'SlowLight' });
  assert.equal(nameProblem(EXPORT_DEFAULTS.name), null);
  for (const bad of ['..', 'a/b', '.x', 'x.', 'a b']) assert.ok(nameProblem(bad), bad);
  assert.ok(sideFile('C:/v/SlowLight_4K.mov').endsWith('SlowLight.json'));
  assert.equal(sideFile('other.mov'), null);
  const args = muxArgs({ video: 'list.txt', pcm: 'audio.s16le', outputs: [{ w: 3840, h: 2160, crf: 14, tune: 'grain', out: 'a.mov' }] });
  assert.ok(args.includes(`title=${TITLE}`));
  assert.equal(args[args.indexOf('-f', args.indexOf('list.txt')) + 1], 's16le', 'the audio goes in as raw 16-bit samples');
  assert.ok(args.includes('pcm_s16le') && !args.some((a) => /s24/.test(a)));
  assert.equal(args[args.indexOf('-c:a', args.indexOf('-map')) + 1], 'copy', 'the audio is copied, never encoded');
  assert.ok(RENDER_FILE.test('audio.s16le') && RENDER_FILE.test('00000-00599.mp4') && !RENDER_FILE.test('notes.txt'));
  assert.deepEqual(strayTags({ title: TITLE, encoder: 'Lavf' }, { title: true }), []);
  assert.deepEqual(strayTags({ title: 'Other' }, { title: true }), ['title=Other']);
  const vf = verifyFrames(0, 13925);
  assert.equal(vf.length, 10);
  assert.ok(vf.includes(0) && vf.includes(13924) && vf.includes(13624) && vf.includes(13625));
});

test('the private names looked for in a file leave out what the title itself says', () => {
  // the WAV is named after the piece: its name is in every file, as the title, on purpose
  const kinds = [['the project folder', '20261204-some-folder'], ["the WAV's name", 'Slow Light'], ["the user's name", 'someone'], ['nothing', '']];
  assert.deepEqual(privateList(kinds), [['the project folder', '20261204-some-folder'], ["the user's name", 'someone']]);
  assert.deepEqual(privateList([["the WAV's name", '2026-11-22 Another Take']]), [["the WAV's name", '2026-11-22 Another Take']]);
});

test('sub-frames: inside the frame\'s shutter, never across a cut', () => {
  const cuts = cutTimes();
  assert.deepEqual(cuts, [DUR]);
  assert.deepEqual(subFrameTimes(5, 1, FPS, 0), [5]);
  const ts = subFrameTimes(10, 8, FPS, 0.5, cuts);
  assert.equal(ts.length, 8);
  assert.ok(ts.every((t, i) => t >= 10 && t < 10 + 0.5 / 60 && (i === 0 || t > ts[i - 1])));
  // the frame before each cut: its sub-frames stay before the cut
  for (const c of cuts) {
    const k = Math.ceil(c * 60 - 1e-9) - 1;
    const sub = subFrameTimes(k / 60, 8, FPS, 1, cuts);
    assert.ok(sub.every((t) => t < c), `the frame before the cut at ${c}`);
  }
  assert.deepEqual(subPixelJitter(1), [[0, 0]]);
  const j = subPixelJitter(8);
  assert.ok(j.every(([x, y]) => x >= -0.5 && x < 0.5 && y >= -0.5 && y < 0.5));
  assert.ok(Math.abs(j.reduce((s, p) => s + p[0], 0) / 8) < 0.1, 'the offsets cover the pixel evenly');
  assert.deepEqual(jittersFor(3, false), [[0, 0], [0, 0], [0, 0]]);
  assert.equal(averagingBytes(null), 0);
  assert.equal(averagingBytes([3840, 2160]), 3840 * 2160 * 24);
});

test('the end card: black at the audio\'s end, the text in and out', () => {
  assert.deepEqual(cardAt(DUR - 0.001, DUR), { black: 0, a: 0 });
  assert.deepEqual(cardAt(DUR, DUR), { black: 1, a: 0 });
  assert.equal(cardAt(DUR + CARD.in + 1, DUR).a, 1);
  assert.equal(cardAt(DUR + CARD.in + CARD.hold + CARD.out, DUR).a, 0);
  const mid = cardAt(DUR + CARD.in / 2, DUR).a;
  assert.ok(mid > 0 && mid < 1);
});

test('the clock runs the end card after the audio; the controls keep inside the video', () => {
  const c = createClock(DUR, CARD_LEN);
  assert.equal(c.read({ time: 12.5, paused: true, ended: false }, 0), 12.5);
  assert.equal(c.read({ time: DUR, paused: true, ended: true }, 1000), DUR);
  assert.ok(Math.abs(c.read({ time: DUR, paused: true, ended: true }, 3000) - (DUR + 2)) < 1e-9);
  assert.equal(c.read({ time: DUR, paused: true, ended: true }, 60000), VIDEO_END);
  assert.ok(c.atEnd());
  assert.equal(seekTarget(230, 5, VIDEO_END), VIDEO_END - END_GAP);
  assert.equal(seekTarget(2, -5, VIDEO_END), 0);
  assert.equal(inAudio(227, DUR, 227.08), true);
  assert.equal(inAudio(228, DUR, 227.08), false);
  assert.equal(fmtTime(VIDEO_END), '3:52');
  // the steps by lyric line use the steps by note
  const starts = [0, 11.9, 22.4];
  assert.deepEqual(noteStep(starts, 15, 1, false), { t: 22.4, i: 2 });
  assert.deepEqual(noteStep(starts, 15, -1, false), { t: 11.9, i: 1 });
  assert.equal(noteStep(starts, 30, 1, false), null);
  assert.deepEqual(keyAction({ code: 'Space' }), { type: 'toggle' });
  assert.deepEqual(keyAction({ code: 'Period' }), { type: 'note', dir: 1 });
  assert.equal(keyAction({ code: 'Space', ctrlKey: true }), null);
  assert.deepEqual(tapControl().tap('C', 0, false), [{ type: 'toggle' }]);
});

test('the stage fits the window in whole pixels; a lost picture is said plainly', () => {
  const s = fitStage(1280, 800, 1.5);
  assert.equal(s.pxW, 1920);
  assert.equal(s.pxH, 1080);
  assert.equal(s.cssW, 1280);
  assert.ok(lostNotice('ANGLE (Intel, Intel(R) UHD Graphics 770)').includes('UHD Graphics 770'));
  assert.ok(lostNotice('').includes('unknown'));
});

test('the third-party notices: no typeface in the picture; the one bundled font is for the page\'s own text, with its licence', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r/g, '');
  const notices = read('../assets/THIRD-PARTY-NOTICES.txt');
  const pkg = JSON.parse(read('../package.json'));
  assert.deepEqual(Object.keys(pkg.dependencies || {}), [], 'the page bundles no library');
  // the canvas (and so the video) holds nothing drawn with a font: the renderer has no way to draw text
  const drawing = read('../src/renderer.js') + read('../src/gl/shaders.js');
  assert.ok(!/getContext\('2d'\)|fillText|measureText/.test(drawing), 'the renderer draws no text with a font');
  assert.ok(/pause screen/.test(notices) && /not in the picture/.test(notices) && !/the end card and the notices/.test(notices), 'the notices say where the font is used');
  assert.ok(notices.includes('fonts/cormorant-garamond/OFL.txt') && read('../assets/fonts/cormorant-garamond/OFL.txt').includes('SIL Open Font License'));
});
