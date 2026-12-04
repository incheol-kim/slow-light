// The tags of the mp3 the page plays (tools/tag_mp3.mjs): what a player shows of it, and nothing else;
// the sound's own bytes are never touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAGS, id3v2, readTags, soundOf, retag } from '../tools/tag_mp3.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// a stand-in for the sound: it starts as an MPEG frame does and holds no tag
const SOUND = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.from('the sound itself, frame after frame', 'latin1')]);

test('the tags: the title, the artist, the composer, and what the song is', () => {
  assert.deepEqual(TAGS, {
    title: 'Slow Light',
    artist: 'Incheol Kim',
    composer: 'Incheol Kim',
    comment: 'made with suno, a cover of "Through the Wheat" (a piano improvisation by Incheol Kim)',
  });
});

test('an ID3v2.3 tag: its frames as players read them, and read back', () => {
  const tag = id3v2(TAGS);
  assert.equal(tag.subarray(0, 3).toString('latin1'), 'ID3');
  assert.deepEqual([...tag.subarray(3, 6)], [3, 0, 0], 'version 2.3.0, no flags');
  // the size of what follows the ten bytes of the header, seven bits to a byte
  const size = (tag[6] << 21) | (tag[7] << 14) | (tag[8] << 7) | tag[9];
  assert.equal(size, tag.length - 10);
  for (let i = 6; i < 10; i++) assert.ok(tag[i] < 0x80);
  // the frames by their names: the comment as a comment frame (COMM, in English, with no description),
  // which is what a player shows as the comment
  const text = tag.toString('latin1');
  for (const id of ['TIT2', 'TPE1', 'TCOM', 'COMM']) assert.ok(text.includes(id), `a ${id} frame`);
  assert.ok(text.includes('COMM') && text.includes('\0eng\0made with suno'), 'the comment: plain text, English, no description');
  assert.ok(!text.includes('TXXX'));
  assert.deepEqual(readTags(tag), TAGS);
  // a text outside Latin-1 is kept too (as UTF-16)
  const other = { title: '느린 빛', artist: 'Incheol Kim', composer: 'Incheol Kim', comment: 'a “quoted” word' };
  assert.deepEqual(readTags(id3v2(other)), other);
});

test('retagging: the new tag, then the sound byte for byte; whatever tags the file had are gone', () => {
  const old = Buffer.concat([id3v2({ title: 'Old', artist: 'Somebody', composer: 'x', comment: 'made with suno; created=2026-01-01T00:00:00Z; id=00000000-0000-0000-0000-000000000000' }), SOUND, Buffer.concat([Buffer.from('TAG', 'latin1'), Buffer.alloc(125, 0x20)])]);
  assert.ok(soundOf(old).equals(SOUND), 'the sound between a tag at the start and a 128-byte tag at the end');
  assert.ok(soundOf(SOUND).equals(SOUND), 'a file with no tags is all sound');
  const now = retag(old, TAGS);
  assert.ok(now.subarray(0, id3v2(TAGS).length).equals(id3v2(TAGS)));
  assert.ok(now.subarray(id3v2(TAGS).length).equals(SOUND));
  assert.deepEqual(readTags(now), TAGS);
  assert.ok(!now.toString('latin1').includes('created=') && !now.toString('latin1').includes('Somebody'));
  // done twice it is the same file
  assert.ok(retag(now, TAGS).equals(now));
  // what does not start with a tag or a frame is not an mp3 this tool knows
  assert.throws(() => soundOf(Buffer.from('RIFF....WAVE')), /not an mp3/);
});

test("the page's mp3 carries these tags and no others: no id of the song at the service that made it, no date", () => {
  const bytes = fs.readFileSync(path.join(ROOT, 'assets/slow-light.mp3'));
  assert.deepEqual(readTags(bytes), TAGS);
  assert.ok(retag(bytes, TAGS).equals(bytes), 'the file is as the tool writes it');
  const head = bytes.subarray(0, bytes.length - soundOf(bytes).length).toString('latin1');
  assert.ok(!/id=|created=/.test(head));
  assert.ok(soundOf(bytes).length > 9e6, 'and all the sound is there');
});
