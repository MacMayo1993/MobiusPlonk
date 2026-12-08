import {
  ECONOMY,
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
import type { ModalHost } from './modal.ts';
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

const KIND_LABEL = { part: 'Part', relic: 'Relic', disc: 'PLONK', stamp: 'Motif' } as const;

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

/** The between-round leaf sits in the cabinet opening, over the live board. */
export function mountWorkshop(modals: ModalHost, handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'run-guide shop-leaf');
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('aria-label', 'Avante Carde Shoppe');

  const head = el('header', 'leaf-head');
  const imprint = el('div', 'leaf-imprint');
  imprint.append(el('span', '', tutorialLettering('Euclid’s Elements')), el('span', '', 'Book IV'));
  const titleLine = el('div', 'leaf-line');
  const cash = el('strong', 'leaf-cash');
  titleLine.append(el('h1', '', 'Avante Carde Shoppe'), cash);
  const round = el('p', 'leaf-round');
  const brief = el('p', 'leaf-brief');
  head.append(imprint, titleLine, round, brief);

  function shelf(title: string) {
    const section = el('section', 'leaf-shelf');
    const heading = el('div', 'leaf-line');
    const note = el('span', 'leaf-note');
    heading.append(el('h2', '', title), note);
    const row = el('div', 'leaf-offers');
    section.append(heading, row);
    return { section, row, note };
  }
  const draft = shelf('Atelier draft');
  const shop = shelf('For sale');
  shop.section.classList.add('leaf-sale');
  let model: WorkshopModel;
  let salePage = 0;
  const more = button('', 'leaf-button', () => {
    salePage = (salePage + 1) % Math.ceil(model.shop.length / ECONOMY.shopSlots);
    renderOffers();
  });
  shop.note.before(more);

  function offer(card: CardModel | null, take: () => void): HTMLElement {
    if (!card) return el('span', 'leaf-offer is-sold', 'Sold');
    const { id, edition, editionName, name, price, available } = card;
    const rarity = itemRarity(card.kind, id);
    const kind = card.tier === 'savant' ? 'Savant' : KIND_LABEL[card.kind];
    const finish = edition ?? (card.kind === 'stamp' ? id : undefined);
    const cost = price ? money(price) : 'Free';
    const tile = button('', 'leaf-offer', () => {
      handlers.onFlip();
      const body = el('div', 'modal-body leaf-detail');
      if (hasSavantProfile(id)) body.append(savantProfile(id));
      else body.append(itemArt(id), el('p', '', card.summary));
      body.prepend(
        el('small', '', [RARITY_LABEL[rarity], kind, editionName].filter(Boolean).join(' · ')),
      );
      const buy = button(
        available ? (price ? 'Acquire ' + cost : 'Claim') : (card.note ?? 'Unavailable'),
        'btn btn-primary',
        () => {
          modal.close();
          take();
        },
      );
      buy.disabled = !available;
      body.append(buy);
      const modal = modals.open({ title: name, body, className: 'modal-small leaf-dialog' });
    });
    tile.classList.toggle('is-unavailable', !available);
    if (finish) tile.classList.add('is-plated', 'edition-' + finish);
    tile.setAttribute(
      'aria-label',
      [name, editionName, kind, cost, card.note].filter(Boolean).join(', '),
    );
    const meta = el('span', 'leaf-offer-meta');
    meta.append(
      el('span', '', editionName ?? kind),
      el('b', '', card.note === 'Taken' ? 'Taken' : cost),
    );
    const art = el('span', 'leaf-illustration');
    art.append(itemArt(id));
    tile.append(meta, art, el('strong', '', name));
    if (editionName) tile.title = editionName;
    return tile;
  }
  function renderOffers() {
    draft.row.replaceChildren(...model.draft.map((c, i) => offer(c, () => handlers.onDraft(i))));
    const pages = Math.ceil(model.shop.length / ECONOMY.shopSlots);
    salePage = Math.min(salePage, Math.max(0, pages - 1));
    const offset = salePage * ECONOMY.shopSlots;
    shop.row.replaceChildren(
      ...model.shop
        .slice(offset, offset + ECONOMY.shopSlots)
        .map((c, i) => offer(c, () => handlers.onShop(offset + i))),
    );
    more.hidden = pages <= 1;
    more.textContent = `Shelf ${salePage + 1}/${pages} ›`;
  }

  const installed = el('div', 'leaf-installed');
  const parts = el('select');
  parts.setAttribute('aria-label', 'Installed part to inspect or upgrade');
  const inspect = button('Inspect', 'leaf-button', () => handlers.onInspect(Number(parts.value)));
  const upgrade = button('', 'leaf-button', () => handlers.onUpgrade(Number(parts.value)));
  const partActions = () => {
    const u = model.upgrades.find((u) => u.pegId === Number(parts.value));
    upgrade.disabled = !u?.canUpgrade;
    upgrade.textContent = u?.maxed ? 'Max rank' : u ? `Upgrade ${money(u.price)}` : 'Upgrade';
    upgrade.title = u?.gainText ?? '';
  };
  parts.addEventListener('change', partActions);
  const installedLabel = el('label', 'leaf-part-picker', 'Installed parts');
  installedLabel.append(parts);
  installed.append(installedLabel, inspect, upgrade);

  const actions = el('nav', 'leaf-actions');
  actions.setAttribute('aria-label', 'Shoppe actions');
  const reroll = button('', 'leaf-button', handlers.onReroll);
  const undo = button('Undo', 'leaf-button', handlers.onUndo);
  const see = button('See board', 'leaf-button', handlers.onSetup);
  const nextRound = button('', 'leaf-button leaf-enter', handlers.onStart);
  actions.append(button('Upgrade cards', 'leaf-button', handlers.onCardUpgrades), reroll, undo);
  const footer = el('div', 'leaf-footer');
  footer.append(see, nextRound);
  panel.append(head, draft.section, shop.section, installed, actions, footer);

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
      if (model?.heading !== next.heading) salePage = 0;
      model = next;
      round.textContent = next.heading;
      brief.textContent = next.brief;
      cash.textContent = money(next.cash);
      cash.setAttribute('aria-label', 'Cash ' + money(next.cash));
      draft.note.textContent = next.draftTaken ? 'Claimed' : 'Choose one free';
      shop.note.textContent = [
        `Gallery ${next.ownedCards}/${next.gallerySlots}`,
        next.picksLeft === null ? '' : `${next.picksLeft} picks left`,
      ]
        .filter(Boolean)
        .join(' · ');
      renderOffers();
      const selected = parts.value;
      parts.replaceChildren(
        ...next.upgrades.map((u) => {
          const option = el('option', '', `${u.name} · #${u.pegId + 1} · ${u.rankLabel}`);
          option.value = String(u.pegId);
          return option;
        }),
      );
      if (next.upgrades.some((u) => String(u.pegId) === selected)) parts.value = selected;
      installed.hidden = next.upgrades.length === 0;
      partActions();
      undo.disabled = !next.canUndo;
      reroll.textContent = `Reroll ${money(next.rerollCost)}`;
      reroll.disabled = !next.canReroll;
      nextRound.textContent = next.startLabel;
      if (next.placing) updatePlacing(next.placing);
    },
  };
}
