import { DISC_IDS, type DiscId } from '../core/index.ts';
import { button, el, money } from './dom.ts';

export interface CardModel {
  readonly kind: 'part' | 'relic' | 'disc';
  readonly name: string;
  readonly symbol?: string;
  readonly summary: string;
  /** 0 for a draft pick. */
  readonly price: number;
  /** CSS colour of the part's enamel (relics use brass). */
  readonly colour: string;
  readonly available: boolean;
  /** Shown instead of the price when unavailable ("Taken", "Sold", "Need $2"). */
  readonly note?: string;
}

export interface SocketOption {
  readonly pegId: number;
  readonly label: string;
}

export interface PlacingModel {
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
  /** Index into the shop row: relics first, then the part. */
  onShop(index: number): void;
  /** A card was turned over (sound only). */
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
}

const SVG = 'http://www.w3.org/2000/svg';

/** A small turn-over mark for a card's corner. */
function turnMark(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'card-turn');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const arc = document.createElementNS(SVG, 'path');
  arc.setAttribute('d', 'M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.8h2.8');
  svg.append(arc);
  return svg;
}

function gem(): HTMLElement {
  const node = el('span', 'card-gem');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

interface CardHooks {
  /** Whether the card starts turned over (it was before this render). */
  readonly flipped: boolean;
  onFlip(flipped: boolean): void;
  onTake(): void;
}

/**
 * A two-sided card, like a playing card: the front shows only the part or relic, the back what
 * it does and the button that takes or buys it. Pressing a side turns the card over.
 */
function card(model: CardModel | null, hooks: CardHooks): HTMLElement {
  if (!model) {
    const empty = el('div', 'card card-empty');
    empty.append(el('span', 'card-sold', 'Sold'));
    return empty;
  }
  const kind = model.kind === 'disc' ? 'Disc' : model.kind === 'part' ? 'Part' : 'Relic';
  const node = el('div', `card card-${model.kind}`);
  node.style.setProperty('--part', model.colour);
  node.classList.toggle('is-unavailable', !model.available);

  const front = button('', 'card-face card-front', () => turn(true));
  front.setAttribute('aria-label', `${kind}: ${model.name}. Show what it does.`);
  const token = gem();
  if (model.symbol) token.textContent = model.symbol;
  front.append(token, el('span', 'card-name', model.name), turnMark());

  const back = el('div', 'card-face card-back');
  back.setAttribute('role', 'group');
  back.setAttribute('aria-label', `${kind}: ${model.name}`);
  // Pressing the back anywhere but its buttons turns the card face up again.
  back.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('button')) turn(false);
  });
  const head = el('div', 'card-head');
  head.append(gem(), el('span', 'card-title', model.name));
  const hide = button('', 'card-hide', () => turn(false));
  hide.setAttribute('aria-label', `Turn ${model.name} back over`);
  hide.append(turnMark());
  const price = model.price === 0 ? 'free' : money(model.price);
  const verb = model.price === 0 ? 'Take' : 'Buy';
  const take = button(
    model.available ? `${verb} ${price}` : (model.note ?? 'Unavailable'),
    `card-take${model.price === 0 ? ' is-free' : ''}`,
    () => hooks.onTake(),
  );
  take.disabled = !model.available;
  take.setAttribute(
    'aria-label',
    model.available ? `${verb} ${model.name}, ${price}` : `${model.name}: ${take.textContent}`,
  );
  back.append(head, hide, el('span', 'card-summary', model.summary), take);

  const inner = el('div', 'card-inner');
  inner.append(front, back);
  node.append(inner);

  const show = (flipped: boolean): void => {
    node.classList.toggle('is-flipped', flipped);
    // Only the side facing up can be reached; the other is hidden from focus and readers.
    front.inert = flipped;
    back.inert = !flipped;
    front.setAttribute('aria-expanded', String(flipped));
  };
  const turn = (flipped: boolean): void => {
    show(flipped);
    hooks.onFlip(flipped);
    (flipped ? (take.disabled ? hide : take) : front).focus({ preventScroll: true });
  };
  show(hooks.flipped);
  return node;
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
  shopTitle.append('Shop', el('span', '', 'Relics last all run; parts go on a peg'));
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
  // Cards turned over, by row and name (a bought relic leaves the shelf and the rest move up),
  // so a re-render keeps them turned over and a reroll lays the new stock face up.
  const flipped = new Set<string>();
  const row = (
    name: string,
    cards: readonly (CardModel | null)[],
    onTake: (index: number) => void,
  ): HTMLElement[] => {
    const shown = new Set<string>();
    const nodes = cards.map((model, i) => {
      const key = `${name}:${model?.name ?? ''}`;
      if (model) shown.add(key);
      return card(model, {
        flipped: flipped.has(key),
        onFlip: (up) => {
          if (up) flipped.add(key);
          else flipped.delete(key);
          handlers.onFlip();
        },
        onTake: () => onTake(i),
      });
    });
    for (const key of flipped)
      if (key.startsWith(`${name}:`) && !shown.has(key)) flipped.delete(key);
    return nodes;
  };

  return {
    panel,
    placeBar,
    update(model) {
      heading.textContent = model.heading;
      brief.textContent = model.brief;
      pay.textContent = `+${money(model.pay)} pay`;
      draftTitle.replaceChildren(
        'Draft',
        el('span', '', model.draftTaken ? 'Taken this visit' : 'Take one part, free'),
      );
      draftRow.replaceChildren(...row('draft', model.draft, (i) => handlers.onDraft(i)));
      shopRow.replaceChildren(...row('shop', model.shop, (i) => handlers.onShop(i)));
      discRow.replaceChildren(...row('discs', model.discs, (i) => handlers.onDisc(DISC_IDS[i]!)));
      undo.disabled = !model.canUndo;
      reroll.textContent = `Reroll ${money(model.rerollCost)}`;
      reroll.disabled = !model.canReroll;
      start.textContent = model.startLabel;

      const placing = model.placing;
      if (!placing) return;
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
    },
  };
}
