/**
 * Trust for post-mortems and lessons (AI competition review 01, AI-R01/R02).
 *
 * A citation to a real event proves the event exists, not that the reviewing player caused it. This
 * module attributes every relevant event to its actual producer (model, heuristic, rule-forced, the
 * rules themselves) and owner seat from the recorded decisions, runs versioned structured checks on
 * a review, and separates the states a review passes through:
 *
 *   generated → received (schema-valid, bound to its request) → structurally cited (every reference
 *   resolves) → factually flagged | accepted for lesson use
 *
 * Only an accepted review's axioms are eligible lesson hypotheses; a flagged review's are
 * quarantined (kept as records, never offered to a consumer, memory export or promotion). These
 * checks are structural and pattern-based: they catch the attribution and ownership errors they
 * name, and do not establish that the rest of a narrative is true (`semantic: 'not verified'`).
 * Historical reviews are audited by appending records; nothing archived is rewritten.
 */
import { decisionRef, eventRef, tickRef } from './review.js';

export const CHECKS_REVISION = 'review-checks/2';
const NOT_MODEL = new Set(['heuristic', 'heuristic-fallback', 'rule-forced', 'interrupted-fallback', 'inference-held']);
const idOwner = (id) => (typeof id === 'string' && /^[AB]\./.test(id) ? id[0] : null);
const choiceOf = (d) => d.decisionId.slice(d.decisionId.indexOf(`.T${d.tick}.`) + `.T${d.tick}.`.length);

/**
 * Who produced each event and whose it is, from the recorded decision records (exact, not inferred
 * from prose). Returns (event) → { owner, producer, action, decisionId }.
 */
export function attribution(decisions) {
  const dest = new Map(), resp = new Map();
  for (const d of decisions) {
    if (d.kind === 'plan') for (const c of d.commandProducers ?? []) if (c.type === 'set_destination' && c.partyId) dest.set(`${d.tick}:${c.partyId}`, { producer: c.producer, decisionId: d.decisionId });
    if (d.kind === 'response') resp.set(choiceOf(d), { producer: d.producer, decisionId: d.decisionId });
  }
  return (e) => {
    switch (e.type) {
      case 'destination_set': { const p = dest.get(`${e.tick}:${e.partyId}`); return { owner: idOwner(e.partyId), producer: p?.producer ?? 'heuristic', action: 'set_destination', decisionId: p?.decisionId ?? null }; }
      case 'supply_loaded': return { owner: e.seat, producer: 'heuristic', action: 'load_supply', decisionId: null };
      case 'card_burned': return { owner: e.seat, producer: 'heuristic', action: 'burn_card', decisionId: null };
      case 'ability_announced': return { owner: e.seat, producer: 'heuristic', action: 'play_ability', decisionId: null };
      case 'response_announced': case 'passed': { const r = resp.get(e.choiceId); return { owner: e.seat, producer: r?.producer ?? 'heuristic', action: e.type === 'passed' ? 'pass' : 'response', decisionId: r?.decisionId ?? null }; }
      case 'contact': return { owner: null, parties: { [e.a]: idOwner(e.a), [e.b]: idOwner(e.b) }, producer: 'rules', action: null, decisionId: null };
      default: return { owner: idOwner(e.partyId ?? e.memberId) ?? e.seat ?? null, producer: 'rules', action: null, decisionId: null };
    }
  };
}

/** Resolve a citation to what it refers to: { kind, tick, producer, owner, type, action }. */
export function lookupFor({ decisions, events, seat }) {
  const attr = attribution(decisions);
  const bySeq = new Map(events.map((e) => [e.seq, e]));
  const dec = new Map(decisions.filter((d) => d.seat === seat).map((d) => [decisionRef(d), d]));
  return (ref) => {
    if (ref.startsWith('E-')) { const e = bySeq.get(Number(ref.slice(2))); if (!e) return null; const a = attr(e); return { kind: 'event', tick: e.tick, type: e.type, ...a }; }
    if (ref.startsWith('D-')) { const d = dec.get(ref); if (!d) return null; return { kind: 'decision', tick: d.tick, type: d.kind, producer: d.producer, owner: d.seat, action: d.kind === 'plan' ? 'plan' : 'response', decisionId: d.decisionId }; }
    if (ref.startsWith('T-')) return { kind: 'tick', tick: Number(ref.slice(2)), type: 'casualties', producer: 'rules', owner: null };
    return null;
  };
}

const FIRST_PERSON_ACT = /\b(i|my)\b[^.;]{0,50}\b(chose|chosen|choose|decided|selected|used|use|cast|played|play|loaded|load|burn(ed|ing)?|funded|fund(ing)?|moved|sent|ordered|advanced|countered|passed)\b/i;
const SCOPE_CLAIM = /\b(i|my)\b[^.]{0,60}\b(ember strike|blue denial|ability|abilities|cast|burn(ed|ing)? (a |my )?card|load(ed)? supply|fund(ed|ing))\b/i;
const LOSS_OF_MINE = /\bmy\b[^.;]{0,60}\b(was|were)\s+(defeated|destroyed|lost|killed|eliminated)\b/i;

/**
 * Versioned structured checks. `lookup` resolves a citation; `outcome` is the verified outcome.
 * Returns { revision, refs, unresolved, flags: [{category, detail, ref?}], structural, factual,
 * semantic, acceptance }.
 */
export function checkReview2(review, { seat, lookup, outcome }) {
  const flags = [];
  const claims = [
    ...(review.decisive_moments ?? []).map((m) => ({ text: m.note ?? '', refs: [m.ref] })),
    ...['worked', 'failed', 'expectation_gaps'].flatMap((k) => (review[k] ?? []).map((x) => ({ text: x.claim ?? '', refs: x.refs ?? [] }))),
    ...(review.changes ?? []).map((x) => ({ text: x.change ?? '', refs: x.refs ?? [] })),
    ...(review.axioms ?? []).map((x) => ({ text: `${x.claim ?? ''} ${x.action ?? ''}`, refs: x.refs ?? [], axiom: true })),
  ];
  const refs = claims.flatMap((c) => c.refs);
  const unresolved = [...new Set(refs.filter((r) => !lookup(r)))];
  // result: the stated outcome agrees with the verified one
  const won = outcome?.winner === seat, lost = !!outcome?.winner && !won;
  const said = `${review.outcome ?? ''} ${review.strategy ?? ''}`.toLowerCase();
  if (won && /\b(i|we) (lost|was defeated)\b|\bmy (loss|defeat)\b/.test(said)) flags.push({ category: 'result', detail: 'says it lost; the verified result is a win' });
  if (lost && /\b(i|we) won\b|\bmy (win|victory)\b/.test(said)) flags.push({ category: 'result', detail: 'says it won; the verified result is a loss' });
  // ownership: IDs carry their seat; "my X was defeated" must not cite the opponent's loss
  const all = [review.strategy ?? '', review.outcome ?? '', ...claims.map((c) => c.text)].join(' ');
  for (const m of new Set([...all.matchAll(/\bmy\s+([AB])\.(?:mount|pawn|C\d)[\w.]*/gi)].filter((x) => x[1] !== seat).map((x) => x[0]))) flags.push({ category: 'ownership', detail: `calls the opponent's ${m.replace(/^my\s+/i, '')} its own` });
  for (const c of claims) if (LOSS_OF_MINE.test(c.text)) for (const r of c.refs) { const t = lookup(r); if (t?.kind === 'event' && ['party_defeated', 'member_died'].includes(t.type) && t.owner && t.owner !== seat) flags.push({ category: 'ownership', ref: r, detail: `describes the opponent's loss (${t.type}) as its own` }); }
  // producer: a first-person action claim citing something the heuristic, a forced rule or the rules produced
  for (const c of claims) {
    if (!FIRST_PERSON_ACT.test(c.text)) continue;
    for (const r of c.refs) {
      const t = lookup(r);
      if (!t) continue;
      const ownAction = t.owner === seat && t.action;
      if (ownAction && NOT_MODEL.has(t.producer)) flags.push({ category: 'producer', ref: r, detail: `credits itself with a ${t.producer} ${t.action}${t.kind === 'decision' ? ' decision' : ''} (not model-controlled)` });
    }
  }
  if (SCOPE_CLAIM.test([review.strategy ?? '', ...claims.filter((c) => !c.axiom).map((c) => c.text)].join(' '))) flags.push({ category: 'producer', detail: 'credits itself with card, ability or funding actions, which were heuristic-controlled in this action scope' });
  const structural = unresolved.length === 0;
  const seen = new Set();
  const uniq = flags.filter((f) => { const k = `${f.category}|${f.ref ?? ''}|${f.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { revision: CHECKS_REVISION, refs: refs.length, unresolved, flags: uniq, structural, factual: uniq.length === 0,
    semantic: 'not verified beyond these structured checks', acceptance: structural && uniq.length === 0 ? 'accepted' : 'flagged' };
}

/** Lesson eligibility from a review's acceptance (eligible lessons are still hypotheses). */
export const eligibilityOf = (acceptance) => (acceptance === 'accepted' ? 'eligible-hypothesis' : 'quarantined');

/**
 * Audit records for a run's historical reviews under the current checks (append-only). For each
 * received review without an audit at this revision: one `review_audit`, and one
 * `lesson_eligibility` per lesson it proposed. `verifyOf(matchId)` returns the recomputed events.
 */
export function auditRecords(records, verifyOf) {
  const out = [];
  const audited = new Set(records.filter((r) => r.type === 'review_audit' && r.checksRevision === CHECKS_REVISION).map((r) => r.reviewId));
  for (const r of records.filter((x) => x.type === 'review_settled' && x.review)) {
    if (audited.has(r.reviewId) || r.check?.revision === CHECKS_REVISION) continue;
    const decisions = records.filter((x) => x.type === 'decision_admitted' && x.matchId === r.matchId);
    const v = verifyOf(r.matchId);
    const check = checkReview2(r.review, { seat: r.seat, lookup: lookupFor({ decisions, events: v.events, seat: r.seat }), outcome: v.outcome });
    out.push({ type: 'review_audit', body: { runId: r.runId, matchId: r.matchId, seat: r.seat, reviewId: r.reviewId, checksRevision: CHECKS_REVISION, auditedEvidenceRevision: r.evidenceRevision ?? 'evidence-pack/1',
      note: r.evidenceRevision ? null : 'the reviewer saw evidence-pack/1, which did not mark producers or owners beside events', recordedCheck: r.check ?? null, check, acceptance: check.acceptance } });
    for (const l of records.filter((x) => x.type === 'lesson_proposed' && x.lesson?.source?.reviewId === r.reviewId)) {
      out.push({ type: 'lesson_eligibility', body: { runId: r.runId, matchId: r.matchId, lessonId: l.lesson.lessonId, reviewId: r.reviewId, eligibility: eligibilityOf(check.acceptance), reason: check.acceptance === 'accepted' ? 'source review accepted under ' + CHECKS_REVISION : `source review flagged under ${CHECKS_REVISION}: ${check.flags.map((f) => f.category).join(', ') || 'unresolved citations'}` } });
    }
  }
  return out;
}

/** Every review attempt for a seat with its acceptance; the newest attempt and the latest accepted one. */
export function reviewState(records, matchId, seat) {
  const audits = new Map(records.filter((r) => r.type === 'review_audit' && r.matchId === matchId).map((r) => [r.reviewId, r]));
  const attempts = records.filter((r) => r.type === 'review_settled' && r.matchId === matchId && r.seat === seat).map((r) => {
    const audit = audits.get(r.reviewId);
    const acceptance = r.acceptance ?? audit?.acceptance ?? (r.review ? 'unassessed' : null);
    const check = r.check?.revision ? r.check : audit?.check ?? r.check ?? null;
    return { reviewId: r.reviewId, seq: r.seq, at: r.at, status: r.status === 'reviewed' ? 'received' : r.status, acceptance, check, legacyCheck: r.check?.revision ? null : r.check ?? null, audited: !!audit, predecessor: r.predecessor ?? null,
      evidenceRevision: r.evidenceRevision ?? 'evidence-pack/1', reason: r.reason ?? null, retry: !!r.retry };
  });
  const latest = attempts.at(-1) ?? null;
  const accepted = [...attempts].reverse().find((a) => a.acceptance === 'accepted') ?? null;
  const label = !latest ? null : latest.acceptance === 'flagged' && accepted ? 'flagged (an earlier attempt is accepted)' : latest.acceptance ?? latest.status;
  return { attempts, latest, accepted, label };
}

/** Each lesson with its current eligibility (latest eligibility record wins; legacy → unassessed). */
export function lessonStates(records, matchId) {
  const elig = new Map();
  for (const r of records) if (r.type === 'lesson_eligibility' && (!matchId || r.matchId === matchId)) elig.set(r.lessonId, r);
  return records.filter((r) => r.type === 'lesson_proposed' && (!matchId || r.matchId === matchId)).map((r) => ({ ...r.lesson, eligibility: elig.get(r.lesson.lessonId)?.eligibility ?? r.lesson.eligibility ?? 'unassessed', eligibilityReason: elig.get(r.lesson.lessonId)?.reason ?? r.lesson.eligibilityReason ?? null }));
}

export { eventRef, tickRef };
