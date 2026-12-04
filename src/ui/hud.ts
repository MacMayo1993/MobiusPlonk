import { formatMilli, mulMilli, type Tally } from '../core/index.ts';
import { bump, button, el, money, score } from './dom.ts';

export interface RuleBadge {
  readonly label: string;
  readonly detail: string;
  /** neutral: a plain rule; warn: the audit is not yet satisfied this drop; ok: it is. */
  readonly state: 'neutral' | 'warn' | 'ok';
}

export interface RelicChip {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
}

export interface HudModel {
  /** "Round 3 of 5", "Endless 2" or "Workshop". */
  readonly kicker: string;
  /** The round's name. */
  readonly title: string;
  readonly brief: string;
  readonly quota: number;
  readonly roundScore: number;
  readonly quotaLabel: string;
  readonly dropsLeft: number | null;
  readonly cash: number;
  readonly tally: Tally | null;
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
 * The top of the portrait HUD (GDD §8): round and rule, drops, cash and speed; the quota bar;
 * the chips × multiplier strip; the relic tray; and a polite live region for announcements.
 */
export function mountHud(top: HTMLElement, handlers: HudHandlers): Hud {
  const pause = button('', 'icon-btn hud-pause', () => handlers.onPause());
  pause.setAttribute('aria-label', 'Pause and menu');
  pause.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span>';
  const kicker = el('div', 'hud-kicker');
  const title = el('div', 'hud-round');
  const badge = el('span', 'rule-badge');
  badge.hidden = true;
  const titleBox = el('div', 'hud-title');
  titleBox.append(kicker, title);

  const drops = el('span', 'hud-stat hud-drops');
  const cash = el('span', 'hud-stat hud-cash');
  const speed = button('1×', 'speed-btn', () => handlers.onToggleSpeed());
  speed.setAttribute('aria-label', 'Playback speed');
  const stats = el('div', 'hud-stats');
  stats.append(drops, cash, speed);

  const head = el('div', 'hud-head');
  head.append(pause, titleBox, stats);

  const brief = el('span', 'hud-brief');
  const briefRow = el('div', 'hud-brief-row');
  briefRow.append(badge, brief);
  const quotaText = el('span', 'hud-quota-text');
  const quotaLabel = el('span', 'hud-label', 'Quota');
  const quotaRow = el('div', 'hud-quota');
  quotaRow.append(quotaLabel, quotaText);
  const quotaFill = el('div', 'hud-quota-fill');
  const quotaTrack = el('div', 'hud-quota-track');
  quotaTrack.append(quotaFill);

  const chips = el('span', 'tally-chips');
  const mult = el('span', 'tally-mult');
  const payout = el('span', 'tally-payout');
  const strip = el('div', 'tally');
  strip.setAttribute('aria-label', 'Current drop');
  strip.append(chips, el('span', 'tally-op', '×'), mult, el('span', 'tally-op', '='), payout);

  const tray = el('div', 'relic-tray');
  tray.setAttribute('aria-label', 'Relics');

  const status = el('div', 'hud-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  top.append(head, briefRow, quotaRow, quotaTrack, strip, tray, status);

  let lastChips = 0;
  let lastMult = 0;
  let lastCash = -1;
  let relicKey = '';

  return {
    update(model) {
      kicker.textContent = model.kicker;
      title.textContent = model.title;
      badge.hidden = model.rule === null;
      if (model.rule) {
        badge.textContent = model.rule.label;
        badge.title = model.rule.detail;
        badge.setAttribute('aria-label', `${model.rule.label}: ${model.rule.detail}`);
        badge.dataset.state = model.rule.state;
      }
      brief.textContent = model.brief;
      briefRow.hidden = model.brief === '' && model.rule === null;
      quotaLabel.textContent = model.quotaLabel;
      quotaText.textContent = `${score(model.roundScore)} / ${score(model.quota)}`;
      quotaFill.style.width = `${Math.min(100, (model.roundScore / Math.max(1, model.quota)) * 100)}%`;
      quotaTrack.classList.toggle('is-full', model.roundScore >= model.quota);
      drops.hidden = model.dropsLeft === null;
      drops.textContent = `Drops ${model.dropsLeft ?? 0}`;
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
      payout.textContent = score(mulMilli(tally.chips, tally.multMilli));

      const key = model.relics.map((relic) => relic.id).join();
      if (key !== relicKey) {
        relicKey = key;
        tray.replaceChildren(
          ...model.relics.map((relic) => {
            const chip = button(relic.name, 'relic-chip', () => handlers.onRelic(relic));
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
