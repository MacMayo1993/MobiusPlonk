import { type StampId } from '../core/index.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { button, el, money } from './dom.ts';

export interface CardModel {
  readonly kind: 'part' | 'relic' | 'disc' | 'stamp';
  readonly name: string;
  readonly id: WorkshopItem;
  readonly summary: string;
  /** 0 for a draft pick. */
  readonly price: number;
  readonly available: boolean;
  /** Shown instead of the price when unavailable ("Taken", "Sold", "Need $2"). */
  readonly note?: string;
  /** Pre-attached seal/stamp edition on a shop part (Balatro-style Foil/Holo/Polychrome). */
  readonly edition?: StampId;
  readonly editionName?: string;
}

export interface SocketOption {
  readonly pegId: number;
  readonly label: string;
}

export interface PlacingModel {
  readonly id: WorkshopItem;
  readonly name: string;
  readonly colour: string;
  readonly priceLabel: string;
  readonly hint: string;
  readonly sockets: readonly SocketOption[];
  readonly selected: number | null;
}

export interface WorkshopModel {
  readonly heading: string;
  readonly brief: string;
  readonly pay: number;
  readonly draft: readonly CardModel[];
  readonly draftTaken: boolean;
  readonly shop: readonly (CardModel | null)[];
  readonly rerollCost: number;
  readonly canReroll: boolean;
  readonly canUndo: boolean;
  readonly startLabel: string;
  readonly placing: PlacingModel | null;
}

export interface WorkshopHandlers {
  onDraft(index: number): void;
  /** Index into the unified rerollable shop (parts, discs, relics, and stamps). */
  onShop(index: number): void;
  /** A player inspected or closed an item (sound only). */
  onFlip(): void;
  onReroll(): void;
  onUndo(): void;
  onStart(): void;
  onSelectSocket(pegId: number | null): void;
  onPlaceSelected(): void;
  onCancelPlacement(): void;
}

export interface WorkshopPanel {
  readonly panel: HTMLElement;
  readonly placeBar: HTMLElement;
  update(model: WorkshopModel): void;
  updatePlacing(placing: PlacingModel): void;
}

/** Inspection and purchase happen on the card itself: tapping flips the card in 3D to reveal its rules and Buy button. */
function shelf(node: HTMLElement, take: (i: number) => void, onInspect: () => void) {
  let selectedKey: string | null = null;
  let entries: readonly { readonly model: CardModel | null; readonly index: number }[] = [];
  let cards: (HTMLElement | null)[] = [];
  let frontButtons: (HTMLButtonElement | null)[] = [];
  let backActions: (HTMLButtonElement | null)[] = [];
  let backCloseButtons: (HTMLButtonElement | null)[] = [];

  const cardKey = (entry: { readonly model: CardModel | null; readonly index: number }): string =>
    entry.model ? `${entry.index}:${entry.model.id}:${entry.model.edition ?? ''}` : '';

  function syncFlipped(focusPos: number | null = null) {
    cards.forEach((card, i) => {
      if (!card) return;
      const entry = entries[i];
      const open = Boolean(entry && selectedKey && cardKey(entry) === selectedKey);
      card.classList.toggle('is-flipped', open);
      const front = frontButtons[i];
      const action = backActions[i];
      const closeBtn = backCloseButtons[i];
      if (front) {
        front.setAttribute('aria-expanded', String(open));
        front.tabIndex = open ? -1 : 0;
      }
      if (action) action.tabIndex = open ? 0 : -1;
      if (closeBtn) closeBtn.tabIndex = open ? 0 : -1;
      if (open && focusPos === i) {
        const target = action && !action.disabled ? action : closeBtn;
        target?.focus({ preventScroll: true });
      }
    });
  }

  function close() {
    if (selectedKey === null) return;
    selectedKey = null;
    syncFlipped();
  }

  function toggle(pos: number) {
    const entry = entries[pos];
    if (!entry?.model) return;
    const key = cardKey(entry);
    const opening = selectedKey !== key;
    onInspect();
    selectedKey = opening ? key : null;
    syncFlipped(opening ? pos : null);
    if (!opening) frontButtons[pos]?.focus({ preventScroll: true });
  }

  const tilts = ['-1.35deg', '0.7deg', '1.25deg', '-0.9deg', '0.85deg', '-1.15deg'];
  return {
    close,
    update(list: readonly { readonly model: CardModel | null; readonly index: number }[]) {
      entries = list;
      cards = [];
      frontButtons = [];
      backActions = [];
      backCloseButtons = [];
      const tiles = entries.map((entry, pos) => {
        const model = entry.model;
        if (!model) {
          cards.push(null);
          frontButtons.push(null);
          backActions.push(null);
          backCloseButtons.push(null);
          return el('div', 'card card-empty is-joker', 'Sold');
        }
        const kind = { part: 'Part', relic: 'Relic', disc: 'Disc', stamp: 'Stamp' }[model.kind];
        const editionClass = model.edition ? ` has-edition edition-${model.edition}` : '';
        const card = el('div', `card card-${model.kind} is-joker${editionClass}`);
        card.style.setProperty('--tilt', tilts[pos % tilts.length]!);
        card.classList.toggle('is-unavailable', !model.available);

        const flipper = el('div', 'card-flipper');

        // Front face: floating price tag, name ABOVE bigger SVG artwork, vertical side rails.
        const front = button('', 'card-face card-front', () => toggle(pos));
        front.setAttribute('aria-expanded', 'false');
        front.setAttribute(
          'aria-label',
          `${kind}: ${model.name}${model.editionName ? ` (${model.editionName} edition)` : ''}. Flip card for details.`,
        );
        const state = model.available ? '' : (model.note ?? 'Unavailable');
        const price = model.price ? money(model.price) : 'Free';
        const label = state && !state.startsWith('Need ') ? state : price;
        front.setAttribute(
          'aria-description',
          [model.editionName, price, state].filter(Boolean).join(' · '),
        );

        const priceEl = el('span', model.price ? 'item-price' : 'item-price is-free', label);
        const plate = el('span', 'card-name', model.name);
        const stage = el('span', 'item-stage');
        stage.append(itemArt(model.id));
        if (model.edition && model.editionName) {
          stage.append(el('span', `edition-tag edition-${model.edition}`, model.editionName));
        }

        const gloss = el('span', 'card-gloss');
        gloss.setAttribute('aria-hidden', 'true');
        const rail = el('span', 'joker-rail', kind.toUpperCase());
        rail.setAttribute('aria-hidden', 'true');
        const railMirror = el('span', 'joker-rail is-right', kind.toUpperCase());
        railMirror.setAttribute('aria-hidden', 'true');
        front.append(gloss, priceEl, rail, railMirror, plate, stage);

        // Back face: title + edition tag, description text, and Buy/Take action button.
        const back = el('div', 'card-face card-back');
        back.addEventListener('click', (event) => {
          if ((event.target as HTMLElement).closest('button')) return;
          toggle(pos);
        });
        const backGloss = el('span', 'card-gloss');
        backGloss.setAttribute('aria-hidden', 'true');
        const backHead = el('div', 'card-back-head');
        const backTitle = el('strong', 'card-back-title', model.name);
        const flipBack = button('↺', 'card-back-close', (event) => {
          event.stopPropagation();
          toggle(pos);
        });
        flipBack.setAttribute('aria-label', `Flip ${model.name} back to front`);
        backHead.append(backTitle, flipBack);

        const backBody = el('div', 'card-back-body');
        if (model.edition && model.editionName) {
          backBody.append(el('span', `detail-edition edition-${model.edition}`, model.editionName));
        }
        const summary = el('p', 'card-back-summary', model.summary);
        backBody.append(summary);

        const buyPrice = model.price ? money(model.price) : 'free';
        const verb = model.price ? 'Buy' : 'Take';
        const action = button(
          model.available ? `${verb} ${buyPrice}` : (model.note ?? 'Unavailable'),
          'card-take',
          (event) => {
            event.stopPropagation();
            selectedKey = null;
            take(entry.index);
          },
        );
        action.disabled = !model.available;
        action.setAttribute(
          'aria-label',
          model.available
            ? `${verb} ${model.name}, ${buyPrice}`
            : `${model.name} · ${action.textContent}`,
        );

        back.append(backGloss, backHead, backBody, action);
        flipper.append(front, back);
        card.append(flipper);

        cards.push(card);
        frontButtons.push(front);
        backActions.push(action);
        backCloseButtons.push(flipBack);
        return card;
      });
      node.replaceChildren(...tiles);
      const stillPresent = entries.some((e) => e.model && cardKey(e) === selectedKey);
      if (!stillPresent) selectedKey = null;
      syncFlipped();
    },
  };
}

/**
 * Balatro-inspired Workshop tabletop counter:
 * - Signboard header with SHOP emblem, round info, and payout pill.
 * - Top counter: vermilion Next Round + emerald Reroll + Undo column beside the 3 Free Green
 *   Draft Joker cards.
 * - Unified Rerollable Shop Joker Shelf: 6 full-color Balatro Joker cards mixing Parts (Green,
 *   occasionally carrying Foil/Lacquer/Gilt/Gold Leaf/Echo Seal/Steel editions), Discs (Cobalt),
 *   Relics (Yellow), and Stamps (Violet).
 */
export function mountWorkshop(handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'workshop');
  panel.setAttribute('aria-label', 'Workshop');

  const sign = el('span', 'ws-sign', 'SHOP');
  const heading = el('h2', 'ws-title');
  const titleLine = el('div', 'ws-title-line');
  titleLine.append(sign, heading);
  const brief = el('p', 'ws-brief');
  const pay = el('div', 'ws-pay');
  const headText = el('div', 'ws-head-text');
  headText.append(titleLine, brief);
  const head = el('header', 'ws-head');
  head.append(headText, pay);

  const scroll = el('div', 'ws-scroll');

  // Top Balatro Counter: Left Action Column (Next Round, Reroll, Undo) beside Free Draft Jokers.
  const start = button('Start', 'btn ws-start', () => handlers.onStart());
  const reroll = button('Reroll', 'btn ws-reroll', () => handlers.onReroll());
  const undo = button('Undo', 'btn ws-undo', () => handlers.onUndo());
  const actionCol = el('div', 'ws-action-col');
  actionCol.append(start, reroll, undo);

  const draftTitle = el('h3', 'ws-bay-label');
  const draftRow = el('div', 'cards');
  const draftBay = el('div', 'ws-bay ws-draft-bay');
  draftBay.append(draftTitle, draftRow);

  const topCounter = el('div', 'ws-top-counter');
  topCounter.append(actionCol, draftBay);

  // Unified Rerollable Shop Joker Shelf: Parts, Discs, Relics, and Stamps.
  const shopTitle = el('h3', 'ws-bay-label');
  shopTitle.append('Shop', el('span', '', 'Parts · Discs · Relics · Seals'));
  const shopRow = el('div', 'cards shop-unified');
  const shopBay = el('div', 'ws-bay ws-shop-bay');
  shopBay.append(shopTitle, shopRow);

  scroll.append(topCounter, shopBay);
  panel.append(head, scroll);

  // Placement bar
  const placeBar = el('section', 'place-bar');
  placeBar.setAttribute('aria-label', 'Place a part');
  const swatch = el('span', 'swatch');
  swatch.setAttribute('aria-hidden', 'true');
  const placeName = el('strong');
  const placePrice = el('span', 'place-price');
  const placeHint = el('span', 'place-hint');
  const info = el('div', 'place-info');
  const line = el('div', 'place-line');
  line.append(swatch, placeName, placePrice);
  info.append(line, placeHint);
  const select = el('select', 'socket-select');
  select.setAttribute('aria-label', 'Socket');
  select.addEventListener('change', () => {
    const value = Number(select.value);
    handlers.onSelectSocket(Number.isInteger(value) && select.value !== '' ? value : null);
  });
  const place = button('Place', 'btn btn-primary', () => handlers.onPlaceSelected());
  const cancel = button('Cancel', 'btn', () => handlers.onCancelPlacement());
  const controls = el('div', 'place-controls');
  controls.append(select, place, cancel);
  placeBar.append(info, controls);

  let socketKey = '';
  const onInspect = () => {
    for (const display of shelves) display.close();
    handlers.onFlip();
  };
  const draftShelf = shelf(draftRow, handlers.onDraft, onInspect);
  const shopShelf = shelf(shopRow, handlers.onShop, onInspect);
  const shelves = [draftShelf, shopShelf];
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const display of shelves) display.close();
  });

  const updatePlacing = (placing: PlacingModel): void => {
    swatch.replaceChildren(itemArt(placing.id));
    swatch.style.background = placing.colour;
    placeName.textContent = placing.name;
    placePrice.textContent = placing.priceLabel;
    placeHint.textContent = placing.hint;
    const key = placing.sockets.map((s) => `${s.pegId}:${s.label}`).join('|');
    if (key !== socketKey) {
      socketKey = key;
      const blank = el('option', '', 'Choose a socket…');
      blank.value = '';
      select.replaceChildren(
        blank,
        ...placing.sockets.map((socket) => {
          const option = el('option', '', socket.label);
          option.value = String(socket.pegId);
          return option;
        }),
      );
    }
    select.value = placing.selected === null ? '' : String(placing.selected);
    place.disabled = placing.selected === null;
  };

  return {
    panel,
    placeBar,
    updatePlacing,
    update(model) {
      heading.textContent = model.heading;
      brief.textContent = model.brief;
      pay.textContent = `+${money(model.pay)} pay`;
      draftTitle.replaceChildren(
        'Free draft',
        el('span', '', model.draftTaken ? 'Claimed' : 'Pick 1'),
      );
      draftShelf.update(model.draft.map((m, index) => ({ model: m, index })));
      shopShelf.update(model.shop.map((m, index) => ({ model: m, index })));
      undo.disabled = !model.canUndo;
      reroll.textContent = `Reroll ${money(model.rerollCost)}`;
      reroll.disabled = !model.canReroll;
      start.textContent = model.startLabel;

      if (model.placing) updatePlacing(model.placing);
    },
  };
}
