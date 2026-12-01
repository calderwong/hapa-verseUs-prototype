/**
 * Bundled music for the browser demo (MUS-01/02/03/06).
 *
 * Three recordings from Calder's Dear Papa / Echo Album ship beside the page (`demo-media/music/`,
 * exported byte-for-byte by tools/hapa/export-demo-media.mjs with recording IDs, credits, lineage and
 * terms in `playlist.json`). This source answers the Soundtrack's contribution and audio requests
 * from those static files: no Song Registry, Suno, Nexus, token or local music service. The first
 * track is fetched only when it plays; later tracks load when they are reached. There is no Music
 * Library owner here, so Keep is unavailable (a browser cache is not a saved recording).
 */
import { assetUrl } from './surface.js';

export const PLAYLIST_URL = assetUrl('music/playlist.json');

let playlist = null;
/** The bundled playlist (cached once per page). */
export async function bundledPlaylist() {
  if (playlist) return playlist;
  const r = await fetch(PLAYLIST_URL);
  if (!r.ok) throw Error(`the bundled playlist is unavailable (${r.status})`);
  playlist = await r.json();
  return playlist;
}

/** A playlist track as a Soundtrack queue entry (the shape the owner's contributions use). */
export function entryOf(t, i, participant) {
  return {
    entryId: `${t.songCardId}`, title: t.title, durationSeconds: t.audio.durationSeconds, recordingId: t.recordingId,
    credits: { creators: [t.credits.author], recordedAuthors: t.credits.recordedAuthors, generator: { name: t.credits.generator.name, model: `${t.credits.generator.model} ${t.credits.generator.version}` }, album: t.album, terms: t.terms.distribution, rightsStatus: t.terms.ownerRightsStatus },
    offer: { manifest: { recording: { id: t.recordingId, version: t.recordingVersion }, files: [{ assetId: `sha256:${t.audio.sha256}`, bytes: t.audio.bytes, codec: t.audio.codec }] }, url: assetUrl(t.audio.url) },
    order: i,
    contributor: { label: 'Echo Album (bundled with the demo)', nodeId: 'bundled', participant },
  };
}

/** The Soundtrack source. */
export const bundledMusic = {
  canKeep: false,
  async contribution(p) {
    const pl = await bundledPlaylist();
    return { playlistId: pl.id, revision: 1, contributor: { label: 'Echo Album (bundled with the demo)', nodeId: 'bundled', participant: p.participant }, entries: pl.tracks.slice(0, p.max ?? pl.tracks.length).map((t, i) => entryOf(t, i, p.participant)) };
  },
  async audio(entry) { return { url: entry.offer.url, owned: false, bytes: entry.offer.manifest.files[0].bytes }; },
};
