/** The Protocol Shop is a planner. Nothing is bought or played until Ready resolves. */
import { partyName } from './explain.js';
import { holdingStatus, recentBounty, shelfStatus } from './protocol-shop-ledger.js';
import { h } from './dom.js';
import { projectPlan } from '../rules/match.js';
import { BOUNTY_CAP, quoteShopPurchase, shopPlayError, shopRetryTargets, readyTick } from '../rules/protocol-shop.js';
import './protocol-shop.css';

const TYPES = { sorcery: 'Sorcery', instant: 'Instant', weapon: 'Artifact · Weapon', armor: 'Artifact · Armor' };
const SYMBOL = { sorcery: '✶', instant: 'ϟ', weapon: '⟢', armor: '⬡' };
const FACING = { N: 'North', E: 'East', S: 'South', W: 'West' };
const titleCase = v => String(v).replace(/^./, s => s.toUpperCase());
const partyLabel = p => `${titleCase(p.mount ?? 'pawn')} · C${p.region.column} R${p.region.row}`;
const memberLabel = (m, p) => `${titleCase(m.archetype ?? 'member')} #${m.slot} · ${partyLabel(p)}`;
const useTitle = card => TYPES[card.type] ?? 'Protocol';
const fmt = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
const artwork = new Set(['loose-screws', 'for-the-throat', 'every-which-way', 'infinite-sharpening-loop', 'infinite-sharpening-loop-second-pass', 'append-only-record', 'witness-seal']);

function insignia(card) {
  const emblem = h('span', { class: 'ps-emblem', 'aria-hidden': 'true' }, SYMBOL[card.type] ?? '✦');
  if (!artwork.has(card.id)) return h('div', { class: 'ps-art ps-unillustrated' }, emblem);
  const src = `${import.meta.env?.BASE_URL ?? '/'}protocol-shop/art/${card.id}.webp`;
  const img = h('img', { src, alt: '', decoding: 'async', onerror: e => e.currentTarget.remove() });
  return h('div', { class: 'ps-art ps-illustrated' }, emblem, img);
}

function detailCard(card, note) {
  return h('article', { class: 'ps-detail-card', 'data-color': card.color },
    insignia(card),
    h('div', { class: 'ps-card-copy' },
      h('p', { class: 'ps-type' }, `${titleCase(card.color)} / ${useTitle(card)}`),
      h('h3', {}, card.title),
      h('p', { class: 'ps-mechanic' }, card.text),
      card.flavor ? h('p', { class: 'ps-flavor' }, card.flavor) : null,
      card.lesson ? h('p', { class: 'ps-lesson' }, h('b', {}, 'Practice: '), card.lesson) : null,
      h('p', { class: 'ps-credit' }, 'Loom 🧵', note ? ' · ' + note : '',
        card.node && /^[a-z0-9-]+$/.test(card.node)
          ? h('a', { href: 'https://calderwong.github.io/hapa-ecosystem-explorer/?node=' + encodeURIComponent(card.node),
            target: '_blank', rel: 'noopener noreferrer' }, 'Hapa node ↗') : null)));
}

function candidateTargets(card, state, actor, ctx, seat) {
  if (card.effect.kind === 'retry') return shopRetryTargets(state, ctx, seat)
    .map(r => ({ target: { purchaseId: r.id }, label: `${ctx.manifest.shop.cards[r.defId].title} · countered Tick ${r.counteredTick}` }));
  if (card.effect.kind === 'turn') return Object.keys(FACING).filter(facing => actor.facing !== facing)
    .map(facing => ({ target: { facing }, label: 'Face ' + FACING[facing] }));
  if (card.effect.kind === 'strike') return Object.values(state.members).flatMap(m => {
    if (!m.alive || m.owner === actor.owner) return [];
    const p = state.parties[m.party];
    if (!p?.alive || p.retired || Math.max(Math.abs(p.region.column - actor.region.column),
      Math.abs(p.region.row - actor.region.row)) !== 1) return [];
    return [{ target: { memberId: m.id }, label: memberLabel(m, p) }];
  });
  return [{ label: 'Use on this party' }];
}

/** A modal sheet opened by the match bar. Projection is purely local; settlement may differ. */
export function protocolShopView(app) {
  const seat = app.viewSeat;
  const rival = seat === 'A' ? 'B' : 'A';
  const manifest = app.ctx.manifest.shop;
  const cards = manifest.cards;
  const orderBox = h('div', { class: 'ps-content' });
  const live = h('p', { role: 'status', class: 'ps-announcement' });
  const close = h('button', { type: 'button', class: 'ps-close', 'data-autofocus': true,
    'aria-label': 'Close Protocol Shop', onclick: () => app._closeSheet() }, 'Close', h('span', { 'aria-hidden': 'true' }, ' ×'));
  const sheet = h('div', { class: 'card-sheet protocol-shop', role: 'dialog', 'aria-modal': 'true',
    'aria-labelledby': 'ps-title', 'aria-describedby': 'ps-intro' },
    h('header', { class: 'ps-header' },
      h('div', {}, h('p', { class: 'ps-eyebrow' }, h('span', { 'aria-hidden': 'true' }, '✧ '), 'VerseUs · Match workshop'),
        h('h2', { id: 'ps-title' }, 'Protocol Shop')),
      close),
    h('p', { id: 'ps-intro', class: 'ps-intro' },
      `Shop either stall. Spend a minted Supply card, Bounty, or both. Defeating an enemy formation can turn its leftover Supply into up to ${BOUNTY_CAP} Bounty. Rival purchases can become future shop stock.`),
    live, orderBox);
  let selection = null;
  let supplyId = '';
  let actorId = '';
  let targetIndex = '';

  function plan(command, label, key) {
    if (app.viewSeat !== seat || !app._can(seat).edit) return;
    if (!app._addCommand(seat, command)) {
      live.textContent = 'That order was not added. Check the current plan and try again.';
      return;
    }
    live.textContent = `${label} added to Orders. Nothing is spent until Ready.`;
    sheet.dataset.pulse = key;
    render('details');
  }

  function render(focus) {
    const now = app.state;
    const cmds = app.plans[seat] ?? [];
    const projected = projectPlan(now, app.ctx, seat, cmds).state;
    const current = now.shop;
    const next = projected.shop;
    const editable = seat === app.viewSeat && app._can(seat).edit;
    const drafts = cmds.filter(c => c.type === 'shop_buy' || c.type === 'shop_play').length;
    const tokens = Object.values(projected.players[seat].bank.minor).filter(Boolean)
      .map(id => projected.cards[id]).filter(c => c?.state === 'available' && c.owner === seat)
      .sort((a, b) => a.localColumn - b.localColumn);
    const detail = h('div', { class: 'ps-detail' });
    const editSelection = (nextSelection, restoreFocus) => {
      selection = nextSelection;
      supplyId = actorId = targetIndex = '';
      const narrow = globalThis.matchMedia?.('(max-width: 700px)').matches;
      render(narrow ? 'details' : restoreFocus);
      if (narrow) orderBox.querySelector('.ps-detail').scrollIntoView({ block: 'start' });
    };
    const choice = (key, selected, attrs, text, ...extra) =>
      h('button', { type: 'button', class: 'ps-choice', 'aria-pressed': String(selected),
        'data-focus-key': key, ...attrs }, text, extra);

    function shelf(seller) {
      const yours = seller === seat;
      return h('section', { class: `ps-shelf ${yours ? 'your-shelf' : 'rival-shelf'}`, 'aria-label': `${yours ? 'Your' : 'Rival'} stall, seat ${seller}` },
        h('h3', {}, yours ? 'Your stall' : 'Rival stall', h('span', {}, `Seat ${seller}`)),
        h('div', { class: 'ps-grid' }, ...manifest.offers[seller].flatMap(defId => {
          const card = cards[defId];
          if (!card) return [];
          const selected = selection?.type === 'offer' && selection.seller === seller && selection.defId === defId;
          const available = next.offers[seller].includes(defId);
          const committed = current.offers[seller].includes(defId);
          const opens = available ? quoteShopPurchase(projected, app.ctx, seat,
            { seller, defId }).opensOnTick : null;
          const status = shelfStatus(committed, available, opens);
          const key = `offer-${seller}-${defId}`;
          return [choice(key, selected, { 'data-color': card.color, 'data-available': String(status === 'For sale'), 'data-offer-state': status,
            'aria-label': `${card.title}, ${yours ? 'your' : 'rival'} stall, ${status === 'For sale' ? card.price + ' price' : status}`,
            onclick: () => editSelection({ type: 'offer', seller, defId }, key) },
          insignia(card), h('span', { class: 'ps-choice-copy' }, h('b', {}, card.title),
            h('small', {}, useTitle(card)), h('span', { class: 'ps-price' }, status === 'For sale' ? `◈ ${card.price}` : status)))];
        })));
    }

    function buyDetail({ seller, defId }) {
      const card = cards[defId];
      if (!card) return;
      const available = next.offers[seller].includes(defId);
      detail.append(detailCard(card, seller === seat ? 'Your stall' : 'Rival stall'));
      if (!available) {
        const pending = current.offers[seller].includes(defId);
        detail.append(h('p', { class: 'ps-help' }, pending ? 'Reserved by your draft order. Check Orders to undo it.' : 'That copy has sold. This shelf does not restock during the match.'));
        return;
      }
      const base = { type: 'shop_buy', seller, defId };
      const commandFor = id => id ? { ...base, supplyCardId: id } : base;
      const quote = id => quoteShopPurchase(projected, app.ctx, seat, commandFor(id));
      const selected = tokens.some(c => c.id === supplyId) ? supplyId : '';
      const payment = h('select', { 'data-focus-key': 'payment', id: 'ps-payment', disabled: !editable,
        onchange: e => { supplyId = e.currentTarget.value; render('payment'); } },
        h('option', { value: '', selected: !selected }, 'Bounty only'),
        ...tokens.map(c => {
          const q = quote(c.id);
          const mana = Object.values(c.mana ?? {}).reduce((n, x) => n + x, 0);
          const provenance = `C${c.localColumn}${c.tick != null ? ', Tick ' + c.tick : ''}`;
          return h('option', { value: c.id, selected: c.id === selected },
            `${provenance} · ${fmt(c.supply / app.ctx.U)} Supply${mana ? ' · forfeits ' + mana + ' Mana' : ''}${q.error && !q.opensOnTick ? ' · too little' : ''}`);
        }));
      const q = quote(selected);
      const token = tokens.find(c => c.id === selected);
      const lostAbility = app.ctx.catalog.cards[token?.abilityId]?.title;
      const usedMana = Object.entries(token?.mana ?? {}).filter(([, amount]) => amount > 0);
      const costNote = token ? h('dl', { class: 'ps-cost', 'aria-label': 'What this payment gives up' },
        h('dt', {}, 'Card spent'), h('dd', {}, `C${token.localColumn} · minted Tick ${token.tick}`),
        h('dt', {}, 'Supply removed'), h('dd', {}, `${fmt(token.supply / app.ctx.U)} (entire card)`),
        h('dt', {}, 'Mana forfeited'), h('dd', {}, usedMana.length ? usedMana.map(([color,n]) => `${n} ${color}`).join(', ') : 'None'),
        h('dt', {}, 'Ability forfeited'), h('dd', {}, lostAbility ?? 'None')) : null;
      const settled = current.bounty[seat];
      const projectedBalance = projected.shop.bounty[seat];
      detail.append(h('div', { class: 'ps-stage' },
        h('label', { for: 'ps-payment' }, 'Pay with'), payment,
        h('p', { class: q.error ? 'ps-help ps-error' : 'ps-help' }, q.error ??
          `Price ${q.price}. Spend ${q.supply} Supply and ${q.bounty} Bounty. ${selected ? 'The whole minted card is spent; no change.' : 'No minted card is spent.'}`),
        costNote,
        h('p', { class: 'ps-help ps-balance' }, q.error
          ? `Bounty: ${settled} in wallet · ${projectedBalance} available after queued orders.`
          : `Bounty: ${settled} in wallet · ${projectedBalance - q.bounty} left if this purchase and queued orders resolve.`),
        h('p', { class: 'ps-help' }, 'Queueing does not pay yet. Ready resolves orders; if the rival gets the copy first, payment stays yours.'),
        h('button', { type: 'button', class: 'primary ps-cta', disabled: !editable || !!q.error,
          onclick: () => plan(commandFor(selected), 'Purchase of ' + card.title, 'buy') }, 'Add purchase order')));
    }

    function useDetail({ purchaseId }) {
      const r = next.owned[seat].find(x => x.id === purchaseId);
      const card = cards[r?.defId];
      if (!card) return;
      detail.append(detailCard(card, r.seller === seat ? 'From your stall' : 'From your rival’s stall'));
      const accepted = current.owned[seat].find(x => x.id === r.id);
      if (r.spent) { detail.append(h('p', { class: 'ps-help' },
        accepted?.spent ? 'This copy was spent on play, even if the effect was countered or failed.' : 'Play queued. Check Orders to undo it.')); return; }
      if (readyTick(r) > now.tick) {
        detail.append(h('p', { class: 'ps-help' }, current.owned[seat].some(x => x.id === r.id)
          ? (r.retriedTick != null ? 'Recovered this Tick. It becomes playable on the next Tick.' : 'Purchased this Tick. It becomes playable on the next Tick.')
          : 'Purchase planned. If it resolves, the card becomes playable on the next Tick.'));
        return;
      }
      if (card.effect.kind === 'counter') {
        detail.append(h('p', { class: 'ps-help' }, 'Hold this Instant. A legal counter option appears during a response window.'));
        return;
      }
      const parties = Object.values(projected.parties).filter(p => p.owner === seat && p.alive && !p.retired &&
        projected.activeColumns.includes(p.region.column));
      const options = parties.map(actor => ({ actor, choices: candidateTargets(card, projected, actor, app.ctx, seat).flatMap(x => {
        const cmd = { type: 'shop_play', purchaseId, actorPartyId: actor.id, ...(x.target ? { target: x.target } : {}) };
        return shopPlayError(projected, app.ctx, seat, cmd) ? [] : [{ ...x, cmd }];
      }) })).filter(x => x.choices.length);
      if (!options.length) {
        detail.append(h('p', { class: 'ps-help ps-error' }, card.effect.kind === 'retry' && !shopRetryTargets(projected, app.ctx, seat).length
          ? 'No recoverable Sorcery. You need another purchased Sorcery that was countered on an earlier Tick.'
          : 'No legal party or target in the active columns this Tick.'));
        return;
      }
      const { actor, choices } = options.find(p => p.actor.id === actorId) ?? options[0];
      const picked = choices[Number(targetIndex)] ?? choices[0];
      detail.append(h('div', { class: 'ps-stage' },
        h('label', { for: 'ps-party' }, 'Use from'), h('select', { id: 'ps-party', disabled: !editable, 'data-focus-key': 'party',
          onchange: e => { actorId = e.currentTarget.value; targetIndex = ''; render('party'); } },
        ...options.map(p => h('option', { value: p.actor.id, selected: p.actor.id === actor.id }, partyLabel(p.actor)))),
        ['strike', 'turn', 'retry'].includes(card.effect.kind)
          ? [h('label', { for: 'ps-target' }, 'Target'),
            h('select', { id: 'ps-target', disabled: !editable, 'data-focus-key': 'target',
              onchange: e => { targetIndex = e.currentTarget.value; render('target'); } },
            ...choices.map((x, i) => h('option', { value: String(i), selected: x === picked }, x.label)))] : null,
        h('p', { class: 'ps-help' }, 'This only reserves the effect. Targets and priority are resolved with the public plans.'),
        h('button', { type: 'button', class: 'primary ps-cta', disabled: !editable,
          onclick: () => plan(picked.cmd, card.title, 'play') }, 'Add play order')));
    }

    const owned = next.owned[seat];
    const ownedGrid = h('section', { class: 'ps-holdings', 'aria-label': 'Your Protocol hand' },
      h('h3', {}, 'Your Protocol hand', h('span', {}, owned.filter(r => !r.spent && readyTick(r) <= now.tick).length + ' ready')),
      owned.length ? h('div', { class: 'ps-holding-grid' }, ...owned.flatMap(r => {
        const card = cards[r.defId];
        if (!card) return [];
        const key = `owned-${r.id}`;
        return [choice(key, selection?.type === 'owned' && selection.purchaseId === r.id, {
          'data-color': card.color, 'data-available': String(!r.spent), onclick: () =>
            editSelection({ type: 'owned', purchaseId: r.id }, key),
        }, h('span', { 'aria-hidden': 'true' }, SYMBOL[card.type] ?? '✦'),
        h('b', {}, card.title), h('small', {}, holdingStatus(current.owned[seat].find(x => x.id === r.id), r, now.tick)))];
      })) : h('p', { class: 'ps-help' }, 'No purchases yet. Select a card from either stall.'));
    if (selection?.type === 'offer') buyDetail(selection);
    else if (selection?.type === 'owned') useDetail(selection);
    if (!detail.hasChildNodes()) detail.append(h('div', { class: 'ps-empty' },
      h('span', { 'aria-hidden': 'true' }, '✧'), h('h3', {}, 'Read the card before you trade'),
      h('p', {}, 'Choose an offer to see what it teaches, what it does, and which real Supply card could fund it.')));
    detail.setAttribute('tabindex', '-1');
    detail.dataset.focusKey = 'details';
    const bounty = recentBounty(app.session?.events ?? [], seat, now.tick);
    const bountyLog = h('section', { class: 'ps-bounty-log', 'aria-label': 'Recent Bounty awards' },
      h('strong', {}, 'Bounty sources'),
      bounty.length ? h('ol', {}, ...bounty.map(e => h('li', {}, h('b', {}, '+' + e.amount + ' Bounty'),
        ` · ${partyName(now, e.partyId)} · Tick ${e.tick}; ${e.remainingSupply} whole Supply left.`))) :
        h('p', { class: 'ps-help' }, 'No settled awards yet. Leftover Supply converts on enemy defeat.'));
    orderBox.replaceChildren(
      h('div', { class: 'ps-ledger', 'aria-label': 'Market ledger' },
        h('strong', {}, h('span', { class: 'ps-coin', 'aria-hidden': 'true' }, '◈ '), String(current.bounty[seat]), ' Bounty',
          next.bounty[seat] !== current.bounty[seat] ? ' · ' + next.bounty[seat] + ' after Orders' : ''),
        h('span', {}, `${tokens.length} unreserved Supply ${tokens.length === 1 ? 'card' : 'cards'}`),
        h('span', {}, `Tick ${now.tick} · ${drafts ? drafts + ' market ' + (drafts === 1 ? 'order' : 'orders') : 'No market orders'}`)),
      bountyLog,
      h('div', { class: 'ps-layout' }, h('div', { class: 'ps-shelves' }, shelf(seat), shelf(rival), ownedGrid), detail),
      ...(!editable ? [h('p', { class: 'ps-help' }, 'Browse only: market orders are available during your planning phase.')] : []));
    if (focus) [...orderBox.querySelectorAll('[data-focus-key]')].find(el => el.dataset.focusKey === focus)?.focus({ preventScroll: true });
  }
  render();
  return sheet;
}

/** Creates optional real Instant response controls inside the game's existing stack dialog. */
export function protocolShopResponses(app, request, answer) {
  const ids = request.options?.shopCards ?? [];
  const seat = request.seat;
  const state = app.state;
  if (!ids.length || !state.shop) return [];
  const targets = request.stack.filter(r => request.options.targets?.includes(r.id) && r.seat !== seat).reverse();
  const actors = Object.values(state.parties).filter(p => p.owner === seat && p.alive && !p.retired &&
    state.activeColumns.includes(p.region.column));
  if (!targets.length || !actors.length) return [];
  const options = ids.flatMap(shopPurchaseId => {
    const receipt = state.shop.owned[seat].find(r => r.id === shopPurchaseId);
    const catalog = app.ctx.manifest.shop.cards;
    const card = catalog[receipt?.defId];
    if (!card) return [];
    const actions = targets.flatMap(target => {
      const eligible = actors.find(p => !shopPlayError(state, app.ctx, seat, {
        purchaseId: shopPurchaseId, actorPartyId: p.id, target: { stackId: target.id },
      }, 'response'));
      if (!eligible) return [];
      const targetName = target.title ?? catalog[target.defId]?.title ?? target.defId;
      return [h('button', { type: 'button', 'aria-label': `Use ${card.title} to counter ${targetName}`,
        onclick: () => answer({ shopPurchaseId, actorPartyId: eligible.id, target: { stackId: target.id } }) },
      'Counter ' + targetName)];
    });
    return actions.length ? [h('div', { class: 'ps-response' },
      h('p', {}, h('b', {}, card.title), ' · Loom 🧵'), h('p', { class: 'ps-help' }, card.text), ...actions)] : [];
  });
  return options.length ? [h('section', { class: 'ps-responses', 'aria-label': 'Protocol Instant responses' },
    h('h3', {}, 'Protocol Instants'), ...options)] : [];
}
