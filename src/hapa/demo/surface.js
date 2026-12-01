/**
 * Which surface this page runs on (browser demo, WEB-05). The public GitHub Pages build sets
 * `VITE_HAPA_SURFACE=demo` (vite.demo.config.js); the local dev server and the packaged desktop app
 * keep their owner-backed adapters. On the demo surface the page never calls local owner routes
 * (Harbor, Mesh Avatar, Music Library, Harness), Electron IPC or desktop P2P: Red and the music are
 * bundled, and a Silicon Nexus opponent is reached only through the public demo relay.
 */
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

/** @type {'demo'|'local'} */
export const SURFACE = env.VITE_HAPA_SURFACE === 'demo' ? 'demo' : 'local';
export const IS_DEMO = SURFACE === 'demo';
/** The deployment base (`/hapa-verseUs-prototype/` on Pages, `/` locally). Always ends with `/`. */
export const BASE = env.BASE_URL ?? '/';
/** A bundled static asset beneath the base path (never an absolute owner route). */
export const assetUrl = (path) => `${BASE}${String(path).replace(/^\/+/, '')}`;
/** The build revision (set by the demo build from GITHUB_SHA / git). */
export const BUILD = { revision: env.VITE_HAPA_REVISION ?? 'dev', builtAt: env.VITE_HAPA_BUILT_AT ?? null };
/** The public Nexus relay origin for the demo (empty: not configured in this build). */
export const RELAY_URL = env.VITE_HAPA_RELAY_URL ?? '';
