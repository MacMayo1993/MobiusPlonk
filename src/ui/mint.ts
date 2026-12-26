import { mintRackPortrait } from '../render/mintCoinArt.ts';
import { bump, button, el } from './dom.ts';
import { GOLD_INKS, middle, ripple, shower } from './sparkle.ts';
import { attachSpiralOrb } from './menu.ts';

/** The roguelike mode's name, as the player sees it. In code it is still a Contract. */
export const RUN_NAME = 'PLÖNK RUN';

/**
 * The Mint's interface (design-log.md, 2026-12-04): the bank and level bar on top; under the
 * board the chute keys (the aim bar, mounted by the app), the rack of chips and the actions.
 * Chips merge by dragging one onto another of the same tier, or by tapping one and then the
 * other (keyboard: Enter on each). The Merge button merges the lowest pair.
 */
export interface MintSlotModel {
  readonly mergeOffer?: {
    readonly target: string;
    readonly price: string;
    readonly affordable: boolean;
  };
  readonly tier: number | null;
  /** "Silver chip, ×3", or "Empty slot". */
  readonly label: string;
  /** "×3" */
  readonly value: string;
  readonly metal: string;
  readonly finish: number | null;
  readonly name: string;
  /** The chip is on the board; it comes back when it lands. */
  readonly airborne: boolean;
  readonly readyAt?: number;
  readonly cooldownMs?: number;
  readonly queued?: boolean;
}

export type UpgradeId = 'slot' | 'hopper' | 'polish' | 'shift';
export type Offer = 'buy' | 'poor' | 'locked' | 'max';

export interface MintUpgradeModel {
  readonly id: UpgradeId;
  readonly name: string;
  readonly level: string;
  readonly effect: string;
  readonly price: string;
  readonly offer: Offer;
}

export interface MintModel {
  readonly brass: string;
  readonly seals: number;
  readonly packsReady: number;
  readonly anchorsReady: number;
  readonly boostLabel: string | null;
  readonly expiringPegs: number;
  readonly rate: string;
  readonly level: number;
  /** 0..1 */
  readonly levelFill: number;
  readonly levelText: string;
  readonly nextUnlock: string;
  readonly slots: readonly MintSlotModel[];
  /** Highest tier a merge can make now. */
  readonly mergeCap: number;
  readonly chip: { readonly price: string; readonly offer: Offer | 'full' };
  readonly merge: { readonly from: number; readonly to: number } | null;
  readonly upgrades: readonly MintUpgradeModel[];
  readonly contract: string;
}

export interface MintHandlers {
  onQueue(slot: number): void;
  onMenu(): void;
  onSealShop(): void;
  onCardUpgrades(): void;
  onBuyChip(): void;
  onMerge(from: number, to: number, expectedTier: number): void;
  onMove(from: number, to: number): void;
  onUpgrade(id: UpgradeId): void;
  onContract(): void;
}

export interface MintView {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  update(model: MintModel): void;
  updateCooldowns(now: number): void;
  /** Close the upgrades drawer and drop any selection. */
  reset(): void;
  /** A little bounce on the bank when brass lands. */
  pulseBank(): void;
  /** Light a slot up: a chip was just minted there. */
  flashSlot(slot: number): void;
}

/** A small brass coin before a price. */
export function coin(): HTMLElement {
  const node = el('span', 'coin');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function priceTag(text: string): HTMLElement {
  const node = el('span', 'price');
  node.append(coin(), el('span', 'price-value', text));
  return node;
}

export interface AwayModel {
  /** "12,345" */
  readonly brass: string;
  /** "Away 5 h 12 min" */
  readonly away: string;
  /** How it was worked out, and what would make it more. */
  readonly note: string;
}

/** The return screen's body: what the Mint made while the player was away. */
export function awayBody(model: AwayModel, onCollect: () => void): HTMLElement {
  const body = el('div', 'modal-body away');
  const amount = el('div', 'away-brass');
  amount.append(coin(), el('strong', '', `+${model.brass}`));
  const collect = button('Collect brass', 'btn btn-primary btn-wide', onCollect);
  collect.dataset.autofocus = '';
  const details = el('details', 'end-breakdown');
  details.append(el('summary', '', model.away), el('p', '', model.note));
  body.append(amount, collect, details);
  return body;
}

/** Drag starts after the pointer travels this far, so a tap stays a tap. */
const DRAG_START_PX = 8;

export function mountMint(handlers: MintHandlers): MintView {
  // Top: Direction A Precision Instrument — smoked-glass header with circular level ring,
  // unified Brass + rate cluster, machined Seal Shop pill with ready pulse, and milestone strip.
  // The 1–6 + Drop aim bar is mounted directly underneath inside `.mint-top` above the board.
  const top = el('div', 'mint-top');
  const menu = button('', 'icon-btn mint-menu', () => handlers.onMenu());
  menu.setAttribute('aria-label', 'Pause Mint');
  menu.innerHTML =
    '<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>';

  const plateNo = el('span', 'mint-level-num');
  const plateLabel = el('span', 'sr-only');
  const levelRing = el('div', 'mint-level-ring');
  levelRing.append(plateLabel, plateNo);

  const bankValue = el('b', 'mint-bank-value');
  const bankRow = el('div', 'mint-bank-row');
  bankRow.append(coin(), el('span', 'sr-only', 'Brass balance '), bankValue);
  const rate = el('span', 'mint-rate');
  const doubleBadge = el('span', 'mint-boost');
  doubleBadge.hidden = true;
  const subRow = el('div', 'mint-sub-row');
  subRow.append(rate, doubleBadge);
  const bank = el('div', 'mint-bank');
  bank.append(bankRow, subRow);

  const cluster = el('div', 'mint-cluster');
  cluster.append(menu, levelRing, bank);

  const seals = button('', 'btn seal-bank', () => handlers.onSealShop());
  const sealGem = el('span', 'seal-gem');
  sealGem.setAttribute('aria-hidden', 'true');
  const sealsCount = el('span', 'seal-count');
  const sealsCue = el('span', 'seal-cue', 'Shoppe ›');
  const sealsPulse = el('span', 'seal-pulse');
  sealsPulse.setAttribute('aria-hidden', 'true');
  sealsPulse.hidden = true;
  seals.append(sealGem, sealsCount, sealsCue, sealsPulse);

  const contract = button('', 'mint-run', () => {
    contract.classList.add('is-warping');
    window.setTimeout(() => contract.classList.remove('is-warping'), 320);
    handlers.onContract();
  });
  const portal = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  portal.setAttribute('viewBox', '0 0 180 56');
  portal.setAttribute('class', 'mint-run-portal');
  portal.setAttribute('aria-hidden', 'true');
  portal.innerHTML =
    '<g class="portal-layer portal-outer">' +
    '<path d="M26 28 C26 10, 70 10, 90 28 C110 46, 154 46, 154 28 C154 10, 110 10, 90 28 C70 46, 26 46, 26 28 Z" fill="none" stroke="url(#mint-run-grad)" stroke-width="1.4" opacity="0.72"/>' +
    '</g>' +
    '<g class="portal-layer portal-inner">' +
    '<ellipse cx="90" cy="28" rx="58" ry="18" fill="none" stroke="#b8dcff" stroke-width="1" stroke-dasharray="5 5" opacity="0.55"/>' +
    '<ellipse cx="90" cy="28" rx="38" ry="12" fill="none" stroke="#ffc8b0" stroke-width="1" stroke-dasharray="4 4" opacity="0.55"/>' +
    '</g>' +
    '<defs><linearGradient id="mint-run-grad" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#6da8d9"/>' +
    '<stop offset="50%" stop-color="#ffe7a8"/>' +
    '<stop offset="100%" stop-color="#e87956"/>' +
    '</linearGradient></defs>';
  contract.append(portal, el('span', 'mint-run-label', 'PLÖNK'));
  const resetContractWarp = () => {
    contract.style.setProperty('--mx', '0');
    contract.style.setProperty('--my', '0');
    contract.style.setProperty('--px', '50%');
    contract.style.setProperty('--py', '50%');
    contract.classList.remove('is-hovered');
  };
  contract.addEventListener('pointermove', (e) => {
    if (
      document.body.dataset.motion === 'reduced' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const r = contract.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    contract.style.setProperty('--mx', nx.toFixed(3));
    contract.style.setProperty('--my', ny.toFixed(3));
    contract.style.setProperty('--px', `${(((nx + 1) / 2) * 100).toFixed(1)}%`);
    contract.style.setProperty('--py', `${(((ny + 1) / 2) * 100).toFixed(1)}%`);
    contract.classList.add('is-hovered');
  });
  contract.addEventListener('pointerleave', resetContractWarp);
  resetContractWarp();
  const contractOrb = attachSpiralOrb(
    contract,
    () => document.getElementById('app')?.dataset.screen === 'mint',
  );

  const head = el('div', 'mint-head');
  const links = el('div', 'mint-links');
  links.append(contract, seals);
  head.append(cluster, links);

  const levelNext = el('span', 'mint-level-next');
  const levelText = el('span', 'mint-level-text');
  const levelRow = el('div', 'mint-level');
  levelRow.append(levelNext, levelText);
  top.append(head, levelRow);

  // Bottom: upgrades drawer, tactile chip rack, and three action buttons.
  const bottom = el('div', 'mint-bottom');
  const rack = el('div', 'rack');
  rack.setAttribute('role', 'group');
  rack.setAttribute('aria-label', 'PLONK rack');
  const buyChip = button('', 'mint-action mint-buy', () => handlers.onBuyChip());
  const buyLabel = el('span', 'mint-action-label', 'Buy');
  const buyPrice = el('span', 'mint-action-detail');
  buyChip.append(buyLabel, buyPrice);
  let pricedPair: MintModel['merge'] = null;
  const mergeBest = button('', 'mint-action mint-merge', () => {
    if (pricedPair) release(pricedPair.from, pricedPair.to);
  });
  const mergeDetail = el('span', 'mint-action-detail');
  mergeBest.append(el('span', 'mint-action-label', 'Merge'), mergeDetail);
  const upgradesToggle = button('', 'mint-action', () =>
    setDrawer(upgradesToggle.getAttribute('aria-expanded') !== 'true'),
  );
  upgradesToggle.setAttribute('aria-expanded', 'false');
  const upgradesDot = el('span', 'mint-dot');
  upgradesDot.setAttribute('aria-hidden', 'true');
  const upgradesDetail = el('span', 'mint-action-detail');
  upgradesToggle.append(el('span', 'mint-action-label', 'Upgrades'), upgradesDetail, upgradesDot);
  const actions = el('div', 'mint-actions');
  actions.append(buyChip, mergeBest, upgradesToggle);

  const drawer = el('section', 'mint-drawer');
  drawer.id = 'mint-upgrades';
  drawer.hidden = true;
  upgradesToggle.setAttribute('aria-controls', drawer.id);
  const drawerHead = el('header', 'mint-drawer-head');
  const close = button('', 'modal-close', () => setDrawer(false));
  close.setAttribute('aria-label', 'Close upgrades');
  const cross = el('span', 'modal-x', '×');
  cross.setAttribute('aria-hidden', 'true');
  close.append(cross);
  drawerHead.append(el('h2', 'mint-drawer-title', 'Upgrades'), close);
  const upgradeList = el('div', 'mint-upgrades');
  drawer.append(
    drawerHead,
    button('Upgrade pegs', 'btn btn-wide', handlers.onCardUpgrades),
    upgradeList,
  );
  bottom.append(rack, actions, drawer);

  drawer.addEventListener('keydown', (event) => {
    // On short screens the open drawer covers its trigger. Close before tabbing back to it.
    if (
      event.key === 'Escape' ||
      (event.key === 'Tab' && event.shiftKey && event.target === close)
    ) {
      event.preventDefault();
      event.stopPropagation();
      setDrawer(false);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.stopPropagation();
    }
  });

  function setDrawer(open: boolean): void {
    const restore = drawer.contains(document.activeElement);
    drawer.hidden = !open;
    upgradesToggle.setAttribute('aria-expanded', String(open));
    upgradesToggle.classList.toggle('is-open', open);
    if (open) close.focus({ preventScroll: true });
    else if (restore) upgradesToggle.focus({ preventScroll: true });
  }

  // Upgrade rows, built once.
  const rows = new Map<
    UpgradeId,
    { row: HTMLElement; level: HTMLElement; effect: HTMLElement; buy: HTMLButtonElement }
  >();
  const rowFor = (id: UpgradeId, name: string): void => {
    const row = el('div', 'mint-upgrade');
    const level = el('span', 'mint-upgrade-level');
    const effect = el('span', 'mint-upgrade-effect item-description');
    const text = el('div', 'mint-upgrade-text');
    const title = el('div', 'mint-upgrade-name');
    title.append(el('span', '', name), level);
    text.append(title, effect);
    const buy = button('', 'btn mint-upgrade-buy', () => handlers.onUpgrade(id));
    row.append(text, buy);
    upgradeList.append(row);
    rows.set(id, { row, level, effect, buy });
  };

  // Slots, rebuilt when the rack grows. `keys` remembers what each slot shows.
  let slotNodes: HTMLButtonElement[] = [];
  const keys: string[] = [];
  let model: MintModel | null = null;
  let selected: number | null = null;
  let suppressClick = false;

  const chipNode = (slot: MintSlotModel): HTMLElement => {
    const chip = el('span', `slot-chip tier-${slot.tier}`);
    chip.style.setProperty('--metal', slot.metal);
    const portrait = el('img', 'slot-portrait');
    portrait.src = mintRackPortrait(slot.finish!);
    portrait.alt = '';
    portrait.draggable = false;
    chip.append(portrait);
    return chip;
  };

  const canMerge = (from: number, to: number): boolean => {
    const a = model?.slots[from];
    const b = model?.slots[to];
    return (
      !!a &&
      !!b &&
      from !== to &&
      a.tier !== null &&
      a.tier === b.tier &&
      !a.airborne &&
      !b.airborne &&
      a.tier < model!.mergeCap
    );
  };

  const markTargets = (from: number | null): void => {
    pricedPair = model?.merge ?? null;
    if (from !== null) {
      const to = slotNodes.findIndex((_, i) => canMerge(from, i));
      pricedPair = to < 0 ? null : { from, to };
    }
    const quote = pricedPair && model?.slots[pricedPair.from]?.mergeOffer;
    const focused = document.activeElement === mergeBest;
    mergeBest.disabled = !quote?.affordable;
    if (focused && mergeBest.disabled) upgradesToggle.focus();
    mergeBest.classList.toggle('is-ready', !!quote?.affordable);
    mergeDetail.replaceChildren(quote ? priceTag(quote.price) : '—');
    mergeBest.title = quote
      ? `Merge into ${quote.target} for ${quote.price} brass`
      : 'Merge two matching PLONKS';
    mergeBest.setAttribute('aria-label', mergeBest.title);
    slotNodes.forEach((node, i) => {
      node.classList.toggle('is-target', !!quote?.affordable && from !== null && canMerge(from, i));
      node.classList.toggle('is-selected', i === selected);
      node.setAttribute('aria-pressed', String(i === selected));
    });
  };

  const release = (from: number, to: number): void => {
    const a = model?.slots[from];
    const b = model?.slots[to];
    if (!a || !b || from === to || a.airborne || b.airborne) return;
    if (a.tier !== null && a.tier === b.tier) handlers.onMerge(from, to, a.tier);
    else handlers.onMove(from, to);
  };

  const tapSlot = (index: number): void => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const slot = model?.slots[index];
    if (!slot) return;
    if (selected === null && !slot.airborne && (slot.queued || (slot.readyAt ?? 0) > Date.now())) {
      handlers.onQueue(index);
      return;
    }
    if (selected === null) {
      if (slot.tier !== null && !slot.airborne) selected = index;
    } else if (selected === index) {
      selected = null;
    } else {
      const from = selected;
      selected = null;
      if (slot.airborne) selected = from;
      else release(from, index);
    }
    markTargets(selected);
  };

  // Drag with a floating chip; the slot under the pointer on release is the target.
  let drag: {
    from: number;
    pointer: number;
    x: number;
    y: number;
    ghost: HTMLElement | null;
  } | null = null;

  const endDrag = (): void => {
    if (!drag) return;
    drag.ghost?.remove();
    slotNodes[drag.from]?.classList.remove('is-lifted');
    drag = null;
    markTargets(selected);
  };

  rack.addEventListener('pointerdown', (event) => {
    const node = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    if (!node || event.button !== 0) return;
    const from = Number(node.dataset.slot);
    const slot = model?.slots[from];
    if (!slot || slot.tier === null || slot.airborne) return;
    drag = { from, pointer: event.pointerId, x: event.clientX, y: event.clientY, ghost: null };
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_START_PX) return;
      const slot = model?.slots[drag.from];
      if (!slot) return;
      drag.ghost = el('div', 'rack-ghost');
      drag.ghost.append(chipNode(slot));
      document.body.append(drag.ghost);
      slotNodes[drag.from]?.classList.add('is-lifted');
      selected = null;
      markTargets(drag.from);
    }
    drag.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
  });
  window.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (drag.ghost) {
      const under = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-slot]');
      if (under && rack.contains(under)) release(drag.from, Number(under.dataset.slot));
      // The click that follows this pointerup is the end of the drag, not a tap.
      suppressClick = true;
      window.setTimeout(() => (suppressClick = false), 0);
    }
    endDrag();
  });
  window.addEventListener('pointercancel', endDrag);
  rack.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selected !== null) {
      event.stopPropagation();
      selected = null;
      markTargets(null);
    }
  });

  const buildSlots = (count: number): void => {
    rack.replaceChildren();
    keys.length = 0;
    slotNodes = Array.from({ length: count }, (_, i) => {
      const node = button('', 'slot', () => tapSlot(i));
      node.dataset.slot = String(i);
      rack.append(node);
      return node;
    });
    // Keep every owned slot on screen, with at most six coins per row.
    rack.style.setProperty('--cols', String(count <= 6 ? count : Math.ceil(count / 2)));
  };

  const offerState = (node: HTMLButtonElement, offer: string): void => {
    const focused = document.activeElement === node;
    node.disabled = offer !== 'buy';
    node.dataset.offer = offer;
    if (focused && node.disabled) {
      if (drawer.contains(node)) close.focus();
      else upgradesToggle.focus();
    }
  };

  let nextCooldownPaint = 0;
  function updateCooldowns(now: number): void {
    if (now < nextCooldownPaint || !model) return;
    nextCooldownPaint = now + 100;
    model.slots.forEach((slot, i) => {
      const node = slotNodes[i]!;
      const remaining = slot.airborne ? 0 : Math.max(0, (slot.readyAt ?? 0) - now);
      node.classList.toggle('is-cooling', remaining > 0);
      node.classList.toggle('is-queued', !!slot.queued);
      if (remaining && slot.cooldownMs) {
        const filled = Math.max(0, 1 - remaining / slot.cooldownMs);
        node.style.setProperty('--cooldown-fill', Math.round(filled * 360) + 'deg');
      }
      const action = slot.queued ? 'Queued' : remaining ? 'Tap to queue' : '';
      const status = slot.airborne
        ? 'In flight'
        : remaining
          ? Math.ceil(remaining / 1000) + 's'
          : '';
      const label = [slot.label, status, action].filter(Boolean).join(', ');
      if (node.title !== label) {
        node.title = label;
        node.setAttribute('aria-label', label);
      }
      const value = node.querySelector('.slot-value');
      const text = slot.queued
        ? remaining
          ? `Next · ${status}`
          : 'Next'
        : remaining
          ? status
          : slot.value;
      if (value && value.textContent !== text) value.textContent = text;
    });
  }

  return {
    top,
    bottom,
    updateCooldowns,
    update(next) {
      model = next;
      contractOrb.start();
      plateNo.textContent = `L${next.level}`;
      plateLabel.textContent = `Mint level ${next.level}`;
      levelRing.style.setProperty('--level-fill', `${Math.round(next.levelFill * 360)}deg`);
      top.style.setProperty('--level-pct', `${Math.round(next.levelFill * 100)}%`);
      bankValue.textContent = next.brass;
      sealsCount.textContent = String(next.seals);
      const hasPull = next.packsReady > 0 || next.anchorsReady > 0;
      sealsPulse.hidden = !hasPull;
      seals.classList.toggle('is-ready', hasPull);
      seals.setAttribute(
        'aria-label',
        `Avante Garde Carde Shoppe · ${next.seals} seals${next.packsReady > 0 ? ` · ${next.packsReady} pack ready` : ''}`,
      );
      seals.title = hasPull
        ? 'Avante Garde Carde Shoppe · pack or anchor ready'
        : 'Avante Garde Carde Shoppe';
      rate.textContent = next.rate;
      doubleBadge.hidden = next.boostLabel === null;
      if (next.boostLabel) doubleBadge.textContent = next.boostLabel;
      levelNext.textContent = next.expiringPegs > 0 ? `${next.expiringPegs} with 1 use left` : '';
      levelText.textContent = next.levelText;
      levelRow.hidden = next.expiringPegs === 0;

      if (slotNodes.length !== next.slots.length) buildSlots(next.slots.length);
      next.slots.forEach((slot, i) => {
        const key = `${slot.finish}|${slot.airborne}`;
        const node = slotNodes[i]!;
        node.classList.toggle('is-airborne', slot.airborne);
        node.classList.toggle('is-empty', slot.tier === null);
        if (keys[i] === key) return;
        keys[i] = key;
        node.replaceChildren();
        if (slot.tier === null) return;
        node.append(
          chipNode(slot),
          el('span', 'slot-name', slot.name),
          el('span', 'slot-value', slot.value),
        );
      });
      keys.length = next.slots.length;
      nextCooldownPaint = 0;
      updateCooldowns(Date.now());
      if (selected !== null) {
        const slot = next.slots[selected];
        if (!slot || slot.tier === null || slot.airborne) selected = null;
      }
      markTargets(drag?.ghost ? drag.from : selected);

      buyPrice.replaceChildren(
        next.chip.offer === 'full' ? el('span', '', 'Rack full') : priceTag(next.chip.price),
      );
      offerState(buyChip, next.chip.offer);
      contract.setAttribute('aria-description', next.contract);

      if (rows.size === 0) for (const up of next.upgrades) rowFor(up.id, up.name);
      let ready = 0;
      for (const up of next.upgrades) {
        const row = rows.get(up.id);
        if (!row) continue;
        row.level.textContent = up.level;
        row.effect.textContent = up.effect;
        row.row.dataset.offer = up.offer;
        offerState(row.buy, up.offer);
        row.buy.replaceChildren(
          up.offer === 'max' || up.offer === 'locked'
            ? el('span', '', up.price)
            : priceTag(up.price),
        );
        if (up.offer === 'buy') ready++;
      }
      upgradesDot.hidden = ready === 0;
      upgradesDetail.textContent = ready > 0 ? `${ready} ready` : `Lv ${next.level}`;
    },
    reset() {
      setDrawer(false);
      selected = null;
      endDrag();
    },
    pulseBank() {
      bump(bankValue);
    },
    flashSlot(slot) {
      const node = slotNodes[slot];
      if (!node) return;
      node.classList.remove('is-minted');
      void node.offsetWidth;
      node.classList.add('is-minted');
      // The die lands a third of the way in (slot-minted in styles.css).
      window.setTimeout(() => {
        const at = middle(node.isConnected ? node : null);
        if (!at) return;
        ripple(at.x, at.y, '#ffd873', at.w * 0.9, 0.4);
        shower({ ...at, count: 16, colours: GOLD_INKS, speed: 300 });
      }, 210);
    },
  };
}
