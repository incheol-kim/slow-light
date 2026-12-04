// The tags of the mp3 the page plays (assets/slow-light.mp3): what a player shows of it.
//
//   node tools/tag_mp3.mjs [--check]
//
// Writes the tags below at the start of the file as an ID3v2.3 tag and takes away whatever tags it had
// (the file as it came carried the id of the song at the service that made it, and when); the sound's
// own bytes, from its first frame to its last, are not touched, so the file plays exactly as before.
// --check only says what tags the file has and whether they are these.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TAGS = {
  title: 'Slow Light',
  artist: 'Incheol Kim',
  composer: 'Incheol Kim',
  comment: 'made with suno, a cover of "Through the Wheat" (a piano improvisation by Incheol Kim)',
};
// the frames of an ID3v2.3 tag that hold them
const FRAMES = { title: 'TIT2', artist: 'TPE1', composer: 'TCOM', comment: 'COMM' };

// a text as a frame's bytes after its encoding byte: Latin-1 where that holds it, else UTF-16 with its
// byte-order mark (the two encodings ID3v2.3 has)
const latin1 = (s) => [...s].every((ch) => ch.codePointAt(0) < 256);
const encoded = (s, wide) => (wide ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]) : Buffer.from(s, 'latin1'));

function frame(id, text) {
  const wide = !latin1(text);
  // a comment: its language, then a description (none) with its end mark, then the text
  const body = id === 'COMM' ? Buffer.concat([Buffer.from('eng', 'latin1'), encoded('', wide), Buffer.alloc(wide ? 2 : 1), encoded(text, wide)]) : encoded(text, wide);
  const head = Buffer.alloc(10);
  head.write(id, 0, 'latin1');
  head.writeUInt32BE(body.length + 1, 4);
  return Buffer.concat([head, Buffer.from([wide ? 1 : 0]), body]);
}

// tags ({ title, artist, composer, comment }) -> an ID3v2.3 tag
export function id3v2(tags) {
  const frames = Buffer.concat(Object.keys(FRAMES).filter((k) => tags[k]).map((k) => frame(FRAMES[k], tags[k])));
  const n = frames.length;
  return Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]), frames]);
}

// the length of the ID3v2 tag a file starts with (0: none)
function tagLength(bytes) {
  if (bytes.length < 10 || bytes.subarray(0, 3).toString('latin1') !== 'ID3') return 0;
  return 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]) + (bytes[5] & 0x10 ? 10 : 0);
}

// The sound of an mp3 file: its bytes without the tag at its start (ID3v2) and the 128-byte one at its
// end (ID3v1).
export function soundOf(bytes) {
  const from = tagLength(bytes);
  if (!(bytes[from] === 0xff && (bytes[from + 1] & 0xe0) === 0xe0)) throw new Error('not an mp3: no frame of sound where its tag ends');
  const end = bytes.length >= from + 128 && bytes.subarray(bytes.length - 128, bytes.length - 125).toString('latin1') === 'TAG' ? bytes.length - 128 : bytes.length;
  return bytes.subarray(from, end);
}

// the file with these tags and no others
export function retag(bytes, tags) {
  return Buffer.concat([id3v2(tags), soundOf(bytes)]);
}

// The tags of a file's ID3v2.3 or 2.4 tag, of those this tool writes -> { title, artist, composer, comment }
// (only the ones that are there). A text frame of another kind (TXXX: a name and a value) is given as
// the tag of its name, as it is when it is called comment.
export function readTags(bytes) {
  const out = {};
  const end = tagLength(bytes);
  const v4 = bytes[3] === 4;
  const text = (b, enc) => (enc === 1 || enc === 2 ? new TextDecoder(enc === 1 ? 'utf-16' : 'utf-16be').decode(b) : b.toString(enc === 3 ? 'utf8' : 'latin1')).replace(/\0+$/, '');
  // where a text's end mark lies (one zero byte, or two on an even place for the wide encodings)
  const endOf = (b, enc) => {
    if (enc === 0 || enc === 3) return [b.indexOf(0), 1];
    for (let i = 0; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return [i, 2];
    return [-1, 2];
  };
  for (let p = 10; p + 10 <= end; ) {
    const id = bytes.subarray(p, p + 4).toString('latin1');
    if (!/^[A-Z0-9]{4}$/.test(id)) break; // padding
    const n = v4 ? (bytes[p + 4] << 21) | (bytes[p + 5] << 14) | (bytes[p + 6] << 7) | bytes[p + 7] : bytes.readUInt32BE(p + 4);
    const body = bytes.subarray(p + 10, p + 10 + n);
    const enc = body[0];
    const key = Object.keys(FRAMES).find((k) => FRAMES[k] === id);
    if (id === 'COMM') {
      const rest = body.subarray(4);
      const [at, width] = endOf(rest, enc);
      out.comment = text(rest.subarray(at + width), enc);
    } else if (id === 'TXXX') {
      const rest = body.subarray(1);
      const [at, width] = endOf(rest, enc);
      const name = text(rest.subarray(0, at), enc).toLowerCase();
      if (name in FRAMES) out[name] = text(rest.subarray(at + width), enc);
    } else if (key) {
      out[key] = text(body.subarray(1), enc);
    }
    p += 10 + n;
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'slow-light.mp3');
  const bytes = fs.readFileSync(file);
  const had = readTags(bytes);
  const same = retag(bytes, TAGS).equals(bytes);
  console.log(`assets/slow-light.mp3: ${bytes.length} bytes, ${soundOf(bytes).length} of them the sound; tags ${JSON.stringify(had)}`);
  if (process.argv.includes('--check')) {
    console.log(same ? 'these are the tags of tools/tag_mp3.mjs, and no others' : 'NOT the tags of tools/tag_mp3.mjs');
    process.exit(same ? 0 : 1);
  }
  if (same) {
    console.log('nothing to do');
  } else {
    fs.writeFileSync(file, retag(bytes, TAGS));
    console.log(`written with the tags ${JSON.stringify(TAGS)}; the sound's ${soundOf(bytes).length} bytes are the same`);
  }
}
