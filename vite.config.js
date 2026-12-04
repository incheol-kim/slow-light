import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Folders that are not part of the page: the source material, the plan, the Python environment of the
// analysis tools, and everything that is not published (local-only/: scratch, the exported videos).
// The dev server's file watcher would otherwise crawl them on start. (The dev server still serves a
// file of them that is asked for by name: the page plays resources/Slow Light.wav where it is there,
// src/audio.js.)
const NOT_PAGE = ['resources', 'plan', 'local-only', '.venv'];
const norm = (p) => (process.platform === 'win32' ? p.replace(/\\/g, '/').toLowerCase() : p);
const notPageDirs = NOT_PAGE.map((d) => norm(path.join(ROOT, d)));
const isNotPage = (p) => {
  const n = norm(p);
  return notPageDirs.some((d) => n === d || n.startsWith(d + '/'));
};

export default defineConfig({
  root: '.',
  publicDir: 'assets', // served under the base path (the root on the dev server); the build copies it there
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: [isNotPage] },
  },
  build: { outDir: 'local-only/temp/dist', emptyOutDir: true },
});
