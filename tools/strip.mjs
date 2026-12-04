// A part of the frame over consecutive frames, side by side and enlarged: for looking at what
// flickers or crawls from frame to frame (an edge, a window).
//
//   node tools/strip.mjs --t=<s> --clip=x,y,w,h [--frames=8] [--step=1] [--zoom=4] [--w=1920] [--h=1080] [--q=<page options>]
//                        [--sub=<n>] [--shutter=<x>] [--jitter=0|1] --out=<png under local-only/temp>
//
// Draws --frames frames from the one that holds t on, --step frames apart, cuts --clip out of each
// (canvas pixels from the top left) and writes them in a row, each pixel --zoom times as large
// (no smoothing: the pixels as they are).
import path from 'node:path';
import { arg, startServer, openBrowser, toRGB, writePNG, PORT, subArg } from './browser.mjs';
import { frameReceiver, readFrame } from './frame_reader.mjs';
import { TEMP } from './paths.mjs';

const T = Number(arg('t'));
const W = Math.round(Number(arg('w', 1920)));
const H = Math.round(Number(arg('h', 1080)));
const Q = arg('q', '').replace(/^[?&]/, '');
const N = Math.max(1, Math.round(Number(arg('frames', 8))));
const STEP = Math.max(1, Math.round(Number(arg('step', 1))));
const ZOOM = Math.max(1, Math.round(Number(arg('zoom', 4))));
const CLIP = (arg('clip') || '').split(',').map(Number);
const SUB = subArg();
const OUT = arg('out');
if (!Number.isFinite(T) || !OUT || CLIP.length !== 4 || CLIP.some((v) => !Number.isInteger(v) || v < 0) || CLIP[0] + CLIP[2] > W || CLIP[1] + CLIP[3] > H || SUB === false) {
  console.error('usage: node tools/strip.mjs --t=<s> --clip=x,y,w,h [--frames=8] [--step=1] [--zoom=4] [--w=1920] [--h=1080] [--q="q=high"] [--sub=<n>] [--shutter=<x>] [--jitter=0|1] --out=<png under local-only/temp>');
  process.exit(2);
}
const sub = SUB ? `, ${JSON.stringify(SUB)}` : '';
const [cx, cy, cw, ch] = CLIP;
const gap = 2;

const server = await startServer(PORT);
const rx = await frameReceiver();
let B = null;
let code = 0;
try {
  B = await openBrowser(`http://localhost:${PORT}/?w=${W}&h=${H}&${Q}#t=0`, { w: W, h: H });
  const k0 = Math.floor(T * 60 + 1e-6);
  const tw = cw * ZOOM;
  const th = ch * ZOOM;
  const sheet = Buffer.alloc((tw + gap) * N * th * 3, 40);
  for (let i = 0; i < N; i++) {
    const k = k0 + i * STEP;
    await B.ev(`renderFrame(${k} / 60${sub})`, 120000);
    const rgb = toRGB((await readFrame(B, rx, `frame ${k}`)).px);
    for (let y = 0; y < th; y++) {
      const sy = cy + Math.floor(y / ZOOM);
      for (let x = 0; x < tw; x++) {
        const s = (sy * W + cx + Math.floor(x / ZOOM)) * 3;
        const d = (y * (tw + gap) * N + i * (tw + gap) + x) * 3;
        sheet[d] = rgb[s];
        sheet[d + 1] = rgb[s + 1];
        sheet[d + 2] = rgb[s + 2];
      }
    }
  }
  const out = path.resolve(TEMP, OUT);
  writePNG(out, sheet, (tw + gap) * N, th);
  console.log(`frames ${k0}..${k0 + (N - 1) * STEP} step ${STEP}, clip ${CLIP.join(',')} x${ZOOM}${sub} -> ${path.relative(TEMP, out)} (${(tw + gap) * N}x${th})`);
  if (B.logs.length) console.log('page messages:\n  ' + B.logs.join('\n  '));
} catch (e) {
  console.error('FAILED: ' + (e && e.stack ? e.stack : e));
  code = 1;
} finally {
  await rx.close();
  if (B) await B.close();
  await server.close();
}
process.exit(code);
