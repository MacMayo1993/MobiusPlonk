import { DISC_IDS, type DiscId } from '../core/index.ts';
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
  readonly discs: readonly CardModel[];
  readonly shop: readonly (CardModel | null)[];
  readonly rerollCost: number;
  readonly canReroll: boolean;
  readonly canUndo: boolean;
  readonly startLabel: string;
  readonly placing: PlacingModel | null;
}

export interface WorkshopHandlers {
  onDraft(index: number): void;
  /** Index into the shop row: relics first, then the part, then the stamps. */
  onShop(index: number): void;
  /** A player inspected or closed an item (sound only). */
  onFlip(): void;
  onDisc(id: DiscId): void;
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

/** Inspection and purchase are separate taps. The open item uses the full shelf width. */
function shelf(id: string, node: HTMLElement, take: (i: number) => void, onInspect: () => void) {
  const detail = el('div', 'item-detail');
  detail.id = 'detail-' + id;
  detail.hidden = true;
  node.after(detail);
  let selected: WorkshopItem | null = null;
  let cards: readonly (CardModel | null)[] = [];
  let triggers: (HTMLButtonElement | null)[] = [];

  function close() {
    selected = null;
    detail.hidden = true;
    detail.replaceChildren();
    for (const trigger of triggers) {
      trigger?.setAttribute('aria-expanded', 'false');
      trigger?.removeAttribute('aria-describedby');
    }
  }

  function inspect(index: number, focus: boolean) {
    const model = cards[index];
    if (!model) return;
    selected = model.id;
    triggers.forEach((btn, i) => btn?.setAttribute('aria-expanded', String(i === index)));
    const copy = el('div', 'item-copy');
    const summary = el('p', 'item-summary', model.summary);
    summary.id = detail.id + '-summary';
    triggers[index]?.setAttribute('aria-describedby', summary.id);
    copy.append(el('strong', 'item-title', model.name), summary);
    const price = model.price ? money(model.price) : 'free';
    const verb = model.price ? 'Buy' : 'Take';
    const action = button(
      model.available ? verb + ' ' + price : (model.note ?? 'Unavailable'),
      'card-take',
      () => {
        close();
        take(index);
        if (node.offsetParent && !node.contains(document.activeElement))
          (triggers[index] ?? triggers.find(Boolean))?.focus({ preventScroll: true });
      },
    );
    action.disabled = !model.available;
    action.setAttribute('aria-describedby', summary.id);
    action.setAttribute(
      'aria-label',
      model.available
        ? verb + ' ' + model.name + ', ' + price
        : model.name + ' · ' + action.textContent,
    );
    detail.className = 'item-detail card-' + model.kind;
    detail.replaceChildren(copy, action);
    detail.hidden = false;
    if (focus) {
      if (!action.disabled) action.focus({ preventScroll: true });
      detail.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  return {
    close,
    update(models: readonly (CardModel | null)[]) {
      cards = models;
      triggers = [];
      const tiles = cards.map((model, i) => {
        if (!model) {
          triggers.push(null);
          return el('div', 'card card-empty', 'Sold');
        }
        const kind = { part: 'Part', relic: 'Relic', disc: 'Disc', stamp: 'Stamp' }[model.kind];
        const btn = button('', 'card card-' + model.kind, () => {
          const opening = selected !== model.id;
          onInspect();
          if (opening) inspect(i, true);
        });
        triggers.push(btn);
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-controls', detail.id);
        btn.setAttribute('aria-label', kind + ': ' + model.name + '. Show what it does.');
        const state = model.available ? '' : (model.note ?? 'Unavailable');
        const price = model.price ? money(model.price) : 'Free';
        const label = state && !state.startsWith('Need ') ? state : price;
        const top = el('span', 'item-meta');
        top.append(el('span', 'item-kind', kind), el('span', 'item-price', label));
        btn.classList.toggle('is-unavailable', !model.available);
        btn.setAttribute('aria-description', [price, state].filter(Boolean).join(' · '));
        const stage = el('span', 'item-stage');
        stage.append(itemArt(model.id));
        btn.append(top, stage, el('span', 'card-name', model.name));
        return btn;
      });
      node.replaceChildren(...tiles);
      const current = cards.findIndex((m) => m && m.id === selected);
      if (current >= 0) inspect(current, false);
      else close();
    },
  };
}

/**
 * The workshop between rounds (GDD §5): a free draft pick, a shop with two relics and a part,
 * reroll, undo and start. Choosing a part switches to the placement bar, which leaves the
 * board in view; sockets are picked on the board or from the list.
 */
export function mountWorkshop(handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'workshop');
  panel.setAttribute('aria-label', 'Workshop');
  const kicker = el('div', 'ws-kicker', 'Workshop');
  const heading = el('h2', 'ws-title');
  const brief = el('p', 'ws-brief');
  const pay = el('div', 'ws-pay');
  const headText = el('div');
  headText.append(kicker, heading, brief);
  const head = el('header', 'ws-head');
  head.append(headText, pay);

  const draftTitle = el('h3', 'ws-section');
  const draftRow = el('div', 'cards');
  const shopTitle = el('h3', 'ws-section');
  shopTitle.append('Shop', el('span', '', 'Relics & parts'));
  const shopRow = el('div', 'cards');
  const scroll = el('div', 'ws-scroll');
  const discTitle = el('h3', 'ws-section');
  discTitle.append('Load a disc', el('span', '', 'Next drop only'));
  const discRow = el('div', 'cards disc-shelf');
  scroll.append(draftTitle, draftRow, shopTitle, shopRow, discTitle, discRow);

  const undo = button('Undo', 'btn', () => handlers.onUndo());
  const reroll = button('Reroll', 'btn', () => handlers.onReroll());
  const start = button('Start', 'btn btn-primary ws-start', () => handlers.onStart());
  const actions = el('div', 'ws-actions');
  actions.append(undo, reroll, start);
  panel.append(head, scroll, actions);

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
  const draftShelf = shelf('draft', draftRow, handlers.onDraft, onInspect);
  const shopShelf = shelf('shop', shopRow, handlers.onShop, onInspect);
  const discShelf = shelf('discs', discRow, (i) => handlers.onDisc(DISC_IDS[i]!), onInspect);
  const shelves = [draftShelf, shopShelf, discShelf];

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
        'Draft',
        el('span', '', model.draftTaken ? 'Taken this visit' : 'Take one part, free'),
      );
      draftShelf.update(model.draft);
      shopShelf.update(model.shop);
      discShelf.update(model.discs);
      undo.disabled = !model.canUndo;
      reroll.textContent = `Reroll ${money(model.rerollCost)}`;
      reroll.disabled = !model.canReroll;
      start.textContent = model.startLabel;

      if (model.placing) updatePlacing(model.placing);
    },
  };
}
