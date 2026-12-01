/**
 * Compatibility identity shared by the Nexus host and the browser demo (NEX-03): the protocol and a
 * hash of the rules profile and catalog both sides play. A page whose rules differ from the host's
 * sees "incompatible", never a game that would disagree on the first Tick.
 */
import { hashOf } from '../competition/contract.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../../fixtures/hapa/content.js';

export const DEMO_PROFILE_ID = DEFAULT_PROFILE_ID;
let cached = null;
/** sha256 of the default profile and catalog (computed once). */
export function rulesHash() { return (cached ??= hashOf({ profile: profileById(DEFAULT_PROFILE_ID), catalog: CATALOG })); }
