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

export const CHECKS_REVISION = 'review-checks/3'; // /3: agentive past-tense clauses only; counterfactuals and capability nouns excluded; scope advice is an advisory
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

// an agentive self-claim: "I (adverb) announced/used/…" in the past tense, in a clause that is not a
// counterfactual or negation and does not itself attribute the act to the heuristic
const AGENTIVE = /\bI\s+(?:\w+ly\s+)?(announced|used|cast|played|loaded|burned|funded|chose|selected|decided|moved|sent|ordered|advanced|countered|passed|triggered|activated|spent)\b/;
const COUNTERFACTUAL = /\b(should|would|could|might|must)(?:\s+not)?\s+have\b|\bdid\s+not\b|\bdidn't\b|\bfailed\s+to\b|\bnever\b|\bnot\s+use\b|\bwithout\b|\bheuristic\b/i;
// heuristic-controlled matters in this scope (cards, abilities, mana, funding); "ability to …" means capability
const HEURISTIC_MATTER = /\b(ember strike|blue denial|abilit(?:y|ies)(?!\s+to\b)|cards?\b|mana\b|supply\b|fund(?:ed|ing)?\b|burn(?:ed|ing)?\b)/i;
const clauses = (t) => String(t ?? '').split(/(?<=[.;!?])\s+|\s+but\s+|\s+while\s+/i).filter(Boolean);
const agentive = (t) => clauses(t).filter((c) => AGENTIVE.test(c) && !COUNTERFACTUAL.test(c));
const LOSS_OF_MINE = /\bmy\b[^.;]{0,60}\b(was|were)\s+(defeated|destroyed|lost|killed|eliminated)\b/i;
/** Advice to use heuristic-controlled actions (a lesson this contestant cannot act on). */
export const outOfScopeAdvice = (t) => clauses(t).some((c) => HEURISTIC_MATTER.test(c) && !/\bheuristic\b/i.test(c) && /\b(us(?:e|ed|ing)|cast(?:ing)?|play(?:ed|ing)?|spen[dt]|burn(?:ed|ing)?|load(?:ed|ing)?|fund(?:ed|ing)?|prioriti[sz](?:e|ed|ing)|activat(?:e|ed|ing)|counter(?:ed|ing)?)\b/i.test(c));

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
  // producer (blocking): an agentive self-claim citing an own action the heuristic, a forced rule or a fallback produced
  for (const c of claims) {
    if (!agentive(c.text).length) continue;
    for (const r of c.refs) {
      const t = lookup(r);
      if (t && t.owner === seat && t.action && NOT_MODEL.has(t.producer)) flags.push({ category: 'producer', ref: r, detail: `credits itself with a ${t.producer} ${t.action}${t.kind === 'decision' ? ' decision' : ''} (not model-controlled)` });
    }
  }
  // producer (blocking): an agentive self-claim about card, ability, mana or funding play, which the heuristic controlled
  for (const c of [{ text: review.strategy ?? '' }, ...claims.filter((x) => !x.axiom)]) for (const cl of agentive(c.text)) if (HEURISTIC_MATTER.test(cl)) flags.push({ category: 'producer', detail: `credits itself with a heuristic-controlled action: "${cl.slice(0, 90)}"` });
  // scope (advisory, not blocking the review): advice to use actions outside the model's control
  const advisories = [...(review.changes ?? []).map((x) => x.change), ...(review.axioms ?? []).map((x) => `${x.claim} ${x.action}`)].filter(outOfScopeAdvice).map((t) => ({ category: 'scope', detail: `advises heuristic-controlled play (cards, abilities, mana or funding): "${String(t).slice(0, 90)}"` }));
  const structural = unresolved.length === 0;
  const seen = new Set();
  const uniq = flags.filter((f) => { const k = `${f.category}|${f.ref ?? ''}|${f.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { revision: CHECKS_REVISION, refs: refs.length, unresolved, flags: uniq, advisories, structural, factual: uniq.length === 0,
    semantic: 'not verified beyond these structured checks', acceptance: structural && uniq.length === 0 ? 'accepted' : 'flagged' };
}

/**
 * Structured claims (review v2, `claims-check/1`; assignment 02 N-AI02-01). Each claim states
 * subject, owner, producer and action and cites pack IDs; the host decides deterministically:
 * - at least one cited item must carry exactly the claimed producer and owner (and the claimed
 *   action when the item is an action of that seat) — the claim is *supported*;
 * - no cited own-seat action of the same kind may carry a different producer — no *contradiction*;
 * - a party ID named as the subject must belong to the claimed owner;
 * - a first-person agentive statement must not contradict its own structured producer.
 * Interpretations are kept as the model's reading, never validated as fact. A change or axiom
 * names its action kind; `outside_model_scope` (or a heuristic-controlled kind) cannot become an
 * eligible lesson for this contestant.
 */
export const CLAIMS_REVISION = 'claims-check/1';
export const MODEL_SCOPE_ACTIONS = ['set_destination', 'hold', 'response', 'pass'];
const EFFECT_ACTIONS = new Set(['combat', 'casualty', 'outcome', 'other']);
export function checkStructured(review, { seat, lookup, outcome }) {
  const flags = [], verdicts = [];
  const unresolved = new Set();
  const resolve = (r) => { const t = lookup(r); if (!t) unresolved.add(r); return t; };
  for (const [i, c] of (review.claims ?? []).entries()) {
    const items = c.refs.map((r) => ({ ref: r, t: resolve(r) })).filter((x) => x.t);
    const fitsAction = (t) => EFFECT_ACTIONS.has(c.action) || !t.action || t.action === c.action || (c.action === 'hold' && t.kind === 'decision') || (c.action === 'set_destination' && t.kind === 'decision' && t.action === 'plan');
    const support = items.filter(({ t }) => t.producer === c.producer && (t.owner == null || t.owner === c.owner) && fitsAction(t));
    const contra = items.filter(({ t }) => t.owner === c.owner && t.action && (t.action === c.action || (c.action === 'set_destination' && t.action === 'plan')) && t.producer !== c.producer);
    const subjectSeat = /\b([AB])\.(?:mount|pawn|C\d)/.exec(c.subject ?? '')?.[1];
    const v = { claim: i, kind: c.kind, statement: c.statement, subject: c.subject, owner: c.owner, producer: c.producer, action: c.action, refs: c.refs, supported: support.map((x) => x.ref), contradicted: contra.map((x) => x.ref) };
    if (!support.length) flags.push({ category: 'unsupported', claim: i, detail: `no cited item shows ${c.owner}'s ${c.producer} ${c.action} (${c.refs.join(', ')})` });
    for (const x of contra) flags.push({ category: 'producer', claim: i, ref: x.ref, detail: `claims ${c.producer} for ${x.ref}, which the record shows as ${x.t.producer}` });
    if (subjectSeat && subjectSeat !== c.owner) flags.push({ category: 'ownership', claim: i, detail: `subject ${c.subject} belongs to ${subjectSeat}, not ${c.owner}` });
    if (c.owner === seat && c.producer !== 'model' && agentive(c.statement).length) flags.push({ category: 'statement', claim: i, detail: `the statement credits itself ("${c.statement.slice(0, 70)}") but its structured producer is ${c.producer}` });
    v.ok = !flags.some((f) => f.claim === i);
    verdicts.push(v);
  }
  for (const x of [...(review.interpretations ?? []), ...(review.changes ?? []), ...(review.axioms ?? [])]) for (const r of x.refs ?? []) resolve(r);
  const won = outcome?.winner === seat, lost = !!outcome?.winner && !won;
  const said = `${review.outcome ?? ''} ${review.strategy ?? ''}`.toLowerCase();
  if (won && /\b(i|we) (lost|was defeated)\b|\bmy (loss|defeat)\b/.test(said)) flags.push({ category: 'result', detail: 'says it lost; the verified result is a win' });
  if (lost && /\b(i|we) won\b|\bmy (win|victory)\b/.test(said)) flags.push({ category: 'result', detail: 'says it won; the verified result is a loss' });
  const advisories = [...(review.changes ?? []), ...(review.axioms ?? [])].filter((x) => !MODEL_SCOPE_ACTIONS.includes(x.action)).map((x) => ({ category: 'scope', detail: `${x.change ? 'change' : 'axiom'} concerns ${x.action}: "${String(x.change ?? x.claim).slice(0, 80)}"` }));
  const structural = unresolved.size === 0;
  return { revision: CLAIMS_REVISION, schema: 'structured', refs: (review.claims ?? []).reduce((n, c) => n + c.refs.length, 0), unresolved: [...unresolved], flags, advisories, claims: verdicts,
    supportedClaims: verdicts.filter((v) => v.ok).length, interpretations: (review.interpretations ?? []).length, structural, factual: flags.length === 0,
    semantic: 'claims validated against the record; interpretations are the model\'s reading, not verified', acceptance: structural && flags.length === 0 ? 'accepted' : 'flagged' };
}

/** Lesson eligibility from a review's acceptance (eligible lessons are still hypotheses). */
export const eligibilityOf = (acceptance) => (acceptance === 'accepted' ? 'eligible-hypothesis' : 'quarantined');
/** A lesson's eligibility: its review's acceptance, and never advice outside the contestant's action scope. */
export function lessonEligibility(acceptance, lesson, check) {
  if (lesson.action_kind && !MODEL_SCOPE_ACTIONS.includes(lesson.action_kind) && acceptance === 'accepted') return { eligibility: 'quarantined', reason: `outside the contestant's action scope (${lesson.action_kind})` };
  const rev = check?.revision ?? CHECKS_REVISION;
  if (acceptance !== 'accepted') return { eligibility: 'quarantined', reason: `source review flagged under ${rev}: ${[...new Set((check?.flags ?? []).map((f) => f.category))].join(', ') || 'unresolved citations'}` };
  if (outOfScopeAdvice(`${lesson.claim ?? ''} ${lesson.suggested_action ?? ''}`)) return { eligibility: 'quarantined', reason: 'outside the contestant\'s action scope (cards, abilities, mana and funding are heuristic-controlled)' };
  return { eligibility: 'eligible-hypothesis', reason: `source review accepted under ${rev}` };
}

/**
 * Audit records for a run's historical reviews under the current checks (append-only). For each
 * received review without an audit at this revision: one `review_audit`, and one
 * `lesson_eligibility` per lesson it proposed. `verifyOf(matchId)` returns the recomputed events.
 */
export function auditRecords(records, verifyOf) {
  const out = [];
  const audited = new Set(records.filter((r) => r.type === 'review_audit' && r.checksRevision === CHECKS_REVISION).map((r) => r.reviewId));
  for (const r of records.filter((x) => x.type === 'review_settled' && x.review)) {
    if (audited.has(r.reviewId) || r.check?.revision === CHECKS_REVISION || r.check?.revision === CLAIMS_REVISION) continue; // structured reviews are judged by claims-check at receipt
    const decisions = records.filter((x) => x.type === 'decision_admitted' && x.matchId === r.matchId);
    const v = verifyOf(r.matchId);
    const check = checkReview2(r.review, { seat: r.seat, lookup: lookupFor({ decisions, events: v.events, seat: r.seat }), outcome: v.outcome });
    out.push({ type: 'review_audit', body: { runId: r.runId, matchId: r.matchId, seat: r.seat, reviewId: r.reviewId, checksRevision: CHECKS_REVISION, auditedEvidenceRevision: r.evidenceRevision ?? 'evidence-pack/1',
      note: r.evidenceRevision ? null : 'the reviewer saw evidence-pack/1, which did not mark producers or owners beside events', recordedCheck: r.check ?? null, check, acceptance: check.acceptance } });
    for (const l of records.filter((x) => x.type === 'lesson_proposed' && x.lesson?.source?.reviewId === r.reviewId)) {
      const e = lessonEligibility(check.acceptance, l.lesson, check);
      out.push({ type: 'lesson_eligibility', body: { runId: r.runId, matchId: r.matchId, lessonId: l.lesson.lessonId, reviewId: r.reviewId, checksRevision: CHECKS_REVISION, eligibility: e.eligibility, reason: e.reason } });
    }
  }
  return out;
}

/** Every review attempt for a seat with its acceptance; the newest attempt and the latest accepted one. */
export function reviewState(records, matchId, seat) {
  const audits = new Map(records.filter((r) => r.type === 'review_audit' && r.matchId === matchId).map((r) => [r.reviewId, r]));
  const attempts = records.filter((r) => r.type === 'review_settled' && r.matchId === matchId && r.seat === seat).map((r) => {
    // the current assessment is the latest audit (append-only, newer check revisions supersede); the
    // assessment recorded with the review stays visible as what was known at the time
    const audit = audits.get(r.reviewId);
    const acceptance = audit?.acceptance ?? r.acceptance ?? (r.review ? 'unassessed' : null);
    const check = audit?.check ?? r.check ?? null;
    const recorded = r.review ? { acceptance: r.acceptance ?? null, revision: r.check?.revision ?? 'review-checks/1', flags: (r.check?.flags ?? []).map((f) => (typeof f === 'string' ? f : `${f.category}: ${f.detail}`)) } : null;
    return { reviewId: r.reviewId, seq: r.seq, at: r.at, status: r.status === 'reviewed' ? 'received' : r.status, acceptance, check, recorded, legacyCheck: r.check?.revision ? null : r.check ?? null, audited: !!audit, auditRevision: audit?.checksRevision ?? null, predecessor: r.predecessor ?? null,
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
