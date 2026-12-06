import { type StampId } from '../core/index.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { button, el, money } from './dom.ts';
import { pegMark } from './pegMark.ts';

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
  readonly cash: number;
  readonly draft: readonly CardModel[];
  readonly draftTaken: boolean;
  readonly shop: readonly (CardModel | null)[];
  readonly rerollCost: number;
  readonly picksLeft: number | null;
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
  onCardUpgrades(): void;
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

type Entry = { readonly model: CardModel | null; readonly index: number };
type ShelfId = 'draft' | 'shop';

const KIND_LABEL = { part: 'Part', relic: 'Relic', disc: 'Disc', stamp: 'Stamp' } as const;
const TILTS = ['-1.35deg', '0.7deg', '1.25deg', '-0.9deg', '0.85deg', '-1.15deg'];

/** A card's identity across updates: its slot, its item and any stamp it carries. */
const keyOf = (shelf: ShelfId, entry: Entry): string =>
  entry.model ? `${shelf}:${entry.index}:${entry.model.id}:${entry.model.edition ?? ''}` : '';

/** One Balatro-style 3D flip card: click front to flip 180°, read effect and Buy/Take on the back. */
function cardTile(
  model: CardModel | null,
  pos: number,
  flipped: boolean,
  onFlip: () => void,
  onTake: () => void,
): HTMLElement {
  if (!model) return el('div', 'card card-empty is-joker', 'Sold');
  const kind = KIND_LABEL[model.kind];
  const finish = model.edition ?? (model.kind === 'stamp' ? model.id : null);
  const editionClass = finish ? ` has-edition edition-${finish}` : '';
  const card = el('div', `card card-${model.kind} is-joker${editionClass}`);
  card.style.setProperty('--tilt', TILTS[pos % TILTS.length]!);
  card.classList.toggle('is-unavailable', !model.available);
  card.classList.toggle('is-flipped', flipped);

  const flipper = el('div', 'card-flipper');

  // Front face: price tag, rails, name above artwork
  const front = button('', 'card-face card-front', onFlip);
  front.setAttribute('aria-expanded', String(flipped));
  front.setAttribute(
    'aria-label',
    `${kind}: ${model.name}${model.editionName ? ` with ${model.editionName}` : ''}`,
  );
  const state = model.available ? '' : (model.note ?? 'Unavailable');
  const price = model.price ? money(model.price) : 'Free';
  const label = state && !state.startsWith('Need ') ? state : price;
  front.setAttribute('aria-description', [price, state].filter(Boolean).join(' · '));
  const gloss = el('span', 'card-gloss');
  gloss.setAttribute('aria-hidden', 'true');
  const rail = el('span', 'joker-rail', kind.toUpperCase());
  rail.setAttribute('aria-hidden', 'true');
  const railMirror = el('span', 'joker-rail is-right', kind.toUpperCase());
  railMirror.setAttribute('aria-hidden', 'true');
  const stage = el('span', 'item-stage');
  stage.append(itemArt(model.id));
  const mark = model.kind === 'part' ? pegMark(model.id, 'peg-mark card-mark') : null;
  if (mark) stage.append(mark);
  if (model.edition && model.editionName) {
    stage.append(el('span', `edition-tag edition-${model.edition}`, model.editionName));
  }
  front.append(
    gloss,
    el('span', model.price ? 'item-price' : 'item-price is-free', label),
    rail,
    railMirror,
    el('span', 'card-name', model.name),
    stage,
  );

  // Back face: title, close ×, effect description, and Buy/Take button
  const back = el('div', 'card-face card-back');
  back.addEventListener('click', () => onFlip());

  const backHead = el('div', 'card-back-head');
  const closeBtn = button('×', 'card-back-close', (event) => {
    event?.stopPropagation();
    onFlip();
  });
  closeBtn.setAttribute('aria-label', `Flip ${model.name} back`);
  backHead.append(el('span', 'card-back-title', model.name), closeBtn);

  const backBody = el('div', 'card-back-body');
  if (model.edition && model.editionName) {
    backBody.append(el('span', `edition-tag edition-${model.edition}`, model.editionName));
  }
  backBody.append(el('p', 'card-back-summary', model.summary));

  const verb = model.price ? 'Buy' : 'Take';
  const takeLabel = model.available
    ? model.price
      ? `${verb} ${money(model.price)}`
      : verb
    : (model.note ?? 'Unavailable');
  const takeBtn = button(takeLabel, 'btn card-take', (event) => {
    event?.stopPropagation();
    if (!model.available) return;
    onTake();
  });
  takeBtn.disabled = !model.available;
  takeBtn.setAttribute(
    'aria-label',
    model.available ? `${verb} ${model.name}, ${price}` : `${model.name}: ${takeLabel}`,
  );

  if (finish) back.append(gloss.cloneNode());
  back.append(backHead, backBody, takeBtn);
  flipper.append(front, back);
  card.append(flipper);

  // Subtle 3D tactile tilt & Escher dichroic sheen tracking the pointer over unflipped cards.
  const resetTilt = (): void => {
    card.classList.remove('is-tilting');
    card.style.removeProperty('--rx');
    card.style.removeProperty('--ry');
    card.style.removeProperty('--mx');
    card.style.removeProperty('--my');
  };
  front.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || card.classList.contains('is-flipped')) return;
    const rect = front.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    const rx = (0.5 - ny) * 14;
    const ry = (nx - 0.5) * 16;
    card.classList.add('is-tilting');
    card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    card.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
  });
  front.addEventListener('pointerleave', resetTilt);
  front.addEventListener('pointercancel', resetTilt);

  return card;
}

/**
 * The Balatro-style workshop counter: clean header with SHOP + current cash,
 * free draft shelf and 6-card unified rerollable shop with 3D flip cards.
 */
export function mountWorkshop(handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'workshop');
  panel.setAttribute('aria-label', 'Workshop');

  const sign = el('span', 'ws-sign', 'SHOP');
  const levelHeading = el('h2', 'ws-level');
  const titleLine = el('div', 'ws-title-line');
  titleLine.append(sign, levelHeading);
  const cashDisplay = el('div', 'ws-cash');
  cashDisplay.setAttribute('aria-label', 'Current cash');
  const head = el('header', 'ws-head');
  const heading = el('div', 'ws-head-text');
  const targets = el('p', 'ws-brief');
  heading.append(titleLine, targets);
  head.append(heading, cashDisplay);

  // Classic Balatro left action column: big Red START ROUND, Green Reroll ($3 -> $4 -> $5...), Undo.
  const start = button('Start', 'btn ws-start', () => handlers.onStart());
  const reroll = button('Reroll', 'btn ws-reroll', () => handlers.onReroll());
  const undo = button('Undo', 'btn ws-undo', () => handlers.onUndo());
  const actionCol = el('div', 'ws-action-col');
  actionCol.append(
    start,
    button('Upgrade cards', 'btn ws-undo', handlers.onCardUpgrades),
    reroll,
    undo,
  );

  const draftTitle = el('h3', 'ws-bay-label');
  const draftRow = el('div', 'cards');
  const draftBay = el('div', 'ws-bay ws-draft-bay');
  draftBay.id = 'ws-draft';
  draftBay.append(draftTitle, draftRow);

  const topCounter = el('div', 'ws-top-counter');
  topCounter.append(actionCol, draftBay);

  const shopTitle = el('h3', 'ws-bay-label');
  shopTitle.append('Shop');
  const shopRow = el('div', 'cards shop-unified');
  const shopBay = el('div', 'ws-bay ws-shop-bay');
  shopBay.id = 'ws-shop';
  shopBay.append(shopTitle, shopRow);

  const shelves = el('div', 'ws-scroll');
  shelves.append(topCounter, shopBay);

  panel.append(head, shelves);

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

  let model: WorkshopModel | null = null;
  let flippedKey: string | null = null;
  const entriesOf = (shelf: ShelfId): Entry[] =>
    (shelf === 'draft' ? (model?.draft ?? []) : (model?.shop ?? [])).map((m, index) => ({
      model: m,
      index,
    }));

  function syncFlipped(): void {
    for (const card of panel.querySelectorAll<HTMLElement>('.card.is-joker[data-key]')) {
      const isFlipped = flippedKey !== null && card.dataset.key === flippedKey;
      card.classList.toggle('is-flipped', isFlipped);
      card.querySelector('.card-front')?.setAttribute('aria-expanded', String(isFlipped));
    }
  }

  function renderShelf(shelf: ShelfId, node: HTMLElement): void {
    node.replaceChildren(
      ...entriesOf(shelf).map((entry, pos) => {
        const key = keyOf(shelf, entry);
        const tile = cardTile(
          entry.model,
          pos,
          key !== '' && key === flippedKey,
          () => {
            handlers.onFlip();
            flippedKey = flippedKey === key ? null : key;
            syncFlipped();
          },
          () => {
            flippedKey = null;
            (shelf === 'draft' ? handlers.onDraft : handlers.onShop)(entry.index);
          },
        );
        if (key) tile.dataset.key = key;
        return tile;
      }),
    );
  }
  function renderShelves(): void {
    renderShelf('draft', draftRow);
    renderShelf('shop', shopRow);
  }

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || flippedKey === null) return;
    flippedKey = null;
    syncFlipped();
  });

  let socketKey = '';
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
    update(next) {
      const fresh = !model || model.heading !== next.heading;
      model = next;
      levelHeading.textContent = next.heading;
      targets.textContent = next.brief;
      shopTitle.textContent =
        next.picksLeft === null
          ? 'Shop'
          : `Shop · ${next.picksLeft} paid ${next.picksLeft === 1 ? 'pick' : 'picks'} left`;
      cashDisplay.textContent = money(next.cash);
      draftTitle.replaceChildren(
        'Free draft',
        el('span', '', next.draftTaken ? 'Claimed' : 'Pick 1'),
      );
      if (fresh) flippedKey = null;
      if (
        flippedKey &&
        !(['draft', 'shop'] as const).some((s) =>
          entriesOf(s).some((e) => keyOf(s, e) === flippedKey),
        )
      ) {
        flippedKey = null;
      }
      renderShelves();
      undo.disabled = !next.canUndo;
      reroll.textContent = `Reroll ${money(next.rerollCost)}`;
      reroll.disabled = !next.canReroll;
      start.textContent = next.startLabel;
      if (next.placing) updatePlacing(next.placing);
    },
  };
}
