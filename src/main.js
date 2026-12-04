// Page: chooses the sound file (the recording itself where the dev server has it, else the mp3:
// src/audio.js), loads the face of the page's own text (the pause screen), makes the renderer, draws the
// frame for the audio's time, and offers the address options.
// The page's time: the picture to the audio's end (DUR, 227.08 s), then the end card (src/card.js): the
// screen is black and the title with its credit lines comes and goes in ivory, in the piece's own
// letters (src/film/endcard.js), the page's clock running the card's 5.0 s on its own (the audio has ended); it stops at the video's end (VIDEO_END,
// 232.08 s). Playing after the end plays from the start.
// The playback controls (src/ui.js over the canvas, src/controls.js): a tap, a click or space plays
// or pauses; a double tap on the left or right third or the arrows seek 5 s; comma and period step to
// the line before or after; the pause screen's timeline jumps.
//   #t=<s>        still frame at that time, with no pause screen; playing or seeking goes on from there
//   ?w=&h=        fixed canvas size in pixels (the stage is then that size, not 16:9)
//   ?hud=1        frames per second, the GPU's name, the place in the song
//   ?thumb=1      the thumbnail for the video instead of the film (src/film/thumbnail.js; use it with
//                 #t=0, as tools/thumbnail.mjs does)
//   ?specimen=<n> a sheet of the piece's letters instead of the film (src/film/specimen.js), with
//                 &weight= &build= &style=flat|round &tracking= &mono=1 &bloom= &veil= &gain= &blend=
// window.renderFrame(t) draws time t and resolves when the GPU has finished; then FR_READY is true.
// window.renderFrame(t, { sub, shutter, jitter }) draws the frame at t as the average of sub
// sub-frames (a whole number, 1 by default) over a shutter window of shutter frames at 60 fps (0 to
// 1, 0 by default) that opens forward from t and stops short of the cuts (src/subframes.js), each
// shifted by a sub-pixel jitter while jitter is true, the default (renderer.js renderAveraged); sub 1
// with shutter 0 is renderFrame(t).
// window.FR_INFO() says what the page draws with: the canvas, the GPU, the sub-frames of the frame
// drawn last, and the name of the sound file it plays. window.FR_MARK(t) names the place in the song at t.
import { DUR } from './music.js';
import { createClock } from './clock.js';
import { CARD_LEN, CARD_TEXT, CARD_INK_RGB, PAGE_FONT, VIDEO_END } from './card.js';
import { SEEK, END_GAP, seekTarget, seekRun, noteStep, seekText, inAudio } from './controls.js';
import { createUI } from './ui.js';
import { clampT, frameState, cutTimes, MARKS, MARK_STARTS, markAt, FIELDS } from './film/film.js';
import { specimenState } from './film/specimen.js';
import { thumbnailState } from './film/thumbnail.js';
import { FPS, subFrameTimes, jittersFor, averagingBytes } from './subframes.js';
import { fitStage, lostNotice } from './stage.js';
import { assetUrl } from './base.js';
import { soundToPlay } from './audio.js';
import { createRenderer } from './renderer.js';

const $ = (id) => document.getElementById(id);
const audio = $('audio');
const canvas = $('view');
const notice = $('notice');
const controls = $('controls'); // the playback controls' box over the canvas (src/ui.js)

const q = new URLSearchParams(location.search);
const intParam = (k) => {
  const v = Math.round(Number(q.get(k)));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 16384) : 0;
};
const numParam = (k) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : undefined);
const opts = {
  w: intParam('w'),
  h: intParam('h'),
  hud: q.get('hud') === '1',
  thumb: q.get('thumb') === '1',
  specimen: q.has('specimen')
    ? { sheet: Number(q.get('specimen')) || 0, weight: numParam('weight'), style: q.get('style') || undefined, tracking: numParam('tracking'), mono: q.get('mono') === '1', bloom: numParam('bloom'), veil: numParam('veil'), gain: numParam('gain'), blend: q.get('blend') || undefined, build: q.get('build') || undefined }
    : null,
};
const fixedSize = opts.w > 0 && opts.h > 0;

// #t=<seconds> -> a time (clampT turns anything odd into a valid one), or null for playback
function hashT() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  return h.has('t') ? clampT(parseFloat(h.get('t'))) : null;
}

// text into an element, with any http(s) address in it as a link and a line break for each newline
function setText(el, text) {
  const box = document.createElement('span');
  for (const part of String(text).split(/(https?:\/\/\S+|\n)/)) {
    if (part === '\n') {
      box.append(document.createElement('br'));
    } else if (/^https?:\/\//.test(part)) {
      const a = document.createElement('a');
      a.href = part;
      a.textContent = part;
      a.style.cssText = 'color:#ffd27a;word-break:break-all;';
      box.append(a);
    } else if (part) {
      box.append(part);
    }
  }
  el.replaceChildren(box);
}

// a message over everything, in the page's plain text face (index.html #notice)
function showFatal(msg) {
  setText(notice, msg);
  notice.classList.remove('status');
  notice.style.display = 'flex';
}

// the loading notice, in the page's face and the end card's ivory (index.html #notice.status)
notice.style.setProperty('--ink', CARD_INK_RGB.join(' '));
function showStatus(text) {
  const line = document.createElement('span');
  line.className = 'line';
  line.textContent = text;
  notice.replaceChildren(line);
  notice.classList.add('status');
  notice.style.display = 'flex';
}

function overlay(css) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:20;pointer-events:none;font:13px/1.45 system-ui,sans-serif;color:#fff;' + css;
  document.body.appendChild(el);
  return el;
}

// a message over the picture for a few seconds (or until clicked when sticky)
function banner(msg, sticky) {
  const el = overlay(
    'top:12px;left:50%;transform:translateX(-50%);max-width:min(880px,92vw);padding:10px 14px;' +
      'background:rgba(20,18,16,.88);border-radius:6px;pointer-events:auto;cursor:pointer;',
  );
  setText(el, msg);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    el.remove();
  });
  if (!sticky) setTimeout(() => el.remove(), 6000);
  return el;
}

function audioFailed() {
  const err = audio.error;
  banner(`Could not load the audio file (${audio.currentSrc || audio.src}${err ? `, code ${err.code}` : ''})`, true);
}

// The face of the page's own text (card.js PAGE_FONT; assets/fonts/<file>): made a FontFace and added
// to document.fonts, so the pause screen's centre line is set in it. Nothing in the canvas uses it.
// -> null when it is there; else the problem (the pause screen then takes the browser's fallback face).
async function loadFont() {
  const f = PAGE_FONT;
  const file = `fonts/${f.file}`;
  try {
    const r = await fetch(assetUrl(file));
    if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(`not there (HTTP ${r.status})`);
    const face = new FontFace(f.family, await r.arrayBuffer(), { weight: '300 700', style: f.style });
    await face.load();
    document.fonts.add(face);
    return null;
  } catch (e) {
    return `the pause screen's font (${f.family}, assets/${file}) could not be loaded: ${e.message}`;
  }
}

async function start() {
  if (location.protocol === 'file:') return; // index.html already says how to open the page
  // the sound: the recording itself where it lies beside the page on the dev server, else the mp3 that
  // index.html names
  const env = import.meta.env || {};
  const wav = await soundToPlay({
    dev: !!env.DEV,
    base: env.BASE_URL || '/',
    probe: async (url) => {
      const r = await fetch(url, { method: 'HEAD' });
      return { status: r.status, type: r.headers.get('content-type') };
    },
  });
  if (wav) {
    audio.src = wav;
    audio.load();
  }
  if (audio.error) audioFailed();
  else audio.addEventListener('error', audioFailed);

  showStatus('Loading…');
  const fontProblem = await loadFont();
  if (fontProblem) {
    console.warn(fontProblem);
    banner(`The pause screen’s font could not be loaded, so its text is in the browser’s default font:\n${fontProblem}`, true);
  }
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  let R;
  try {
    R = createRenderer(canvas);
    for (const [name, data] of Object.entries(FIELDS)) R.setField(name, data);
  } catch (e) {
    showFatal(`Cannot draw with WebGL2: ${e.message}`);
    throw e;
  }
  const gpuName = R.info().gpu;
  if (q.get('debug') === '1') window.FR_R = R;

  let lost = false;
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    showFatal(lostNotice(gpuName));
  });

  // ---- layout: 16:9 stage letterboxed in the window, size and place in whole device pixels (the
  // CSS box is derived from them, so the canvas is shown 1:1 at any Windows scaling)
  let still = hashT();
  let dirty = true;
  let aspect = 16 / 9;
  function layout() {
    const dpr = window.devicePixelRatio || 1;
    const s = fixedSize
      ? fitStage(window.innerWidth, window.innerHeight, 1, opts.w / opts.h)
      : fitStage(window.innerWidth, window.innerHeight, dpr);
    const box = { position: 'absolute', left: `${s.left}px`, top: `${s.top}px`, width: `${s.cssW}px`, height: `${s.cssH}px` };
    Object.assign(canvas.style, box, { aspectRatio: 'auto' });
    const w = fixedSize ? opts.w : s.pxW;
    const h = fixedSize ? opts.h : s.pxH;
    R.resize(w, h);
    aspect = w / h;
    Object.assign(controls.style, box);
    controls.style.setProperty('--u', (s.cssH / 1080).toFixed(4));
    dirty = true;
  }
  window.addEventListener('resize', layout);
  // a change of Windows scaling or a move to another monitor changes devicePixelRatio
  (function watchDpr() {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', () => {
      layout();
      watchDpr();
    }, { once: true });
  })();
  layout();

  // ---- clock: the audio position, then the page's own time through the end card
  const clock = createClock(DUR, CARD_LEN);

  // the frame at a time: the film's, or a sheet of the letters
  const stateAt = opts.specimen ? (t) => specimenState(t, aspect, opts.specimen) : opts.thumb ? () => thumbnailState(aspect) : (t) => frameState(t, aspect);

  // ---- sub-frames (renderFrame's { sub, shutter, jitter }): never across the cuts. PLAIN, one at the
  // frame's own time, is how the page draws everything else
  const cuts = cutTimes();
  const PLAIN = { sub: 1, shutter: 0, jitter: true };
  let stillSub = PLAIN;
  let drawnSub = PLAIN;

  let drawnT = -1;
  let frames = 0;
  let cpuMs = 0;
  function draw(t, o = PLAIN) {
    const t0 = performance.now();
    const ts = subFrameTimes(t, o.sub, FPS, o.shutter, cuts);
    if (ts.length === 1) R.render(stateAt(ts[0]));
    else R.renderAveraged(ts.map(stateAt), jittersFor(ts.length, o.jitter));
    cpuMs += performance.now() - t0;
    frames++;
    drawnT = t;
    drawnSub = o;
    dirty = false;
  }

  // ---- HUD
  const hud = opts.hud ? overlay('left:8px;bottom:8px;padding:4px 8px;background:rgba(0,0,0,.6);font-family:ui-monospace,monospace;white-space:pre;') : null;
  let hudFrames = 0;
  let hudCpu = 0;
  let hudLast = performance.now();
  function updateHud(now) {
    if (!hud || now - hudLast < 500) return;
    const df = frames - hudFrames;
    const fps = (df * 1000) / (now - hudLast);
    const ms = df ? (cpuMs - hudCpu) / df : 0;
    const i = R.info();
    hud.textContent =
      `${fps.toFixed(1)} fps  ${ms.toFixed(2)} ms cpu  t=${drawnT.toFixed(3)}  ${MARKS[markAt(drawnT)].name}\n` +
      `${i.width}x${i.height}  ${i.calls} draws  ${i.strokes} strokes\n` +
      i.gpu;
    hudFrames = frames;
    hudCpu = cpuMs;
    hudLast = now;
  }

  function tick(now) {
    if (lost) {
      if (hud) hud.remove();
      return;
    }
    const t = pageT(now);
    if (t !== drawnT || dirty) draw(t, still === null ? PLAIN : stillSub);
    syncControls(t);
    updateHud(now);
    requestAnimationFrame(tick);
  }

  window.addEventListener('hashchange', () => {
    clock.reset();
    still = hashT();
    if (still !== null && !audio.paused) audio.pause(); // a still has no sound running under it
    stillSub = PLAIN;
    dirty = true;
  });

  // ---- playback. The page's time: a still's, else the end card's clock after the audio, else the
  // audio's position (one chosen before the audio has its metadata is held until it takes it: some
  // phones load none before the first play)
  let want = null;
  const audioPos = () => (want !== null && audio.readyState < 1 ? want : audio.currentTime);
  audio.addEventListener('loadedmetadata', () => {
    if (want !== null) audio.currentTime = want;
  });
  audio.addEventListener('seeked', () => {
    want = null;
  });
  function setAudio(t) {
    want = t;
    try {
      audio.currentTime = t;
    } catch {
      // taken on loadedmetadata
    }
  }
  function pageT(now = performance.now()) {
    return still !== null ? still : clampT(clock.read({ time: audioPos(), paused: audio.paused, ended: audio.ended }, now));
  }
  const playing = () => still === null && (clock.inCard() ? clock.running() : !audio.paused);
  // a play interrupted by a pause (a quick seek into the end card) rejects with AbortError: not a failure
  const play = () =>
    audio.play().catch((e) => {
      if (e.name !== 'AbortError') banner(`Could not play the audio: ${e.message}`);
    });

  // to t (0 .. VIDEO_END - END_GAP), leaving a still: in the audio its position, playing on if the
  // page played; in the end card the clock from t without sound, running if the page played
  function goTo(t) {
    const to = Math.min(Math.max(t, 0), VIDEO_END - END_GAP);
    const run = playing();
    still = null;
    if (inAudio(to, DUR, audio.duration)) {
      clock.reset();
      setAudio(to);
      if (run && audio.paused) play();
      else if (!run && !audio.paused) audio.pause();
    } else {
      audio.pause();
      setAudio(audio.duration || DUR);
      clock.startAt(to, performance.now(), !run);
    }
    dirty = true;
  }

  // play / pause; after the end, from the start; a still, from its time
  function toggle() {
    if (clock.atEnd()) goTo(0);
    else if (still !== null) goTo(still);
    if (clock.toggle(performance.now())) return; // in the end card: its own clock
    if (audio.paused) play();
    else audio.pause();
  }
  function seekTo(t) {
    goTo(t);
    if (!playing()) ui.setMessage('Paused');
  }
  // 5 s back or on; the bubble says how far a run of them went
  const runs = seekRun();
  function seekBy(dir) {
    const cur = pageT();
    const to = seekTarget(cur, dir * SEEK, VIDEO_END);
    if (to !== cur) seekTo(to);
    ui.flash(seekText(dir, Math.round(runs.add(dir, to - cur, performance.now() / 1000))), dir < 0 ? 'L' : 'R');
  }
  // to the line before or after (controls.js noteStep over the marks' starts)
  function stepMark(dir) {
    const to = noteStep(MARK_STARTS, pageT(), dir, playing());
    if (!to) return;
    seekTo(to.t);
    const name = MARKS[to.i + 1].name;
    ui.flash(dir < 0 ? `« ${name}` : `${name} »`, dir < 0 ? 'L' : 'R');
  }

  const ui = createUI({
    stage: controls, onToggle: toggle, onSeek: seekBy, onSeekTo: seekTo, onNote: stepMark,
    getState: () => ({ playing: playing() }),
  });
  // the controls at the page's time t: no pause screen over a still (#t=, renderFrame: the tools'
  // path); else it shows while nothing plays, with the title on the untouched first screen and at the
  // very end, "Paused" otherwise; the timeline follows t
  function syncControls(t) {
    ui.showTime(t);
    if (still !== null) return ui.setExporting();
    const p = playing();
    if (ui.setPlaying(p) && !p) ui.setMessage(t > 0.1 && !clock.atEnd() ? 'Paused' : CARD_TEXT.title);
  }

  // ---- stills for tools/shot.mjs and the video export. A lost context draws nothing, so then
  // renderFrame rejects (an exporter would otherwise write black frames); so it does for sub-frames it
  // is not given right, leaving the page as it was.
  const lostError = () => new Error(`the WebGL context is lost (GPU: ${gpuName}): no frame was drawn`);
  window.renderFrame = async (t, { sub = 1, shutter = 0, jitter = true } = {}) => {
    if (lost || R.lost()) throw lostError();
    if (!(Number.isInteger(sub) && sub >= 1)) throw new Error(`renderFrame: sub is a whole number of sub-frames, 1 or more (not ${JSON.stringify(sub)})`);
    if (!(typeof shutter === 'number' && shutter >= 0 && shutter <= 1)) throw new Error(`renderFrame: shutter is a part of one frame, 0 to 1 (not ${JSON.stringify(shutter)})`);
    if (typeof jitter !== 'boolean') throw new Error(`renderFrame: jitter is true or false (not ${JSON.stringify(jitter)})`);
    const t0 = performance.now();
    clock.reset();
    const at = clampT(Number(t));
    const o = sub === 1 && shutter === 0 && jitter ? PLAIN : { sub, shutter, jitter };
    draw(at, o);
    still = at;
    stillSub = o;
    syncControls(still); // no pause screen, at once
    R.finish();
    if (R.lost()) throw lostError();
    window.FR_LAST_MS = performance.now() - t0; // state + draw + GPU finish (tools/shot.mjs --bench)
    return still;
  };
  window.FR_INFO = () => {
    const i = R.info();
    return {
      ...i,
      memory: { subframes: averagingBytes(i.averaging) },
      sub: drawnSub.sub,
      shutter: drawnSub.shutter,
      jitter: drawnSub.jitter,
      audio: decodeURIComponent((audio.currentSrc || audio.src).split('/').pop()),
    };
  };
  // the place in the song at a time, for the tools
  window.FR_MARK = (t) => (clampT(Number(t)) >= DUR ? 'card' : MARKS[markAt(clampT(Number(t)))].name);

  // every program compiled before the first frame, so playback never stalls where something first appears
  const firstT = still === null ? 0 : still;
  R.warm(stateAt(firstT));
  draw(firstT);
  syncControls(firstT);
  R.finish();
  const err = R.error();
  if (err) console.error(`WebGL error 0x${err.toString(16)} while getting ready`);
  notice.style.display = 'none';
  window.FR_READY = true;
  requestAnimationFrame(tick);
}

start().catch((e) => console.error(e));
