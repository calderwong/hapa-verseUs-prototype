/**
 * The public browser demo build (GitHub Pages; WEB-01/04/05/06).
 *
 *   npx vite build --config vite.demo.config.js        → dist-demo/ (index.html is the game)
 *   npx vite preview --config vite.demo.config.js      → http://127.0.0.1:5201/hapa-verseUs-prototype/
 *
 * Differences from vite.config.js (the local dev host): no owner proxies, tokens or competition API;
 * the project base path; `demo-media/` (the exported Red rendition and Echo songs) as the public
 * directory; the engine resolved from the pinned distributable export `vendor/lumina-runtime/`
 * (byte-identical to the private fork's modules; tools/hapa/export-engine-runtime.mjs), so a clean
 * CI checkout without the private submodule builds the same page; and an import map that sends the
 * bundled Red renderer's absolute owner imports beneath the base path.
 */
import { defineConfig } from 'vite';
import { dirname, resolve, sep } from 'node:path';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync } from 'node:fs';

const ROOT = import.meta.dirname;
const BASE = process.env.HAPA_DEMO_BASE ?? '/hapa-verseUs-prototype/';
const revision = process.env.GITHUB_SHA ?? (() => { try { return execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch { return 'unknown'; } })();
const ENGINE = `${sep}vendor${sep}lumina${sep}`, EXPORT = `${sep}vendor${sep}lumina-runtime${sep}`;

/** `…/vendor/lumina/src/engine/…` → `…/vendor/lumina-runtime/src/engine/…` (the pinned export). */
const engineExport = {
  name: 'hapa-engine-export',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || !source.startsWith('.')) return null;
    const abs = resolve(dirname(importer), source);
    return abs.includes(ENGINE) ? abs.replace(ENGINE, EXPORT) : null;
  },
};

/** The page's import map for the bundled Red renderer (see src/hapa/demo/bundled-red.js). */
const redImportMap = {
  name: 'hapa-red-import-map',
  transformIndexHtml() {
    const imports = Object.fromEntries(['app', 'skill', 'tools', 'projects'].map((p) => [`/${p}/`, `${BASE}red/${p}/`]));
    return [{ tag: 'script', attrs: { type: 'importmap' }, children: JSON.stringify({ imports }), injectTo: 'head-prepend' }];
  },
};

/** The game page is the site root. */
const asIndex = {
  name: 'hapa-demo-index',
  apply: 'build',
  closeBundle() { const out = resolve(ROOT, 'dist-demo'); if (existsSync(resolve(out, 'demo.html'))) renameSync(resolve(out, 'demo.html'), resolve(out, 'index.html')); },
};

export default defineConfig({
  root: ROOT,
  base: BASE,
  publicDir: resolve(ROOT, 'demo-media'),
  plugins: [engineExport, redImportMap, asIndex],
  define: {
    'import.meta.env.VITE_HAPA_SURFACE': JSON.stringify('demo'),
    'import.meta.env.VITE_HAPA_REVISION': JSON.stringify(revision),
    'import.meta.env.VITE_HAPA_BUILT_AT': JSON.stringify(new Date().toISOString()),
    // the pinned Silicon Nexus public configuration (host public key + rendezvous topic; no secret)
    'import.meta.env.VITE_HAPA_NEXUS': JSON.stringify(existsSync(resolve(ROOT, 'demo-nexus.json')) ? readFileSync(resolve(ROOT, 'demo-nexus.json'), 'utf8') : ''),
  },
  preview: { host: '127.0.0.1', port: 5201, strictPort: true },
  build: {
    outDir: 'dist-demo',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: { demo: resolve(ROOT, 'demo.html'), meshFrame: resolve(ROOT, 'mesh-frame.html') } },
  },
});
