import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { formatMilli, type ScoreOp } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/**
 * Score popups: DOM text placed over the board where points were made. CSS animates them
 * (and keeps them still under reduced motion); they remove themselves when done.
 */
export interface Popups {
  readonly root: THREE.Object3D;
  /** Show what a scoring event added. Returns without drawing if there is nothing to show. */
  score(
    at: THREE.Vector3,
    ops: readonly ScoreOp[],
    cash: number,
    big?: boolean,
    shoot?: 'up' | 'down',
  ): void;
  /** One cash award below the struck peg, separate from its score above. */
  goldHit(at: THREE.Vector3, cash: number): void;
  /** A short word over the board (e.g. a seam crossing). */
  word(at: THREE.Vector3, text: string, className: string, colour?: string): void;
  /** The drop's total, struck large when the last chip lands. A negadisc's takes. */
  total(at: THREE.Vector3, amount: number, takes: boolean): void;
  clear(): void;
}

const MAX_LIVE = 28;
const LIFETIME_MS = 1100;
/** The drop total stays up longer: it is the drop's verdict. Matches `popup-slam` in CSS. */
const TOTAL_LIFETIME_MS = 1800;

export function createPopups(prefs: Prefs): Popups {
  const root = new THREE.Group();
  root.name = 'popups';
  const live: CSS2DObject[] = [];

  const add = (
    at: THREE.Vector3,
    build: (node: HTMLElement) => void,
    className: string,
    lifetime = LIFETIME_MS,
  ): void => {
    if (!prefs.popups) return;
    while (live.length >= MAX_LIVE) live.shift()?.removeFromParent();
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
    live.push(object);
    window.setTimeout(() => {
      object.removeFromParent();
      const index = live.indexOf(object);
      if (index >= 0) live.splice(index, 1);
    }, lifetime);
  };

  const span = (text: string, className: string): HTMLSpanElement => {
    const node = document.createElement('span');
    node.className = className;
    node.textContent = text;
    return node;
  };

  return {
    root,
    score(at, ops, cash, big = false, shoot: 'up' | 'down' = 'up') {
      let chips = 0;
      let added = 0;
      const factors: number[] = [];
      for (const op of ops) {
        if (op.kind === 'addChips') chips += op.chips;
        else if (op.kind === 'addMult') added += op.milli;
        else factors.push(op.factorMilli);
      }
      if (chips === 0 && added === 0 && factors.length === 0 && cash === 0) return;
      const cls = big
        ? shoot === 'down'
          ? 'popup-score popup-big popup-shoot-down'
          : 'popup-score popup-big'
        : 'popup-score';
      add(
        at,
        (node) => {
          // A hazard takes: its numbers show as losses.
          const signed = (n: number, text: string): string => (n < 0 ? `−${text}` : `+${text}`);
          if (chips !== 0) {
            node.append(span(signed(chips, String(Math.abs(chips))), 'popup-chips'));
          }
          if (added !== 0) {
            node.append(span(signed(added, formatMilli(Math.abs(added))), 'popup-mult'));
          }
          for (const factor of factors) node.append(span(`×${formatMilli(factor)}`, 'popup-mult'));
          if (cash !== 0) node.append(span(`+$${cash}`, 'popup-cash'));
        },
        cls,
      );
    },
    goldHit(at, cash) {
      if (!prefs.popups) return;
      // Give simultaneous rewards at the same peg distinct baselines, including in reduced motion.
      const lanes = new Set(
        live
          .filter((o) => o.position.x === at.x && o.position.y === at.y)
          .map((o) => o.element.firstElementChild?.getAttribute('data-gold-lane')),
      );
      let lane = 0;
      while (lanes.has(String(lane))) lane++;
      add(
        at,
        (node) => {
          node.dataset.goldLane = String(lane);
          node.style.setProperty('--gold-lane', String(lane));
          node.append(span(`+$${cash}`, 'popup-gold-cash'));
        },
        'popup-gold-hit',
      );
    },
    word(at, text, className, colour) {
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
      const figure = Math.abs(amount).toLocaleString('en-US');
      add(
        at,
        (node) => {
          node.append(
            span(takes ? 'Negadisc takes' : 'Drop pays', 'popup-total-label'),
            span(takes ? `−${figure}` : `+${figure}`, 'popup-total-value'),
          );
        },
        takes ? 'popup-total is-nega' : 'popup-total',
        TOTAL_LIFETIME_MS,
      );
    },
    clear() {
      for (const object of live.splice(0)) object.removeFromParent();
    },
  };
}
