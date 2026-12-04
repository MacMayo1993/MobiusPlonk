import { formatMilli, mulMilli, type Tally } from '../core/index.ts';

export type DropAction = 'drop' | 'skip' | 'newRun';

export interface HudModel {
  readonly roundNumber: number;
  readonly roundName: string;
  readonly roundBrief: string;
  readonly quota: number;
  readonly roundScore: number;
  readonly dropsLeft: number;
  readonly cash: number;
  readonly tally: Tally;
  readonly chute: number;
  readonly chutes: number;
  readonly dropAction: DropAction;
  readonly status: string;
}

export interface HudHandlers {
  onSelectChute(index: number): void;
  onDropAction(): void;
}

export interface Hud {
  update(model: HudModel): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const ACTION_LABEL: Record<DropAction, string> = { drop: 'Drop', skip: 'Skip', newRun: 'New run' };

/**
 * The portrait HUD from design document section 8: quota, drops and the chips × multiplier
 * strip above the board; chute selector and Drop button in a fixed bottom bar.
 */
export function mountHud(
  top: HTMLElement,
  bottom: HTMLElement,
  handlers: HudHandlers,
  chutes: number,
): Hud {
  const round = el('div', 'hud-round');
  const brief = el('div', 'hud-brief');
  const quotaText = el('span', 'hud-quota-text');
  const quotaFill = el('div', 'hud-quota-fill');
  const quotaTrack = el('div', 'hud-quota-track');
  quotaTrack.append(quotaFill);
  const quotaRow = el('div', 'hud-quota');
  quotaRow.append(el('span', 'hud-label', 'Quota'), quotaText);

  const drops = el('span', 'hud-stat');
  const cash = el('span', 'hud-stat hud-cash');
  const stats = el('div', 'hud-stats');
  stats.append(drops, cash);

  const chips = el('span', 'tally-chips');
  const mult = el('span', 'tally-mult');
  const payout = el('span', 'tally-payout');
  const strip = el('div', 'tally');
  strip.setAttribute('aria-label', 'Current drop');
  strip.append(chips, el('span', 'tally-op', '×'), mult, el('span', 'tally-op', '='), payout);

  const status = el('div', 'hud-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const head = el('div', 'hud-head');
  head.append(round, stats);
  top.append(head, brief, quotaRow, quotaTrack, strip, status);

  const chuteGroup = el('div', 'chutes');
  chuteGroup.setAttribute('role', 'group');
  chuteGroup.setAttribute('aria-label', 'Chute');
  const chuteButtons = Array.from({ length: chutes }, (_, i) => {
    const button = el('button', 'chute', String(i + 1));
    button.type = 'button';
    button.setAttribute('aria-label', `Chute ${i + 1}`);
    button.addEventListener('click', () => handlers.onSelectChute(i));
    chuteGroup.append(button);
    return button;
  });
  const drop = el('button', 'drop', 'Drop');
  drop.type = 'button';
  drop.addEventListener('click', () => handlers.onDropAction());
  bottom.append(chuteGroup, drop);

  /** Restart a short scale-up on a number that just grew. */
  const bump = (node: HTMLElement): void => {
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
  };
  let lastChips = 0;
  let lastMult = 0;

  return {
    update(model) {
      round.textContent = `Round ${model.roundNumber} · ${model.roundName}`;
      brief.textContent = model.roundBrief;
      quotaText.textContent = `${model.roundScore.toLocaleString()} / ${model.quota.toLocaleString()}`;
      quotaFill.style.width = `${Math.min(100, (model.roundScore / model.quota) * 100)}%`;
      drops.textContent = `Drops ${model.dropsLeft}`;
      cash.textContent = `$${model.cash}`;
      chips.textContent = model.tally.chips.toLocaleString();
      mult.textContent = formatMilli(model.tally.multMilli);
      if (model.tally.chips > lastChips) bump(chips);
      if (model.tally.multMilli > lastMult) bump(mult);
      if (model.tally.chips > lastChips || model.tally.multMilli > lastMult) bump(payout);
      lastChips = model.tally.chips;
      lastMult = model.tally.multMilli;
      payout.textContent = mulMilli(model.tally.chips, model.tally.multMilli).toLocaleString();
      if (status.textContent !== model.status) status.textContent = model.status;
      chuteButtons.forEach((button, i) => {
        button.setAttribute('aria-pressed', String(i === model.chute));
        button.disabled = model.dropAction !== 'drop';
      });
      drop.textContent = ACTION_LABEL[model.dropAction];
    },
  };
}
