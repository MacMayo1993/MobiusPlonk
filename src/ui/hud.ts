import { formatMilli, settle, type RelicId, type DropTally } from '../core/index.ts';
import { itemArt } from './workshopArt.ts';
import { bump, button, el, money, score } from './dom.ts';

export interface RuleBadge {
  readonly label: string;
  readonly detail: string;
  /** neutral: a plain rule; warn: the audit is not yet satisfied this drop; ok: it is. */
  readonly state: 'neutral' | 'warn' | 'ok';
}

export interface RelicChip {
  readonly id: RelicId;
  readonly name: string;
  readonly summary: string;
}

export interface HudModel {
  /** The plate at the left: "R3" ("E2" in Endless, "WS" in the workshop) over "of 10". */
  readonly plate: string;
  readonly plateOf: string;
  /** The plate in words, for assistive technology: "Round 3 of 10". */
  readonly plateLabel: string;
  /** The round's name. */
  readonly title: string;
  readonly quota: number;
  readonly roundScore: number;
  readonly quotaLabel: string;
  readonly dropsLeft: number | null;
  /** Drops this round started with, for the pips. */
  readonly dropsTotal: number;
  readonly cash: number;
  readonly tally: DropTally | null;
  /** The drop is a negadisc: what it pays comes off the round score. */
  readonly nega: boolean;
  readonly rule: RuleBadge | null;
  readonly relics: readonly RelicChip[];
  readonly speed: number;
  readonly status: string;
}

export interface HudHandlers {
  onPause(): void;
  onToggleSpeed(): void;
  onRelic(relic: RelicChip): void;
}

export interface Hud {
  update(model: HudModel): void;
}

/**
 * The top of the portrait HUD (GDD §8): the round plate and name, drops as pips, cash and speed;
 * the active rule and segmented quota meter; the chips × multiplier readout; the
 * relic tray; and a polite live region for announcements.
 */
export function mountHud(top: HTMLElement, handlers: HudHandlers): Hud {
  const pause = button('', 'icon-btn hud-pause', () => handlers.onPause());
  pause.setAttribute('aria-label', 'Pause and menu');
  pause.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span>';
  const plateNo = el('span', 'hud-plate-no');
  const plateOf = el('span', 'hud-plate-of');
  const plateLabel = el('span', 'sr-only');
  plateNo.setAttribute('aria-hidden', 'true');
  plateOf.setAttribute('aria-hidden', 'true');
  const plate = el('div', 'hud-plate');
  plate.append(plateLabel, plateNo, plateOf);
  const title = el('div', 'hud-round');
  const badge = el('span', 'rule-badge');
  badge.hidden = true;

  const drops = el('span', 'hud-stat hud-drops');
  const pips = el('span', 'pips');
  pips.setAttribute('aria-hidden', 'true');
  const dropsText = el('span', 'sr-only');
  drops.append(pips, dropsText);
  const cash = el('span', 'hud-stat hud-cash');
  const speed = button('1×', 'speed-btn', () => handlers.onToggleSpeed());
  speed.setAttribute('aria-label', 'Playback speed');
  const stats = el('div', 'hud-stats');
  stats.append(drops, cash, speed);

  const head = el('div', 'hud-head');
  head.append(pause, plate, title, stats);

  const quotaText = el('span', 'hud-quota-text');
  const quotaLabel = el('span', 'hud-label', 'Quota');
  const quotaRow = el('div', 'hud-quota');
  quotaRow.append(quotaLabel, badge, quotaText);
  const quotaFill = el('div', 'hud-quota-fill');
  const quotaTrack = el('div', 'hud-quota-track');
  quotaTrack.append(quotaFill);

  const cell = (className: string, label: string): HTMLElement => {
    const node = el('span', `tally-cell ${className}`);
    const value = el('b', 'tally-value', '0');
    node.append(el('small', 'tally-label', label), value);
    return value;
  };
  const chips = cell('tally-chips', 'Chips');
  const mult = cell('tally-mult', 'Mult');
  const payout = cell('tally-payout', 'Drop pays');
  const payoutLabel = payout.previousElementSibling!;
  const strip = el('div', 'tally');
  strip.setAttribute('aria-label', 'Current drop');
  strip.append(
    chips.parentElement!,
    el('span', 'tally-op', '×'),
    mult.parentElement!,
    el('span', 'tally-op', '='),
    payout.parentElement!,
  );

  const tray = el('div', 'relic-tray');
  tray.setAttribute('aria-label', 'Relics');

  const status = el('div', 'hud-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  top.append(head, quotaRow, quotaTrack, strip, tray, status);

  let lastChips = 0;
  let lastMult = 0;
  let lastCash = -1;
  let relicKey = '';
  let pipKey = '';

  return {
    update(model) {
      plateNo.textContent = model.plate;
      plateOf.textContent = model.plateOf;
      plateLabel.textContent = model.plateLabel;
      title.textContent = model.title;
      badge.hidden = model.rule === null;
      if (model.rule) {
        badge.textContent = model.rule.label;
        badge.title = model.rule.detail;
        badge.setAttribute('aria-label', `${model.rule.label}: ${model.rule.detail}`);
        badge.dataset.state = model.rule.state;
      }
      quotaLabel.textContent = model.quotaLabel;
      quotaText.textContent = `${score(model.roundScore)} / ${score(model.quota)}`;
      const filled = Math.min(1, model.roundScore / Math.max(1, model.quota));
      quotaFill.style.width = `${filled * 100}%`;
      quotaTrack.classList.toggle('is-full', model.roundScore >= model.quota);
      drops.hidden = model.dropsLeft === null;
      const left = model.dropsLeft ?? 0;
      dropsText.textContent = `${left} of ${model.dropsTotal} drops left`;
      const nextPips = `${left}/${model.dropsTotal}`;
      if (nextPips !== pipKey) {
        pipKey = nextPips;
        pips.replaceChildren(
          ...Array.from({ length: Math.max(model.dropsTotal, left) }, (_, i) =>
            el('i', i < left ? 'pip is-on' : 'pip'),
          ),
        );
      }
      cash.textContent = money(model.cash);
      if (lastCash >= 0 && model.cash > lastCash) bump(cash);
      lastCash = model.cash;
      speed.textContent = `${model.speed}×`;
      speed.setAttribute('aria-pressed', String(model.speed > 1));

      strip.hidden = model.tally === null;
      const tally = model.tally ?? { chips: 0, multMilli: 0 };
      chips.textContent = score(tally.chips);
      mult.textContent = formatMilli(tally.multMilli);
      if (tally.chips > lastChips) bump(chips);
      if (tally.multMilli > lastMult) bump(mult);
      if (tally.chips > lastChips || tally.multMilli > lastMult) bump(payout);
      lastChips = tally.chips;
      lastMult = tally.multMilli;
      const net = settle(tally).raw;
      const takes = model.nega || net < 0;
      const pays = score(Math.abs(net));
      payout.textContent = takes && pays !== '0' ? `−${pays}` : pays;
      strip.classList.toggle('is-nega', takes);
      payoutLabel.textContent = tally.rift
        ? `After Rift −${score(settle(tally.rift).raw)}`
        : model.nega
          ? 'Negadisc takes'
          : 'Drop pays';

      const key = model.relics.map((relic) => relic.id).join();
      if (key !== relicKey) {
        relicKey = key;
        tray.replaceChildren(
          ...model.relics.map((relic) => {
            const chip = button(relic.name, 'relic-chip', () => handlers.onRelic(relic));
            chip.prepend(itemArt(relic.id));
            chip.title = relic.summary;
            chip.setAttribute('aria-label', `${relic.name}: ${relic.summary}`);
            return chip;
          }),
        );
      }
      tray.hidden = model.relics.length === 0;
      if (status.textContent !== model.status) status.textContent = model.status;
    },
  };
}
