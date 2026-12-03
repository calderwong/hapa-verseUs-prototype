/**
 * The browser demo entry (GitHub Pages; docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md).
 * The same game as versus.html with the demo surface: bundled Red and Echo music, no local owners,
 * no desktop host, no development presets. A missing WebGL 2 says so instead of failing silently.
 */
import '@fontsource/cinzel/600.css';
import '@fontsource/crimson-pro/400.css';
import '@fontsource/pixelify-sans/400.css';
import { BUILD } from './hapa/demo/surface.js';

const root = document.getElementById('app');
function unsupported(why) {
  root.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'card-sheet setup demo-unsupported';
  box.innerHTML = '<h1>Hapa Versus</h1><p class="lede"></p><p class="small dim">Try a current desktop Chrome, Edge, Firefox or Safari with hardware acceleration turned on.</p>';
  box.querySelector('.lede').textContent = why;
  root.append(box);
}
const gl = (() => { try { return document.createElement('canvas').getContext('webgl2'); } catch { return null; } })();
if (!gl) unsupported('This browser could not start WebGL 2, which the 3D board needs.');
else {
  const { VersusApp } = await import('./hapa/presentation/app.js');
  const { resolveLaunch } = await import('./hapa/presentation/dev-preset.js');
  // no saved development preset on the public page: the lobby always opens on the demo defaults
  const launch = resolveLaunch('', null);
  const app = new VersusApp(root, { launch });
  const { mountNexusActivity } = await import('./hapa/demo/demo-ui.js');
  app.nexusActivity = mountNexusActivity(app, app.nexusApi(), document.querySelector('.demo-header'));
  if (new URLSearchParams(location.search).has('debug')) window.__versus = app;
  document.documentElement.dataset.build = BUILD.revision;
}
