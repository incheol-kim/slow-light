// The thumbnail for the video, drawn by the page itself (src/film/thumbnail.js): a moment of the film
// with the title over it in the piece's own letters.
//
//   node tools/thumbnail.mjs [--out=local-only/video/thumbnail]
//
// Opens the page at ?thumb=1 in headless Edge at 3840 x 2160, draws it as the average of 8 sub-frames
// at one moment (each shifted by a part of a pixel: smooth edges, no motion) and writes into --out
// SlowLight_thumbnail_4K.png and SlowLight_thumbnail_1080.jpg (well under 2 MB, for YouTube).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { arg, startServer, openBrowser, toRGB, writePNG, PORT } from './browser.mjs';
import { frameReceiver, readFrame } from './frame_reader.mjs';
import { ROOT, VIDEO } from './paths.mjs';

const OUT = path.resolve(ROOT, arg('out', path.join(VIDEO, 'thumbnail')));
const NAME = 'SlowLight_thumbnail';
const W = 3840;
const H = 2160;
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
fs.mkdirSync(OUT, { recursive: true });

const server = await startServer(PORT);
const rx = await frameReceiver();
let B = null;
let code = 0;
try {
  B = await openBrowser(`http://localhost:${PORT}/?thumb=1&w=${W}&h=${H}#t=0`, { w: W, h: H });
  await B.ev('renderFrame(0, { sub: 8, shutter: 0, jitter: true })', 120000);
  const img = await readFrame(B, rx, NAME);
  if (img.w !== W || img.h !== H) throw new Error(`the picture is ${img.w}x${img.h}, wanted ${W}x${H}`);
  const png = path.join(OUT, `${NAME}_4K.png`);
  writePNG(png, toRGB(img.px), W, H);
  const jpg = path.join(OUT, `${NAME}_1080.jpg`);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', png, '-vf', 'scale=1920:1080:flags=lanczos', '-q:v', '2', jpg], { windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
  console.log(`the thumbnail -> ${rel(png)} (${(fs.statSync(png).size / 1048576).toFixed(1)} MiB), ${rel(jpg)} (${(fs.statSync(jpg).size / 1024).toFixed(0)} KiB)`);
  if (B.logs.length) console.log('page messages:\n  ' + B.logs.join('\n  '));
} catch (e) {
  console.error('FAILED: ' + (e && e.stack ? e.stack : e));
  if (B && B.logs.length) console.error('page messages:\n  ' + B.logs.join('\n  '));
  code = 1;
} finally {
  await rx.close();
  if (B) await B.close();
  await server.close();
}
process.exit(code);
