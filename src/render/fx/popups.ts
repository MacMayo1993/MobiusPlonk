import { shower } from '../../ui/sparkle.ts';
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  formatMilli,
  settle,
  TALLY_CAP,
  type Tally,
  STAMPS,
  type StampId,
  type ScoreOp,
} from '../../core/index.ts';
import type { ScoreStrike } from '../impacts.ts';
import { scoreInk } from '../scoreTrace.ts';
import { STAMP_COLORS } from '../palette.ts';
import type { Prefs } from '../prefs.ts';

/**
 * Score popups: DOM text placed over the board where points were made. CSS animates them
 * (and keeps them still under reduced motion); they remove themselves when done.
 */
export interface Popups {
  readonly root: THREE.Object3D;
  /** A brief light at the mouth the chip actually leaves, anchored to the cabinet. */
  critLaunch(at: THREE.Vector3, face: 0 | 1): void;
  /** Show what a scoring event added. Returns without drawing if there is nothing to show. */
  score(
    at: THREE.Vector3,
    ops: readonly ScoreOp[],
    cash: number,
    big?: boolean,
    shoot?: 'up' | 'down',
    side?: number,
    personal?: Tally,
    award?: ScoreStrike,
  ): void;
  /** Show the triggered stamp’s own reward below its peg. */
  stampHit(
    at: THREE.Vector3,
    stamp: StampId,
    ops: readonly ScoreOp[],
    cash: number,
    side?: number,
  ): void;
  /** A short word over the board (e.g. a seam crossing). */
  word(at: THREE.Vector3, text: string, className: string, colour?: string): void;
  /** The drop's total, struck large when the last chip lands. A negadisc's takes. */
  total(at: THREE.Vector3, amount: number, takes: boolean): void;
  clear(): void;
  /** While on, points earned by a hit print as points taken (a dark-edge launch). */
  setDebit(on: boolean): void;
  /**
   * Print named callouts (special pegs, seam words, Savant lines, the meter's verdict) in this
   * strip instead of over the board, while it is on screen. Null puts them back on the board.
   */
  setLane(lane: HTMLElement | null): void;
}

/** Callouts that name something; numbers and the Mint's brass stay on the board. */
const LANE_KINDS: Record<string, string> = {
  'popup-part': 'is-part',
  'popup-cross': 'is-cross',
  'popup-nega': 'is-nega',
  'popup-crit': 'is-crit',
  'popup-goal': 'is-goal',
};
const LANE_MAX = 2;
const LANE_MS = 1400;

const MAX_LIVE = 28;
const LIFETIME_MS = 1100;
/** The drop total stays up longer: it is the drop's verdict. Matches `popup-slam` in CSS. */
const TOTAL_LIFETIME_MS = 1800;

const compactPoints = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
});

/** On large additive hits, show the chip's actual increase. Leave factors,
 * clipped operands and split stamp labels in their original units. */
export function hitPoints(after: Tally, chips: number, added: number): string | undefined {
  if (
    (chips <= 0 && added <= 0) ||
    chips < 0 ||
    added < 0 ||
    after.chips >= TALLY_CAP.chips ||
    after.multMilli >= TALLY_CAP.multMilli ||
    chips > after.chips ||
    added > after.multMilli
  )
    return;
  const before = { chips: after.chips - chips, multMilli: after.multMilli - added };
  const gain = settle(after).raw - settle(before).raw;
  return gain >= 10_000 ? '+' + compactPoints.format(gain) + ' pts' : undefined;
}

/** Format a non-negative number in compact scientific notation (e.g. `1.8e4`, `2.45e6`). */
export function formatSci(value: number, decimals?: number): string {
  const abs = Math.abs(value);
  if (!Number.isFinite(abs) || abs === 0) return '0';
  const prec = decimals ?? (abs >= 1e6 ? 2 : 1);
  const [mantRaw = '0', expRaw] = abs.toExponential(prec).split('e');
  const mant = mantRaw.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
  return `${mant}e${Number(expRaw)}`;
}

/** Format an on-board chip or cash magnitude, switching to scientific notation at 1,000+. */
export function formatBoardChips(absValue: number): string {
  return absValue >= 1_000 ? formatSci(absValue) : String(absValue);
}

/** Format an on-board multiplier (in thousandths), switching to scientific notation at 100+. */
export function formatBoardMult(absMilli: number, stampPrecision = false): string {
  if (absMilli >= 100_000) return formatSci(absMilli / 1_000);
  return stampPrecision
    ? formatMilli(absMilli, absMilli % 10 === 0 ? 2 : 3)
    : formatMilli(absMilli);
}

/** Format the drop verdict total, switching to scientific notation at 10,000+. */
export function formatBoardTotal(absAmount: number): string {
  return absAmount >= 10_000 ? formatSci(absAmount, 2) : absAmount.toLocaleString('en-US');
}

/** Keep operation order and thousandth precision when a Fractal repeats a compound reward. */
export function stampRewardText(ops: readonly ScoreOp[], cash: number): string {
  const terms: string[] = [];
  const signed = (n: number) => (n < 0 ? '−' : '+');
  const milli = (n: number) => formatBoardMult(n, true);
  let last = '';
  let count = 0;
  for (const op of ops) {
    const term =
      op.kind === 'addChips'
        ? `${signed(op.chips)}${formatBoardChips(Math.abs(op.chips))} PLONKS`
        : op.kind === 'addMult'
          ? `${signed(op.milli)}${milli(Math.abs(op.milli))} mult`
          : `×${milli(op.factorMilli)} mult`;
    if (term === last) {
      terms[terms.length - 1] = `${term} (${++count}×)`;
    } else {
      terms.push(term);
      last = term;
      count = 1;
    }
  }
  if (cash) terms.push(`${signed(cash)}$${formatBoardChips(Math.abs(cash))}`);
  return terms.join(' · ');
}

function steerLabel(node: HTMLElement, side: number): void {
  node.classList.add('popup-contact');
  node.style.setProperty('--hit-side', String(side));
}

export function createPopups(prefs: Prefs): Popups {
  const root = new THREE.Group();
  root.name = 'popups';
  const live = new Map<CSS2DObject, number>();
  // A routine hit gives up its space before a debit, stamp, critical or final amount.
  const ordinary = new Set<CSS2DObject>();
  const stampLabels = new Map<
    CSS2DObject,
    { key: string; reward: string; lane: number; hits: number; label: HTMLSpanElement }
  >();
  const remove = (object: CSS2DObject): void => {
    window.clearTimeout(live.get(object));
    live.delete(object);
    ordinary.delete(object);
    stampLabels.delete(object);
    object.removeFromParent();
  };
  const keep = (object: CSS2DObject, lifetime: number): void => {
    window.clearTimeout(live.get(object));
    live.delete(object);
    live.set(
      object,
      window.setTimeout(() => remove(object), lifetime),
    );
  };

  const add = (
    at: THREE.Vector3,
    build: (node: HTMLElement) => void,
    className: string,
    lifetime = LIFETIME_MS,
    lowPriority = false,
  ): CSS2DObject | undefined => {
    if (!prefs.popups) return;
    if (live.size >= MAX_LIVE) {
      const first = ordinary.values().next().value;
      if (!first && lowPriority) return;
      remove(first ?? live.keys().next().value!);
    }
    const outer = document.createElement('div');
    outer.className = 'popup-anchor';
    const inner = document.createElement('div');
    inner.className = `popup ${className}`;
    build(inner);
    outer.append(inner);
    const object = new CSS2DObject(outer);
    object.position.copy(at);
    object.position.z += 0.3;
    root.add(object);
    if (lowPriority) ordinary.add(object);
    keep(object, lifetime);
    return object;
  };

  let lane: HTMLElement | null = null;
  let debit = false;
  const laneTimers = new Map<HTMLElement, number>();
  const leave = (node: HTMLElement): void => {
    window.clearTimeout(laneTimers.get(node));
    laneTimers.delete(node);
    node.classList.remove('is-bumped');
    node.classList.add('is-leaving');
    window.setTimeout(() => node.remove(), 240);
  };
  /** "Furnace Peg · 3-peg combo" → name and "×3"; "Echo ×2" → "Echo" and "×2". */
  const splitCallout = (text: string): { name: string; tail: string; combo: boolean } => {
    const combo = / · (\d+)-peg combo$/.exec(text);
    if (combo) return { name: text.slice(0, combo.index), tail: `×${combo[1]}`, combo: true };
    const times = / ×(\S+)$/.exec(text);
    if (times) return { name: text.slice(0, times.index), tail: `×${times[1]}`, combo: false };
    return { name: text, tail: '', combo: false };
  };
  const fillTag = (node: HTMLElement, text: string): void => {
    const { name, tail, combo } = splitCallout(text);
    const parts: HTMLElement[] = [span('', 'lane-mark'), span(name, 'lane-name')];
    if (tail) {
      const badge = span('', 'lane-tail');
      if (combo) badge.append(span('Combo', 'lane-tail-word'));
      badge.append(span(tail, 'lane-tail-num'));
      parts.push(badge);
    }
    node.replaceChildren(...parts);
    node.setAttribute('aria-label', text);
  };
  const laneWord = (strip: HTMLElement, text: string, kind: string, colour?: string): void => {
    if (!prefs.popups) return;
    // The same callout again (a chain on one peg) bumps its tag rather than adding another.
    const base = splitCallout(text).name;
    const live = [...laneTimers.keys()];
    let node = live.find((n) => n.dataset.base === base);
    if (node) {
      // One pulse can cover several hits in a frame. Never measure the HUD to restart it.
      node.classList.add('is-bumped');
    } else {
      if (live.length >= LANE_MAX) leave(live[0]!);
      // Bound the outgoing ribbons too when fast playback delivers a whole chain at once.
      if (strip.childElementCount >= 2 * LANE_MAX) strip.querySelector('.is-leaving')?.remove();
      node = document.createElement('span');
      node.className = `lane-word ${kind}`;
      node.addEventListener('animationend', function (event) {
        if (event.animationName === 'lane-bump') {
          this.classList.add('has-entered');
          this.classList.remove('is-bumped');
        }
      });
      node.dataset.base = base;
      strip.append(node);
    }
    if (node.getAttribute('aria-label') !== text) fillTag(node, text);
    if (colour) node.style.setProperty('--chip-colour', colour);
    const tag = node;
    window.clearTimeout(laneTimers.get(tag));
    laneTimers.set(
      tag,
      window.setTimeout(() => leave(tag), LANE_MS),
    );
  };

  const span = (text: string, className: string): HTMLSpanElement => {
    const node = document.createElement('span');
    node.className = className;
    node.textContent = text;
    return node;
  };

  return {
    root,
    critLaunch(at, face) {
      if (!prefs.flashes || prefs.reducedMotion) return;
      // The open centre leaves the moving chip visible. Share the label cleanup on Skip.
      const halo = span('', face === 0 ? 'crit-halo' : 'crit-halo is-rising');
      halo.setAttribute('aria-hidden', 'true');
      halo.append(span('', 'crit-rays'), span('', 'crit-wave'), span('', 'crit-arrow'));
      const light = new CSS2DObject(halo);
      light.position.copy(at);
      root.add(light);
      keep(light, 600);
      // The label is placed on the next frame, so its sparks leave from there.
      requestAnimationFrame(() => {
        const box = halo.isConnected ? halo.getBoundingClientRect() : null;
        if (!box) return;
        const colours = [face === 0 ? '#36caff' : '#ff5835', '#fff2ac', '#ffdc71'];
        const from = { x: box.x, y: box.y, colours };
        shower({ ...from, count: 22, speed: 420 });
        // A rising launch throws its embers down behind it, and a falling one up.
        const angle = face === 0 ? -Math.PI / 2 : Math.PI / 2;
        shower({ ...from, count: 14, angle, spread: 0.5, speed: 640, gravity: 0, life: 0.4 });
      });
    },
    score(at, ops, cash, big = false, shoot: 'up' | 'down' = 'up', side, personal, award) {
      let chips = 0;
      let added = 0;
      const factors: number[] = [];
      for (const op of ops) {
        if (op.kind === 'addChips') chips += op.chips;
        else if (op.kind === 'addMult') added += op.milli;
        else factors.push(op.factorMilli);
      }
      if (chips === 0 && added === 0 && factors.length === 0 && cash === 0) return;
      const points = award
        ? (debit ? '−' : '+') + compactPoints.format(award.gain) + ' pts'
        : personal && factors.length === 0
          ? hitPoints(personal, chips, added)?.replace(/^\+/, debit ? '−' : '+')
          : undefined;
      const highlight =
        big ||
        Math.abs(chips) >= 250 ||
        Math.abs(added) >= 1000 ||
        factors.some((f) => f >= 1500) ||
        Math.abs(cash) >= 3;
      const cls = ['popup-score'];
      if (award || highlight) {
        cls.push('popup-big');
        if (shoot === 'down') cls.push('popup-shoot-down');
      }
      if (award) cls.push('popup-gain');
      const label = add(
        at,
        (node) => {
          if (award) {
            // The wide gain is beside the socket, towards the middle of the
            // cabinet. Leave the space over the chip for its running total.
            steerLabel(node, at.x < 0 ? 1 : -1);
            node.dataset.strike = String(award.tier);
          } else if (side) steerLabel(node, side);
          // A hazard takes: its numbers show as losses.
          const signed = (n: number, text: string): string => (n < 0 ? `−${text}` : `+${text}`);
          const amount = (text: string, kind: string, loss: boolean) =>
            node.append(span(text, loss ? kind + ' popup-loss' : kind));
          if (points) amount(points, chips ? 'popup-chips' : 'popup-mult', debit);
          else if (chips !== 0)
            amount(signed(chips, formatBoardChips(Math.abs(chips))), 'popup-chips', chips < 0);
          if (!points && added !== 0)
            amount(
              signed(added, formatBoardMult(Math.abs(added), added < 0)) + ' mult',
              'popup-mult',
              added < 0,
            );
          if (!award)
            for (const factor of factors)
              amount(`×${formatBoardMult(factor, factor < 1000)}`, 'popup-factor', factor < 1000);
          if (cash !== 0)
            amount(signed(cash, `$${formatBoardChips(Math.abs(cash))}`), 'popup-cash', cash < 0);
        },
        cls.join(' '),
        award || highlight ? 1200 : 700,
        !debit &&
          !award &&
          !highlight &&
          !points &&
          chips >= 0 &&
          added >= 0 &&
          !cash &&
          factors.length === 0,
      );
      if (award && label) label.renderOrder = 2;
    },
    stampHit(at, stamp, ops, cash, side) {
      if (!prefs.popups) return;
      // Give simultaneous rewards at the same peg distinct baselines, including in reduced motion.
      // Match exact operations even when compact notation rounds two values to the same text.
      const key = JSON.stringify([stamp, ops, cash]);
      const lanes = new Set<number>();
      for (const [object, entry] of stampLabels) {
        if (object.position.x !== at.x || object.position.y !== at.y) continue;
        if (entry.key === key) {
          if (side) steerLabel(entry.label.parentElement!, side);
          entry.label.textContent = `${entry.reward} · ${++entry.hits} hits`;
          // Keep the tag readable through the burst, including its reduced-motion fade.
          const tag = entry.label.parentElement!;
          for (const animation of tag.getAnimations()) animation.currentTime = LIFETIME_MS / 4;
          keep(object, LIFETIME_MS * 0.75);
          return;
        }
        lanes.add(entry.lane);
      }
      let lane = 0;
      while (lanes.has(lane)) lane++;
      const reward = stampRewardText(ops, cash);
      const label = span(reward, 'popup-stamp-reward');
      const object = add(
        at,
        (node) => {
          node.dataset.stampLane = String(lane);
          node.style.setProperty('--stamp-lane', String(lane));
          node.dataset.stamp = stamp;
          const ink = scoreInk({ ops, cash });
          if (ink !== undefined)
            node.style.setProperty('--reward-ink', '#' + ink.toString(16).padStart(6, '0'));
          node.title = STAMPS[stamp].name;
          node.style.setProperty(
            '--stamp-colour',
            `#${STAMP_COLORS[stamp].toString(16).padStart(6, '0')}`,
          );
          // Bias the label inboard, so compound rewards remain visible on a phone.
          if (side) steerLabel(node, side);
          else node.style.left = at.x < 0 ? '40%' : at.x > 0 ? '-40%' : '0';
          node.append(label);
        },
        'popup-stamp-hit',
      );
      if (object) stampLabels.set(object, { key, reward, lane, hits: 1, label });
    },
    word(at, text, className, colour) {
      const kind = LANE_KINDS[className];
      if (kind && lane?.isConnected && !lane.hidden) {
        laneWord(lane, text, kind, colour);
        return;
      }
      add(
        at,
        (node) => {
          if (colour) node.style.setProperty('--chip-colour', colour);
          node.append(span(text, 'popup-word'));
        },
        className,
      );
    },
    total(at, amount, takes) {
      const figure = formatBoardTotal(Math.abs(amount));
      add(
        at,
        (node) => {
          node.append(
            span(takes ? 'Nega-PLONK takes' : 'Drop pays', 'popup-total-label'),
            span(takes ? `−${figure}` : `+${figure}`, 'popup-total-value'),
          );
        },
        takes ? 'popup-total is-nega' : 'popup-total',
        TOTAL_LIFETIME_MS,
      );
    },
    clear() {
      for (const object of live.keys()) remove(object);
      for (const timer of laneTimers.values()) window.clearTimeout(timer);
      laneTimers.clear();
      lane?.replaceChildren();
    },
    setDebit(on) {
      debit = on;
    },
    setLane(next) {
      if (lane === next) return;
      for (const timer of laneTimers.values()) window.clearTimeout(timer);
      laneTimers.clear();
      lane?.replaceChildren();
      lane = next;
    },
  };
}
