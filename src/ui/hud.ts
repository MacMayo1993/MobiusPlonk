import {
  HARD_CLOSING_COLUMNS,
  STAGES,
  type Stage,
  formatMilli,
  mulMilli,
  type RelicId,
  type DropTally,
} from '../core/index.ts';
import { hasSavantProfile, itemArt, type SavantId } from './workshopArt.ts';
import { quotaCounter } from './quotaCounter.ts';
import { button, compactScore, el, money, score } from './dom.ts';
import { GOLD_INKS, middle, rays, ripple, shower } from './sparkle.ts';
import { PROP_ONE_VIEWBOX, propOneFigure } from './propOne.ts';
import { signedScore, sourceChip, type SourceChip } from './receiptView.ts';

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
  /** The plate at the left: "L3" ("E2" in Endless, "WS" in the workshop) over "of 10". */
  readonly plate: string;
  readonly stage?: Stage;
  readonly plateOf: string;
  /** The daily board's name, in place of the level. */
  readonly daily?: string;
  /** The plate in words, for assistive technology: "Level 3 of 10, Gala, round 2 of 3". */
  readonly plateLabel: string;
  /** The round's name. */
  readonly title: string;
  readonly quota: number;
  readonly roundScore: number;
  readonly liveDrop: boolean;
  readonly bankedScore: number;
  readonly quotaLabel: string;
  readonly closingColumns?: readonly number[];
  readonly dropsLeft: number | null;
  /** Drops this round started with, for the pips. */
  readonly dropsTotal: number;
  readonly cash: number;
  readonly tally: DropTally | null;
  readonly rule: RuleBadge | null;
  readonly relics: readonly RelicChip[];
  readonly speed: number;
  readonly status: string;
}

export interface HudHandlers {
  onPause(): void;
  onToggleSpeed(): void;
  onRelic(relic: RelicChip): void;
  /** The full relic list, when the tray has more than it can show. */
  onRelics(relics: readonly RelicChip[]): void;
}

export interface Hud {
  /** Container directly beneath the score rail for the Contract drop bar. */
  readonly dropSlot: HTMLElement;
  readonly scoreTarget: HTMLElement;
  /** The strip under the drop track where named board callouts print. */
  readonly comboLane: HTMLElement;
  update(model: HudModel): void;
  updateCounters(
    model: Pick<HudModel, 'cash' | 'tally' | 'roundScore' | 'liveDrop' | 'bankedScore'>,
  ): void;
  /** Highlight the score cells in sequence on a crit. */
  playCrit(): void;
  /** Stamp the goal tile when a live score reaches it. */
  playGoal(): void;
  /** Name what just scored, under the tally; a multiplier punches the Mult cell. Null clears. */
  showSource(chips: readonly SourceChip[] | null, multiplies?: boolean): void;
  /** A settled drop stays under the track while the next is aimed. Pressing it opens the rest. */
  showResult(result: DropResultStrip, onDetails: () => void): void;
}

export interface DropResultStrip {
  /** What the drop did to the round score, signed. */
  readonly gain: number;
  /** What is left to do: "6,171 points to go". */
  readonly goal: string;
}

/** Keep the calculation within the narrowest phone rail without rounding operands. */
export function scoreFactors(
  prior: number,
  total: number,
  tally: DropTally,
): [string, string, string] {
  const delta = total - prior;
  const sign = delta < 0 ? '−' : '+';
  const bank = prior ? String(prior) + sign : '';
  const chips = String(tally.chips);
  const mult = '×' + formatMilli(tally.multMilli, tally.multMilli % 10 ? 3 : 2);
  const limit = 15;
  if (tally.discCount) {
    if (!prior) return ['', String(tally.discCount) + ' PLONKS', ''];
    const points = compactScore(Math.abs(delta));
    return bank.length + points.length + 1 <= limit ? [bank, points, ''] : ['', sign + points, ''];
  }
  if (Math.abs(delta) === mulMilli(tally.chips, tally.multMilli)) {
    if (bank.length + chips.length + mult.length <= limit) return [bank, chips, mult];
    // On the first drop keep the calculator, including when the number needs a suffix.
    if (!prior) {
      const short = compactScore(tally.chips);
      if (short.length + mult.length + 1 <= limit) return ['≈', short, mult];
    }
  }

  // A tax, mirror or zero-floor debit may change what was actually credited.
  const change = String(Math.abs(delta));
  if (prior && bank.length + change.length <= limit) return [bank, change, ''];
  return prior ? ['', sign + compactScore(Math.abs(delta)), ''] : ['', '', ''];
}

/** Round down, so the tile never claims a prize the score has not reached. */
export function goalMultiple(multiple: number): string {
  if (multiple >= 1000) return compactScore(Math.floor(multiple)) + '×';
  return (multiple >= 10 ? Math.floor(multiple) : Math.floor(multiple * 10) / 10) + '×';
}

/** Relics the tray shows before its last place becomes a button for the whole list. */
const RELICS_SHOWN = 7;

/**
 * The top of the portrait HUD (GDD §8): the round plate and name, remaining drops, cash and speed;
 * the active rule and segmented quota meter; the moving round score and its live drop factors; the
 * relic tray; and a polite live region for announcements.
 */
export function mountHud(top: HTMLElement, board: HTMLElement, handlers: HudHandlers): Hud {
  const pause = button('', 'icon-btn hud-pause', () => handlers.onPause());
  pause.setAttribute('aria-label', 'Pause and menu');
  pause.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span>';
  // The House owns the bottom corner when it has an action. The small label in
  // the goal takes over then, and on screens too short for an extra line.
  const plate = el('div', 'stage-plate');
  const figure = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  figure.setAttribute('viewBox', PROP_ONE_VIEWBOX);
  figure.setAttribute('aria-hidden', 'true');
  const stageName = el('strong');
  const badge = el('span', 'stage-rule');
  const details = el('div');
  details.append(stageName, badge);
  plate.append(figure, details);
  board.append(plate);
  const compactStage = el('b', 'stage-short');
  const title = el('span', 'sr-only');
  let stageKey = '';

  // The score and live drop factors travel together. The goal stays at the end of the rail.
  const quotaText = el('span', 'hud-quota-text');
  quotaText.setAttribute('role', 'progressbar');
  quotaText.setAttribute('aria-valuemin', '0');
  const quotaTrack = el('span', 'hud-score-track');
  const quotaFill = el('span', 'hud-quota-fill');
  const marker = el('span', 'hud-score-marker');
  const total = el('strong', 'hud-score-total');
  const roll = quotaCounter(total, quotaText);
  let closingMet = true;
  const factors = el('small', 'hud-score-factors');
  const change = el('small', 'hud-score-change');
  const chips = el('span', 'hud-score-chips');
  const mult = el('span', 'hud-score-mult');
  const bank = el('span', 'hud-score-bank');
  factors.append(bank, chips, mult);
  marker.append(total, factors, change);
  quotaTrack.append(quotaFill, marker);
  const goal = el('span', 'hud-score-goal');
  const percent = el('b', 'hud-score-percent');
  const target = el('small');
  const goalNumber = el('span');
  target.append(el('span', 'goal-prefix', 'Goal '), goalNumber);
  goal.append(percent, compactStage, target);
  quotaText.append(quotaTrack, goal);
  const cash = el('span', 'hud-stat hud-cash');

  const left = el('div', 'hud-left');
  left.append(pause, title, quotaText, cash);

  const drops = el('span', 'hud-stat hud-drops');
  const pips = el('span', 'pips');
  pips.setAttribute('aria-hidden', 'true');
  const dropsText = el('span', 'sr-only');
  const dropCount = el('span', 'hud-drop-count');
  dropCount.setAttribute('aria-hidden', 'true');
  const dropLabel = el('small', 'hud-drop-label');
  dropLabel.setAttribute('aria-hidden', 'true');
  const allowance = el('span', 'hud-allowance');
  allowance.append(dropCount, dropLabel);
  drops.append(allowance, pips, dropsText);
  const speed = button('1×', 'speed-btn', () => handlers.onToggleSpeed());
  const stats = el('div', 'hud-stats');
  stats.append(drops, speed);

  const head = el('div', 'hud-head');
  head.append(left, stats);

  const dropSlot = el('div', 'hud-drop-slot');
  const bridge = el('div', 'hud-bridge');
  // Named callouts from the board print here, under the drop track (see Popups.setLane).
  const comboLane = el('div', 'combo-lane');
  comboLane.setAttribute('aria-hidden', 'true');
  const closing = el('div', 'hud-closing');
  closing.hidden = true;
  closing.setAttribute('role', 'status');
  bridge.append(head, closing, dropSlot, comboLane);

  // The live cue sits in the track. The settled headline and button sit below it.
  const source = el('span', 'tally-source');
  source.hidden = true;
  source.classList.add('is-blank');
  const fillSource = (nodes: readonly Node[]): void => {
    source.replaceChildren(...nodes);
    const blank = nodes.length === 0;
    source.classList.toggle('is-blank', blank);
    source.hidden = !tallyShown || blank;
  };
  const eqCells = [chips, mult, total];

  const tray = el('div', 'relic-tray');
  tray.setAttribute('aria-label', 'Relics');

  const relicTip = el('div', 'relic-tooltip item-description');
  relicTip.hidden = true;
  relicTip.setAttribute('role', 'tooltip');
  const hideTip = () => {
    relicTip.hidden = true;
  };
  const showTip = (chip: HTMLElement, text: string) => {
    relicTip.textContent = text;
    relicTip.hidden = false;
    const rect = chip.getBoundingClientRect();
    relicTip.style.left =
      Math.max(8, Math.min(rect.left, innerWidth - relicTip.offsetWidth - 8)) + 'px';
    relicTip.style.top =
      (rect.bottom + relicTip.offsetHeight + 8 <= innerHeight
        ? rect.bottom + 4
        : Math.max(4, rect.top - relicTip.offsetHeight - 4)) + 'px';
  };
  const status = el('div', 'hud-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  dropSlot.append(source);
  top.append(bridge, tray, relicTip, status);
  let tallyShown = false;

  let quota = 0;
  let lastScore = NaN;
  let lastCash = -1;
  let relicKey = '';
  let pipKey = '';

  // Let a hit accent finish. Re-triggering on every event forces layout and keeps fast
  // scores in the middle of an animation. CSS also handles the reduced-motion setting.
  const accent = (node: HTMLElement, className: string, ms: number): void => {
    if (node.classList.contains(className)) return;
    node.classList.add(className);
    window.setTimeout(() => node.classList.remove(className), ms);
  };

  const updateCounters: Hud['updateCounters'] = (model) => {
    if (model.cash !== lastCash) {
      cash.textContent =
        model.cash >= 10000 ? '$' + (model.cash / 1000).toFixed(1) + 'k' : money(model.cash);
      cash.title = money(model.cash);
    }
    if (lastCash >= 0 && model.cash > lastCash) accent(cash, 'bump', 240);
    lastCash = model.cash;
    const { tally, roundScore: value } = model;
    tallyShown = tally !== null;
    source.hidden = !tallyShown || source.classList.contains('is-blank');
    const live = model.liveDrop && tally !== null;
    factors.hidden = !live;
    if (live) {
      const [bankText, chipsText, multText] = scoreFactors(model.bankedScore, value, tally);
      factors.hidden = !chipsText;
      if (bank.textContent !== bankText) bank.textContent = bankText;
      if (chips.textContent !== chipsText) chips.textContent = chipsText;
      if (mult.textContent !== multText) mult.textContent = multText;
    }
    change.hidden = factors.hidden;
    if (live) {
      const delta = value - model.bankedScore;
      const text = (delta > 0 ? '+' : '') + compactScore(delta);
      if (change.textContent !== text) change.textContent = text;
    }
    roll(value, lastScore, !live && closingMet && value >= quota);
    if (value !== lastScore) {
      lastScore = value;

      const progress = (100 * Math.min(value, quota)) / Math.max(1, quota);
      const label = `${Math.floor(progress)}%`;
      // Past the goal the tile counts multiples: the same figure Overkill pays on.
      const shown = value >= quota && quota > 0 ? goalMultiple(value / quota) : label;
      if (percent.textContent !== shown) percent.textContent = shown;
      quotaFill.style.setProperty('--progress', String(progress / 100));
      quotaText.classList.toggle('is-full', value >= quota);
      quotaText.setAttribute('aria-valuenow', String(Math.min(value, quota)));
      quotaText.setAttribute('aria-valuetext', `${score(value)} of ${score(quota)}, ${label}`);
    }
  };

  return {
    dropSlot,
    scoreTarget: total,
    comboLane,
    updateCounters,
    playCrit() {
      const root = document.documentElement;
      if (root.dataset.motion === 'reduced' || root.hasAttribute('data-no-flashes')) return;
      eqCells.forEach((cellEl, i) => {
        window.setTimeout(() => {
          accent(cellEl, 'is-crit-wave', 420);
        }, i * 65);
      });
    },
    playGoal() {
      accent(goal, 'is-goal-hit', 900);
      const at = middle(goal);
      if (!at) return;
      rays(at.x, at.y, '#ffcf5c', 170, 0.8, true);
      ripple(at.x, at.y, '#ffe9b8', 120, 0.6);
      shower({ ...at, count: 26, colours: GOLD_INKS, shape: 'foil', speed: 380, wide: at.w / 2 });
    },
    showSource(chips, multiplies = false) {
      const parent = (chips && dropSlot.querySelector('.meter')) || dropSlot;
      if (source.parentElement !== parent) parent.append(source);
      source.classList.remove('is-receipt');
      source.setAttribute('aria-hidden', 'true');
      fillSource((chips ?? []).map((chip) => sourceChip(chip)));
      if (!chips) return;
      accent(source, 'bump', 240);
      if (multiplies) {
        accent(mult, 'bump', 240);
      }
    },
    showResult({ gain, goal }, onDetails) {
      dropSlot.append(source);
      source.classList.add('is-receipt');
      source.classList.remove('bump');
      source.removeAttribute('aria-hidden');
      const amount = signedScore(gain);
      const open = button('', 'drop-result', onDetails);
      const paid = el('strong', gain < 0 ? 'drop-result-gain is-loss' : 'drop-result-gain', amount);
      open.append(
        paid,
        el('span', 'drop-result-goal', goal),
        el('span', 'drop-result-more', 'Details'),
      );
      open.setAttribute('aria-label', `${amount} this drop. ${goal}. Open the results`);
      fillSource([open]);
      source.hidden = !tallyShown;
    },
    update(model) {
      const columns = model.closingColumns;
      closing.hidden = !columns;
      closingMet = !columns || columns.length >= HARD_CLOSING_COLUMNS;
      if (columns) {
        const text = `Hard Closing · ${Math.min(columns.length, HARD_CLOSING_COLUMNS)} of ${HARD_CLOSING_COLUMNS} columns lit`;
        if (closing.textContent !== text) closing.textContent = text;
        closing.classList.toggle('is-lit', columns.length >= HARD_CLOSING_COLUMNS);
      }
      const plate = model.daily ?? model.plate;
      if (stageKey !== plate) {
        stageKey = plate;
        const round = model.plate.split('.')[0]!;
        const stage = model.daily ? undefined : model.stage;
        const name = stage ? STAGES[stage].name : '';
        figure.innerHTML = stage ? propOneFigure(stage) : '';
        figure.style.display = stage ? '' : 'none';
        const prefix = round.startsWith('E') ? 'Endless ' : 'Level ';
        stageName.textContent = prefix + round.slice(1) + (name ? ' · ' + name : '');
        compactStage.textContent = name ? round + ' · ' + name : round === 'WS' ? 'Next' : round;
        compactStage.title = model.plateLabel;
        title.textContent = model.plateLabel + ' · ' + model.title;
        if (model.daily) {
          stageName.textContent = title.textContent = compactStage.title = model.daily;
          compactStage.textContent = 'Daily';
        }
      }
      badge.hidden = model.rule === null;
      if (model.rule) {
        badge.textContent = model.rule.label;
        badge.title = model.rule.detail;
        badge.setAttribute('aria-label', `${model.rule.label}: ${model.rule.detail}`);
        badge.dataset.state = model.rule.state;
      }
      if (model.quota !== quota) {
        quota = model.quota;
        lastScore = NaN;
        goalNumber.textContent = compactScore(quota);
        quotaText.setAttribute('aria-valuemax', String(quota));
      }
      quotaText.setAttribute(
        'aria-label',
        model.quotaLabel === 'Next quota' ? 'Next round goal' : 'Round score',
      );
      drops.hidden = model.dropsLeft === null;
      const left = model.dropsLeft ?? 0;
      const bonus = model.relics.some((r) => r.id === 'extraToken');
      const twins = left === 1 && model.relics.some((r) => r.id === 'twinHopper');
      const finalFlight = model.liveDrop && left === 0;
      dropCount.textContent = finalFlight ? 'Final' : String(left);
      dropLabel.textContent = finalFlight ? 'drop' : left === 1 ? 'drop left' : 'drops left';
      dropsText.textContent = finalFlight
        ? 'Final drop in play'
        : `${left} of ${model.dropsTotal} drops left${twins ? ', Twin Hopper ready' : ''}`;
      drops.classList.toggle('is-last', left === 1 || finalFlight);
      drops.classList.toggle('is-final-flight', finalFlight);
      drops.classList.toggle('has-twins', twins);
      drops.classList.toggle('has-extra', bonus);
      const nextPips = `${left}/${model.dropsTotal}`;
      if (nextPips !== pipKey) {
        pipKey = nextPips;
        pips.replaceChildren(
          ...Array.from({ length: Math.max(model.dropsTotal, left) }, (_, i) =>
            el('i', i < left ? 'pip is-on' : 'pip'),
          ),
        );
      }
      speed.textContent = `${model.speed}×`;
      speed.setAttribute('aria-label', `Playback speed ${model.speed}×. Change speed`);
      speed.classList.toggle('is-fast', model.speed > 1);

      updateCounters(model);

      const key = model.relics.map((relic) => relic.id).join();
      if (key !== relicKey) {
        hideTip();
        relicKey = key;
        // Phones show the art alone; past RELICS_SHOWN a last button opens the whole list.
        const all = model.relics;
        const shown = all.length > RELICS_SHOWN ? RELICS_SHOWN - 1 : all.length;
        const chips = all.slice(0, shown).map((relic) => {
          const chip = button('', 'relic-chip', () => handlers.onRelic(relic));
          chip.append(itemArt(relic.id), el('span', 'relic-name', relic.name));
          chip.addEventListener('pointerenter', (e) => {
            if (e.pointerType === 'mouse') showTip(chip, relic.summary);
          });
          chip.addEventListener('focus', () => {
            if (chip.matches(':focus-visible')) showTip(chip, relic.summary);
          });
          chip.addEventListener('pointerleave', hideTip);
          chip.addEventListener('blur', hideTip);
          chip.addEventListener('click', hideTip);
          chip.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') hideTip();
          });
          chip.setAttribute('aria-label', `${relic.name}: ${relic.summary}`);
          return chip;
        });
        if (all.length > shown) {
          const more = button(`+${all.length - shown}`, 'relic-chip relic-more', () =>
            handlers.onRelics(all),
          );
          more.setAttribute('aria-label', `All ${all.length} relics`);
          chips.push(more);
        }
        tray.replaceChildren(...chips);
      }
      tray.hidden = model.relics.length === 0;
      if (status.textContent !== model.status) status.textContent = model.status;
    },
  };
}

/** Every relic owned, with what it does: the tray's overflow opens this. */
export function relicListBody(
  relics: readonly RelicChip[],
  onSavant: (id: SavantId) => void,
): HTMLElement {
  const list = el('ul', 'modal-body relic-list');
  for (const relic of relics) {
    const row = el('li', 'relic-row');
    const text = el('div', 'relic-row-text');
    const id = relic.id;
    const name = hasSavantProfile(id)
      ? button(relic.name, 'relic-profile-link', () => onSavant(id))
      : el('strong', '', relic.name);
    text.append(name, el('span', 'item-description', relic.summary));
    row.append(itemArt(relic.id), text);
    list.append(row);
  }
  return list;
}
