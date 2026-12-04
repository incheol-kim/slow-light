// Which sound file the page plays (src/audio.js): the song as it was recorded (resources/Slow Light.wav)
// where the page is served beside it, else the mp3 that every copy of the repository has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WAV_PATH, wavUrl, isSound, soundToPlay } from '../src/audio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test("the WAV's address: under the page's base, as an address", () => {
  assert.equal(WAV_PATH, 'resources/Slow Light.wav');
  assert.equal(wavUrl('/'), '/resources/Slow%20Light.wav');
  assert.equal(wavUrl('/slow-light/'), '/slow-light/resources/Slow%20Light.wav');
  assert.equal(wavUrl('/slow-light'), '/slow-light/resources/Slow%20Light.wav');
  assert.equal(wavUrl(), '/resources/Slow%20Light.wav');
});

test('an answer is the sound file only when it is sound: a dev server answers a file that is not there with the page itself', () => {
  assert.ok(isSound(200, 'audio/wav'));
  assert.ok(isSound(200, 'audio/x-wav'));
  assert.ok(isSound(206, 'audio/wav; charset=binary'));
  assert.ok(!isSound(200, 'text/html'), "the dev server's answer for a file that is not there");
  assert.ok(!isSound(200, 'text/html; charset=utf-8'));
  assert.ok(!isSound(404, 'audio/wav'));
  assert.ok(!isSound(404, 'text/html'), "a static site's answer");
  assert.ok(!isSound(200, null) && !isSound(200, '') && !isSound(undefined, 'audio/wav'));
});

test('the page plays the WAV where it is there, and the mp3 where it is not, cannot be asked for, or the page is a built site', async () => {
  const asked = [];
  const answers = (status, type) => async (url) => {
    asked.push(url);
    return { status, type };
  };
  assert.equal(await soundToPlay({ dev: true, base: '/', probe: answers(200, 'audio/wav') }), '/resources/Slow%20Light.wav');
  assert.deepEqual(asked, ['/resources/Slow%20Light.wav'], 'it asks for the WAV once');
  // null: keep the mp3 that index.html names
  assert.equal(await soundToPlay({ dev: true, base: '/', probe: answers(200, 'text/html') }), null);
  assert.equal(await soundToPlay({ dev: true, base: '/', probe: answers(404, 'text/html') }), null);
  assert.equal(await soundToPlay({ dev: true, base: '/', probe: async () => { throw new Error('offline'); } }), null);
  // a built site holds only assets/: it is not even asked (a request that fails would be noise in a visitor's console)
  asked.length = 0;
  assert.equal(await soundToPlay({ dev: false, base: '/slow-light/', probe: answers(200, 'audio/wav') }), null);
  assert.deepEqual(asked, []);
});

test('the mp3 is in every copy, and index.html names it for the page that has not been told otherwise', () => {
  assert.ok(fs.statSync(path.join(ROOT, 'assets/slow-light.mp3')).size > 1e6);
  assert.match(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /<audio id="audio" src="\/slow-light\.mp3"/);
});
