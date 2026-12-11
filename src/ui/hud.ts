import { formatMilli, settle, type RelicId, type DropTally } from '../core/index.ts';
import { hasSavantProfile, itemArt, type SavantId } from './workshopArt.ts';
import { button, compactScore, el, money, score } from './dom.ts';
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
  /** The full relic list, when the tray has more than it can show. */
  onRelics(relics: readonly RelicChip[]): void;
}

export interface Hud {
  /** Container directly beneath the Chips × Mult = Payout row for the Contract drop bar. */
  readonly dropSlot: HTMLElement;
  /** The strip under the drop track where named board callouts print. */
  readonly comboLane: HTMLElement;
  update(model: HudModel): void;
  updateCounters(model: Pick<HudModel, 'cash' | 'tally' | 'nega'>): void;
  /** Play the combined A+B+D Crit (+1) burst across the Glass Bridge and Drop bar. */
  playCrit(): void;
  /** Name what just scored, under the tally; a multiplier punches the Mult cell. Null clears. */
  showSource(chips: readonly SourceChip[] | null, multiplies?: boolean): void;
  /** After a drop: the sources it was built on, best first, and a button for the full receipt. */
  showReceipt(
    top: readonly (SourceChip & { readonly worth: number })[],
    onDetails: () => void,
  ): void;
}

/** Relics the tray shows before its last place becomes a button for the whole list. */
const RELICS_SHOWN = 7;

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
  const plateLabel = el('span', 'sr-only');
  plateNo.setAttribute('aria-hidden', 'true');
  const plateRing = el('div', 'hud-ring');
  plateRing.append(plateLabel, plateNo);

  const title = el('span', 'sr-only');
  const badge = el('span', 'rule-badge');
  badge.hidden = true;

  // The quota as one compact track. Its readout rides the fill's edge: at the left with nothing
  // scored, sliding right as the round's score grows, flush right at the quota (chrome.css).
  const quotaText = el('span', 'hud-quota-text');
  quotaText.setAttribute('role', 'progressbar');
  quotaText.setAttribute('aria-valuemin', '0');
  const quotaFill = el('span', 'hud-quota-fill');
  const quotaInk = el('span', 'hud-quota-ink');
  // The moving readout is out of flow; this hidden copy in the same type sizes the track to it.
  const quotaSizer = el('span', 'hud-quota-ink hud-quota-sizer');
  quotaSizer.setAttribute('aria-hidden', 'true');
  quotaText.append(quotaFill, quotaSizer, quotaInk);
  const cash = el('span', 'hud-stat hud-cash');

  const left = el('div', 'hud-left');
  left.append(pause, plateRing, title, quotaText, cash, badge);

  const drops = el('span', 'hud-stat hud-drops');
  const pips = el('span', 'pips');
  pips.setAttribute('aria-hidden', 'true');
  const dropsText = el('span', 'sr-only');
  const dropCount = el('span', 'hud-drop-count');
  dropCount.setAttribute('aria-hidden', 'true');
  drops.append(pips, dropCount, dropsText);
  const speed = button('1×', 'speed-btn', () => handlers.onToggleSpeed());
  const stats = el('div', 'hud-stats');
  stats.append(drops, speed);

  const cell = (className: string, label: string): HTMLElement => {
    const node = el('span', `tally-cell ${className}`);
    const value = el('b', 'tally-value', '0');
    node.append(el('small', 'tally-label sr-only', label), value);
    return value;
  };
  const chips = cell('tally-chips', 'PLONKS');
  const mult = cell('tally-mult', 'Mult');
  const payout = cell('tally-payout', 'Payout');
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

  const head = el('div', 'hud-head');
  head.append(left, strip, stats);

  const dropSlot = el('div', 'hud-drop-slot');
  const fxCanvas = document.createElement('canvas');
  fxCanvas.className = 'hud-crit-fx';
  fxCanvas.setAttribute('aria-hidden', 'true');

  const bridge = el('div', 'hud-bridge');
  // Named callouts from the board print here, under the drop track (see Popups.setLane).
  const comboLane = el('div', 'combo-lane');
  comboLane.setAttribute('aria-hidden', 'true');
  bridge.append(head, dropSlot, fxCanvas, comboLane);

  // The live line: what just scored, then after the drop the top of its receipt.
  const source = el('div', 'tally-source');
  source.hidden = true;
  const fillSource = (nodes: readonly Node[]): void => {
    source.replaceChildren(...nodes);
    const blank = nodes.length === 0;
    source.classList.toggle('is-blank', blank);
    source.hidden = !tallyShown || blank;
  };
  const chipsCell = chips.parentElement!;
  const multCell = mult.parentElement!;
  const payoutCell = payout.parentElement!;
  const eqCells = [chipsCell, multCell, payoutCell];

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

  top.append(bridge, source, tray, relicTip, status);
  let tallyShown = false;

  // Combined A + B + D Crit (+1) animation state (only runs rAF while bursts are active).
  interface CritBurst {
    t: number;
    readonly dur: number;
    readonly cx: number;
    readonly cy: number;
    readonly trackY: number;
    readonly trackH: number;
    readonly sparks: readonly { vx: number; vy: number; size: number }[];
  }
  const bursts: CritBurst[] = [];
  let rafId = 0;
  let lastNow = 0;

  const drawBursts = (now: number): void => {
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60;
    lastNow = now;
    const rect = bridge.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (fxCanvas.width !== cw || fxCanvas.height !== ch) {
      fxCanvas.width = cw;
      fxCanvas.height = ch;
    }
    const ctx = fxCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of bursts) {
        b.t += dt;
        const p = b.t / b.dur;
        if (p >= 1) continue;
        const ease = 1 - (1 - p) * (1 - p) * (1 - p);
        const fade = Math.pow(1 - p, 1.45);

        // A1: Expanding golden shockwave ring
        const r = 8 + ease * 72;
        ctx.strokeStyle = `rgba(236, 213, 145, ${0.95 * fade})`;
        ctx.lineWidth = 2.8 * (1 - p * 0.65);
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, r, 0, Math.PI * 2);
        ctx.stroke();

        // A2: Specular diagonal sheen sweeping across the Glass Bridge
        const sx = -80 + ease * (w + 160);
        const sg = ctx.createLinearGradient(sx - 44, 0, sx + 44, 0);
        sg.addColorStop(0, 'rgba(236, 217, 157, 0)');
        sg.addColorStop(0.5, `rgba(236, 217, 157, ${0.42 * fade})`);
        sg.addColorStop(1, 'rgba(236, 217, 157, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);

        // A3: Upward golden spark shards
        for (const s of b.sparks) {
          const px = b.cx + s.vx * b.t;
          const py = b.cy + s.vy * b.t + 70 * b.t * b.t;
          ctx.fillStyle = `rgba(236, 214, 148, ${0.95 * fade})`;
          ctx.beginPath();
          ctx.arc(px, py, s.size * fade, 0, Math.PI * 2);
          ctx.fill();
        }

        // B: Twin-Chip Mitosis Split + golden energy tether at the +1 impact point
        const sep = Math.sin(Math.min(1, p * 1.55) * Math.PI * 0.5) * 19;
        const flash = Math.max(0, 1 - p * 4.2);
        if (flash > 0) {
          const fg = ctx.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, 34);
          fg.addColorStop(0, `rgba(255, 250, 220, ${flash})`);
          fg.addColorStop(1, 'rgba(223, 180, 89, 0)');
          ctx.fillStyle = fg;
          ctx.fillRect(b.cx - 36, b.cy - 36, 72, 72);
        }
        ctx.strokeStyle = `rgba(236, 212, 144, ${0.9 * fade})`;
        ctx.lineWidth = 3.5 * fade;
        ctx.beginPath();
        ctx.moveTo(b.cx - sep, b.cy);
        ctx.lineTo(b.cx + sep, b.cy);
        ctx.stroke();
        for (const dir of [-1, 1]) {
          const mx = b.cx + dir * sep;
          ctx.fillStyle = `rgba(235, 220, 164, ${fade})`;
          ctx.beginPath();
          ctx.arc(mx, b.cy, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(109, 168, 217, ${0.95 * fade})`;
          ctx.beginPath();
          ctx.arc(mx, b.cy, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // D: 3 staggered golden sonar arcs sweeping outward along the Drop track
        ctx.save();
        ctx.beginPath();
        ctx.rect(8, b.trackY, w - 16, b.trackH);
        ctx.clip();
        for (let k = 0; k < 3; k++) {
          const lp = (p - k * 0.09) / (1 - k * 0.09);
          if (lp <= 0 || lp >= 1) continue;
          const le = 1 - Math.pow(1 - lp, 2.4);
          const lf = Math.pow(1 - lp, 1.3);
          const dist = le * (w * 0.65);
          ctx.strokeStyle = `rgba(236, 213, 145, ${0.88 * lf})`;
          ctx.lineWidth = 2.2 - k * 0.35;
          for (const dir of [-1, 1]) {
            const rx = b.cx + dir * dist;
            ctx.beginPath();
            ctx.arc(
              rx - dir * 10,
              b.cy,
              15,
              dir > 0 ? -0.9 : Math.PI - 0.9,
              dir > 0 ? 0.9 : Math.PI + 0.9,
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      if (bursts[i]!.t >= bursts[i]!.dur) bursts.splice(i, 1);
    }
    if (bursts.length > 0) {
      rafId = requestAnimationFrame(drawBursts);
    } else {
      rafId = 0;
      lastNow = 0;
      if (ctx) ctx.clearRect(0, 0, w, h);
    }
  };

  const shortNumber = new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  let lastChips = 0;
  let lastMult = 0;
  let lastCash = -1;
  let lastNega: boolean | undefined;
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
    if (model.cash !== lastCash) cash.textContent = money(model.cash);
    if (lastCash >= 0 && model.cash > lastCash) accent(cash, 'bump', 240);
    lastCash = model.cash;
    const tally = model.tally ?? { chips: 0, multMilli: 0 };
    if (
      tallyShown === (model.tally !== null) &&
      lastNega === model.nega &&
      lastChips === tally.chips &&
      lastMult === tally.multMilli
    )
      return;
    lastNega = model.nega;
    strip.hidden = model.tally === null;
    tallyShown = model.tally !== null;
    source.hidden = !tallyShown || source.classList.contains('is-blank');
    chips.textContent = compactScore(tally.chips);
    mult.textContent = formatMilli(tally.multMilli);
    if (tally.chips > lastChips) accent(chips, 'bump', 240);
    if (tally.multMilli > lastMult) accent(mult, 'bump', 240);
    if (tally.chips > lastChips || tally.multMilli > lastMult) accent(payout, 'bump', 240);
    lastChips = tally.chips;
    lastMult = tally.multMilli;
    const net = settle(tally).raw;
    const takes = model.nega || net < 0;
    const pays = compactScore(Math.abs(net));
    payout.textContent = takes && pays !== '0' ? `−${pays}` : pays;
    const exact = score(Math.abs(net));
    const sign = takes && exact !== '0' ? 'minus ' : '';
    strip.setAttribute(
      'aria-label',
      `PLONKS ${score(tally.chips)}, multiplier ${formatMilli(tally.multMilli)}, ${model.nega ? 'nega-PLONK' : 'payout'} ${sign}${exact}`,
    );
    // On a narrow toolbar use shorter figures when the full equation would crowd Skip.
    const longEquation =
      chips.textContent.length + mult.textContent.length + payout.textContent.length > 13;
    strip.classList.toggle('is-long', longEquation);
    if (longEquation) {
      chips.dataset.short = shortNumber.format(tally.chips);
      mult.dataset.short =
        Math.abs(tally.multMilli) >= 1_000_000
          ? shortNumber.format(tally.multMilli / 1000)
          : mult.textContent;
      payout.dataset.short = shortNumber.format(takes && net !== 0 ? -Math.abs(net) : net);
    }
    strip.classList.toggle('is-nega', takes);
    payoutLabel.textContent = model.nega ? 'Nega-PLONK' : 'Payout';
  };

  return {
    dropSlot,
    comboLane,
    updateCounters,
    playCrit() {
      // D1: Kinetic bridge punch + sequential golden highlight wave through Chips × Mult = Payout
      bridge.classList.remove('is-crit-punch');
      void bridge.offsetWidth;
      bridge.classList.add('is-crit-punch');
      const meterEl = dropSlot.querySelector<HTMLElement>('.meter');
      if (meterEl) {
        meterEl.classList.remove('is-crit-collider');
        void meterEl.offsetWidth;
        meterEl.classList.add('is-crit-collider');
        window.setTimeout(() => meterEl.classList.remove('is-crit-collider'), 860);
      }
      eqCells.forEach((cellEl, i) => {
        window.setTimeout(() => {
          cellEl.classList.remove('is-crit-wave');
          void cellEl.offsetWidth;
          cellEl.classList.add('is-crit-wave');
        }, i * 65);
      });

      const bRect = bridge.getBoundingClientRect();
      const dRect = dropSlot.getBoundingClientRect();
      const marker = dropSlot.querySelector('.meter-run')!.getBoundingClientRect();
      const cx = marker.left - bRect.left;
      const cy = dRect.top - bRect.top + dRect.height * 0.5;
      const sparks = Array.from({ length: 16 }, (_, i) => {
        const ang = -Math.PI * 0.12 - ((i + 0.5) / 16) * Math.PI * 0.76;
        const spd = 55 + ((i * 37) % 95);
        return { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 1.6 + (i % 3) * 0.65 };
      });
      bursts.push({
        t: 0,
        dur: 0.88,
        cx,
        cy,
        trackY: dRect.top - bRect.top,
        trackH: Math.max(20, dRect.height),
        sparks,
      });
      if (!rafId) {
        lastNow = 0;
        rafId = requestAnimationFrame(drawBursts);
      }
    },
    showSource(chips, multiplies = false) {
      source.classList.remove('is-receipt');
      source.setAttribute('aria-hidden', 'true');
      fillSource((chips ?? []).map((chip) => sourceChip(chip)));
      if (!chips) return;
      accent(source, 'bump', 240);
      if (multiplies) {
        accent(multCell, 'is-punched', 360);
      }
    },
    showReceipt(top, onDetails) {
      source.classList.add('is-receipt');
      source.removeAttribute('aria-hidden');
      const more = button('Receipt', 'tally-receipt-btn', onDetails);
      more.setAttribute('aria-label', 'Open the receipt for this drop');
      fillSource([
        el('span', 'tally-source-kicker', 'Paid by'),
        ...top.map((chip) => sourceChip(chip, signedScore(chip.worth))),
        more,
      ]);
      source.hidden = !tallyShown;
    },
    update(model) {
      plateNo.textContent = model.plate;
      plateRing.classList.toggle('is-staged', model.plate.includes('.'));
      plateRing.title = model.plateLabel;
      plateLabel.textContent = model.plateLabel;
      title.textContent = model.title;
      badge.hidden = model.rule === null;
      if (model.rule) {
        badge.textContent = model.rule.label;
        badge.title = model.rule.detail;
        badge.setAttribute('aria-label', `${model.rule.label}: ${model.rule.detail}`);
        badge.dataset.state = model.rule.state;
      }
      const readout = `${compactScore(model.roundScore)} / ${compactScore(model.quota)}`;
      quotaInk.textContent = readout;
      quotaSizer.textContent = readout;
      const filled = Math.min(1, model.roundScore / Math.max(1, model.quota));
      quotaText.style.setProperty('--fill', `${(filled * 100).toFixed(1)}%`);
      quotaText.setAttribute('aria-label', model.quotaLabel);
      quotaText.setAttribute('aria-valuemax', String(model.quota));
      quotaText.setAttribute('aria-valuenow', String(Math.min(model.roundScore, model.quota)));
      quotaText.setAttribute(
        'aria-valuetext',
        `${score(model.roundScore)} of ${score(model.quota)}`,
      );
      const met = model.roundScore >= model.quota;
      plateRing.style.setProperty('--quota-fill', `${Math.round(filled * 360)}deg`);
      plateRing.classList.toggle('is-full', met);
      quotaText.classList.toggle('is-full', met);
      drops.hidden = model.dropsLeft === null;
      const left = model.dropsLeft ?? 0;
      dropsText.textContent = `${left} of ${model.dropsTotal} drops left`;
      dropCount.textContent = String(left);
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
