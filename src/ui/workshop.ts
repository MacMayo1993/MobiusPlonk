import { handleRelic } from './craft.ts';
import { countTo, rectOf, rollTo, shuffle, still } from './cardFlight.ts';
import { frameOf, kindOf, openLot, rarityOf, type Lot } from './lotSheet.ts';
import {
  DISCS,
  ECONOMY,
  PARTS,
  type DiscId,
  type PartId,
  itemRarity,
  STAMPS,
  RARITY_LABEL,
  RELICS,
  type RelicDef,
  type RelicId,
  type CardRarity,
  type PackKind,
  type PaidPackKind,
  type StampId,
} from '../core/index.ts';
import type { CardDiagram } from './cardDiagram.ts';
import { sealPack, mountCardFan } from './packGesture.ts';
import { PACK_LABEL } from './packArt.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';
import { button, el, money } from './dom.ts';
import { GOLD_INKS, middle, shower } from './sparkle.ts';
import { greetCards } from './cardEntrance.ts';
import { pegMark } from './pegMark.ts';
import { rubricate, tutorialLettering } from './narration.ts';

export interface CardModel {
  readonly guide?: string;
  readonly canPreview?: boolean;
  readonly diagram?: CardDiagram;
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
  readonly canRotate?: boolean;
  readonly sockets: readonly SocketOption[];
  readonly selected: number | null;
}

export interface PackOdds {
  readonly rarity: CardRarity;
  readonly label: string;
  readonly percent: number;
}

/** A pack on the Shoppe's pack shelf. */
export interface PackModel {
  readonly kind: PackKind;
  readonly name: string;
  readonly price: number;
  readonly cards: number;
  readonly picks: number;
  readonly available: boolean;
  readonly opened: boolean;
  /** Why it cannot be opened ("Opened", "Need $2 more", "Gallery full"). */
  readonly note?: string;
  readonly odds: readonly PackOdds[];
}

/** A paid pack showing its cards, waiting for a keep or a skip. */
export interface OpenPackModel {
  readonly kind: PaidPackKind;
  readonly name: string;
  readonly cards: readonly CardModel[];
}

export interface WorkshopModel {
  readonly prizes: number;
  readonly endlessRewards: boolean;
  readonly packs: readonly PackModel[];
  readonly openPack: OpenPackModel | null;
  readonly ownedCards: number;
  readonly gallerySlots: number;
  readonly heading: string;
  readonly brief: string;
  readonly pay: number;
  readonly cash: number;
  readonly draft: readonly CardModel[];
  readonly draftTaken: boolean;
  readonly shop: readonly (CardModel | null)[];
  readonly rerollCost: number;
  readonly picksLeft: number | null;
  readonly risingPrices: boolean;
  readonly canReroll: boolean;
  readonly canUndo: boolean;
  readonly startLabel: string;
  readonly placing: PlacingModel | null;
}

export interface WorkshopHandlers {
  onPrizes(): void;
  onStats(): void;
  onCompare(card: CardModel, pick: (pegId: number) => void): void;
  onTrialSocket(pegId: number): void;
  onPreview(id: RelicId, price: number): void;
  onDraft(index: number): void;
  onDelivery(): void;
  /** Open a pack: the Peg Pack shows the draft; a paid pack is bought and revealed. */
  onPack(kind: PaidPackKind): void;
  onPickPack(kind: PaidPackKind, index: number): void;
  onSkipPack(kind: PaidPackKind): void;
  /** Index into the unified rerollable shop (parts, discs, relics, and stamps). */
  onShop(index: number): void;
  /** A player inspected or closed an item (sound only). */
  onFlip(): void;
  /** A card was picked up for a look, or reached the place it is kept. */
  onCard(moment: 'inspect' | 'home', card: CardModel): void;
  onReroll(): void;
  onUndo(): void;
  onCardUpgrades(): void;
  onStart(): void;
  onSetup(): void;
  onSelectSocket(pegId: number | null): void;
  onPlaceSelected(): void;
  onRotatePreview(): void;
  onCancelPlacement(): void;
}

export interface WorkshopPanel {
  readonly panel: HTMLElement;
  readonly placeBar: HTMLElement;
  update(model: WorkshopModel, deliveryAvailable: boolean): void;
  updatePlacing(placing: PlacingModel): void;
}

/** What a rerolled shelf is worth a look for: its rarest card, by name. */
const PLAIN_WORDS = ['A fresh hang.', 'New plates on the wall.', 'The deck turns over.'];
let plainWord = 0;
function shelfWord(cards: readonly (CardModel | null)[]): string {
  const best = (rarity: CardRarity) => cards.find((card) => card && rarityOf(card) === rarity);
  const savant = best('legendary');
  if (savant) return `A Savant walks in: ${savant.name}.`;
  const epic = best('epic');
  if (epic) return `${epic.name} is epic.`;
  const rare = best('rare');
  if (rare) return `${rare.name} is rare.`;
  return PLAIN_WORDS[plainWord++ % PLAIN_WORDS.length]!;
}

const KIND_LABEL = { part: 'Peg', relic: 'Relic', disc: 'PLONK', stamp: 'Motif' } as const;

const PLATE_NUMERAL: Record<PackKind, string> = { peg: 'I', relic: 'II', plonk: 'III' };
const PACK_KEEPS: Record<PackKind, string> = {
  peg: 'Free · keep 1 of 3',
  relic: 'Keep 1 of 3 relics',
  plonk: 'Keep 1 of 3 PLONKS',
};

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
    const tag = el('span', `edition-tag edition-${model.edition}`, model.editionName);
    if (model.kind === 'part' && model.edition !== 'nonEuclidean') {
      const motif = itemArt(model.edition);
      motif.setAttribute('class', 'edition-mark');
      tag.prepend(motif);
    }
    stage.append(tag);
  }
  const rarity = itemRarity(model.kind, model.id);
  const rarityBadge = el('span', `card-rarity rarity-${rarity}`, RARITY_LABEL[rarity]);
  const caption = priceBadge ? el('span', 'leaf-caption') : rarityBadge;
  if (priceBadge) caption.append(rarityBadge, priceBadge);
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
    front.append(gloss, caption, rail, railMirror, stage, nameBlock);
  } else {
    front.append(gloss, caption, rail, railMirror, el('span', 'card-name', model.name), stage);
  }
}

/** The gallery and the round Shoppe print the same plate for a given card. */
function plateFace(model: FaceModel, priceBadge?: HTMLElement): HTMLElement {
  const rarity = itemRarity(model.kind, model.id);
  const finish = model.edition ?? (model.kind === 'stamp' ? model.id : undefined);
  const card = el(
    'span',
    `card card-${model.kind} is-plate rarity-${rarity}` +
      (model.tier === 'savant' ? ' card-savant' : '') +
      (finish ? ` has-edition edition-${finish}` : ''),
  );
  const front = el('span', 'card-face card-front');
  fillCardFront(front, model, priceBadge);
  // The finish: a holographic film on Rare and above, glitter on Epic and Legendary, and the
  // light that follows a finger or pointer across the plate.
  for (const layer of ['plate-holo', 'plate-glitter', 'relic-foil']) {
    const span = el('span', layer);
    span.setAttribute('aria-hidden', 'true');
    front.append(span);
  }
  if (finish) {
    const [coat, lit, wash] = ['motif-coat', 'motif-lit', 'motif-wash'].map((layer) => {
      const span = el('span', layer);
      span.setAttribute('aria-hidden', 'true');
      return span;
    });
    front.prepend(coat!);
    front.append(wash!, lit!);
  }
  card.append(front);
  return card;
}

/** The printed plate of any card, with no price or motif. */
export function cardFace(kind: CardModel['kind'], id: CardModel['id']): HTMLElement {
  switch (kind) {
    case 'relic':
      return relicShopFace(id as RelicId);
    case 'part':
      return plateFace({ id, kind, name: PARTS[id as PartId].name });
    case 'disc':
      return plateFace({ id, kind, name: DISCS[id as DiscId].name });
    case 'stamp':
      return plateFace({ id, kind, name: STAMPS[id as StampId].name });
  }
}

export function relicShopFace(id: RelicId, stamp?: StampId): HTMLElement {
  const def: RelicDef = RELICS[id];
  return plateFace({
    ...def,
    id,
    kind: 'relic',
    ...(stamp ? { edition: stamp, editionName: STAMPS[stamp].name } : {}),
  });
}

/** The between-round leaf sits in the cabinet opening, over the live board. */
export function mountWorkshop(modals: ModalHost, handlers: WorkshopHandlers): WorkshopPanel {
  const panel = el('section', 'run-guide shop-leaf');
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('aria-label', 'Avante Garde Carde Shoppe');

  const head = el('header', 'leaf-head');
  const imprint = el('div', 'leaf-imprint');
  imprint.append(
    el('span', '', tutorialLettering('Euclid’s Elements')),
    el('span', '', tutorialLettering('Book IV')),
  );
  const titleLine = el('div', 'leaf-line');
  const cash = el('strong', 'leaf-cash');
  const purse = el('span', 'leaf-purse');
  purse.append(cash);
  const round = el('p', 'leaf-round');
  const prizes = button('Overkill', 'leaf-odds leaf-prizes', handlers.onPrizes);
  titleLine.append(round, prizes, purse);
  const brief = el('p', 'leaf-brief');
  const goals = el('span', 'brief-goals');
  /** The house's word on what just happened. It takes the goals' place for a moment. */
  const word = el('span', 'brief-word');
  word.setAttribute('role', 'status');
  brief.append(goals, word);
  head.append(imprint, rubricate(el('h1'), 'Avante Garde Carde Shöppe'), titleLine, brief);

  let hush = 0;
  function say(line: string, wait = 0): void {
    window.clearTimeout(hush);
    if (wait) {
      hush = window.setTimeout(say, wait, line);
      return;
    }
    word.replaceChildren(
      ...line.split(' ').flatMap((part, i) => {
        const piece = el('span', '', part);
        piece.style.setProperty('--nth', String(i));
        return i ? [' ', piece] : [piece];
      }),
    );
    brief.classList.add('is-speaking');
    hush = window.setTimeout(() => brief.classList.remove('is-speaking'), 1500 + line.length * 45);
  }
  function react(moment: 'inspect' | 'home', card: CardModel): void {
    handlers.onCard(moment, card);
    if (moment === 'home' && card.kind === 'disc') say(`${card.name} is in your rack.`);
  }

  /** A shelf heading: a red numeral, the title in spaced capitals, a rule out to the note. */
  function shelf(numeral: string, title: string) {
    const section = el('section', 'leaf-shelf');
    const heading = el('div', 'leaf-line');
    const note = el('span', 'leaf-note');
    const h2 = el('h2');
    h2.append(el('span', 'leaf-numeral', numeral), tutorialLettering(title));
    heading.append(h2, note);
    const row = el('div', 'leaf-offers');
    section.append(heading, row);
    return { section, row, note };
  }
  const packs = shelf('I', 'Packs');
  packs.section.classList.add('leaf-packs');
  const shop = shelf('II', 'For sale');
  shop.section.classList.add('leaf-sale');
  let model: WorkshopModel;
  let salePage = 0;
  /** The free Peg Pack opens on the page alone: its cards are the draft. */
  let pegOpen = false;
  const more = button('', 'leaf-button', () => {
    salePage = (salePage + 1) % Math.ceil(model.shop.length / ECONOMY.shopSlots);
    renderOffers();
  });
  shop.note.before(more);
  const delivery = button('Trade pack for Mint peg', 'leaf-button', handlers.onDelivery);
  const oddsButton = button('Odds', 'leaf-odds', () => {
    const body = el('div', 'modal-body pack-chances');
    body.append(
      el(
        'p',
        '',
        'Chances per card, rounded to the nearest percent. If a rarity runs out, its odds go to the remaining rarities.',
      ),
    );
    for (const pack of model.packs) {
      const section = el('section');
      section.append(el('h3', '', pack.name + ' · Keep ' + pack.picks + ' of ' + pack.cards));
      for (const odd of pack.odds) {
        const row = el('div');
        row.append(
          el('i', 'leaf-gem gem-' + odd.rarity),
          el('span', '', odd.label),
          el('b', '', odd.percent + '%'),
        );
        section.append(row);
      }
      body.append(section);
    }
    modals.open({ title: 'Pack odds', body, className: 'modal-small' });
  });
  oddsButton.setAttribute('aria-label', 'View pack odds');
  packs.note.before(delivery);
  packs.note.after(oddsButton);

  /** The card's place once it is taken: its gallery frame, the placing bar, or the next level. */
  const homeOf = (card: CardModel): HTMLElement | null =>
    card.kind === 'relic'
      ? document.querySelector<HTMLElement>(`.vitrine-frame[data-relic="${card.id}"]`)
      : card.kind === 'disc'
        ? nextRound
        : swatch;
  let revision = 0;
  const inspect = (lots: readonly Lot[], lot: Lot): void =>
    openLot(
      {
        modals,
        handlers: { ...handlers, onCard: react },
        face: plateFace,
        cash: () => model.cash,
        revision: () => revision,
        home: homeOf,
      },
      lots,
      lots.indexOf(lot),
    );

  function offer(lot: Lot | null, lots: () => readonly Lot[]): HTMLElement {
    if (!lot) {
      const sold = el('span', 'leaf-offer is-sold');
      sold.append(el('span', 'leaf-stamp', 'Sold'));
      return sold;
    }
    const { card, keepLabel } = lot;
    const { editionName, name, price, available } = card;
    const rarity = rarityOf(card);
    const cost = keepLabel ? 'Keep' : price ? money(price) : 'Free';
    const tile = button('', 'leaf-offer ' + frameOf(card), () => {
      handlers.onFlip();
      inspect(lots(), lot);
    });
    tile.classList.toggle('is-unavailable', !available);
    tile.setAttribute(
      'aria-label',
      [name, editionName, RARITY_LABEL[rarity], kindOf(card), cost, card.note]
        .filter(Boolean)
        .join(', '),
    );
    const gem = el('i', `leaf-gem gem-${rarity}`);
    gem.setAttribute('aria-hidden', 'true');
    tile.append(
      plateFace(card, el('b', 'leaf-price', card.note === 'Taken' ? 'Taken' : cost)),
      gem,
    );
    handleRelic(tile);
    if (editionName) tile.title = editionName;
    return tile;
  }

  /** The cards of a row as lots, in the row's own order. Sold places stay null. */
  function lotsIn(
    row: HTMLElement,
    cards: readonly (CardModel | null)[],
    take: (index: number) => void,
    keepLabel?: string,
  ): readonly (Lot | null)[] {
    return cards.map(
      (card, i) =>
        card && {
          card,
          ...(keepLabel && { keepLabel }),
          take: () => take(i),
          tile: () => (row.children[i] as HTMLElement | undefined) ?? null,
        },
    );
  }
  const present = (lots: readonly (Lot | null)[]): Lot[] => lots.filter((lot) => lot !== null);

  function packTile(pack: PackModel): HTMLElement {
    const tile = button('', `leaf-pack pack-${pack.kind}`, () => {
      if (!pack.available) return;
      handlers.onFlip();
      if (pack.kind === 'peg') {
        pegOpen = true;
        renderReveal();
      } else handlers.onPack(pack.kind);
    });
    tile.classList.toggle('is-opened', pack.opened);
    tile.classList.toggle('is-unavailable', !pack.available);
    tile.disabled = !pack.available;
    const odds = pack.odds.map((o) => `${o.label} ${o.percent}%`).join(', ');
    tile.setAttribute(
      'aria-label',
      [pack.name, pack.price ? money(pack.price) : 'Free', PACK_KEEPS[pack.kind], pack.note, odds]
        .filter(Boolean)
        .join('. '),
    );
    const wrapper = el('span', 'pack-wrapper');
    wrapper.append(sealPack(tile, pack.kind));
    const title = el('span', 'pack-title', tutorialLettering(PACK_LABEL[pack.kind]));
    wrapper.append(title);
    const oddsRow = el('span', 'pack-odds');
    oddsRow.setAttribute('aria-hidden', 'true');
    for (const o of pack.odds) {
      const cell = el('span', `pack-odd gem-${o.rarity}`);
      cell.append(el('i', `leaf-gem gem-${o.rarity}`), document.createTextNode(`${o.percent}`));
      cell.title = `${o.label} ${o.percent}%`;
      oddsRow.append(cell);
    }
    const tag = el('b', 'pack-price', pack.note ?? (pack.price ? money(pack.price) : 'Free'));
    tile.append(wrapper, oddsRow, tag);
    return tile;
  }

  // The reveal: a pack's three cards fanned on the leaf, keep one or skip.
  const reveal = el('section', 'pack-reveal');
  reveal.hidden = true;
  reveal.setAttribute('aria-label', 'Open pack');
  const revealHead = el('header', 'pack-reveal-head');
  const revealPlate = el('span', 'pack-reveal-plate');
  const revealTitle = el('h2', '');
  const revealNote = el('p', 'pack-reveal-note');
  revealHead.append(revealPlate, revealTitle, revealNote);
  const revealCards = el('div', 'pack-reveal-cards');
  mountCardFan(revealCards);
  const skip = button('Skip', 'leaf-button pack-skip', () => {
    handlers.onFlip();
    if (model.openPack) handlers.onSkipPack(model.openPack.kind);
    else {
      pegOpen = false;
      renderReveal();
    }
  });
  reveal.append(revealHead, revealCards, skip);

  function renderReveal(): void {
    const wasOpen = !reveal.hidden;
    const previousKind = reveal.dataset.pack;
    const focusedCard = Array.from(revealCards.children).findIndex(
      (card) => card === document.activeElement,
    );
    const paid = model.openPack;
    const showPeg = !paid && pegOpen && !model.draftTaken;
    if (!showPeg) pegOpen = false;
    reveal.hidden = !paid && !showPeg;
    panel.classList.toggle('is-revealing', !reveal.hidden);
    if (reveal.hidden) {
      if (wasOpen && !modals.isOpen()) {
        const tile = packs.row.querySelector<HTMLButtonElement>(`.pack-${previousKind}:enabled`);
        (
          tile ??
          packs.row.querySelector<HTMLButtonElement>('button:enabled') ??
          oddsButton
        ).focus();
      }
      return;
    }
    const kind: PackKind = paid ? paid.kind : 'peg';
    reveal.dataset.pack = kind;
    revealPlate.textContent = tutorialLettering(`Plate ${PLATE_NUMERAL[kind]}`);
    revealTitle.textContent = tutorialLettering(paid ? paid.name : 'Peg Pack');
    revealNote.textContent =
      kind === 'plonk'
        ? 'Keep one. Tap Rack to use it later.'
        : paid
          ? 'Choose one card.'
          : 'Choose a free peg to place.';
    skip.textContent = paid ? 'Skip pack' : 'Close';
    const cards = paid ? paid.cards : model.draft;
    const lots = lotsIn(
      revealCards,
      cards,
      (i) => (paid ? handlers.onPickPack(paid.kind, i) : handlers.onDraft(i)),
      paid ? 'Keep' : 'Keep and place',
    );
    revealCards.replaceChildren(
      ...lots.map((lot, i) => {
        const tile = offer(lot, () => present(lots));
        tile.style.setProperty('--fan', String(i - (cards.length - 1) / 2));
        return tile;
      }),
    );
    if (!wasOpen) greetCards(revealCards);
    if (!modals.isOpen() && (!wasOpen || focusedCard >= 0)) {
      const buttons = revealCards.querySelectorAll('button');
      (buttons[focusedCard] ?? buttons[0] ?? skip).focus();
    }
  }

  /**
   * The shelves are rebuilt on every update, so motion is keyed to what changed: packs deal in once
   * per visit, a card deals in when its slot shows a new card (a visit, a reroll, a shelf page, an
   * undone buy) and a slot that just sold takes the stamp. Nothing replays on later updates.
   */
  let dealtVisit = '';
  let shelfKeys: readonly string[] = [];
  function settle(tile: HTMLElement, state: 'is-dealt' | 'is-just-sold', order = 0): void {
    if (document.documentElement.dataset.motion === 'reduced') return;
    tile.classList.add(state);
    tile.style.setProperty('--deal-at', String(order));
    if (state === 'is-just-sold')
      window.setTimeout(() => {
        const at = middle(tile.isConnected ? tile : null);
        if (at)
          shower({
            ...at,
            count: 16,
            colours: GOLD_INKS,
            shape: 'foil',
            speed: 300,
            wide: at.w / 3,
          });
      }, 220);
    // The deal ends on the tile itself; the stamp's strike ends a sale. A glint inside the card
    // or a pseudo-element's motion never does.
    const done = (event: AnimationEvent) => {
      const ended =
        state === 'is-just-sold'
          ? event.animationName === 'leaf-stamp'
          : event.target === tile && !event.pseudoElement;
      if (ended) tile.classList.remove(state);
    };
    tile.addEventListener('animationend', done);
    tile.addEventListener('animationcancel', done);
  }

  function renderOffers() {
    const active = document.activeElement;
    const shelf = [packs.row, shop.row].find((row) => row.contains(active));
    const slot = shelf ? Array.from(shelf.children).findIndex((item) => item === active) : -1;
    const visit = dealtVisit !== model.heading;
    dealtVisit = model.heading;
    packs.row.replaceChildren(
      ...model.packs.map((pack, i) => {
        const tile = packTile(pack);
        if (visit) settle(tile, 'is-dealt', i);
        return tile;
      }),
    );
    const pages = Math.ceil(model.shop.length / ECONOMY.shopSlots);
    salePage = Math.min(salePage, Math.max(0, pages - 1));
    const offset = salePage * ECONOMY.shopSlots;
    const cards = model.shop.slice(offset, offset + ECONOMY.shopSlots);
    const keys = cards.map((c) => (c ? `${offset}:${c.id}:${c.edition ?? ''}` : `${offset}:sold`));
    const lots = lotsIn(shop.row, cards, (i) => handlers.onShop(offset + i));
    // A card that gave its place to another was rerolled, and then every new card comes off the
    // shuffled deck, the ones filling sold places too.
    const here = (key: string | undefined) => !visit && !!key?.startsWith(`${offset}:`);
    const isCard = (key: string | undefined) => !!key && !key.endsWith(':sold');
    const old = [...shop.row.children].slice(0, shelfKeys.length) as HTMLElement[];
    const changes = keys.map((key, i) => key !== shelfKeys[i] && isCard(key));
    const swapped = keys.map((_, i) => changes[i]! && here(shelfKeys[i]) && isCard(shelfKeys[i]));
    const rerolled = swapped.includes(true) && !still() && !!rectOf(shop.row);
    shop.row.replaceChildren(
      ...cards.map((c, i) => {
        const tile = offer(lots[i]!, () => present(lots));
        const before = shelfKeys[i];
        const changed = visit || before !== keys[i];
        if (changed && c) {
          if (!rerolled) settle(tile, 'is-dealt', i + (visit ? model.packs.length : 0));
        }
        // Stamp only a card that just left this slot, not a sold slot turned up by a page flip.
        else if (changed && !visit && before?.startsWith(`${offset}:`))
          settle(tile, 'is-just-sold');
        return tile;
      }),
    );
    shelfKeys = keys;
    let faceUp = 0;
    if (rerolled) {
      const tiles = [...shop.row.children] as HTMLElement[];
      faceUp = shuffle(
        shop.row,
        tiles.flatMap((slot, i) => (swapped[i] ? [{ node: old[i]!, slot }] : [])),
        tiles.flatMap((node, i) => (changes[i] ? [{ node, rarity: rarityOf(cards[i]!) }] : [])),
      );
    }
    if (swapped.includes(true))
      say(shelfWord(cards.filter((card, i) => card && changes[i])), faceUp);
    more.hidden = pages <= 1;
    more.textContent = `Shelf ${salePage + 1}/${pages} ›`;
    renderReveal();
    if (shelf && reveal.hidden && !modals.isOpen()) {
      const tile = shelf.children[slot];
      const replacement =
        tile instanceof HTMLButtonElement && !tile.disabled
          ? tile
          : shelf.querySelector<HTMLButtonElement>('button:enabled');
      (replacement ?? oddsButton).focus();
    }
  }

  const actions = el('nav', 'leaf-actions');
  actions.setAttribute('aria-label', 'Shoppe actions');
  const reroll = button('', 'leaf-button leaf-reroll', () => {
    handlers.onReroll();
    if (!still())
      rerollMark.animate([{ rotate: '0deg' }, { rotate: '-360deg' }], {
        duration: 620,
        easing: 'cubic-bezier(.3,.7,.2,1)',
      });
  });
  const rerollMark = el('i', 'reroll-mark');
  rerollMark.setAttribute('aria-hidden', 'true');
  const rerollCost = el('b', 'reroll-cost');
  reroll.append(rerollMark, el('span', '', 'Reroll'), ' ', rerollCost);
  const undo = button('Undo', 'leaf-button', handlers.onUndo);
  const see = button('See board', 'leaf-button', handlers.onSetup);
  const nextRound = button('', 'leaf-button leaf-enter', handlers.onStart);
  actions.append(button('Upgrade cards', 'leaf-button', handlers.onCardUpgrades), reroll, undo);
  const footer = el('div', 'leaf-footer');
  footer.append(see, button('Peg stats', 'leaf-button', handlers.onStats), nextRound);
  panel.append(head, packs.section, shop.section, actions, footer, reveal);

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
  const turn = button('Turn ↻', 'btn turn-preview', handlers.onRotatePreview);
  turn.hidden = true;
  line.append(swatch, placeName, placePrice, turn);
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
    revision++;
    swatch.replaceChildren(itemArt(placing.id));
    swatch.style.background = placing.colour;
    placeName.textContent = placing.name;
    placePrice.textContent = placing.priceLabel;
    placeHint.textContent = placing.hint;
    turn.hidden = !placing.canRotate;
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

  /** Cash that moves during a visit ticks; money spent drops out beside the figure, money earned
   * rises into it. */
  function tickCash(delta: number): void {
    if (document.documentElement.dataset.motion === 'reduced') return;
    cash.animate(
      [
        { transform: 'scale(1.22)' },
        { transform: 'scale(0.96)', offset: 0.55 },
        { transform: 'none' },
      ],
      { duration: 420, easing: 'ease-out' },
    );
    // A purchase can put the page away at once, and coins need their purse in view.
    requestAnimationFrame(() => {
      const purseAt = middle(cash);
      if (purseAt && cash.checkVisibility({ visibilityProperty: true }))
        shower({
          ...purseAt,
          count: Math.min(14, 4 + Math.abs(delta)),
          colours: ['#ffd873', '#c98a22'],
          shape: 'disc',
          speed: delta < 0 ? 190 : 290,
          // Money spent drops from the purse. Money earned jumps out of it.
          angle: delta < 0 ? Math.PI / 2 : -Math.PI / 2,
          spread: 0.9,
          life: 0.8,
        });
    });
    const note = el('span', `leaf-cash-delta ${delta < 0 ? 'is-spent' : 'is-earned'}`);
    note.textContent = (delta < 0 ? '−' : '+') + money(Math.abs(delta));
    note.setAttribute('aria-hidden', 'true');
    purse.append(note);
    const [from, to] = delta < 0 ? ['-0.15em', '1.1em'] : ['1.1em', '-0.15em'];
    const drift = note.animate(
      [
        { transform: `translateY(${from})`, opacity: 0 },
        { transform: `translateY(${from})`, opacity: 1, offset: 0.18 },
        { transform: `translateY(${to})`, opacity: 0 },
      ],
      { duration: 1100, easing: 'ease-in' },
    );
    drift.onfinish = drift.oncancel = () => note.remove();
  }

  return {
    panel,
    placeBar,
    updatePlacing,
    update(next, deliveryAvailable) {
      if (model && model.heading === next.heading && model.cash !== next.cash) {
        tickCash(next.cash - model.cash);
      }
      prizes.hidden = !next.prizes || !!next.openPack;
      prizes.textContent = (next.endlessRewards ? 'Rewards · ' : 'Overkill · ') + next.prizes;
      delivery.hidden = !deliveryAvailable;
      if (model?.heading !== next.heading) salePage = 0;
      if (model?.heading !== next.heading) brief.classList.remove('is-speaking');
      model = next;
      revision++;
      round.textContent = next.heading;
      goals.textContent = next.brief;
      countTo(cash, next.cash, money);
      cash.setAttribute('aria-label', 'Cash ' + money(next.cash));
      packs.note.textContent = next.draftTaken ? 'Free pack claimed' : 'Keep 1 of 3';
      shop.note.textContent = [
        `Gallery ${next.ownedCards}/${next.gallerySlots}`,
        next.risingPrices ? `Prices rise ${money(ECONOMY.shelfMarkupPerPurchase)} per buy` : '',
        next.picksLeft === null ? '' : `${next.picksLeft} picks left`,
      ]
        .filter(Boolean)
        .join(' · ');
      renderOffers();
      undo.disabled = !next.canUndo;
      rollTo(rerollCost, money(next.rerollCost));
      reroll.disabled = !next.canReroll;
      nextRound.textContent = next.startLabel;
      if (next.placing) updatePlacing(next.placing);
    },
  };
}
