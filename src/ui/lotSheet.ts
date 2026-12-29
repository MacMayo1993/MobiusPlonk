import { itemRarity, RARITY_LABEL, RELICS, type RelicId } from '../core/index.ts';
import { cardDiagram } from './cardDiagram.ts';
import { carry, copyCard, discard, rectOf, still, type Copy } from './cardFlight.ts';
import { holdCard } from './cardHold.ts';
import { setCardText } from './cardText.ts';
import { button, el, money } from './dom.ts';
import type { ModalHost } from './modal.ts';
import type { CardModel, WorkshopHandlers } from './workshop.ts';
import { hasSavantProfile } from './workshopArt.ts';

/** A card on offer: the shelf's, or one of an open pack's. */
export interface Lot {
  readonly card: CardModel;
  /** "Keep" for a pack's cards. A shelf card says its price. */
  readonly keepLabel?: string;
  take(): void;
  /** Its tile on the page now. The page is rebuilt on every update. */
  tile(): HTMLElement | null;
}

export interface LotSheetOptions {
  readonly modals: ModalHost;
  readonly handlers: Pick<
    WorkshopHandlers,
    'onFlip' | 'onPreview' | 'onCompare' | 'onTrialSocket' | 'onCard'
  >;
  face(card: CardModel): HTMLElement;
  cash(): number;
  /** Counts the page's updates, so a refused purchase can be told from one that went through. */
  revision(): number;
  /** Where a card goes once taken. */
  home(card: CardModel): HTMLElement | null;
}

const KIND_LABEL = { part: 'Peg', relic: 'Relic', disc: 'PLONK', stamp: 'Motif' } as const;

export const rarityOf = (card: CardModel) => itemRarity(card.kind, card.id);
export const kindOf = (card: CardModel): string =>
  card.tier === 'savant' ? 'Savant' : KIND_LABEL[card.kind];
export const frameOf = (card: CardModel): string =>
  `gallery-plate leaf-frame kind-${card.kind} rarity-${rarityOf(card)}`;

/**
 * A card taken down for a closer look. It flies off its shelf into a lit alcove, its rules set out
 * beneath with their figures struck in, and the rest of the shelf is one tap to either side.
 */
export function openLot(options: LotSheetOptions, lots: readonly Lot[], first: number): void {
  const { modals, handlers } = options;
  let at = first;
  let preview!: HTMLElement;
  let taken = false;

  const body = el('div', 'modal-body leaf-detail lot');
  const stage = el('div', 'lot-stage');
  const plinth = el('div', 'lot-plinth');
  const cone = el('i', 'lot-cone');
  cone.setAttribute('aria-hidden', 'true');
  const label = el('div', 'lot-label');
  const prev = button('‹', 'lot-turn is-prev', () => turn(-1));
  const next = button('›', 'lot-turn is-next', () => turn(1));
  stage.append(cone, plinth, prev, next);
  body.append(stage, label);

  function accept(lot: Lot, after?: () => void): void {
    if (!lot.card.available) return;
    const copy = copyCard(preview);
    // A pack's other cards are gone once one is kept.
    const rest = lot.keepLabel
      ? lots.filter((other) => other !== lot).map((other) => copyCard(other.tile()))
      : [];
    taken = true;
    modal.close();
    const before = options.revision();
    lot.take();
    const went = options.revision() !== before;
    lot.tile()?.classList.remove('is-out');
    if (went) {
      discard(rest);
      deliver(lot.card, copy, options);
    }
    after?.();
  }

  function show(): void {
    const lot = lots[at]!;
    const { card, keepLabel } = lot;
    const { id, price, available } = card;
    const rarity = rarityOf(card);
    body.dataset.rarity = rarity;

    preview = el('span', `${frameOf(card)} leaf-preview`);
    preview.setAttribute('aria-hidden', 'true');
    preview.append(options.face(card));
    plinth.replaceChildren(preview);

    const savant = hasSavantProfile(id) ? RELICS[id] : null;
    const kicker = el('small', 'lot-kind');
    kicker.append(
      el('b', '', RARITY_LABEL[rarity]),
      [
        '',
        kindOf(card),
        ...(savant ? [savant.era, savant.style] : []),
        ...(card.editionName ? [card.editionName] : []),
      ].join(' · '),
    );
    const summary = savant ? savant.summary.replace(/^[^:]+: /, '') : card.summary;
    label.replaceChildren(kicker, setCardText(el('p', 'item-description is-struck'), summary));
    body.classList.toggle('is-long', summary.length > 120);
    if (card.diagram) label.append(cardDiagram(id as RelicId, card.diagram));
    if (card.guide) label.append(el('p', 'card-insight', card.guide));

    const buy = button('', 'btn btn-primary lot-take', () => accept(lot));
    if (!available) buy.textContent = card.note ?? 'Unavailable';
    else if (keepLabel) buy.textContent = keepLabel;
    else if (!price) buy.textContent = 'Claim';
    else
      buy.append(
        el('span', '', `Acquire ${money(price)}`),
        ' ',
        el('small', '', `leaves ${money(options.cash() - price)}`),
      );
    buy.disabled = !available;
    const actions = el('div', 'trial-choice');
    if (card.kind === 'relic' && card.canPreview)
      actions.append(button('Preview', 'btn', () => handlers.onPreview(id as RelicId, price)));
    else if (card.kind === 'part')
      actions.append(
        button('Compare', 'btn', () =>
          handlers.onCompare(card, (pegId) => accept(lot, () => handlers.onTrialSocket(pegId))),
        ),
      );
    actions.classList.toggle('is-single', !actions.childElementCount);
    actions.append(buy);
    label.append(actions);

    const step = (by: number) => lots[(at + by + lots.length) % lots.length]!.card.name;
    prev.hidden = next.hidden = lots.length < 2;
    prev.setAttribute('aria-label', `Previous card, ${step(-1)}`);
    next.setAttribute('aria-label', `Next card, ${step(1)}`);
  }

  function turn(by: 1 | -1): void {
    handlers.onFlip();
    const leaving = copyCard(preview);
    lots[at]!.tile()?.classList.remove('is-out');
    at = (at + by + lots.length) % lots.length;
    show();
    lots[at]!.tile()?.classList.add('is-out');
    const { card } = lots[at]!;
    modal.element.querySelector('.modal-title')!.textContent = card.name;
    handlers.onCard('inspect', card);
    holdCard(preview);
    if (still()) return;
    const slide = (x: number, yaw: number): Keyframe => ({
      transform: `perspective(700px) translateX(${x}%) rotateY(${yaw}deg) scale(0.86)`,
      opacity: 0,
    });
    const timing = { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' };
    preview.animate([slide(by * 75, by * -58), { transform: 'none', opacity: 1 }], timing);
    if (leaving) {
      plinth.append(leaving.node);
      Object.assign(leaving.node.style, { position: 'absolute', left: '0', top: '0' });
      const gone = leaving.node.animate([{ opacity: 1 }, slide(by * -75, by * 58)], {
        ...timing,
        fill: 'forwards',
      });
      gone.onfinish = gone.oncancel = () => leaving.node.remove();
    }
  }

  const lot = lots[at]!;
  const tile = lot.tile();
  const lifted = copyCard(tile?.classList.contains('leaf-offer') ? tile : null);
  show();
  body.addEventListener('keydown', (event) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!by || lots.length < 2) return;
    event.preventDefault();
    turn(by);
  });
  const modal = modals.open({
    title: lot.card.name,
    body,
    className: 'modal-small leaf-dialog lot-dialog',
    onClose() {
      const home = lots[at]!.tile();
      if (taken || !home) return;
      // Focus goes back to the card last looked at, not the one first tapped.
      home.focus({ preventScroll: true });
      if (!home.classList.contains('is-out')) return;
      const back = copyCard(preview);
      const put = () => home.classList.remove('is-out');
      if (back) carry(back, () => rectOf(home), { ms: 300, bow: 18, onLand: put });
      else put();
    },
  });
  // The offer to tilt the phone sits under the card, so the card must be in the page first.
  handlers.onCard('inspect', lot.card);
  if (!lifted) return holdCard(preview);
  tile!.classList.add('is-out');
  const caught = preview;
  caught.classList.add('is-out');
  carry(lifted, () => rectOf(caught), {
    ms: 340,
    bow: 30,
    onLand() {
      caught.classList.remove('is-out');
      // Caught in the hand: it rocks once, so the light runs across it.
      if (caught.isConnected) holdCard(caught);
    },
  });
}

/** Send a card just taken to where it is kept, then light the place it lands. */
export function deliver(
  card: CardModel,
  copy: Copy | null,
  { home, handlers }: Pick<LotSheetOptions, 'home' | 'handlers'>,
): void {
  if (!copy) return;
  const place = home(card);
  if (!rectOf(place)) return;
  place!.classList.add('is-awaiting');
  carry(copy, () => rectOf(place), {
    ms: 560,
    bow: 70,
    turns: 1,
    rarity: rarityOf(card),
    onLand() {
      place!.classList.remove('is-awaiting');
      handlers.onCard('home', card);
      if (still()) return;
      place!.animate(
        [
          { scale: '1.16', filter: 'brightness(1.5)' },
          { scale: '0.97', filter: 'brightness(1.1)', offset: 0.45 },
          { scale: '1', filter: 'none' },
        ],
        { duration: 320, easing: 'ease-out' },
      );
    },
  });
}
