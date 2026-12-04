// The page's addresses under the site's base path. The dev server serves the page at the site's root
// ('/'); a site such as GitHub Pages serves it under the repository's name (built with
// vite build --base=/<name>/), where nothing of the page is at the root. Vite gives the base it was
// started or built with as import.meta.env.BASE_URL; outside Vite (Node's tests) there is none, and the
// base is '/'.
const VITE_BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

// path: a file of assets/ (Vite serves that folder at the base: vite.config.js publicDir), as
// 'music.json' -> its address under base (/<name>/music.json on such a site).
// A path from the root, a whole URL or an empty one is refused: it would not be under the base.
export function assetUrl(path, base = VITE_BASE) {
  if (typeof path !== 'string' || path === '' || path.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(path)) {
    throw new Error(`assetUrl: not a file of assets/: ${JSON.stringify(path)}`);
  }
  return (base.endsWith('/') ? base : `${base}/`) + path;
}
