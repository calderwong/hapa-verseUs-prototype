/**
 * Bundled Red renderer for the browser demo (RED-01/02/03).
 *
 * The demo ships the exact owner renderer: Harbor's RedPlayer puppet and Mesh Avatar's
 * `red-pose-art@2026-11-02.1` modules, byte-for-byte, plus one web rendition of the package's pose
 * art (`demo-media/red/`, exported by tools/hapa/export-demo-media.mjs with source digests). Nothing
 * here asks Harbor, Mesh Avatar, Builder or Nexus for anything.
 *
 * RedPlayer resolves its package against the site root (`new URL('/', location.href)`) and imports
 * owner modules by absolute path. Beneath a GitHub Pages project path neither holds, so:
 *  - absolute module imports are redirected by the page's import map (vite.demo.config.js);
 *  - `BundledRedPlayer.load` repeats RedPlayer.load with the bundled mount instead of the site root.
 *    Everything after loading (frames, expressions, idle, blink, gestures, disposal) is RedPlayer's.
 * Live speech is not part of the demo: Red renders, reacts and captions without a voice.
 */
import { assetUrl } from './surface.js';

export const RED_ROOT = assetUrl('red/');
export const RED_PACKAGE_URL = `${RED_ROOT}v1/avatar-package.json`;
/** The absolute owner module prefixes the page's import map redirects into the bundle. */
export const RED_IMPORT_PREFIXES = ['/app/', '/skill/', '/tools/', '/projects/'];

/** The bundled package descriptor (identity, renderer, web-rendition lineage). */
export async function bundledRedPackage(signal) {
  const r = await fetch(RED_PACKAGE_URL, { signal });
  if (!r.ok) throw Error(`bundled Red package unavailable (${r.status})`);
  return r.json();
}

/** A RedPlayer bound to the bundled package. */
export async function makeBundledRedPlayer(canvas) {
  const { RedPlayer } = await import(/* @vite-ignore */ `${RED_ROOT}puppet/red-player.mjs`);
  class BundledRedPlayer extends RedPlayer {
    async load() {
      try {
        const response = await fetch(RED_PACKAGE_URL);
        if (!response.ok) throw Error('Bundled Red package unavailable');
        const mod = (p) => import(/* @vite-ignore */ `${RED_ROOT}${p}`);
        const [contract, { ReferenceMorph }, { BlendedExpressionComposer }, { GestureMotion }, idle, speech] = await Promise.all([
          mod('skill/package.mjs'), mod('tools/preview/reference-morph-v8.mjs'), mod('app/expression-blend.mjs'), mod('app/gesture-motion.mjs'), mod('app/idle-motion.mjs'), mod('app/speech-motion.mjs')]);
        this.package = contract.validatePackage(await response.json());
        this.assertSupported = (plan) => contract.assertPlanSupported(this.package, plan);
        if (this.package.renderer !== 'red-pose-art-speech-v2-idle-v2') throw Error('Unsupported Red renderer');
        const resources = contract.resolveResources(this.package, new URL(RED_ROOT, location.href));
        const make = () => Object.assign(document.createElement('canvas'), { width: this.package.canvas[0], height: this.package.canvas[1] });
        [this.canvas.width, this.canvas.height] = this.package.canvas; this.faceCanvas = make(); this.bodyCanvas = make();
        this.face = await ReferenceMorph.load(this.faceCanvas, resources.face); if (this.disposed) return this.releaseRenderer();
        const manifest = await fetch(`${resources.face}expression-manifest.json`); if (!manifest.ok) throw Error('Expression map unavailable');
        this.composer = await BlendedExpressionComposer.load(this.face, await manifest.json(), resources.face, resources); if (this.disposed) return this.releaseRenderer();
        this.body = await GestureMotion.load(this.bodyCanvas, resources.body); if (this.disposed) return this.releaseRenderer();
        this.idleRenderer = new idle.IdleRenderer(this.canvas); this.idleClock = new idle.IdleClock(); this.naturalBlink = idle.naturalBlink;
        this.speechMotion = new speech.SpeechMotion(); this.articulation = new speech.SpeechArticulation(); this.speechFeatures = speech.speechFeatures;
        this.canvas.dataset.packageRevision = this.package.revision; this.canvas.dataset.renderer = this.package.renderer; this.last = performance.now(); this.frame(this.last);
      } catch (error) { this.releaseRenderer(); throw error; }
    }
  }
  return new BundledRedPlayer(canvas, { packageURL: RED_PACKAGE_URL, audioURL: (p) => p });
}
