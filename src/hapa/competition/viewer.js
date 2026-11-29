/**
 * The recorded-game viewer (Addendum 13 HF13-03; issue #9). It opens a run's exact journal
 * projection, recomputes each Tick from the recorded plans and answers through the shared rules,
 * and shows both players' declared decisions, the statistics and the two post-mortems, with every
 * citation linked back to its moment. It never constructs a controller or calls an inference owner:
 * a recorded game plays here even when the model and the Harness are offline.
 */
import { h } from '../presentation/dom.js';
import { createContext } from '../rules/context.js';
import { initializeMatch, stateFingerprint } from '../rules/state.js';
import { beginCount, runTick, replayChooser } from '../rules/match.js';
import { decisionRef } from './review.js';

const api = (path, opts) => fetch(`/competition-api/${path}`, opts).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? r.status); return j; });
const post = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hapa-intent': 'first-party' }, body: JSON.stringify(body ?? {}) });
const app = document.getElementById('app');
const ui = { runs: [], runId: null, run: null, matchId: null, match: null, experiment: null, view: null, frames: null, tick: 0, tab: 'decisions', playing: false, focus: null, error: null };
const seatCls = (s) => `seat${s}`;
const badge = (p) => h('span', { class: `badge p-${p}` }, p);
const fmt = (x) => (x == null ? '—' : typeof x === 'number' ? (Number.isInteger(x) ? String(x) : x.toFixed(2)) : String(x));

/** Recompute every Tick's state from the recorded inputs (rules only; no controller). */
function recompute(replay) {
  const ctx = createContext(replay.manifest), state = initializeMatch(replay.manifest);
  const snap = (events) => ({ tick: state.tick, fp: stateFingerprint(state), outcome: state.outcome ?? null, events,
    members: Object.values(state.members).filter((m) => m.alive).map((m) => ({ x: m.x / ctx.geo.pitch, y: m.y / ctx.geo.pitch, owner: m.owner, commander: m.commander, hp: m.hp / m.maxHp })),
    parties: Object.values(state.parties).filter((p) => p.alive && !p.retired).map((p) => ({ id: p.id, owner: p.owner, piece: p.mount ?? 'pawn', x: p.x / ctx.geo.pitch, y: p.y / ctx.geo.pitch, dest: p.destination ? { c: p.destination.column, r: p.destination.row } : null })) });
  const frames = [snap([])];
  let ok = stateFingerprint(state) === replay.initialFingerprint, problem = ok ? null : 'initial state differs';
  for (const t of replay.ticks) {
    const minted = beginCount(state, ctx);
    const r = runTick(state, ctx, t.plans, replayChooser(t.choices));
    const f = snap([...minted, ...r.events]);
    if (ok && f.fp !== t.fingerprint) { ok = false; problem = `checkpoint differs at Tick ${t.tick}`; }
    frames.push(f);
  }
  if (ok && replay.finalFingerprint && frames.at(-1).fp !== replay.finalFingerprint) { ok = false; problem = 'final fingerprint differs'; }
  return { frames, ok, problem, ctx };
}

function drawBoard(canvas) {
  const f = ui.frames?.frames[ui.tick]; if (!f) return;
  const { ctx } = ui.frames, cols = ctx.geo.columns, rows = ctx.geo.rows, cell = 44, W = cols * cell, H = rows * cell;
  canvas.width = W * 2; canvas.height = H * 2;
  const g = canvas.getContext('2d'); g.scale(2, 2);
  g.fillStyle = '#0c1116'; g.fillRect(0, 0, W, H);
  // row 1 is seat A's home (drawn at the bottom); capitals marked
  const yOf = (y) => H - y * cell, xOf = (x) => x * cell;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { g.strokeStyle = '#223040'; g.strokeRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1); }
  const cap = ctx.profile.board.capitalColumn;
  g.strokeStyle = '#e8c46a'; g.lineWidth = 2;
  g.strokeRect((cap - 1) * cell + 2, H - cell + 2, cell - 4, cell - 4); g.strokeRect((cols - cap) * cell + 2, 2, cell - 4, cell - 4); g.lineWidth = 1;
  // this Tick's contacts and deaths
  for (const e of f.events) if (e.type === 'member_died') { /* drawn after */ }
  for (const p of f.parties) if (p.dest) { g.strokeStyle = p.owner === 'A' ? 'rgba(111,180,255,.35)' : 'rgba(255,154,106,.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xOf(p.x), yOf(p.y)); g.lineTo((p.dest.c - 0.5) * cell, H - (p.dest.r - 0.5) * cell); g.stroke(); g.setLineDash([]); }
  for (const m of f.members) {
    g.fillStyle = m.owner === 'A' ? '#6fb4ff' : '#ff9a6a'; g.globalAlpha = 0.35 + 0.65 * m.hp;
    g.beginPath(); g.arc(xOf(m.x), yOf(m.y), m.commander ? 5 : 3, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    if (m.commander) { g.strokeStyle = '#e8c46a'; g.lineWidth = 2; g.beginPath(); g.arc(xOf(m.x), yOf(m.y), 7, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1; }
  }
  g.font = '10px system-ui'; g.fillStyle = '#e6e1d6';
  for (const p of f.parties) g.fillText(p.piece[0].toUpperCase(), xOf(p.x) + 6, yOf(p.y) - 6);
  const deaths = f.events.filter((e) => e.type === 'member_died').length, contacts = f.events.filter((e) => e.type === 'contact').length;
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(4, 4, 210, 18); g.fillStyle = '#e6e1d6';
  g.fillText(`Tick ${f.tick}${f.outcome ? ` · ${f.outcome.result} ${f.outcome.winner ?? ''}` : ''} · contacts ${contacts} · casualties ${deaths}`, 8, 17);
}

function go(tick, focus = null) { ui.tick = Math.max(0, Math.min(ui.frames.frames.length - 1, tick)); if (focus) ui.focus = focus; render(); }

/** A citation link from a review (or the stats) back to its moment. */
function cite(ref, index, seat) {
  const ix = index?.[ref];
  if (!ix) return h('span', { class: 'badge', title: 'not in this pack' }, `${ref}?`);
  return h('button', { class: 'link mono', title: `${ix.kind} at Tick ${ix.tick}`, onclick: () => { ui.tab = ix.kind === 'decision' ? 'decisions' : ui.tab; go(ix.tick, ix.decisionId ?? `${seat}:${ref}`); } }, ref);
}

function decisionCard(d) {
  const e = d.explanation ?? {}, x = d.execution;
  return h('div', { class: `dec ${ui.focus === d.decisionId ? 'focus' : ''}`, id: d.decisionId },
    h('div', {}, h('b', { class: seatCls(d.seat) }, `${d.seat} · ${d.agentKey}`), ' ', h('span', { class: 'dim' }, `${d.kind} · `), badge(d.producer), h('span', { class: 'dim small' }, d.outcome), ' ', h('span', { class: 'mono dim' }, decisionRef(d))),
    e.kind === 'declared' || e.kind === 'remark-only' ? h('div', {},
      e.summary ? h('div', {}, h('i', {}, e.summary)) : null,
      ...(e.choices ?? []).map((c) => h('div', { class: 'choice' }, h('b', {}, c.subject), ' → ', c.chosen, c.why ? h('div', { class: 'small' }, `why: ${c.why}`, c.expect ? ` · expect: ${c.expect}` : '', c.risk ? ` · risk: ${c.risk}` : '') : null)),
      e.alternative ? h('div', { class: 'small dim' }, `alternative: ${e.alternative}`) : null,
      e.missing ? h('div', { class: 'note small' }, `missing: ${e.missing}`) : null) : null,
    e.kind === 'none' ? h('div', { class: 'small dim' }, e.reason) : null,
    e.attempted ? h('div', { class: 'note small' }, 'Attempted, not executed: ', h('i', {}, e.attempted.summary || '(no summary)'), ' — ', (e.attempted.choices ?? []).map((c) => `${c.subject} → ${c.chosen}`).join('; ')) : null,
    d.reason ? h('div', { class: 'small dim' }, `reason: ${d.reason}`) : null,
    d.commandProducers?.length ? h('div', { class: 'small dim' }, `commands: ${d.commandProducers.map((c) => `${c.type.replace('set_', '')}${c.producer === 'model' ? '*' : ''}`).join(', ')} (* model-chosen)`) : null,
    x ? h('div', { class: 'small dim' }, `call: ${x.status}${x.receiptOutcome ? ` / ${x.receiptOutcome}` : ''} · ${fmt(x.latencyMs ?? x.ms)} ms${x.usage ? ` · ${x.usage.prompt_tokens}→${x.usage.completion_tokens} tokens` : ' · usage not reported'}${x.served?.model ? ` · served ${x.served.model}` : ''}`) : null);
}

function reviewPanel(seat) {
  const all = ui.match.reviews[seat] ?? [];
  const st = ui.match.reviewStates?.[seat];
  if (!all.length) return h('p', { class: 'dim' }, 'No review record yet (pending).');
  const pick = ui.reviewPick?.[seat];
  const r = all.find((x) => x.reviewId === pick) ?? all.find((x) => x.reviewId === st?.accepted?.reviewId) ?? all.at(-1);
  const att = st?.attempts.find((x) => x.reviewId === r.reviewId);
  const acc = att?.acceptance;
  const attempts = h('div', { class: 'attempts small' }, h('b', {}, `Attempts (${all.length}): `), ...all.map((x, i) => { const a = st?.attempts.find((y) => y.reviewId === x.reviewId); return h('button', { class: `badge ${a?.acceptance ? `acc-${a.acceptance}` : ''} ${x.reviewId === r.reviewId ? 'sel' : ''}`, title: `${x.reviewId}${a?.predecessor ? ` · follows ${a.predecessor}` : ''}`, onclick: () => { (ui.reviewPick ??= {})[seat] = x.reviewId; render(); } }, `#${i + 1} ${a?.acceptance ?? a?.status ?? x.status}${x.retry ? ' · retry' : ''}${a?.audited ? ' · audited' : ''}`); }),
    st ? h('div', { class: 'dim' }, `Latest attempt: ${st.latest?.acceptance ?? st.latest?.status}. Latest accepted: ${st.accepted ? `#${all.findIndex((x) => x.reviewId === st.accepted.reviewId) + 1}` : 'none'}.`) : null);
  const chk = att?.check;
  const tr = ui.match.truth?.[seat]?.find((x) => x.reviewId === r.reviewId) ?? null;
  const advisories = chk?.advisories?.length ? h('div', { class: 'small dim' }, h('b', {}, 'Scope advisories (non-blocking; lessons built on them are quarantined): '), ...chk.advisories.map((x) => h('div', {}, x.detail))) : null;
  const flagList = chk?.flags?.length ? h('div', { class: 'note small' }, h('b', {}, `Flagged under ${chk.revision}${att.audited ? ' (retrospective audit; the record itself is unchanged)' : ''}:`), ...chk.flags.map((f) => h('div', {}, h('span', { class: 'badge' }, f.category), ' ', f.ref ? cite(f.ref, r.index, seat) : null, ' ', f.detail)), chk.unresolved?.length ? h('div', {}, `unresolved citations: ${chk.unresolved.join(', ')}`) : null) : null;
  const head = h('div', { class: 'kv small' }, h('span', {}, 'acceptance'), h('span', {}, acc ? h('span', { class: `badge acc-${acc}` }, acc) : '—', acc === 'flagged' ? ' its lessons are quarantined' : acc === 'accepted' ? ` ${tr?.schema === 'structured' ? 'fields supported by record' : 'no citation, producer or result error found'}; its lessons are eligible for testing, not endorsed` : acc === 'unassessed' ? ' recorded before acceptance checks; run `compete audit`' : ''),
    h('span', {}, 'status'), h('span', {}, att?.status ?? r.status, r.reason ? ` — ${r.reason}` : ''), h('span', {}, 'agent'), h('span', {}, `${r.agentKey} (${r.agentInstanceId})`),
    h('span', {}, 'evidence'), h('span', {}, `${r.evidenceRevision ?? 'evidence-pack/1'} · ${r.selection ?? ''} · ${r.citations ?? '—'} citations · `, h('span', { class: 'mono' }, (r.evidenceHash ?? '').slice(0, 16))),
    r.receipt ? h('span', {}, 'call') : null, r.receipt ? h('span', {}, `${r.receipt.outcome} · ${fmt(r.receipt.latency_ms ?? r.ms)} ms · ${r.receipt.usage ? `${r.receipt.usage.prompt_tokens}→${r.receipt.usage.completion_tokens} tokens` : 'usage not reported'}${r.receipt.served?.model ? ` · ${r.receipt.served.model}` : ''}`) : null,
    chk ? h('span', {}, 'checks') : null, chk ? h('span', {}, `${chk.revision ?? 'review-checks/1'}: citations ${chk.unresolved?.length ? `${chk.unresolved.length} unresolved` : `all resolve (${chk.refs})`} · ${chk.flags?.length ?? 0} flag(s) · semantic: ${chk.semantic ?? 'not verified'}`) : null,
    att?.recorded && att.audited ? h('span', {}, 'at the time') : null, att?.recorded && att.audited ? h('span', { class: 'dim' }, `${att.recorded.revision}: ${att.recorded.acceptance ?? 'no acceptance recorded'}${att.recorded.flags.length ? ` — ${att.recorded.flags.join('; ')}` : ' — no flags'} (current: ${att.auditRevision} audit)`) : null,
    att?.predecessor ? h('span', {}, 'follows') : null, att?.predecessor ? h('span', { class: 'mono' }, att.predecessor) : null);
  const v = r.review;
  if (!v) return h('div', {}, attempts, head);
  if (Array.isArray(v.claims)) {
    // review v2: structured claims validated against the record; interpretations are the model's reading
    const verdict = (i) => chk?.claims?.[i];
    return h('div', {}, attempts, head, flagList, advisories,
      h('p', { class: 'small dim' }, `Structured review (${r.requestSchema ?? 'review v2'}). Each claim names subject, owner, producer and action; only those fields are checked against the recorded game. Labels (${tr?.revision ?? 'truth-labels/1'}, derived, never stored) separate the verified action fact, drawn from the record, from the statement's wording, interpretations, counterfactuals and unverified asides.`),
      h('h3', {}, 'Strategy'), h('div', {}, v.strategy), h('h3', {}, 'Outcome'), h('div', {}, v.outcome),
      h('h3', {}, `Claims — fields supported by record for ${chk?.supportedClaims ?? '?'} of ${v.claims.length}`),
      tr ? h('div', { class: 'small dim' }, `${tr.counts.verifiedActionFacts} verified action fact(s) · statement segments: ${tr.counts.actionWording} action wording, ${tr.counts.interpretations} interpretation, ${tr.counts.counterfactuals} counterfactual, ${tr.counts.unverifiedAsides} unverified aside`) : null,
      ...v.claims.map((c, i) => { const vd = verdict(i), tc = tr?.claims?.[i]; return h('div', { class: 'choice claim' }, h('span', { class: `badge ${vd?.ok ? 'acc-accepted' : 'acc-flagged'}` }, tc?.fields ?? (vd?.ok ? 'fields supported by record' : 'not supported')), ' ', h('span', { class: 'badge' }, c.kind),
        tc?.fact ? h('div', { class: 'fact' }, h('span', { class: 'badge t-fact' }, 'verified action fact'), ' ', tc.fact.text, ' ', ...tc.fact.refs.map((x) => cite(x, r.index, seat))) : null,
        h('div', { class: 'stmt' }, h('span', { class: 'dim small' }, 'statement: '), ...(tc?.statement ?? [{ text: c.statement, label: 'unverified aside' }]).flatMap((sg) => [h('span', { class: `seg t-${sg.label.replace(/ /g, '-')}`, title: sg.label }, sg.text), h('span', { class: `badge t-${sg.label.replace(/ /g, '-')}` }, sg.label), ' '])),
        h('div', { class: 'small dim' }, `subject ${c.subject} · owner ${c.owner} · ${c.producer} ${c.action} · cites `, ...c.refs.map((x) => cite(x, r.index, seat)), vd?.contradicted?.length ? ` · contradicted by ${vd.contradicted.join(', ')}` : '')); }),
      v.interpretations?.length ? h('div', {}, h('h3', {}, 'Interpretations (not verified)'), ...v.interpretations.map((x, i) => h('div', { class: 'choice small' }, h('span', { class: `badge t-${tr?.interpretations?.[i]?.label ?? 'interpretation'}` }, tr?.interpretations?.[i]?.label ?? 'interpretation'), ' ', x.note, ' ', ...(x.refs ?? []).map((y) => cite(y, r.index, seat))))) : null,
      v.changes?.length ? h('div', {}, h('h3', {}, 'What I would change (counterfactual, not verified)'), ...v.changes.map((x) => h('div', { class: 'choice' }, h('span', { class: 'badge' }, x.action), ' ', x.change, ' ', ...(x.refs ?? []).map((y) => cite(y, r.index, seat)), h('div', { class: 'small dim' }, `assumes: ${x.assumption}`)))) : null,
      v.axioms?.length ? h('div', {}, h('h3', {}, `Candidate axioms (${acc === 'accepted' ? 'hypotheses: eligible for testing, not endorsed' : 'hypotheses: quarantined'})`), ...v.axioms.map((a) => h('div', { class: 'choice' }, h('span', { class: 'badge' }, a.action), ' ', h('b', {}, a.claim), h('div', { class: 'small' }, `when: ${a.when} · do: ${a.suggested} `, ...(a.refs ?? []).map((y) => cite(y, r.index, seat)))))) : null,
      v.uncertainties?.length ? h('div', {}, h('h3', {}, 'Uncertainties'), ...v.uncertainties.map((u) => h('div', { class: 'choice small' }, u))) : null);
  }
  const claims = (title, xs, k = 'claim') => (xs?.length ? h('div', {}, h('h3', {}, title), ...xs.map((c) => h('div', { class: 'choice' }, c[k], ' ', ...(c.refs ?? []).map((x) => cite(x, r.index, seat)), c.assumption ? h('div', { class: 'small dim' }, `assumes: ${c.assumption}`) : null))) : null);
  return h('div', {}, attempts, head, flagList, advisories,
    h('p', { class: 'small dim' }, `Written by seat ${seat} from its own evidence pack, without seeing the other review. Declared reflection, not a transcript of internal reasoning; alternatives are hypotheses. A citation shows the event exists, not that this player caused it — producers are checked separately. No sentence of a prose review is a verified fact.`),
    h('h3', {}, 'Strategy'), h('div', {}, v.strategy), h('h3', {}, 'Outcome'), h('div', {}, v.outcome),
    h('h3', {}, 'Decisive moments'), ...v.decisive_moments.map((m) => h('div', { class: 'choice' }, cite(m.ref, r.index, seat), ' ', m.note)),
    claims('What worked', v.worked), claims('What failed', v.failed), claims('Expectation vs outcome', v.expectation_gaps), claims('What I would change', v.changes, 'change'),
    v.axioms?.length ? h('div', {}, h('h3', {}, `Candidate axioms (${acc === 'accepted' ? 'hypotheses: eligible for testing, not endorsed' : 'hypotheses: quarantined'})`), ...v.axioms.map((a) => h('div', { class: 'choice' }, h('b', {}, a.claim), h('div', { class: 'small' }, `when: ${a.when} · do: ${a.action} `, ...(a.refs ?? []).map((x) => cite(x, r.index, seat)))))) : null,
    v.uncertainties?.length ? h('div', {}, h('h3', {}, 'Uncertainties'), ...v.uncertainties.map((u) => h('div', { class: 'choice small' }, u))) : null);
}

function statsPanel() {
  const s = ui.match.stats; if (!s) return h('p', { class: 'dim' }, 'Statistics not projected yet.');
  const seats = ['A', 'B'], a = s.agent;
  const row = (label, f) => h('tr', {}, h('th', {}, label), ...seats.map((x) => h('td', {}, fmt(f(a[x], x)))));
  return h('div', {},
    h('div', { class: 'kv' }, h('span', {}, 'result'), h('span', {}, s.result ? `${s.result.result}${s.result.winner ? ` — ${s.result.winner} (${a[s.result.winner].agentKey})` : ''}` : 'none'),
      h('span', {}, 'termination'), h('span', {}, `${s.termination.reason}${s.termination.note ? ` — ${s.termination.note}` : ''}`), h('span', {}, 'Ticks'), h('span', {}, s.ticks),
      h('span', {}, 'replay'), h('span', {}, `${s.verification.status}${s.verification.ok ? ' · verified' : ` · ${s.verification.problem}`}`)),
    h('h3', {}, 'Game (from verified events)'),
    h('table', {}, h('tr', {}, h('th', {}), ...seats.map((x) => h('th', { class: seatCls(x) }, `${x} · ${a[x].agentKey}`))),
      row('casualties', (_, x) => s.game.casualties[x]), row('Supply loaded', (_, x) => s.game.supplyLoaded[x]), row('Mana burned', (_, x) => s.game.manaBurned[x]), row('Mana expired', (_, x) => s.game.manaExpired[x]), row('unused cards replaced', (_, x) => s.game.replacedUnused[x])),
    h('div', { class: 'small dim' }, `first engagement Tick ${fmt(s.game.firstEngagementTick)} · engagements ${s.game.engagements} · merges ${s.game.merges} · damage physical ${fmt(s.game.damage.physical)} / magic ${fmt(s.game.damage.magic)}`),
    h('h3', {}, 'Agents (from decision records and receipts)'),
    h('table', {}, h('tr', {}, h('th', {}), ...seats.map((x) => h('th', { class: seatCls(x) }, x))),
      row('decisions (plan / response)', (q) => `${q.decisions} (${q.planDecisions} / ${q.responseDecisions})`), row('model-eligible / requested', (q) => `${q.modelEligible} / ${q.requested}`),
      row('producers', (q) => Object.entries(q.producers).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')), row('fallback rate (of requested)', (q) => q.fallbackRate),
      row('commands model / heuristic', (q) => `${q.commands.model} / ${q.commands.heuristic}`), row('latency p50 / p90 / max ms', (q) => (q.latencyMs ? `${q.latencyMs.p50} / ${q.latencyMs.p90} / ${q.latencyMs.max}` : null)),
      row('tokens in → out', (q) => (q.tokens ? `${q.tokens.input} → ${q.tokens.output}${q.tokens.unreportedCalls ? ` (+${q.tokens.unreportedCalls} unreported)` : ''}` : null)),
      row('explanations declared / remark / none', (q) => `${q.explanations.declared} / ${q.explanations.remarkOnly} / ${q.explanations.none}`)),
    h('p', { class: 'small dim' }, 'Experiment statistics: not human or online standings.'));
}

function matchView() {
  const m = ui.match, fr = ui.frames, f = fr.frames[ui.tick];
  const canvas = h('canvas', { 'aria-label': `Board at Tick ${f.tick}`, role: 'img' });
  const here = m.decisions.filter((d) => d.tick === f.tick);
  const tabs = [['decisions', 'Decisions'], ['stats', 'Stats'], ['A', 'Player A review'], ['B', 'Player B review'], ['lessons', 'Lessons'], ['all', 'All decisions'], ['replay', 'Replay & identity']];
  const body = ui.tab === 'decisions' ? h('div', {}, h('p', { class: 'small dim' }, `Tick ${f.tick}: declared decision notes (written with the choice, before its result). Producers are attributed separately.`), ...(here.length ? here.map(decisionCard) : [h('p', { class: 'dim' }, ui.tick === 0 ? 'The opening position (no decisions yet).' : 'No decisions recorded for this Tick.')]))
    : ui.tab === 'stats' ? statsPanel() : ui.tab === 'A' || ui.tab === 'B' ? reviewPanel(ui.tab)
    : ui.tab === 'lessons' ? h('div', {}, h('p', { class: 'small dim' }, 'Lesson hypotheses proposed by the reviews. Those from an accepted review are eligible for testing, not endorsed; a flagged review\'s are quarantined (kept, never offered to a consumer). None is applied to any contestant; applying one would create a new agent revision.'), ...(m.lessons.length ? m.lessons.map((l) => h('div', { class: 'dec' }, h('span', { class: `badge elig-${l.eligibility}` }, l.eligibility === 'eligible-hypothesis' ? 'eligible for testing, not endorsed' : l.eligibility), ' ', h('b', {}, l.claim), l.eligibilityReason ? h('div', { class: 'small dim' }, l.eligibilityReason) : null, h('div', { class: 'small' }, `when: ${l.when_applicable} · do: ${l.suggested_action}`), h('div', { class: 'small dim' }, `${l.status} · ${l.agent_key} (seat ${l.seat}) · confidence ${l.confidence} · `, ...l.supporting_refs.map((r) => h('button', { class: 'link mono', onclick: () => go(r.tick, r.decisionId) }, r.ref)), ` · test: ${l.test_plan}`))) : [h('p', { class: 'dim' }, 'None.')]))
    : ui.tab === 'all' ? h('div', { class: 'list' }, h('table', {}, h('tr', {}, h('th', {}, 'Tick'), h('th', {}, 'seat'), h('th', {}, 'kind'), h('th', {}, 'producer'), h('th', {}, 'summary')), ...m.decisions.map((d) => h('tr', {}, h('td', {}, h('button', { class: 'link', onclick: () => { ui.tab = 'decisions'; go(d.tick, d.decisionId); } }, d.tick)), h('td', { class: seatCls(d.seat) }, d.seat), h('td', {}, d.kind), h('td', {}, badge(d.producer)), h('td', { class: 'small' }, d.explanation?.summary ?? d.explanation?.reason ?? '')))))
    : h('div', { class: 'kv small' }, h('span', {}, 'match'), h('span', { class: 'mono' }, m.match.matchId), h('span', {}, 'pair'), h('span', { class: 'mono' }, m.match.pairId), h('span', {}, 'scenario'), h('span', {}, `game seed ${m.match.scenario.gameSeed}, heuristic seeds A ${m.match.scenario.botSeeds.A} / B ${m.match.scenario.botSeeds.B}`),
      h('span', {}, 'replay (recorded)'), h('span', {}, m.verification ? `${m.verification.status} · ${m.verification.ok ? 'verified by the runner' : m.verification.problem}` : 'not verified yet'),
      h('span', {}, 'replay (recomputed here)'), h('span', {}, fr.ok ? `every checkpoint matches · final ${fr.frames.at(-1).fp.slice(7, 23)}…` : `DIFFERS: ${fr.problem}`),
      h('span', {}, 'replay hash'), h('span', { class: 'mono' }, m.replayHash), h('span', {}, 'adapter'), h('span', {}, `${m.run.adapter} — ${m.run.actionScope.label}`),
      h('span', {}, 'planning'), h('span', {}, `${m.run.planningSchedule}; agreement ${m.run.game.agreementPolicy}`), h('span', {}, 'rules'), h('span', {}, `${m.run.game.profileId} · ${m.run.game.rulesVersion}`),
      ...['A', 'B'].flatMap((s) => { const a = m.run.agents[m.match.seats[s]]; return [h('span', { class: seatCls(s) }, `seat ${s}`), h('span', { class: 'mono' }, `${m.match.seats[s]} · ${a.mode} · ${a.participantId}@${a.participantRevision} · config ${a.configHash.slice(0, 16)}${a.capsule ? ` · capsule ${a.capsule.id}/${a.capsule.revision} (${a.config?.capsule?.hash?.slice(0, 12)}…, from ${a.capsule.lessonId ?? 'lesson'})` : ''}`)]; }),
      h('span', {}, 'owner'), h('span', {}, m.run.owner ? `${m.run.owner.capabilities.provider?.model} (${m.run.owner.capabilities.provider?.kind}) · explained ${m.run.owner.capabilities.explained} · review ${m.run.owner.capabilities.review}` : 'none (heuristic only)'),
      h('span', {}, 'opened'), h('span', {}, `${m.opened} time(s) (a reopen replays the record without re-inference)`));
  const out = h('section', {},
    h('div', { class: 'row' }, h('button', { onclick: () => { ui.matchId = null; ui.match = null; history.replaceState(null, '', `#${ui.runId}`); render(); } }, '← Run'), ' ',
      h('b', {}, `${m.match.seats.A} (A) vs ${m.match.seats.B} (B)`), h('span', { class: 'dim' }, ` · seed ${m.match.scenario.gameSeed} · ${m.termination ? `${m.termination.outcome.result}${m.termination.outcome.winner ? ` ${m.termination.outcome.winner}` : ''} at Tick ${m.termination.ticks} (${m.termination.reason})` : 'in progress'}`)),
    h('div', { class: 'match' },
      h('div', { class: 'board' }, canvas,
        h('div', { class: 'transport' },
          h('button', { 'aria-label': 'First Tick', onclick: () => go(0) }, '⏮'), h('button', { 'aria-label': 'Previous Tick', onclick: () => go(ui.tick - 1) }, '◀'),
          h('button', { 'aria-label': ui.playing ? 'Pause' : 'Play', onclick: () => { ui.playing = !ui.playing; render(); } }, ui.playing ? '⏸' : '▶'),
          h('button', { 'aria-label': 'Next Tick', onclick: () => go(ui.tick + 1) }, '▶|'), h('button', { 'aria-label': 'Last Tick', onclick: () => go(fr.frames.length - 1) }, '⏭'),
          h('input', { type: 'range', min: 0, max: fr.frames.length - 1, value: ui.tick, 'aria-label': 'Tick', oninput: (e) => go(Number(e.target.value)) }), h('span', { class: 'mono' }, `${f.tick}/${fr.frames.length - 1}`)),
        h('p', { class: 'small dim' }, 'Recomputed here from the recorded plans and answers through the shared rules — no controller or model is called. ← → step, space plays. A at the bottom (blue), B at the top (orange); gold rings mark Commanders and Capitals.')),
      h('div', {}, h('div', { class: 'tabs', role: 'tablist' }, ...tabs.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ui.tab === k), onclick: () => { ui.tab = k; render(); } }, l))), body)));
  requestAnimationFrame(() => { drawBoard(canvas); if (ui.focus) document.getElementById(ui.focus)?.scrollIntoView({ block: 'nearest' }); });
  return out;
}

function runView() {
  const r = ui.run, b = r.budget;
  return h('section', {},
    r.integrity && !r.integrity.ok ? h('div', { class: 'note' }, h('b', {}, 'Quarantined: '), `this run's record projection fails its integrity check (${r.integrity.faults[0]?.fault}, record ${r.integrity.faults[0]?.at}). Nothing from it is shown as verified and no inference proceeds; reopening the run's primary Hypercore rebuilds the projection.`) : null,
    h('h2', {}, r.label ?? r.runId, ' ', h('span', { class: 'dim small' }, `${r.purpose} · ${r.state}${r.control ? ` · ${r.control.confirmed === 'running' ? `running (pid ${r.control.pid})` : 'not running'}${r.control.stopping ? ' · stop requested, waiting for a safe point' : r.control.requested === 'start requested' && !r.control.pid ? ' · start requested' : ''}` : ''}`)),
    h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !!r.running || r.state === 'finished' || (r.integrity && !r.integrity.ok), onclick: async () => { const x = await post(`runs/${r.runId}/start`).catch((e) => alert(e.message)); if (x) ui.notice = `Start requested (generation ${x.gen}); the journal confirms when it begins.`; setTimeout(load, 800); } }, r.state === 'finished' ? 'Finished' : r.records > 1 ? 'Resume' : 'Start'), ' ',
      h('button', { disabled: !r.running, onclick: async () => { const x = await post(`runs/${r.runId}/stop`); ui.notice = `Stop requested (generation ${x.gen}); the run stops at its next safe point.`; load(); } }, 'Stop at next safe point'), ' ', h('button', { onclick: load }, 'Refresh')),
    ui.notice ? h('p', { class: 'small' }, ui.notice) : null,
    ui.experiment ? h('div', { class: 'note' }, h('b', {}, `Pre-registered experiment: ${ui.experiment.plan.id}. `), `H1 ${ui.experiment.verdict.h1.result}; H2 ${ui.experiment.verdict.h2.result ?? 'not evaluated'}. `, h('button', { onclick: () => { ui.view = 'experiment'; history.replaceState(null, '', `#${ui.runId}/experiment`); render(); } }, 'Open the experiment inspector')) : null,
    h('p', { class: 'small dim' }, `Frozen behavior: ${r.behavior?.digest ? r.behavior.digest.slice(0, 16) : r.behavior?.revision ?? '—'} · cohort: ${r.cohort ?? '—'} · lessons: ${r.lessons ? `${r.lessons.eligible} eligible, ${r.lessons.quarantined} quarantined, ${r.lessons.unassessed} unassessed of ${r.lessons.total}` : '—'}`),
    h('p', { class: 'small dim' }, `Budget: decision calls ${b.decisionCalls.charged}/${b.limits.decisionCalls} (unknown ${b.decisionCalls.unknown}) · reviews ${b.reviewCalls.charged} used, ${b.reviewCalls.reserved} reserved of ${b.limits.reviewCalls} · tokens ${b.tokens.input}→${b.tokens.output}${b.tokens.callsWithoutUsage ? ` (+${b.tokens.callsWithoutUsage} calls without usage)` : ''} · games ${b.games}/${b.limits.games} · Tick limit ${b.limits.ticksPerGame} · holding ${b.holding} · journal ${r.records} records, chain ${r.chainBreak == null ? 'intact' : `broken at ${r.chainBreak}`}`),
    h('table', {}, h('tr', {}, ...['match', 'pair', 'A', 'B', 'seed', 'status', 'result', 'Ticks', 'decisions', 'replay', 'stats', 'review A', 'review B', 'lessons', ''].map((x) => h('th', {}, x))),
      ...r.matches.map((m) => { const s = r.summary.rows.find((x) => x.matchId === m.matchId); return h('tr', {}, h('td', { class: 'mono' }, m.matchId.slice(6, 14)), h('td', { class: 'mono' }, m.pairId.slice(5, 11)), h('td', { class: 'seatA' }, m.seats.A), h('td', { class: 'seatB' }, m.seats.B), h('td', {}, m.scenario.gameSeed), h('td', {}, s.status), h('td', {}, s.result ? `${s.result.result} ${s.result.winner ?? ''}` : '—'), h('td', {}, fmt(s.ticks)),
        h('td', {}, m.artifacts.decisions), h('td', {}, m.artifacts.replay), h('td', {}, m.artifacts.stats), h('td', {}, h('span', { class: `badge acc-${m.artifacts.reviewA}` }, m.artifacts.reviewA)), h('td', {}, h('span', { class: `badge acc-${m.artifacts.reviewB}` }, m.artifacts.reviewB)),
        h('td', {}, `${m.artifacts.eligibleLessons ?? 0}/${m.artifacts.lessons}`), h('td', {}, m.artifacts.decisions ? h('button', { onclick: () => openMatch(m.matchId).catch((e) => { ui.error = e.message; render(); }) }, 'Open') : null)); })),
    h('h3', {}, 'Agents across this run'), h('table', {}, h('tr', {}, ...['agent', 'games', 'completed', 'wins', 'losses', 'draws', 'unfinished', 'as A (wins/games)', 'as B'].map((x) => h('th', {}, x))),
      ...Object.entries(r.summary.agents).map(([k, a]) => h('tr', {}, h('td', {}, k), h('td', {}, a.games), h('td', {}, a.completed), h('td', {}, a.wins), h('td', {}, a.losses), h('td', {}, a.draws), h('td', {}, a.unfinished), h('td', {}, `${a.asA.wins}/${a.asA.games}`), h('td', {}, `${a.asB.wins}/${a.asB.games}`)))),
    h('p', { class: 'small dim' }, r.summary.note));
}

const pctf = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
const outcomeCell = (c) => (c ? h('div', {}, h('b', { class: `o-${c.outcome}` }, c.outcome === 'unfinished' ? 'unfinished' : c.outcome), h('span', { class: 'dim small' }, c.outcome === 'unfinished' ? ` · Tick limit ${c.ticks}` : ` · Tick ${c.ticks}`)) : h('span', { class: 'dim' }, 'not played'));

/** The experiment inspector (VAI-03-C): the pre-registered plan applied to this run's journal. */
function experimentView() {
  const x = ui.experiment, v = x.verdict, P = x.plan, m = x.measurement;
  const T = P.arms.treatment, C = P.arms.control;
  const game = (id) => m.games.find((g) => g.matchId === id);
  const links = (c) => { if (!c) return null; const g = game(c.matchId); const seat = g?.armSeat; return h('div', { class: 'small' },
    h('button', { class: 'link', onclick: () => openMatch(c.matchId, { tab: 'stats' }) }, 'match'), ' · ',
    g?.mechanism?.firstDecision ? h('button', { class: 'link', title: `${g.mechanism.firstDecision.subject} → ${g.mechanism.firstDecision.chosen}`, onclick: () => openMatch(c.matchId, { decisionId: g.mechanism.firstDecision.decisionId, tick: g.mechanism.firstDecision.tick }) }, `first Queen decision (T${g.mechanism.firstDecision.tick})`) : h('span', { class: 'dim' }, 'no Queen decision'), ' · ',
    h('button', { class: 'link', onclick: () => openMatch(c.matchId, { tab: seat }) }, `post-mortem (${seat}, ${g?.reviewAcceptance ?? '—'})`),
    g?.mechanism ? h('div', { class: 'dim' }, `Queen nearest-option ${g.mechanism.numerator}/${g.mechanism.denominator} · model ${g.coverage.modelDecisions} / heuristic ${g.coverage.heuristicDecisions} decisions · commands ${g.coverage.modelCommands} model / ${g.coverage.heuristicCommands} heuristic`) : null); };
  const armRow = (label, f) => h('tr', {}, h('th', { class: 'l' }, label), h('td', {}, f(m.perArm[C])), h('td', {}, f(m.perArm[T])));
  const r = m.resources;
  return h('section', {},
    h('div', { class: 'row' }, h('button', { onclick: () => { ui.view = null; history.replaceState(null, '', `#${ui.runId}`); render(); } }, '← Run'), ' ', h('b', {}, `Experiment inspector · ${P.id}`), h('span', { class: 'dim small' }, ` · ${v.revision} · derived from the journal; nothing is rerun`)),
    h('h3', {}, 'Pre-registration'),
    h('div', { class: 'kv small' }, h('span', {}, 'registered'), h('span', {}, h('span', { class: 'mono' }, P.registration.file), ` at commit ${P.registration.commit} · sha256 `, h('span', { class: 'mono' }, P.registration.sha256.slice(0, 16)), x.registration.matches ? h('span', { class: 'badge acc-accepted' }, 'file unchanged') : h('span', { class: 'badge acc-flagged' }, 'file differs from pin')),
      h('span', {}, 'lesson'), h('span', {}, h('span', { class: 'mono' }, P.lesson.lessonId.slice(0, 15)), ' — ', h('i', {}, P.lesson.statement)),
      h('span', {}, 'arms'), h('span', {}, `control ${C} vs treatment ${T}, each against ${P.arms.baseline}; seeds ${P.cells.seeds.join(', ')} × seats ${P.cells.seats.join(', ')}; Tick limit ${P.cells.tickLimit}`),
      h('span', {}, 'H1 (mechanism)'), h('span', {}, `${P.h1.metric}. Holds if ${P.h1.rule}. Otherwise: ${P.h1.onFail}.`),
      h('span', {}, 'H2 (outcome)'), h('span', {}, `${P.h2.metric}. Supported only if ${P.h2.rule}; gated by ${P.h2.gatedBy.toUpperCase()}.`),
      h('span', {}, 'recorded'), h('span', {}, x.interpretations.length ? x.interpretations.map((i) => `experiment_interpreted #${i.seq} (${i.revision}, verdict ${i.verdictHash.slice(0, 12)}…${i.verdictHash === x.verdictHash ? ', matches this recomputation' : ''})`).join('; ') : 'no interpretation record appended yet (compete interpret --record)')),
    h('h3', {}, 'Verdict under the frozen rule'),
    h('div', { class: 'verdict' }, h('span', { class: `badge ${v.h1.result === 'passed' ? 'acc-accepted' : 'acc-flagged'}` }, `H1 ${v.h1.result}`), ' ', h('span', { class: 'badge acc-unassessed' }, v.h2.result ? `H2 ${v.h2.result}` : 'H2 not evaluated')),
    h('table', { class: 'matrix' }, h('tr', {}, h('th', { class: 'l' }, 'mechanism'), h('th', {}, `${C} (control)`), h('th', {}, `${T} (treatment)`), h('th', {}, 'difference'), h('th', {}, 'required')),
      h('tr', {}, h('td', { class: 'l' }, 'Queen decisions taking the shortlisted option nearest the enemy Capital'), h('td', {}, `${v.h1.control.numerator} / ${v.h1.control.denominator} = ${pctf(v.h1.control.rate)}`), h('td', {}, `${v.h1.treatment.numerator} / ${v.h1.treatment.denominator} = ${pctf(v.h1.treatment.rate)}`), h('td', {}, v.h1.difference == null ? '—' : `${(v.h1.difference * 100).toFixed(1)} pts`), h('td', {}, `≥ +${(v.h1.threshold * 100).toFixed(0)} pts`))),
    h('p', { class: 'small' }, h('b', {}, 'H2: '), v.h2.status, '.', ` Descriptively: ${C} ${v.h2.descriptive.controlWins} won / ${v.h2.descriptive.controlLosses} lost / ${v.h2.descriptive.controlUnfinished} unfinished; ${T} ${v.h2.descriptive.treatmentWins} / ${v.h2.descriptive.treatmentLosses} / ${v.h2.descriptive.treatmentUnfinished}.`),
    h('h3', {}, 'Paired cells (seed × seat of the model contestant, against the baseline)'),
    h('table', { class: 'matrix' }, h('tr', {}, h('th', { class: 'l' }, 'cell'), h('th', {}, `${C} (control)`), h('th', {}, `${T} (treatment)`)),
      ...v.cells.map((c) => h('tr', {}, h('td', { class: 'l' }, `seed ${c.seed} · seat ${c.seat}`), h('td', {}, outcomeCell(c.control), links(c.control)), h('td', {}, outcomeCell(c.treatment), links(c.treatment))))),
    h('p', { class: 'small dim' }, `Completeness: ${v.completeness.played}/${v.completeness.scheduled} played, ${v.completeness.verified ?? '—'} replays verified; ${v.completeness.rulesTerminal} ended by the rules (win or loss), ${v.completeness.unfinished} stopped unfinished at the Tick limit. An unfinished game is censored: no result exists, and it is not a draw.`),
    h('h3', {}, 'Control and cost, per arm'),
    h('table', { class: 'matrix' }, h('tr', {}, h('th', {}), h('th', {}, C), h('th', {}, T)),
      armRow('decisions: model / heuristic / rule-forced', (a) => `${a.decisions.model} / ${a.decisions.heuristic} / ${a.decisions.forced}`), armRow('fallbacks (heuristic, interrupted, held)', (a) => a.decisions.fallback),
      armRow('commands: model-chosen / heuristic', (a) => `${a.commands.model} / ${a.commands.heuristic}`), armRow('decision calls', (a) => a.calls), armRow('tokens in → out', (a) => `${a.tokens.input.toLocaleString()} → ${a.tokens.output.toLocaleString()}${a.tokens.unreported ? ` (+${a.tokens.unreported} unreported)` : ''}`)),
    h('p', { class: 'small dim' }, `Run: ${r.decisionCalls} decision calls (cap ${r.limits.decisionCalls}) and ${r.reviewCalls} review calls; ${r.tokens.input.toLocaleString()} → ${r.tokens.output.toLocaleString()} tokens; ${r.elapsedMs == null ? '—' : `${(r.elapsedMs / 60000).toFixed(1)} min`} from start to finish. Cards, abilities, mana and funding stay heuristic-controlled in every arm (the model chooses destinations and responses from a shortlist).`),
    h('h3', {}, 'What this does and does not show'), ...v.statements.map((t) => h('div', { class: 'choice small' }, t)),
    h('p', { class: 'small dim' }, `Promotion: ${v.promotion}.`));
}

function newRunForm() {
  const f = { seeds: h('input', { value: '3', size: 8, 'aria-label': 'Scenario seeds' }), ticks: h('input', { value: '80', size: 4, type: 'number', 'aria-label': 'Tick limit per game' }), calls: h('input', { value: '200', size: 5, type: 'number', 'aria-label': 'Decision-call budget' }),
    reviews: h('input', { value: '4', size: 3, type: 'number', 'aria-label': 'Review-call budget' }), owner: h('select', { 'aria-label': 'Inference owner' }, h('option', { value: 'harness' }, 'Hapa Harness (local model)'), h('option', { value: 'fixture' }, 'Fixture (not a model)')), label: h('input', { placeholder: 'label', size: 14, 'aria-label': 'Run label' }) };
  return h('details', {}, h('summary', {}, 'New run…'), h('div', { class: 'form' },
    h('label', {}, 'seeds (each played twice, seats swapped)', f.seeds), h('label', {}, 'Tick limit', f.ticks), h('label', {}, 'decision calls', f.calls), h('label', {}, 'review calls', f.reviews), h('label', {}, 'owner', f.owner), h('label', {}, 'label', f.label),
    h('button', { class: 'primary', onclick: async () => { try { const r = await post('runs', { seeds: f.seeds.value, ticks: f.ticks.value, decisionCalls: f.calls.value, reviewCalls: f.reviews.value, owner: f.owner.value, label: f.label.value }); ui.runId = r.runId; history.replaceState(null, '', `#${r.runId}`); await load(); } catch (e) { alert(`Not created: ${e.message}`); } } }, 'Create')),
    h('p', { class: 'small dim' }, 'Agents alpha and beta: model-assisted shortlist play through the owner-admitted participant identity, empty strategy memory, frozen for the run. Creation refuses (never substitutes) when the owner lacks the identity or capability.'));
}

function render() {
  const runSel = h('select', { 'aria-label': 'Run', onchange: (e) => { ui.runId = e.target.value; ui.matchId = null; ui.match = null; history.replaceState(null, '', `#${ui.runId}`); load(); } },
    h('option', { value: '' }, ui.runs.length ? 'Choose a run…' : 'No runs yet'), ...ui.runs.map((r) => h('option', { value: r.runId, selected: r.runId === ui.runId }, `${r.label ?? r.runId.slice(4, 12)} · ${r.games} games · ${r.owner}${r.running ? ' · running' : ''}`)));
  app.replaceChildren(h('header', {}, h('h1', {}, 'Hapa Versus · AI competition'), runSel, h('span', { class: 'small dim' }, 'Model-assisted shortlist play · an experiment mode, separate from human play')),
    h('main', {}, ui.error ? h('section', { class: 'note' }, ui.error) : null, newRunForm(), ui.match && ui.frames ? matchView() : ui.view === 'experiment' && ui.experiment ? experimentView() : ui.run ? runView() : h('section', {}, h('p', { class: 'dim' }, 'Choose or create a run.'))));
}

/** Open a match, optionally at a decision (its Tick), a tab or a seat's post-mortem; the hash carries the target. */
async function openMatch(id, target = null) {
  ui.matchId = id; ui.match = await api(`runs/${ui.runId}/matches/${id}`);
  ui.frames = recompute(ui.match.replay); ui.tick = 0; ui.focus = null; ui.tab = 'decisions'; ui.reviewPick = {};
  if (target?.decisionId) { const d = ui.match.decisions.find((x) => x.decisionId === target.decisionId); if (d) { ui.tick = d.tick; ui.focus = d.decisionId; } }
  if (target?.tab) ui.tab = target.tab;
  const suffix = target?.decisionId ? `/${target.decisionId}` : target?.tab ? `/${target.tab}` : '';
  history.replaceState(null, '', `#${ui.runId}/${id}${suffix}`); render();
}
const targetOf = (t) => (!t ? null : /^match-/.test(t) ? { decisionId: t } : { tab: t });
async function load() {
  try {
    ui.runs = await api('runs'); ui.error = null;
    if (ui.runId) ui.run = await api(`runs/${ui.runId}`);
    if (ui.runId && ui.experiment?.verdict?.runId !== ui.runId) { ui.experiment = await api(`runs/${ui.runId}/experiment`).catch(() => null); }
    if (ui.matchId && !ui.match) await openMatch(ui.matchId, targetOf(ui.target));
  } catch (e) { ui.error = `The competition API is unavailable here (${e.message}). It runs on the local dev host: npm run dev.`; }
  render();
}
document.addEventListener('keydown', (e) => {
  if (!ui.frames || !ui.match || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowRight') go(ui.tick + 1); else if (e.key === 'ArrowLeft') go(ui.tick - 1); else if (e.key === ' ') { e.preventDefault(); ui.playing = !ui.playing; render(); }
});
setInterval(() => { if (ui.playing && ui.frames) { if (ui.tick >= ui.frames.frames.length - 1) ui.playing = false; go(ui.tick + 1); } }, 700);
setInterval(() => { if (ui.run?.running && !ui.match) load(); }, 3000);
const parseHash = () => { const [r, m, t] = location.hash.slice(1).split('/'); return m === 'experiment' ? { r, m: null, view: 'experiment', t: null } : { r, m: m || null, view: null, t: t || null }; };
const fromHash = () => { const x = parseHash(); if (x.r === ui.runId && x.m === (ui.matchId ?? null) && x.view === ui.view) return; ui.runId = x.r || null; ui.matchId = x.m; ui.view = x.view; ui.target = x.t; ui.match = null; ui.frames = null; ui.run = null; load(); };
window.addEventListener('hashchange', fromHash);
{ const x = parseHash(); ui.runId = x.r || null; ui.matchId = x.m; ui.view = x.view; ui.target = x.t; }
load();
