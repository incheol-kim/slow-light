// The stage's fit in the window and the notice for a lost picture. Pure: no DOM and no WebGL.

const STAGE_ASPECT = 16 / 9;

// The largest box of the given aspect (16:9 unless asked) inside the window (winW x winH CSS pixels),
// centred. It is chosen in whole device pixels, size and offset (pxW x pxH, the canvas pixels), and
// the CSS box is derived from them (cssW/cssH/left/top = device pixels / dpr), so the canvas maps 1:1
// onto device pixels at any dpr (150 % Windows scaling included) and is never resampled.
export function fitStage(winW, winH, dpr = 1, aspect = STAGE_ASPECT) {
  const r = dpr > 0 ? dpr : 1;
  // the window in device pixels (a CSS size times dpr can end in .5: the window has the whole part)
  const W = Math.max(1, Math.floor(Math.max(1, winW) * r + 1e-6));
  const H = Math.max(1, Math.floor(Math.max(1, winH) * r + 1e-6));
  let pxW;
  let pxH;
  if (W / H > aspect) {
    pxH = H;
    pxW = Math.max(1, Math.min(W, Math.round(H * aspect)));
  } else {
    pxW = W;
    pxH = Math.max(1, Math.min(H, Math.round(W / aspect)));
  }
  const x = Math.floor((W - pxW) / 2);
  const y = Math.floor((H - pxH) / 2);
  return { cssW: pxW / r, cssH: pxH / r, left: x / r, top: y / r, pxW, pxH };
}

const gpuName = (s) => String(s || '').trim() || 'unknown';

// the message for a lost WebGL context (the GPU dropped the page, often for lack of memory)
export function lostNotice(rendererString) {
  return `The graphics device lost this page\u2019s picture (WebGL context lost, GPU: ${gpuName(rendererString)}). Please reload the page.`;
}
