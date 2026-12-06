import { bump, button, el } from './dom.ts';

/** The roguelike mode's name, as the player sees it. In code it is still a Contract. */
export const RUN_NAME = 'PLÖNK RUN';

/**
 * The Mint's interface (design-log.md, 2026-12-04): the bank and level bar on top; under the
 * board the chute keys (the aim bar, mounted by the app), the rack of chips and the actions.
 * Chips merge by dragging one onto another of the same tier, or by tapping one and then the
 * other (keyboard: Enter on each). The Merge button merges the lowest pair.
 */
export interface MintSlotModel {
  readonly tier: number | null;
  /** "Silver chip, ×3", or "Empty slot". */
  readonly label: string;
  /** "×3" */
  readonly value: string;
  readonly metal: string;
  readonly ring: string;
  /** The chip is on the board; it comes back when it lands. */
  readonly airborne: boolean;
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
  readonly doubleLeft: string | null;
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
  readonly merge: string | null;
  readonly upgrades: readonly MintUpgradeModel[];
  readonly contract: string;
}

export interface MintHandlers {
  onMenu(): void;
  onSealShop(): void;
  onBuyChip(): void;
  onMergeBest(): void;
  onMerge(from: number, to: number): void;
  onMove(from: number, to: number): void;
  onUpgrade(id: UpgradeId): void;
  onContract(): void;
}

export interface MintView {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  update(model: MintModel): void;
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
  const amount = el('p', 'away-brass');
  amount.append(coin(), el('b', '', `+${model.brass}`), el('span', 'away-unit', 'brass'));
  const collect = button('Collect', 'btn btn-primary btn-wide', onCollect);
  collect.dataset.autofocus = '';
  body.append(
    el('p', 'away-time', model.away),
    amount,
    el('p', 'confirm-text away-note', model.note),
    collect,
  );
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
  menu.setAttribute('aria-label', 'Menu');
  menu.innerHTML =
    '<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>';

  const plateNo = el('span', 'mint-level-num');
  const plateLabel = el('span', 'sr-only');
  const levelRing = el('div', 'mint-level-ring');
  levelRing.append(plateLabel, plateNo);

  const bankValue = el('b', 'mint-bank-value');
  const bankRow = el('div', 'mint-bank-row');
  bankRow.append(coin(), bankValue);
  const rate = el('span', 'mint-rate');
  const doubleBadge = el('span', 'mint-boost');
  doubleBadge.hidden = true;
  const subRow = el('div', 'mint-sub-row');
  subRow.append(rate, doubleBadge);
  const bank = el('div', 'mint-bank');
  bank.append(bankRow, subRow);

  const cluster = el('div', 'mint-cluster');
  cluster.append(levelRing, bank);

  const seals = button('', 'btn seal-bank', () => handlers.onSealShop());
  const sealGem = el('span', 'seal-gem');
  sealGem.setAttribute('aria-hidden', 'true');
  const sealsCount = el('span', 'seal-count');
  const sealsCue = el('span', 'seal-cue', 'Shop ›');
  const sealsPulse = el('span', 'seal-pulse');
  sealsPulse.setAttribute('aria-hidden', 'true');
  sealsPulse.hidden = true;
  seals.append(sealGem, sealsCount, sealsCue, sealsPulse);

  const head = el('div', 'mint-head');
  head.append(menu, cluster, seals);

  const levelNext = el('span', 'mint-level-next');
  const levelText = el('span', 'mint-level-text');
  const levelRow = el('div', 'mint-level');
  levelRow.append(levelNext, levelText);
  top.append(head, levelRow);

  // Bottom: upgrades drawer, tactile chip rack, and 4-key console with PLÖNK RUN as hero CTA.
  const bottom = el('div', 'mint-bottom');
  const rack = el('div', 'rack');
  rack.setAttribute('role', 'group');
  rack.setAttribute('aria-label', 'Rack');

  const buyChip = button('', 'mint-action mint-buy', () => handlers.onBuyChip());
  const buyLabel = el('span', 'mint-action-label', 'Buy');
  const buyPrice = el('span', 'mint-action-detail');
  buyChip.append(buyLabel, buyPrice);
  const mergeBest = button('', 'mint-action mint-merge', () => handlers.onMergeBest());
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
  const contract = button('', 'mint-action mint-run twist', () => handlers.onContract());
  const contractDetail = el('span', 'mint-action-detail mint-run-detail');
  const runName = el('span', 'mint-run-name', RUN_NAME);
  contract.append(runName, contractDetail);
  const actions = el('div', 'mint-actions');
  actions.append(buyChip, mergeBest, upgradesToggle, contract);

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
  drawer.append(drawerHead, upgradeList);
  bottom.append(drawer, rack, actions);

  function setDrawer(open: boolean): void {
    drawer.hidden = !open;
    upgradesToggle.setAttribute('aria-expanded', String(open));
    upgradesToggle.classList.toggle('is-open', open);
  }

  // Upgrade rows, built once.
  const rows = new Map<
    UpgradeId,
    { row: HTMLElement; level: HTMLElement; effect: HTMLElement; buy: HTMLButtonElement }
  >();
  const rowFor = (id: UpgradeId, name: string): void => {
    const row = el('div', 'mint-upgrade');
    const level = el('span', 'mint-upgrade-level');
    const effect = el('span', 'mint-upgrade-effect');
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
    chip.style.setProperty('--ring', slot.ring);
    chip.append(el('span', 'slot-face'));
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
      !b.airborne &&
      a.tier < model!.mergeCap
    );
  };

  const markTargets = (from: number | null): void => {
    slotNodes.forEach((node, i) => {
      node.classList.toggle('is-target', from !== null && canMerge(from, i));
      node.classList.toggle('is-selected', i === selected);
      node.setAttribute('aria-pressed', String(i === selected));
    });
  };

  const release = (from: number, to: number): void => {
    const a = model?.slots[from];
    const b = model?.slots[to];
    if (!a || !b || from === to || b.airborne) return;
    if (a.tier !== null && a.tier === b.tier) handlers.onMerge(from, to);
    else handlers.onMove(from, to);
  };

  const tapSlot = (index: number): void => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const slot = model?.slots[index];
    if (!slot) return;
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
    // One row up to eight slots; past that, two rows of six.
    rack.style.setProperty('--cols', String(count <= 8 ? Math.max(6, count) : 6));
  };

  const offerState = (node: HTMLButtonElement, offer: string): void => {
    node.disabled = offer !== 'buy';
    node.dataset.offer = offer;
  };

  return {
    top,
    bottom,
    update(next) {
      model = next;
      plateNo.textContent = String(next.level);
      plateLabel.textContent = `Mint level ${next.level}`;
      levelRing.style.setProperty('--level-fill', `${Math.round(next.levelFill * 360)}deg`);
      bankValue.textContent = next.brass;
      sealsCount.textContent = String(next.seals);
      const hasPull = next.packsReady > 0 || next.anchorsReady > 0;
      sealsPulse.hidden = !hasPull;
      seals.classList.toggle('is-ready', hasPull);
      seals.setAttribute(
        'aria-label',
        `Seal shop · ${next.seals} seals${next.packsReady > 0 ? ` · ${next.packsReady} pack ready` : ''}`,
      );
      seals.title = hasPull ? 'Seal shop · pack or anchor ready' : 'Seal shop';
      rate.textContent = next.rate;
      doubleBadge.hidden = next.doubleLeft === null;
      if (next.doubleLeft) doubleBadge.textContent = `2× ${next.doubleLeft}`;
      levelNext.textContent =
        next.anchorsReady > 0
          ? `★ ${next.anchorsReady} permanent anchor ready in Shop`
          : next.expiringPegs > 0
            ? `${next.expiringPegs === 1 ? '1 forged peg' : `${next.expiringPegs} forged pegs`} · 1 run left`
            : next.nextUnlock;
      levelNext.classList.toggle('is-anchor', next.anchorsReady > 0);
      levelNext.classList.toggle('is-expiring', next.anchorsReady === 0 && next.expiringPegs > 0);
      levelText.textContent = next.levelText;

      if (slotNodes.length !== next.slots.length) buildSlots(next.slots.length);
      next.slots.forEach((slot, i) => {
        const key = `${slot.tier}|${slot.airborne}|${slot.ring}`;
        const node = slotNodes[i]!;
        node.setAttribute('aria-label', slot.airborne ? `${slot.label}, in the air` : slot.label);
        node.classList.toggle('is-airborne', slot.airborne);
        node.classList.toggle('is-empty', slot.tier === null);
        if (keys[i] === key) return;
        keys[i] = key;
        node.replaceChildren();
        if (slot.tier === null) return;
        node.append(chipNode(slot), el('span', 'slot-value', slot.value));
      });
      keys.length = next.slots.length;
      if (selected !== null) {
        const slot = next.slots[selected];
        if (!slot || slot.tier === null || slot.airborne) selected = null;
      }
      markTargets(drag?.ghost ? drag.from : selected);

      buyPrice.replaceChildren(
        next.chip.offer === 'full' ? el('span', '', 'Rack full') : priceTag(next.chip.price),
      );
      offerState(buyChip, next.chip.offer);
      mergeBest.disabled = next.merge === null;
      mergeBest.classList.toggle('is-ready', next.merge !== null);
      mergeDetail.textContent = next.merge ?? '—';
      contractDetail.textContent = next.contract;
      // A saved run reads "Resume …" or "Run complete …"; a fresh one describes the mode.
      contract.classList.toggle('has-save', /^(Resume|Run complete)/.test(next.contract));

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
    },
  };
}
