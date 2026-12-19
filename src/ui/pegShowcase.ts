import type { PartId, StampId } from '../core/index.ts';
import { el } from './dom.ts';
import { pegMark } from './pegMark.ts';
import { itemArt } from './workshopArt.ts';

export interface PegShowcaseModel {
  readonly part: PartId;
  readonly name: string;
  /** The metal the plate is struck in: common, uncommon, rare, epic or legendary. */
  readonly rarity: string;
  readonly rarityLabel: string;
  /** The part's jewel colour, as CSS. */
  readonly colour: string;
  readonly summary: string;
  readonly stamp?: StampId;
  readonly stampLine?: string;
  /** How many sockets it took: a pair names both ends. */
  readonly sockets: number;
}

export interface PegShowcasePlate {
  readonly element: HTMLElement;
  show(model: PegShowcaseModel): void;
  /** What the example drop just showed, or null while it has not happened. */
  example(line: string | null, special?: boolean): void;
  /** Slide away; `now` removes it at once (leaving the screen). */
  hide(now?: boolean): void;
}

/**
 * The placard under a newly placed peg while the camera holds on it: what it is, what it does,
 * and what the example drop showed it doing. It reads like a museum label, umber and gilt, struck
 * in the part's rarity. Tapping anywhere on the board, the placard included, moves on.
 */
export function mountPegShowcase(onSkip: () => void): PegShowcasePlate {
  const root = el('aside', 'peg-showcase');
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;

  const medal = el('span', 'peg-showcase-medal');
  medal.setAttribute('aria-hidden', 'true');
  const kicker = el('span', 'peg-showcase-kicker');
  const name = el('strong', 'peg-showcase-name');
  const heading = el('div', 'peg-showcase-heading');
  heading.append(kicker, name);
  const art = el('span', 'peg-showcase-art');
  art.setAttribute('aria-hidden', 'true');
  const head = el('div', 'peg-showcase-head');
  head.append(medal, heading, art);

  const summary = el('p', 'peg-showcase-summary');
  const stampLine = el('p', 'peg-showcase-stamp');
  const exampleLine = el('p', 'peg-showcase-example');
  const hint = el('span', 'peg-showcase-hint');
  hint.append(
    el('span', 'hint-touch', 'Tap to continue'),
    el('span', 'hint-key', 'Click or press Space to continue'),
  );
  root.append(head, summary, stampLine, exampleLine, hint);
  root.addEventListener('click', (event) => {
    event.stopPropagation();
    onSkip();
  });

  let hideTimer = 0;
  return {
    element: root,
    show(model) {
      window.clearTimeout(hideTimer);
      root.dataset.rarity = model.rarity;
      root.style.setProperty('--jewel', model.colour);
      medal.replaceChildren(...[pegMark(model.part)].filter((n) => n !== null));
      kicker.textContent = (model.sockets > 1 ? 'New pair' : 'New peg') + ' · ' + model.rarityLabel;
      name.textContent = model.name;
      const picture = itemArt(model.part);
      picture.setAttribute('class', 'item-art');
      art.replaceChildren(picture);
      summary.textContent = model.summary;
      stampLine.textContent = model.stampLine ?? '';
      stampLine.hidden = !model.stampLine;
      exampleLine.textContent = '';
      exampleLine.hidden = true;
      root.classList.remove('has-example', 'is-special');
      root.hidden = false;
      // Start from the closed pose so the plate slides up even when shown twice in a row.
      root.classList.remove('is-open');
      void root.offsetWidth;
      root.classList.add('is-open');
    },
    example(line, special = false) {
      exampleLine.hidden = line === null;
      exampleLine.textContent = line ? 'Example · ' + line : '';
      root.classList.toggle('has-example', line !== null);
      root.classList.toggle('is-special', special);
    },
    hide(now = false) {
      window.clearTimeout(hideTimer);
      root.classList.remove('is-open');
      if (now || root.hidden) {
        root.hidden = true;
        return;
      }
      // Matches the closing transition in pegShowcase.css.
      hideTimer = window.setTimeout(() => {
        root.hidden = true;
      }, 260);
    },
  };
}
