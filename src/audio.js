// Which sound file the page plays. The song as it was recorded is a WAV, resources/Slow Light.wav, and
// lies only in the author's own copy of the repository; the mp3 made of it, assets/slow-light.mp3, is in
// every copy and in a built site, and index.html names it. Where the page runs on the dev server it
// asks whether the WAV is there beside it and plays that; where it is not there, cannot be asked for, or
// the page is a built site, it plays the mp3. Pure but for the probe the caller gives.

export const WAV_PATH = 'resources/Slow Light.wav';

// the WAV's address under the page's base path (src/base.js)
export function wavUrl(base = '/') {
  return (base.endsWith('/') ? base : `${base}/`) + WAV_PATH.split('/').map(encodeURIComponent).join('/');
}

// Is the answer to a request for a sound file that file? A dev server answers a file that is not
// there with the page itself (200, text/html); a static site with 404.
export function isSound(status, contentType) {
  return status >= 200 && status < 300 && /^audio\//i.test(contentType || '');
}

// The address to play instead of index.html's mp3, or null to keep the mp3.
//   dev: is this the dev server (a built site holds only assets/, so it is not even asked: a request
//   that fails would only be noise in a visitor's console); base: the page's base path;
//   probe(url) -> Promise<{ status, type }>: the answer's status and content type.
export async function soundToPlay({ dev, base = '/', probe }) {
  if (!dev) return null;
  const url = wavUrl(base);
  try {
    const r = await probe(url);
    return isSound(r.status, r.type) ? url : null;
  } catch {
    return null;
  }
}
