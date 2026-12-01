/**
 * Silicon Nexus demo protocol (NEX-02/03/06, TEL-02/06) — shared by the Nexus host and the browser.
 *
 * Calder's Silicon Nexus offers explicitly admitted local agents to public browser visitors through
 * a narrow HTTPS session service. Availability is never one green light: connectivity (the host
 * answered now), willingness (its policy accepts games), agent/model readiness, compatibility (same
 * protocol and rules) and capacity (a free slot) are separate facts, and only a fresh signed offer
 * fetched from the host itself counts as "available". A rendezvous pointer (where the host can be
 * reached) is not availability; neither is an old offer.
 *
 * Offers and pointers are signed by the host's ECDSA P-256 key (WebCrypto in both Node and browsers);
 * the demo build pins the public key, so a forged pointer or offer is ignored.
 */
export const NEXUS_PROTOCOL = 'hapa.versus.nexus-demo/1';
export const OFFER_SCHEMA = 'hapa.versus.nexus-offer/1';
export const POINTER_SCHEMA = 'hapa.versus.nexus-pointer/1';
export const HEARTBEAT_MS = 10_000;
export const OFFER_TTL_MS = 30_000;
export const RECONNECT_GRACE_MS = 60_000;

/** NEX-02 display states, each with the words the lobby shows. */
export const STATUS = Object.freeze({
  checking: 'Checking…',
  unavailable: 'Nexus status unavailable',
  'not-connected': 'Not connected',
  'not-accepting': 'Online — not accepting games',
  'not-ready': 'Starting — not ready',
  incompatible: 'Online — this page is a different version',
  busy: 'Busy',
  available: 'Available',
  draining: 'Draining — finishing its current game',
  error: 'Error',
});

/** Canonical JSON (sorted object keys) for signing and hashing. */
export const canonical = (value) => JSON.stringify(value, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const utf8 = (s) => new TextEncoder().encode(s);
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };

/** Sign a record (its `sig` field excluded). */
export async function signRecord(record, privateKey) {
  const { sig: _drop, ...body } = record;
  const sig = await globalThis.crypto.subtle.sign(SIG, privateKey, utf8(canonical(body)));
  return { ...body, sig: b64u(sig) };
}

/** Verify a signed record against a pinned public JWK. Never throws: returns false on any problem. */
export async function verifyRecord(record, publicJwk) {
  try {
    if (!record?.sig || !publicJwk) return false;
    const key = await globalThis.crypto.subtle.importKey('jwk', publicJwk, ALG, false, ['verify']);
    const { sig, ...body } = record;
    return await globalThis.crypto.subtle.verify(SIG, key, unb64u(sig), utf8(canonical(body)));
  } catch { return false; }
}

/** A stable short identifier for a public key (shown in Details; never a secret). */
export async function keyId(publicJwk) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', utf8(canonical({ crv: publicJwk.crv, kty: publicJwk.kty, x: publicJwk.x, y: publicJwk.y })));
  return `nexus-${b64u(d).slice(0, 16)}`;
}

/**
 * Classify what the browser knows (NEX-02/03). `fetched` is the outcome of asking the host now.
 * @param {{ offer?: any, verified?: boolean, fetched?: 'ok'|'failed'|'pending'|null, now?: number, expect?: { protocol: string, rulesHash: string } }} o
 * @returns {{ state: keyof STATUS, text: string, why: string|null, agents: any[] }}
 */
export function classify({ offer = null, verified = false, fetched = null, now = Date.now(), expect = null, pointer = null }) {
  const out = (state, why = null) => ({ state, text: STATUS[state], why, agents: offer?.agents ?? [] });
  if (fetched === 'pending') return out('checking');
  if (!pointer && !offer) return out('unavailable', 'no current address for the Nexus host was found');
  if (fetched === 'failed') return out('not-connected', 'the host did not answer just now (this does not mean the computer is off)');
  if (!offer) return out('unavailable');
  if (!verified) return out('error', 'the offer did not carry a valid host signature');
  if (offer.schema !== OFFER_SCHEMA) return out('incompatible', `offer schema ${offer.schema}`);
  if (!(Date.parse(offer.expiresAt) > now)) return out('unavailable', 'the last offer has expired');
  if (expect && (offer.protocol !== expect.protocol || (expect.rulesHash && offer.rulesHash !== expect.rulesHash))) return out('incompatible', 'the host plays a different protocol or rules version');
  if (offer.state === 'draining') return out('draining', offer.reason);
  if (!offer.accepting) return out(offer.reason === 'agent-not-ready' || offer.reason === 'model-not-ready' ? 'not-ready' : 'not-accepting', offer.reasonText ?? offer.reason);
  if (!(offer.freeSlots > 0)) return out('busy', 'its one demo seat is taken; Red in your browser is free');
  if (!offer.agents?.some((a) => a.ready)) return out('not-ready', 'no admitted agent is ready');
  return out('available');
}

/** The agent identity disclosed to visitors (TEL-02/06): public fields only. */
export function publicAgent(a) {
  return { id: a.id, label: a.label, avatarId: a.avatarId ?? null, participant: a.participant, controller: a.controller, model: a.model ?? null, ready: !!a.ready, fallback: a.fallback ?? 'heuristic-per-decision' };
}
