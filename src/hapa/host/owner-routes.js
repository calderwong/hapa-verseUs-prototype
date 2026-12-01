/**
 * The optional owner routes the game page uses, shared by both hosts (electron-desktop-v1 §5):
 * the Vite dev/preview server (http-proxy) and the packaged desktop app (its `app://versus/`
 * protocol handler). One table, so the two hosts cannot drift into different authority.
 *
 * Node-only host code. Each owner listens on loopback; its bearer token is read server-side from
 * the token file the owner writes and is never handed to page code. An owner that is not
 * configured or not running leaves its feature unavailable; the game stays playable.
 */
import { readFileSync } from 'node:fs';

/** Harbor (Red's renderer package, puppet modules and voiced utterances). Harbor takes no query strings. */
export const HARBOR_PATHS = ['/v1', '/capabilities', '/app', '/skill', '/projects', '/assets', '/puppet', '/core', '/tools/preview'];
/** Only the three participant-game operations of the Harness, never the rest of its API. */
export const HARNESS_ROUTE = /^\/harness\/game-(decision|decision-cancel|status)$/;
/** Separate explicit owner, only metadata session and scoped game operations. */
export const HARNESS_MEMORY_ROUTE = /^\/harness-memory\/game-(role-open|role-close|role-decision|role-result|role-review|role-review-result|role-review-cancel|role-memory|role-memory-step|decision-cancel|status)$/;
/**
 * Mesh Avatar's own player node (Falka, Leo, Thor): read-only player files of the named Avatars only, under
 * `/mesh/apps/player/<dir>/…` on the page, `/apps/player/<dir>/…` at the owner. No other owner route.
 */
export const MESH_PLAYERS = ['falka', 'leo', 'thor'];
const MESH_ROUTE = new RegExp(`^/mesh(/apps/player/(?:${MESH_PLAYERS.join('|')})/[A-Za-z0-9_./-]+)$`);
/** Music libraries by name: the human seat's (`cj`) and Red's (`red`); only their peer routes. */
export const MUSIC_LIBRARIES = ['cj', 'red'];

/**
 * Match a page path to an owner route.
 * @param {string} pathname
 * @returns {{ owner: 'harbor'|'harness'|'harnessMemory'|'music'|'mesh', library?: string, path: string } | null} the owner and the path to request there
 */
export function matchOwnerRoute(pathname) {
  if (HARBOR_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return { owner: 'harbor', path: pathname };
  const mesh = MESH_ROUTE.exec(pathname);
  if (mesh) return mesh[1].split('/').some((s) => s.startsWith('.')) ? null : { owner: 'mesh', path: mesh[1] };
  if (HARNESS_MEMORY_ROUTE.test(pathname)) return { owner: 'harnessMemory', path: pathname.replace(/^\/harness-memory\//, '/v1/harness/') };
  if (HARNESS_ROUTE.test(pathname)) return { owner: 'harness', path: pathname.replace(/^\/harness\//, '/v1/harness/') };
  for (const name of MUSIC_LIBRARIES) {
    const pre = `/music/${name}/`;
    if (pathname.startsWith(pre)) return { owner: 'music', library: name, path: `/api/peer/${pathname.slice(pre.length)}` };
  }
  return null;
}

export const readToken = (file) => { if (!file) return null; try { return readFileSync(file, 'utf8').trim() || null; } catch { return null; } };

/** Only loopback owner URLs are accepted: a host adapter is not a general proxy. */
export function loopbackUrl(u) {
  try {
    const url = new URL(u);
    return (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) ? url.origin : null;
  } catch { return null; }
}

/**
 * Resolve an owner's endpoint from a configuration object of the shape
 * `{ harbor: { url, tokenFile }, harness: { url, tokenFile }, harnessMemory?: { url, tokenFile }, mesh: { url }, music: { cj: { url, tokenFile }, red: {...} } }`.
 * @returns {{ url: string, token: string | null } | null}
 */
export function ownerEndpoint(config, route) {
  const entry = route.owner === 'music' ? config?.music?.[route.library] : config?.[route.owner];
  const origin = entry && loopbackUrl(entry.url);
  if (!origin) return null;
  return { url: origin, token: readToken(entry.tokenFile) };
}
