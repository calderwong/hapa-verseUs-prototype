/**
 * Independent player post-mortems and lesson hypotheses (design §4.4, §6; HF13-05/06).
 *
 * After verification, each seat gets its own bounded evidence pack: the verified result, the
 * statistics, that seat's own frozen decision notes, and selected public events, every item with a
 * short citation ID. The two reviews are generated separately (neither sees the other's). A review
 * may cite only IDs in its own pack; the owner enforces that with an enum, and this host checks it
 * again, together with basic factual consistency against the verified result. Axioms become lesson
 * records with status `hypothesis`; nothing here changes a contestant.
 */
import { canonical, hashOf, newId } from './contract.js';
import { REVIEW_V1, REVIEW_V2 } from './harness.js';

export const EVIDENCE_REVISION = 'evidence-pack/2'; // /2: producer and owner beside every event and own action (AI-R01)
const MAX_BYTES = 22000, MAX_CITES = 150;
const bytes = (s) => new TextEncoder().encode(s).length;
const cut = (s, n) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? '');
export const decisionRef = (d) => (d.kind === 'plan' ? `D-T${d.tick}-${d.seat}` : `D-T${d.tick}-${d.seat}-${d.decisionId.slice(d.decisionId.indexOf(`.T${d.tick}.`) + `.T${d.tick}.`.length)}`);
export const eventRef = (e) => `E-${e.seq}`;
export const tickRef = (t) => `T-${t}`;

/**
 * Build one seat's evidence pack. Returns { evidence, citations, index, selection }.
 * `index` maps each citation to { kind, tick, decisionId?, eventSeq? } for links back into the replay.
 */
export function evidencePack({ seat, stats, decisions, events, manifest, agents, termination, attrib = null }) {
  const own = decisions.filter((d) => d.seat === seat);
  const index = {};
  const tally = (cps) => { const t = {}; for (const c of cps) { const k = `${c.producer}:${c.type.replace('set_', '')}`; t[k] = (t[k] ?? 0) + 1; } return Object.entries(t).map(([k, n]) => `${k} x${n}`).join(', '); };
  const byOf = (e) => { const a = attrib(e); return { by: a.producer, owner: a.owner ?? undefined, ...(a.parties ? { owners: a.parties } : {}) }; };
  const yourActions = (() => { if (!attrib) return null; const t = {}; for (const e of events) { const a = attrib(e); if (a.owner !== seat || !a.action) continue; const k = `${a.producer}:${a.action}`; t[k] = (t[k] ?? 0) + 1; } return t; })();
  const ownerOf = (memberId) => (memberId?.startsWith('A.') ? 'A' : memberId?.startsWith('B.') ? 'B' : null);
  // key public events (both sides): contacts, defeats, Commander deaths, breaches, the end
  const keyTypes = new Set(['contact', 'party_defeated', 'breach_advanced', 'match_ended', 'ability_announced', 'response_announced']);
  let keyEvents = events.filter((e) => keyTypes.has(e.type) || (e.type === 'member_died' && e.commander));
  if (attrib) {
    // /2: the seat's own funding actions (heuristic in this scope), thinned to 16, so a claim about them can be checked
    const own = events.filter((e) => ['supply_loaded', 'card_burned'].includes(e.type) && e.seat === seat);
    const pick = own.length <= 16 ? own : Array.from({ length: 16 }, (_, i) => own[Math.round((i * (own.length - 1)) / 15)]);
    keyEvents = [...new Set([...keyEvents, ...pick])].sort((x, y) => x.seq - y.seq);
  }
  // per-Tick casualty rows (both sides)
  const byTick = new Map();
  for (const e of events) if (e.type === 'member_died') { const r = byTick.get(e.tick) ?? { A: 0, B: 0 }; r[ownerOf(e.memberId)]++; byTick.set(e.tick, r); }
  const tickRows = [...byTick.entries()].map(([t, r]) => ({ ref: tickRef(t), tick: t, casualties: r }));
  const decRow = (d) => ({ ref: decisionRef(d), tick: d.tick, kind: d.kind, producer: d.producer, outcome: d.outcome,
    summary: cut(d.explanation?.summary ?? d.explanation?.reason ?? '', 140),
    choices: (d.explanation?.choices ?? []).slice(0, 4).map((c) => ({ subject: cut(c.subject, 50), chosen: cut(c.chosen, 70), why: cut(c.why ?? '', 100), expect: cut(c.expect ?? '', 70) })),
    ...(d.explanation?.attempted ? { attempted_not_executed: cut(d.explanation.attempted.summary, 100) } : {}),
    ...(attrib ? { commands_by: tally(d.commandProducers ?? []) } : {}) });
  let ownRows = own.filter((d) => d.producer === 'model' || d.explanation?.attempted || d.kind === 'response').map(decRow);
  const result = stats.result;
  const pack = () => ({
    revision: EVIDENCE_REVISION, seat, opponent_seat: seat === 'A' ? 'B' : 'A',
    match: { id: manifest.matchId, profile: manifest.profile.id ?? manifest.profile.profileId ?? null, rules: manifest.rulesVersion, ticks: stats.ticks },
    you: { agent: agents[seat].key, scope: 'model-assisted shortlist play: you chose destinations among a legal shortlist and Pass/counter; funding, cards and formation were heuristic',
      ...(attrib ? { attribution: 'every event and decision below says who produced it (by: model | heuristic | heuristic-fallback | rule-forced | rules) and whose it is (owner: A | B). Only "by: model" actions of your own seat were your choices. Party and member IDs start with their owner\'s seat letter.', your_actions: yourActions } : {}) },
    opponent: { agent: agents[seat === 'A' ? 'B' : 'A'].key },
    verified_result: { ...result, replay_verified: stats.verification.ok, termination: termination?.reason ?? null, you_won: result?.winner === seat, you_lost: !!result?.winner && result.winner !== seat },
    stats: { casualties: stats.game.casualties, first_engagement_tick: stats.game.firstEngagementTick, supply_loaded: stats.game.supplyLoaded, mana_burned: stats.game.manaBurned, merges: stats.game.merges, engagements: stats.game.engagements,
      your_decisions: { model: stats.agent[seat].producers.model, fallback: stats.agent[seat].producers.heuristicFallback, heuristic: stats.agent[seat].producers.heuristic } },
    your_decisions: ownRows,
    events: keyEvents.map((e) => ({ ref: eventRef(e), tick: e.tick, type: e.type, ...(attrib ? byOf(e) : {}), ...(e.type === 'supply_loaded' ? { party: e.partyId } : {}), ...(e.type === 'contact' ? { a: e.a, b: e.b } : {}), ...(e.type === 'party_defeated' ? { party: e.partyId } : {}), ...(e.type === 'member_died' ? { commander_of: ownerOf(e.memberId) } : {}), ...(e.type === 'match_ended' ? { result: e.result, winner: e.winner, reasons: (e.reasons ?? []).map((r) => r.reason) } : {}), ...(e.title ? { card: e.title, by: e.seat } : {}) })),
    casualties_by_tick: tickRows,
  });
  // keep the pack within the owner's bounds: thin decisions evenly, then events, keeping the ends
  let selection = 'complete';
  const thin = (xs, n) => { if (xs.length <= n) return xs; const out = []; for (let i = 0; i < n; i++) out.push(xs[Math.round((i * (xs.length - 1)) / (n - 1))]); return [...new Set(out)]; };
  let p = pack();
  const count = (x) => x.your_decisions.length + x.events.length + x.casualties_by_tick.length;
  for (let n = ownRows.length; (bytes(canonical(p)) > MAX_BYTES || count(p) > MAX_CITES) && n > 6; n = Math.floor(n * 0.8)) { ownRows = thin(ownRows, n); selection = 'selected'; p = pack(); }
  for (let n = keyEvents.length; (bytes(canonical(p)) > MAX_BYTES || count(p) > MAX_CITES) && n > 8; n = Math.floor(n * 0.8)) { keyEvents = thin(keyEvents, n); selection = 'selected'; p = pack(); }
  p.selection = selection === 'complete' ? 'complete: every own model-related decision and every key event' : 'selected: decisions and events thinned evenly to fit the owner bounds (the review did not see every moment)';
  for (const d of p.your_decisions) index[d.ref] = { kind: 'decision', tick: d.tick, decisionId: own.find((x) => decisionRef(x) === d.ref)?.decisionId };
  for (const e of p.events) index[e.ref] = { kind: 'event', tick: e.tick, eventSeq: Number(e.ref.slice(2)) };
  for (const r of p.casualties_by_tick) index[r.ref] = { kind: 'tick', tick: r.tick };
  return { evidence: p, citations: Object.keys(index), index, selection };
}

export function reviewRequest({ runId, matchId, seat, agent, pack, verification, reviewId, structured = false }) {
  return { schema: structured ? REVIEW_V2 : REVIEW_V1, ref: { run_id: runId, match_id: matchId, seat, participant_id: agent.participantId, participant_revision: agent.participantRevision, agent_instance_id: agent.instanceId, agent_config_hash: agent.configHash,
    review_id: reviewId, evidence_hash: hashOf(pack.evidence), verified_final_fingerprint: verification.finalFingerprint, verified_result: verification.outcome ? `${verification.outcome.result}${verification.outcome.winner ? `:${verification.outcome.winner}` : ''}` : 'unfinished' },
  evidence: pack.evidence, citations: pack.citations };
}

/** Host-side checks: every reference resolves in this seat's pack; the stated outcome agrees with the verified one. */
export function checkReview(review, pack, seat, verification) {
  const refs = [...review.decisive_moments.map((m) => m.ref), ...['worked', 'failed', 'expectation_gaps', 'changes', 'axioms'].flatMap((k) => (review[k] ?? []).flatMap((x) => x.refs ?? []))];
  const unresolved = refs.filter((r) => !pack.index[r]);
  const flags = [];
  const won = verification.outcome?.winner === seat, lost = !!verification.outcome?.winner && !won;
  const said = `${review.outcome} ${review.strategy}`.toLowerCase();
  if (won && /\b(i|we) (lost|was defeated)\b|\bmy (loss|defeat)\b/.test(said)) flags.push('says it lost; the verified result is a win');
  if (lost && /\b(i|we) won\b|\bmy (win|victory)\b/.test(said)) flags.push('says it won; the verified result is a loss');
  // scope: in model-assisted shortlist play, cards/abilities, funding and responses without a prepared
  // counter were heuristic; a review that credits itself with them is attributing another producer's action
  const own = [review.strategy, ...['worked', 'decisive_moments', 'changes'].flatMap((k) => (review[k] ?? []).map((x) => x.claim ?? x.note ?? x.change ?? ''))].join(' ');
  // ownership: party/member IDs carry their seat; "my A.mount.C3" from seat B misattributes the opponent's party
  const texts = [review.strategy, review.outcome, ...['decisive_moments', 'worked', 'failed', 'expectation_gaps', 'changes'].flatMap((k) => (review[k] ?? []).map((x) => x.note ?? x.claim ?? x.change ?? ''))].join(' ');
  const wrong = [...texts.matchAll(/\bmy\s+([AB])\.(?:mount|C\d)[\w.]*/gi)].filter((m) => m[1] !== seat).map((m) => m[0]);
  if (wrong.length) flags.push(`calls the opponent's party its own (${[...new Set(wrong)].join(', ')})`);
  if (/\b(i|my)\b[^.]{0,60}\b(ember strike|blue denial|ability|abilities|cast|burn(ed|ing)? (a |my )?card|load(ed)? supply|fund(ed|ing))\b/i.test(own)) flags.push('credits itself with card, ability or funding actions that were heuristic-controlled in this action scope');
  return { refs: refs.length, unresolved, flags, ok: !unresolved.length && !flags.length };
}

/** Lesson hypotheses from a review's axioms (never promoted here). */
export function lessonsFrom(review, { runId, matchId, seat, agent, reviewId, index, profileId, structured = false }) {
  return (review.axioms ?? []).map((a) => ({ lessonId: newId('lesson'), claim: a.claim, when_applicable: a.when, suggested_action: structured ? a.suggested : a.action, ...(structured ? { action_kind: a.action } : {}),
    supporting_refs: (a.refs ?? []).map((r) => ({ ref: r, matchId, ...index[r] })), counterexamples: [], rules_profile: profileId, agent_revision: agent.configHash, agent_key: agent.key, seat,
    status: 'hypothesis', confidence: 'unknown (self-proposed from one game)', parent_or_supersedes: null, source: { runId, matchId, reviewId },
    test_plan: 'compare a revision that applies this lesson against the frozen control on held-out seeds, both seat assignments' }));
}
