import type { PartId } from '../core/index.ts';
import { setCardText } from './cardText.ts';
import { button, el } from './dom.ts';
import { pegMark } from './pegMark.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';

export interface PegShowcaseModel {
  /** The picture on the right: the part's or the card's art. */
  readonly item: WorkshopItem;
  /** A part's peg mark sits in the medal on the left; a card shows its picture alone. */
  readonly part?: PartId;
  /** What arrived, and its rarity: 'New peg · Rare', 'New Savant · Legendary'. */
  readonly kicker: string;
  readonly name: string;
  /** The metal the plate is struck in: common, uncommon, rare, epic or legendary. */
  readonly rarity: string;
  /** The part's jewel colour, or the card's rarity, as CSS. */
  readonly colour: string;
  readonly summary: string;
  /** A motif struck on the new part. */
  readonly stampLine?: string;
  /** The combination it completes, or what a lone half still needs. */
  readonly comboLine?: string;
  /** The combination's colour, as CSS. */
  readonly comboColour?: string;
  /** What the example sets up beyond a plain drop ('Two PLONKS in flight'). */
  readonly note?: string;
}

export interface PegShowcasePlate {
  readonly element: HTMLElement;
  show(model: PegShowcaseModel): void;
  /** What the example drop just showed, or null while it has not happened. */
  example(line: string | null, special?: boolean): void;
  /** Slide away; `now` removes it at once (leaving the screen). */
  hide(now?: boolean): void;
}

/** The label stays up until Next. Only the two controls act on the preview. */
export function mountPegShowcase(onNext: () => void, onReplonk: () => void): PegShowcasePlate {
  const root = el('aside', 'peg-showcase');
  root.setAttribute('aria-label', 'Upgrade preview');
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
  const comboLine = el('p', 'peg-showcase-combo');
  const note = el('p', 'peg-showcase-note');
  const exampleLine = el('p', 'peg-showcase-example');
  const label = el('div', 'peg-showcase-label');
  label.setAttribute('role', 'status');
  label.setAttribute('aria-live', 'polite');
  label.append(head, summary, comboLine, stampLine, note, exampleLine);
  const actions = el('div', 'peg-showcase-actions');
  const replay = button('Replonk', 'btn peg-showcase-replay', onReplonk);
  const next = button('Next', 'btn btn-primary peg-showcase-next', onNext);
  const turn = el('span', '', '↻');
  const arrow = el('span', '', '→');
  for (const icon of [turn, arrow]) icon.setAttribute('aria-hidden', 'true');
  replay.prepend(turn);
  next.append(arrow);
  actions.append(replay, next);
  root.append(label, actions);
  for (const type of ['pointerdown', 'click'])
    root.addEventListener(type, (event) => event.stopPropagation());

  let hideTimer = 0;
  return {
    element: root,
    show(model) {
      window.clearTimeout(hideTimer);
      root.dataset.rarity = model.rarity;
      root.style.setProperty('--jewel', model.colour);
      const mark = model.part ? pegMark(model.part) : null;
      medal.replaceChildren(...(mark ? [mark] : []));
      medal.hidden = !model.part;
      root.classList.toggle('is-card', !model.part);
      kicker.textContent = model.kicker;
      name.textContent = model.name;
      const picture = itemArt(model.item);
      picture.setAttribute('class', 'item-art');
      art.replaceChildren(picture);
      setCardText(summary, model.summary);
      stampLine.textContent = model.stampLine ?? '';
      stampLine.hidden = !model.stampLine;
      comboLine.textContent = model.comboLine ?? '';
      comboLine.hidden = !model.comboLine;
      comboLine.style.setProperty('--combo', model.comboColour ?? 'var(--metal)');
      note.textContent = model.note ? 'Example · ' + model.note : '';
      note.hidden = !model.note;
      exampleLine.textContent = '';
      exampleLine.hidden = true;
      root.classList.remove('has-example', 'is-special');
      if (root.classList.contains('is-open')) return;
      root.hidden = false;
      root.inert = false;
      next.focus({ preventScroll: true });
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
      root.inert = true;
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
