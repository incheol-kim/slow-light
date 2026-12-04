// Still frames of the page as PNGs, rendered by headless Edge on the high-performance GPU.
//
//   node tools/shot.mjs --t=<s>[,<s>...]|<from>:<to>:<step> [--w=1280] [--h=720] [--q="q=high"] --out=<folder under local-only/temp>
//                       [--sheet=<columns>] [--sub=<n>] [--shutter=<x>] [--jitter=0|1] [--bench=<frames>]
//
// Starts its own Vite dev server on port 5199, opens the page at ?w=&h=&<q> (canvas fixed to w x h,
// window the same size, device scale 1), and for every time calls renderFrame(t) and saves the canvas
// pixels (gl.readPixels) as <out>/t<time>.png. --sheet=N also writes <out>/sheet.png: the frames side
// by side, N to a row, in the order given. --t=shots takes the middle of every mark's stretch (src/film/film.js MARKS: the sections
// and the lyric lines); --t=starts a moment after every mark.
// --sub, --shutter, --jitter: each frame as the average of n sub-frames over a shutter window of x
// frames, with the sub-pixel jitter (1, the default) or without it (0) (renderFrame(t, { sub, shutter,
// jitter }) in src/main.js).
// --bench=N then renders N frames from the first time on (1/60 s apart, with the same sub-frames) and
// prints the time per frame (window.FR_LAST_MS).
import fs from 'node:fs';
import path from 'node:path';
import { arg, startServer, openBrowser, toRGB, writePNG, PORT, subArg } from './browser.mjs';
import { frameReceiver, readFrame } from './frame_reader.mjs';
import { TEMP } from './paths.mjs';

const W = Math.round(Number(arg('w', 1280)));
const H = Math.round(Number(arg('h', 720)));
const Q = arg('q', '').replace(/^[?&]/, '');
const OUT = arg('out');
const SHEET = Math.max(0, Math.round(Number(arg('sheet', 0))) || 0);
const BENCH = Math.max(0, Math.round(Number(arg('bench', 0))) || 0);
const SUB = subArg();
const TS = arg('t', '');
if (!TS || !OUT || !(W > 0 && H > 0) || SUB === false) {
  console.error('usage: node tools/shot.mjs --t=<s>[,<s>...]|shots|starts [--w=1280] [--h=720] [--q="q=high"] --out=<folder under local-only/temp> [--sheet=<columns>] [--sub=<n>] [--shutter=<x>] [--jitter=0|1] [--bench=<frames>]');
  process.exit(2);
}
const sub = SUB ? `, ${JSON.stringify(SUB)}` : '';
const out = path.resolve(TEMP, OUT);
fs.mkdirSync(out, { recursive: true });

const server = await startServer(PORT);
const rx = await frameReceiver();
let B = null;
let code = 0;
try {
  B = await openBrowser(`http://localhost:${PORT}/?w=${W}&h=${H}${Q ? '&' + Q : ''}#t=0`, { w: W, h: H });
  const info = await B.ev('window.FR_INFO()');
  if (info.width !== W || info.height !== H) throw new Error(`canvas is ${info.width}x${info.height}, wanted ${W}x${H}`);
  let times;
  if (TS === 'shots' || TS === 'starts') {
    const { MARKS } = await import('../src/film/film.js');
    const { DUR } = await import('../src/music.js');
    times = MARKS.map((m, i) => (TS === 'shots' ? (m.t + (i + 1 < MARKS.length ? MARKS[i + 1].t : DUR)) / 2 : m.t + 0.5));
  } else {
    // <from>:<to>:<step> is every step from from to to; else a list of times
    times = TS.split(',').flatMap((part) => {
      const r = part.split(':').map(Number);
      if (r.length !== 3) return [Number(part)];
      const out = [];
      for (let k = 0; r[0] + k * r[2] <= r[1] + 1e-9; k++) out.push(Math.round((r[0] + k * r[2]) * 1000) / 1000);
      return out;
    });
  }
  if (!times.length || times.some((t) => !Number.isFinite(t))) throw new Error(`--t: not times: ${TS}`);
  console.log(`${W}x${H}${Q ? ' ' + Q : ''} | GPU ${info.gpu}`);
  const tiles = [];
  for (const T of times) {
    const t = await B.ev(`renderFrame(${T}${sub})`, 120000);
    const ms = await B.ev('window.FR_LAST_MS');
    const img = await readFrame(B, rx, `t=${t}`);
    const rgb = toRGB(img.px);
    const file = path.join(out, `t${T.toFixed(2).padStart(6, '0')}.png`);
    writePNG(file, rgb, img.w, img.h);
    tiles.push(rgb);
    const shot = await B.ev(`window.FR_MARK(${T})`);
    console.log(`t=${t.toFixed(3)} ${shot} -> ${path.relative(TEMP, file)} (${ms.toFixed(0)} ms)`);
  }
  if (SHEET > 0) {
    const cols = Math.min(SHEET, tiles.length);
    const rows = Math.ceil(tiles.length / cols);
    const sheet = Buffer.alloc(cols * W * rows * H * 3);
    tiles.forEach((rgb, i) => {
      const x0 = (i % cols) * W;
      const y0 = Math.floor(i / cols) * H;
      for (let y = 0; y < H; y++) rgb.copy(sheet, ((y0 + y) * cols * W + x0) * 3, y * W * 3, (y + 1) * W * 3);
    });
    writePNG(path.join(out, 'sheet.png'), sheet, cols * W, rows * H);
    console.log(`sheet -> ${path.relative(TEMP, path.join(out, 'sheet.png'))} (${cols * W}x${rows * H})`);
  }
  if (BENCH > 0) {
    const r = await B.ev(`(async () => {
      const ms = [];
      for (let i = 0; i < ${BENCH}; i++) {
        await renderFrame(${times[0]} + i / 60${sub});
        ms.push(window.FR_LAST_MS);
      }
      ms.sort((x, y) => x - y);
      return { mean: ms.reduce((s, x) => s + x, 0) / ms.length, median: ms[ms.length >> 1], max: ms[ms.length - 1] };
    })()`, 600000);
    console.log(`bench: ${BENCH} frames from t=${times[0]}: mean ${r.mean.toFixed(2)} ms, median ${r.median.toFixed(2)} ms, max ${r.max.toFixed(2)} ms (state + draw + GPU finish)`);
  }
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
