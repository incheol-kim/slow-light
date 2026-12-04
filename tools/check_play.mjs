// Checks the page as a viewer uses it (headless Edge, the sound muted): the pause screen, play by a
// click, the steps by line and by 5 s, pause, and the end card after the audio's end.
//
//   node tools/check_play.mjs [--url=<address>] [--shots=<folder under local-only/temp>]
//
// Prints PASS or FAIL for every check and ends with PASS or FAIL (exit 0 or 1). --shots saves
// screenshots of the whole page (the picture with the controls over it) there.
// Without --url it starts the dev server and checks the page there. With --url it checks the page at
// that address as it is: a built site (the one on GitHub Pages, or a build served from a folder), which
// plays the mp3 whatever lies in this folder.
import fs from 'node:fs';
import path from 'node:path';
import { arg, startServer, openBrowser, PORT, sleep } from './browser.mjs';
import { TEMP, ROOT } from './paths.mjs';
import { WAV_PATH } from '../src/audio.js';
import { MARK_STARTS } from '../src/film/film.js';
import { fmtTime } from '../src/controls.js';
import { VIDEO_END, CARD_TEXT } from '../src/card.js';
import { DUR } from '../src/music.js';

const SHOTS_DIR = arg('shots') ? path.resolve(TEMP, arg('shots')) : null;
const W = 1280;
const H = 720;
const results = [];
const check = (ok, line) => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${line}`);
};

const SITE = arg('url');
const server = SITE ? null : await startServer(PORT);
let B = null;
try {
  B = await openBrowser(SITE || `http://localhost:${PORT}/`, { w: W, h: H, extraArgs: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = () =>
    B.ev(`(() => {
      const a = document.getElementById('audio');
      return {
        time: a.currentTime, paused: a.paused, ended: a.ended, duration: a.duration,
        playing: document.body.classList.contains('playing'),
        hidden: document.getElementById('over').classList.contains('hide'),
        msg: document.getElementById('msg').textContent,
        label: document.getElementById('time').textContent,
        canvas: [document.getElementById('view').width, document.getElementById('view').height],
      };
    })()`);
  const shot = async (name) => {
    if (!SHOTS_DIR) return;
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const r = await B.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS_DIR, `${name}.png`), Buffer.from(r.data, 'base64'));
  };
  const click = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) await B.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  const key = async (code, k) => {
    for (const type of ['keyDown', 'keyUp']) await B.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: { Space: 32, Period: 190, Comma: 188, ArrowRight: 39, ArrowLeft: 37, Digit1: 49, Digit2: 50 }[code] });
  };

  let p = await page();
  check(p.msg === CARD_TEXT.title && !p.hidden && p.paused, `the first screen: "${p.msg}" over the picture, nothing playing`);
  const END = fmtTime(VIDEO_END);
  check(p.label === `0:00 / ${END}`, `the time: ${p.label}`);
  check(Math.abs(p.duration - DUR) < 0.2, `the audio's length: ${p.duration} s`);
  // the recording itself where this copy of the repository has it, else the mp3
  const hasWav = !SITE && fs.existsSync(path.join(ROOT, WAV_PATH));
  const sound = (await B.ev('window.FR_INFO()')).audio;
  check(sound === (hasWav ? path.basename(WAV_PATH) : 'slow-light.mp3'), `the sound file: ${sound} (${SITE ? 'a built site' : hasWav ? 'the WAV is here' : 'no WAV here'})`);
  check(p.canvas[0] / p.canvas[1] > 1.77 && p.canvas[0] / p.canvas[1] < 1.78, `the canvas: ${p.canvas.join('x')}`);
  await shot('first');

  await click(W / 2, H / 2);
  await sleep(2600);
  p = await page();
  check(!p.paused && p.playing && p.hidden && p.time > 1.5 && p.time < 4, `a click in the middle plays: ${p.time.toFixed(2)} s after 2.6 s`);
  const calls = await B.ev('window.FR_INFO().calls');
  check(calls > 8, `the picture is drawn (${calls} draw calls a frame)`);

  await key('Period', '.');
  await sleep(700);
  p = await page();
  check(p.time >= MARK_STARTS[0] && p.time < MARK_STARTS[0] + 2.5 && !p.paused, `period goes to the next line (${MARK_STARTS[0]} s): ${p.time.toFixed(2)} s`);
  await shot('playing');

  await key('ArrowRight', 'ArrowRight');
  await sleep(500);
  const after = await page();
  check(after.time > p.time + 4 && after.time < p.time + 7, `the right arrow goes 5 s on: ${p.time.toFixed(2)} -> ${after.time.toFixed(2)} s`);

  await key('Space', ' ');
  await sleep(900);
  p = await page();
  check(p.paused && !p.playing && !p.hidden && p.msg === 'Paused', `space pauses: "${p.msg}"`);
  await shot('paused');

  // to just before the audio's end, then play through the end card
  await B.ev(`document.getElementById('audio').currentTime = ${DUR - 1.2}`);
  await sleep(400);
  await key('Space', ' ');
  await sleep(3200);
  p = await page();
  const secs = (l) => { const m = l.split(' / ')[0].split(':'); return Number(m[0]) * 60 + Number(m[1]); };
  check(p.ended && p.playing && secs(p.label) >= Math.floor(DUR) && secs(p.label) < VIDEO_END - 1, `after the audio's end the end card runs: ${p.label}`);
  await shot('card');
  await sleep(5200);
  p = await page();
  check(!p.playing && !p.hidden && p.msg === CARD_TEXT.title && p.label === `${END} / ${END}`, `at the video's end (${VIDEO_END} s) the page stops: "${p.msg}", ${p.label}`);

  const bad = B.logs.filter((l) => l.startsWith('error:') || l.startsWith('exception:'));
  check(!bad.length, `no error on the page${bad.length ? ':\n  ' + bad.join('\n  ') : ''}`);
  if (B.logs.length) console.log('page messages:\n  ' + B.logs.join('\n  '));
} catch (e) {
  check(false, `the check itself failed: ${e && e.stack ? e.stack : e}`);
  if (B && B.logs.length) console.log('page messages:\n  ' + B.logs.join('\n  '));
} finally {
  if (B) await B.close();
  if (server) await server.close();
}
const ok = results.length > 0 && results.every(Boolean);
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
