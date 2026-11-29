/**
 * Truth labels for reviewer statements (AI competition review 03, VAI-03-B). A derived, versioned
 * reading of a review and its recorded check; it never changes either. What `claims-check/1`
 * verifies is narrow: a claim's structured fields (subject, owner, producer, action) are supported by
 * the items it cites. The claim's *statement* is prose: its wording is not verified. So each claim's
 * statement is split into segments and labelled, and only the record-derived fact is ever labelled
 * verified:
 *
 * - **verified action fact** — rendered from the structured fields of a supported claim (never prose);
 * - **action wording** — prose that restates that action; only its fields were checked;
 * - **interpretation** — cause, purpose or evaluation ("to attack…", "was not sufficient…");
 * - **counterfactual** — what would or could have happened;
 * - **unverified aside** — any other assertion ("but the enemy Queen was not defeated").
 *
 * Review-level words are precise too: an *accepted* structured review means "fields supported by
 * record", and its lessons are "eligible for testing, not endorsed".
 */
export const TRUTH_REVISION = 'truth-labels/1';

export const MEANING = Object.freeze({
  accepted: 'fields supported by record (statement wording, interpretations and counterfactuals are not verified)',
  flagged: 'at least one claim\'s fields are not supported by the record, or a citation is unresolved',
  eligible: 'eligible for testing, not endorsed',
  quarantined: 'quarantined: kept, never offered to a contestant',
});

// boundaries that begin a new segment; the connective stays with the segment it introduces
const COMPLEMENT = '(?<!\\b(?:decision|decisions|chose|choose|decided|strategy|unable|able|sufficient|insufficient|enough|tried|attempted|planned|wanted|aimed|failed|needed|choice|plan|intended|sought|ability|order|used|using|use))';
const BOUNDARY = new RegExp([
  ';\\s*', '\\s+[—–]\\s+',
  ',?\\s+(?=(?:but|because|which|while|whereas|although|though|thereby|causing|caused|leading to|led to|resulting in|resulted in|due to|so that|in order to)\\b)',
  ',\\s+(?=(?:so|and|then|allowing|enabling|forcing)\\b)',
  '\\s+(?=and (?:the|this|that|it|my|their|his|her) (?:match|game|commander|enemy|queen|capital)\\b)',
  '\\s+(?=(?:was|were) (?:not |un)?(?:sufficient|insufficient|successful|unsuccessful|enough|able|effective|ineffective)\\b)',
  `${COMPLEMENT}\\s+(?=to (?:attack|support|threaten|pressure|secure|win|gain|force|position|close|pick|clear|begin|maximi[sz]e|preserve|protect|prevent|approach|counter|block|reach|deny|draw|bait|screen|escort|flank|break|hold)\\b)`,
].join('|'), 'gi');

const COUNTERFACTUAL = /\b(?:would|could|might|should)(?: not)?(?: have)?\b|\bif (?:i|we|the|it|my|this|that)\b|\bhad (?:i|we|the)\b|\binstead\b|\bunless\b/i;
const INTERPRETIVE = /^(?:because|so|which|thereby|causing|caused|leading to|led to|resulting in|resulted in|due to|so that|in order to|to|allowing|enabling|forcing)\b|\b(?:sufficient|insufficient|successful|unsuccessful|effective|ineffective|decisive|key|crucial|critical|strong|weak|best|better|worse|failed to|unable to|not able|helped|allowed|enabled|forced|caused|led to|strategy|intended|aimed|in order|to maximi[sz]e|to preserve|important|mistake|good|bad|optimal|clearly|probably|likely)\b/i;
const ASIDE_LEAD = /^(?:but|while|whereas|although|though|and|then)\b/i;

/** Words that restate each action kind (for "action wording"; the wording itself is not checked). */
const ACTION_WORDS = {
  set_destination: /\b(?:mov|advanc|sent|send|direct|push|march|rout|reposition|retreat|redirect|head|went|go(?:es|ing)?\b|held|hold|kept|stay|destin|forward|toward)\w*/i,
  hold: /\b(?:hold|held|stay|stayed|kept|keep|wait)\w*/i,
  response: /\b(?:respon|counter|declin|prepar|answer)\w*/i,
  pass: /\b(?:pass|declin|no response)\w*/i,
  combat: /\b(?:defeat|destroy|kill|die|died|fell|eliminat|engag|attack|damag|fought|struck|hit)\w*/i,
  casualty: /\b(?:defeat|destroy|kill|die|died|fell|eliminat|lost)\w*/i,
  outcome: /\b(?:won|win|lost|loss|draw|ended|unfinished|limit)\w*/i,
};
const actionWords = (a) => ACTION_WORDS[a] ?? /\b(?:load|burn|cast|fund|spent|spend|play|activat|us)\w*/i;

/** Split a statement into segments at clause boundaries (connectives kept with what they introduce). */
export function segments(text) {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const out = []; let from = 0;
  for (const m of s.matchAll(BOUNDARY)) { if (m.index > from) out.push(s.slice(from, m.index)); from = m.index + m[0].length; }
  out.push(s.slice(from));
  return out.map((x) => x.replace(/^[,;\s]+|[,;\s.]+$/g, '')).filter(Boolean);
}

/** Label one segment of a claim's statement. */
function labelSegment(seg, i, claim, fieldsOk) {
  if (COUNTERFACTUAL.test(seg)) return 'counterfactual';
  if (INTERPRETIVE.test(seg)) return 'interpretation';
  if (i === 0 && fieldsOk && actionWords(claim.action).test(seg) && !ASIDE_LEAD.test(seg)) return 'action wording';
  return 'unverified aside';
}

/** The record-derived fact for a supported claim (never the model's prose). */
const factOf = (c, v) => ({ label: 'verified action fact', text: `${c.owner}'s ${c.subject}: ${c.action.replace(/_/g, ' ')} by ${c.producer}`, owner: c.owner, subject: c.subject, producer: c.producer, action: c.action, refs: v.supported });

/**
 * Truth labels for one review attempt.
 * @param {object|null} review the review body as recorded
 * @param {object|null} check its current check (the latest audit, else the recorded check)
 * @param {string|null} acceptance the attempt's current acceptance
 */
export function truthLabels(review, check, acceptance = null) {
  if (!review) return null;
  const counts = { claims: 0, fieldsSupported: 0, verifiedActionFacts: 0, actionWording: 0, interpretations: 0, counterfactuals: 0, unverifiedAsides: 0, unsupportedClaims: 0 };
  const tally = (label) => { counts[{ 'action wording': 'actionWording', interpretation: 'interpretations', counterfactual: 'counterfactuals', 'unverified aside': 'unverifiedAsides' }[label]]++; };
  const meaning = acceptance === 'accepted' ? (Array.isArray(review.claims) ? MEANING.accepted : 'citations resolve and no producer, ownership or result error was found; no statement is verified as fact') : acceptance === 'flagged' ? MEANING.flagged : acceptance ?? null;
  if (!Array.isArray(review.claims)) {
    // prose review: citations resolve to moments, but no sentence is verified as fact
    const notes = [...(review.decisive_moments ?? []).map((m) => m.note), ...(review.worked ?? []).map((x) => x.claim), ...(review.failed ?? []).map((x) => x.claim), ...(review.expectation_gaps ?? []).map((x) => x.claim)];
    const labelled = notes.map((t) => ({ text: t, label: COUNTERFACTUAL.test(t) ? 'counterfactual' : 'interpretation' }));
    for (const x of labelled) tally(x.label);
    for (const _ of review.changes ?? []) counts.counterfactuals++;
    return { revision: TRUTH_REVISION, schema: 'prose', acceptance, meaning, note: 'Prose review: each citation resolves to a recorded moment, which shows the moment exists, not that the sentence beside it is true. No statement here is a verified fact.', statements: labelled, counts };
  }
  const claims = review.claims.map((c, i) => {
    const v = check?.claims?.[i] ?? { ok: false, supported: [], contradicted: [] };
    counts.claims++;
    const fields = v.ok ? 'fields supported by record' : v.contradicted?.length ? 'fields contradicted by record' : 'fields not supported';
    if (v.ok) { counts.fieldsSupported++; counts.verifiedActionFacts++; } else counts.unsupportedClaims++;
    const segs = segments(c.statement).map((text, k) => { const label = labelSegment(text, k, c, v.ok); tally(label); return { text, label }; });
    return { claim: i, kind: c.kind, fields, fact: v.ok ? factOf(c, v) : null, statement: segs, contradicted: v.contradicted ?? [] };
  });
  const interpretations = (review.interpretations ?? []).map((x) => { const label = COUNTERFACTUAL.test(x.note) ? 'counterfactual' : 'interpretation'; tally(label); return { text: x.note, label, refs: x.refs ?? [] }; });
  const changes = (review.changes ?? []).map((x) => { counts.counterfactuals++; return { text: x.change, label: 'counterfactual', assumption: x.assumption ?? null, action: x.action ?? null }; });
  const axioms = (review.axioms ?? []).map((a) => ({ text: a.claim, label: acceptance === 'accepted' ? `hypothesis — ${MEANING.eligible}` : `hypothesis — ${MEANING.quarantined}`, action: a.action ?? null }));
  return { revision: TRUTH_REVISION, schema: 'structured', acceptance, meaning, note: 'Only the structured fields of a supported claim are verified. Statement wording, interpretations and counterfactuals are the model\'s reading.', claims, interpretations, changes, axioms,
    selfDescription: { strategy: review.strategy ?? null, outcome: review.outcome ?? null, label: 'self-description (not verified)' }, counts };
}
