import {
  itemRarity,
  STAMPS,
  RARITY_LABEL,
  RELICS,
  type RelicDef,
  type RelicId,
  type PartId,
  type StampId,
} from '../core/index.ts';
import { hasSavantProfile, itemArt, type WorkshopItem } from './workshopArt.ts';
import { savantProfile } from './savantProfile.ts';
import { button, el, money } from './dom.ts';
import { pegMark } from './pegMark.ts';
import { tutorialLettering } from './narration.ts';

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
  /** Pre-attached seal/stamp edition on a shop part (Euclidean, Surreal, Abstract…). */
  readonly edition?: StampId;
  readonly editionName?: string;
  /** Legendary Savant master metadata (artist portrait card). */
  readonly tier?: 'savant';
  readonly style?: string;
  readonly shortPerk?: string;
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

export interface UpgradeCardModel {
  readonly pegId: number;
  readonly part: PartId;
  readonly name: string;
  readonly rank: number;
  readonly rankLabel: string;
  readonly gainText: string;
  readonly price: number;
  readonly maxed: boolean;
  readonly canUpgrade: boolean;
}

export interface WorkshopModel {
  readonly ownedCards: number;
  readonly gallerySlots: number;
  readonly heading: string;
  readonly brief: string;
  readonly pay: number;
  readonly cash: number;
  readonly draft: readonly CardModel[];
  readonly draftTaken: boolean;
  readonly shop: readonly (CardModel | null)[];
  readonly upgrades: readonly UpgradeCardModel[];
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
  /** Upgrade an installed board part to the next rank. */
  onUpgrade(pegId: number): void;
  onInspect(pegId: number): void;
  /** A player inspected or closed an item (sound only). */
  onFlip(): void;
  onReroll(): void;
  onUndo(): void;
  onCardUpgrades(): void;
  onStart(): void;
  onSetup(): void;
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

const KIND_LABEL = { part: 'Part', relic: 'Relic', disc: 'PLONK', stamp: 'Motif' } as const;
const TILTS = ['-1.35deg', '0.7deg', '1.25deg', '-0.9deg', '0.85deg', '-1.15deg'];

/** A card's identity across updates: its slot, its item and any stamp it carries. */
const keyOf = (shelf: ShelfId, entry: Entry): string =>
  entry.model ? `${shelf}:${entry.index}:${entry.model.id}:${entry.model.edition ?? ''}` : '';

type FaceModel = Pick<
  CardModel,
  'id' | 'kind' | 'name' | 'tier' | 'style' | 'shortPerk' | 'edition' | 'editionName'
>;

function fillCardFront(front: HTMLElement, model: FaceModel, priceBadge?: HTMLElement): void {
  const isSavant = model.tier === 'savant';
  const kind = isSavant ? 'Savant' : KIND_LABEL[model.kind];
  const gloss = el('span', 'card-gloss');
  gloss.setAttribute('aria-hidden', 'true');
  const rail = el('span', 'plate-rail', kind.toUpperCase());
  rail.setAttribute('aria-hidden', 'true');
  const railMirror = el('span', 'plate-rail is-right', kind.toUpperCase());
  railMirror.setAttribute('aria-hidden', 'true');
  const stage = el('span', 'item-stage');
  stage.append(itemArt(model.id));
  const mark = model.kind === 'part' ? pegMark(model.id, 'peg-mark card-mark') : null;
  if (mark) stage.append(mark);
  if (model.edition && model.editionName) {
    stage.append(el('span', `edition-tag edition-${model.edition}`, model.editionName));
  }
  const rarity = itemRarity(model.kind, model.id);
  const rarityBadge = el('span', `card-rarity rarity-${rarity}`, RARITY_LABEL[rarity]);
  if (isSavant) {
    const nameBlock = el('span', 'card-name');
    nameBlock.append(document.createTextNode(model.name));
    if (model.style) {
      const styleRow = el('span', 'savant-style-row');
      styleRow.append(el('span', 'savant-style', model.style));
      nameBlock.append(styleRow);
    }
    if (model.shortPerk) {
      nameBlock.append(el('span', 'savant-perk item-description', model.shortPerk));
    }
    front.append(
      gloss,
      ...(priceBadge ? [priceBadge] : []),
      rarityBadge,
      rail,
      railMirror,
      stage,
      nameBlock,
    );
  } else {
    front.append(
      gloss,
      ...(priceBadge ? [priceBadge] : []),
      rarityBadge,
      rail,
      railMirror,
      el('span', 'card-name', model.name),
      stage,
    );
  }
}

/** A display copy of the workshop face for the cabinet slots and their inspection dialog. */
export function relicShopFace(id: RelicId, stamp?: StampId): HTMLElement {
  const def: RelicDef = RELICS[id];
  const rarity = itemRarity('relic', id);
  const card = el(
    'span',
    `card card-relic is-plate rarity-${rarity}` +
      (def.tier === 'savant' ? ' card-savant' : '') +
      (stamp ? ` has-edition edition-${stamp}` : ''),
  );
  const front = el('span', 'card-face card-front');
  fillCardFront(front, {
    ...def,
    id,
    kind: 'relic',
    ...(stamp ? { edition: stamp, editionName: STAMPS[stamp].name } : {}),
  });
  card.append(front);
  return card;
}

/** One 3D flip card: click front to flip 180°, read effect and Buy/Take on the back. */
function cardTile(
  model: CardModel | null,
  pos: number,
  flipped: boolean,
  onFlip: () => void,
  onTake: () => void,
): HTMLElement {
  if (!model) return el('div', 'card card-empty is-plate', 'Sold');
  const isSavant = model.tier === 'savant';
  const rarity = itemRarity(model.kind, model.id);
  const kind = isSavant ? 'Savant' : KIND_LABEL[model.kind];
  const finish = model.edition ?? (model.kind === 'stamp' ? model.id : null);
  const editionClass = finish ? ` has-edition edition-${finish}` : '';
  const savantClass = isSavant ? ' card-savant' : '';
  const card = el(
    'div',
    `card card-${model.kind} is-plate rarity-${rarity}${savantClass}${editionClass}`,
  );
  if (model.kind === 'part') card.dataset.part = model.id;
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
  fillCardFront(front, model, el('span', model.price ? 'item-price' : 'item-price is-free', label));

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
  if (!isSavant) {
    const plate = el('span', 'ws-reverse-art');
    plate.setAttribute('aria-hidden', 'true');
    plate.append(itemArt(model.id));
    backBody.append(plate);
  }
  if (model.edition && model.editionName) {
    backBody.append(el('span', `edition-tag edition-${model.edition}`, model.editionName));
  }
  backBody.append(
    hasSavantProfile(model.id)
      ? savantProfile(model.id)
      : el('p', 'card-back-summary item-description', model.summary),
  );

  const verb = model.price ? 'Acquire' : 'Claim';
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

  if (finish) back.append(front.querySelector('.card-gloss')!.cloneNode());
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
 * The workshop counter: clean header with SHOP + current cash,
 * free draft shelf and 6-card unified rerollable shop with 3D flip cards.
 */
export function mountWorkshop(handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'workshop run-guide shop-book ws-book');
  panel.tabIndex = -1;
  panel.setAttribute('aria-label', 'Avante Carde Shoppe');

  const runningHead = el('header', 'guide-running-head');
  runningHead.append(
    button('Board setup', 'btn ws-back-board', handlers.onSetup),
    el('span', '', tutorialLettering('Book IV · Avante Carde Shoppe')),
  );

  const jumpTo = (target: HTMLElement): void => {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const draftBay = el('section', 'ws-bay ws-draft-bay shop-book-section');
  draftBay.id = 'ws-draft';
  const shopBay = el('section', 'ws-bay ws-shop-bay shop-book-section');
  shopBay.id = 'ws-shop';
  const upgradeBay = el('section', 'ws-bay ws-upgrade-bay shop-book-section');
  upgradeBay.id = 'ws-upgrades';

  const indexBar = el('nav', 'tut-chapters shop-book-index');
  indexBar.setAttribute('aria-label', 'Shoppe sections');
  const draftJump = button(tutorialLettering('I · Atelier Draft'), 'tut-chapter-tab', () =>
    jumpTo(draftBay),
  );
  const shopJump = button(tutorialLettering('II · For Sale'), 'tut-chapter-tab', () =>
    jumpTo(shopBay),
  );
  const upgradeJump = button(tutorialLettering('III · Installed Parts'), 'tut-chapter-tab', () =>
    jumpTo(upgradeBay),
  );
  indexBar.append(draftJump, shopJump, upgradeJump);

  const sign = el('h1', 'ws-sign', tutorialLettering('Avante Carde Shoppe'));
  const levelHeading = el('p', 'ws-level');
  const titleLine = el('div', 'ws-title-line');
  titleLine.append(sign, levelHeading);
  const cashDisplay = el('div', 'ws-cash');
  cashDisplay.setAttribute('aria-label', 'Current cash');
  const head = el('header', 'ws-head shop-book-masthead');
  const heading = el('div', 'ws-head-text');
  const targets = el('p', 'ws-brief');
  heading.append(titleLine, targets);
  const imprint = el('div', 'ws-imprint');
  imprint.append(cashDisplay);
  head.append(heading, imprint);

  const draftTitle = el('h2', 'ws-bay-label');
  const draftRow = el('div', 'cards');
  draftBay.append(draftTitle, draftRow);

  const shopTitle = el('h2', 'ws-bay-label');
  const shopRow = el('div', 'cards shop-unified');
  shopBay.append(shopTitle, shopRow);

  const upgradeTitle = el('h2', 'ws-bay-label');
  upgradeTitle.textContent = tutorialLettering('III · Installed Parts');
  const upgradeRow = el('div', 'ws-upgrade-grid');
  upgradeBay.append(upgradeTitle, upgradeRow);

  const shelves = el('div', 'ws-scroll shop-book-folio');
  shelves.append(head, draftBay, shopBay, upgradeBay);

  const start = button('Enter', 'btn btn-primary ws-start', () => handlers.onStart());
  const reroll = button('Reroll', 'btn ws-reroll', () => handlers.onReroll());
  const undo = button('Undo', 'btn ws-undo', () => handlers.onUndo());
  const upgradesBtn = button(
    tutorialLettering('Upgrade cards'),
    'btn ws-undo',
    handlers.onCardUpgrades,
  );
  const actionCol = el('nav', 'run-guide-actions shop-book-actions ws-action-col');
  actionCol.setAttribute('aria-label', 'Shoppe actions');
  actionCol.append(upgradesBtn, reroll, undo, start);

  panel.append(runningHead, indexBar, shelves, actionCol);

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
    for (const card of panel.querySelectorAll<HTMLElement>('.card.is-plate[data-key]')) {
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
    select.hidden = place.hidden = placing.sockets.length === 0;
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
      shopTitle.replaceChildren(
        tutorialLettering('II · For Sale'),
        el('span', '', `Gallery ${next.ownedCards}/${next.gallerySlots}`),
      );
      if (next.picksLeft !== null) shopTitle.append(el('span', '', `${next.picksLeft} left`));
      cashDisplay.textContent = money(next.cash);
      draftTitle.replaceChildren(
        tutorialLettering('I · Atelier Draft'),
        el('span', '', next.draftTaken ? 'Claimed' : 'Claim 1'),
      );
      upgradeJump.hidden = next.upgrades.length === 0;
      if (fresh) {
        flippedKey = null;
        shelves.scrollTop = 0;
      }
      if (
        flippedKey &&
        !(['draft', 'shop'] as const).some((s) =>
          entriesOf(s).some((e) => keyOf(s, e) === flippedKey),
        )
      ) {
        flippedKey = null;
      }
      renderShelves();
      upgradeBay.hidden = next.upgrades.length === 0;
      upgradeRow.replaceChildren(
        ...next.upgrades.map((u) => {
          const item = el('div', `ws-upg-card${u.maxed ? ' is-maxed' : ''}`);
          const art = button('', 'ws-upg-art', () => handlers.onInspect(u.pegId));
          art.setAttribute('aria-label', 'Inspect ' + u.name);
          art.append(itemArt(u.part));
          const info = el('div', 'ws-upg-info');
          const headLine = el('div', 'ws-upg-head');
          headLine.append(
            el('strong', 'ws-upg-name', u.name),
            el('span', 'ws-upg-rank', u.rankLabel),
          );
          info.append(headLine, el('span', 'ws-upg-gain item-description', u.gainText));
          const actionLabel = u.maxed
            ? 'MAX'
            : u.rank === 2
              ? `PLÖNK ${money(u.price)}`
              : `Upgrade ${money(u.price)}`;
          const btn = button(actionLabel, 'btn ws-upg-btn', () => handlers.onUpgrade(u.pegId));
          btn.disabled = !u.canUpgrade;
          item.append(art, info, btn);
          return item;
        }),
      );
      undo.disabled = !next.canUndo;
      reroll.textContent =
        next.picksLeft === 0 ? 'Limit reached' : `Reroll ${money(next.rerollCost)}`;
      reroll.disabled = !next.canReroll;
      start.textContent = next.startLabel;
      if (next.placing) updatePlacing(next.placing);
    },
  };
}
