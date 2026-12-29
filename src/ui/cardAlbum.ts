import type { AlbumEntry, AlbumPage } from '../app/album.ts';
import { cardName } from '../app/unlocks.ts';
import {
  CARD_UNLOCKS,
  type CollectibleId,
  CARD_STAMP_EFFECT,
  DISCS,
  PAIR_RULES,
  PARTS,
  RARITY_LABEL,
  RELICS,
  STAMPS,
  type DiscId,
  type PartId,
  type RelicId,
  type StampId,
} from '../core/index.ts';
import { greetCard } from './cardEntrance.ts';
import { holdCard, liftCard } from './cardHold.ts';
import { setCardText } from './cardText.ts';
import { button, el } from './dom.ts';
import { GOLD_INKS, middle, shower } from './sparkle.ts';
import type { ModalHost } from './modal.ts';
import { savantProfile } from './savantProfile.ts';
import { cardFace } from './workshop.ts';
import { hasSavantProfile, itemArt } from './workshopArt.ts';

export interface AlbumModel {
  readonly pages: readonly AlbumPage[];
  readonly keyOf: (entry: AlbumEntry) => string;
  readonly collected: ReadonlySet<string>;
  /** Collected since the player last turned to its page. */
  readonly fresh: ReadonlySet<string>;
  /** Cards still to earn before a run can offer them. */
  readonly locked: ReadonlySet<CollectibleId>;
}

export interface AlbumHandlers {
  onSeen(keys: readonly string[]): void;
  onLift(): void;
  /** A page was opened for the first time since its last card went in. */
  onComplete(): void;
}

const KIND_NAMES = { part: 'Peg', relic: 'Relic', disc: 'PLONK', stamp: 'Motif' } as const;
const PLURALS = { part: 'pegs', relic: 'relics', disc: 'PLONKS', stamp: 'motifs' } as const;

const nameOf = (entry: AlbumEntry): string =>
  entry.kind === 'combo' ? PAIR_RULES[entry.id].name : cardName(entry.id);

function ruleOf(entry: AlbumEntry): string {
  switch (entry.kind) {
    case 'combo':
      return PAIR_RULES[entry.id].detail;
    case 'part':
      return PARTS[entry.id as PartId].summary;
    case 'relic':
      return RELICS[entry.id as RelicId].summary;
    case 'disc':
      return DISCS[entry.id as DiscId].summary;
    case 'stamp': {
      const id = entry.id as StampId;
      return id === 'nonEuclidean'
        ? CARD_STAMP_EFFECT[id]
        : `Peg: ${STAMPS[id].summary} Card: ${CARD_STAMP_EFFECT[id]}`;
    }
  }
}

const HOW_TO_COLLECT = {
  part: 'Play a drop with this peg on your board to collect it.',
  relic: 'Play a drop with this card in your gallery to collect it.',
  disc: 'Launch this PLONK to collect it.',
  stamp: 'Play a drop with this motif on a peg or card to collect it.',
} as const;

/** The collection, as pages of pockets. An empty pocket keeps the card's shadow. */
export function cardAlbumBody(
  modals: ModalHost,
  model: AlbumModel,
  handlers: AlbumHandlers,
): HTMLElement {
  const { pages, keyOf, collected } = model;
  const has = (entry: AlbumEntry) => collected.has(keyOf(entry));
  const got = (list: readonly AlbumPage[]) =>
    list.reduce((sum, page) => sum + page.entries.filter(has).length, 0);
  const size = (list: readonly AlbumPage[]) =>
    list.reduce((sum, page) => sum + page.entries.length, 0);
  const fresh = new Set(model.fresh);
  /** What earns a locked card, or null when it is open. */
  const toEarn = (entry: AlbumEntry): string | null =>
    entry.kind !== 'combo' && model.locked.has(entry.id)
      ? CARD_UNLOCKS[entry.id].requirement
      : null;

  function art(entry: AlbumEntry): HTMLElement {
    if (entry.kind === 'combo') {
      const { a, b } = PAIR_RULES[entry.id];
      const pair = el('span', 'pocket-pair');
      for (const half of [a, b] as PartId[]) {
        const side = el('span', collected.has(half) ? 'pocket-half' : 'pocket-half is-shadow');
        side.append(itemArt(half));
        pair.append(side);
      }
      return pair;
    }
    if (!has(entry)) {
      const cameo = hasSavantProfile(entry.id) ? ' is-cameo' : '';
      const shadow = el('span', 'pocket-shadow is-shadow' + cameo);
      shadow.append(itemArt(entry.id));
      return shadow;
    }
    const plate = el(
      'span',
      `gallery-plate leaf-frame kind-${entry.kind} rarity-${entry.rarity} pocket-plate`,
    );
    plate.append(cardFace(entry.kind, entry.id));
    return plate;
  }

  function label(entry: AlbumEntry): string {
    return entry.kind === 'combo' && !has(entry) ? 'Not found yet' : nameOf(entry);
  }

  /** Lift a card out of its pocket. The arrows go on through the rest of the tab. */
  function lift(entries: readonly AlbumEntry[], start: number, pockets: readonly HTMLElement[]) {
    let at = start;
    const body = el('div', 'modal-body held-body');
    const head = () => modal.element.querySelector<HTMLElement>('.modal-title');
    const show = (from?: DOMRect) => {
      const entry = entries[at]!;
      const owned = has(entry);
      pockets.forEach((pocket, i) => pocket.classList.toggle('is-lifted', i === at && owned));
      const card = el('div', `held-card kind-${entry.kind}`);
      card.append(art(entry));
      const legend =
        entry.kind === 'combo'
          ? 'Combination'
          : `${RARITY_LABEL[entry.rarity]} · ${
              entry.kind === 'relic' && entry.rarity === 'legendary'
                ? 'Savant'
                : KIND_NAMES[entry.kind]
            }`;
      const parts: Node[] = [el('small', 'held-kind', legend)];
      if (entry.kind === 'combo') {
        const { a, b } = PAIR_RULES[entry.id];
        const names = ([a, b] as PartId[]).map((id) =>
          collected.has(id) ? PARTS[id].name : 'an uncollected peg',
        );
        parts.push(
          card,
          setCardText(
            el('p', 'item-description'),
            owned ? ruleOf(entry) : 'Two pegs that work as one.',
          ),
          el(
            'p',
            'held-how',
            owned ? `${names[0]} + ${names[1]}` : `Place ${names[0]} beside ${names[1]}.`,
          ),
        );
      } else if (owned && hasSavantProfile(entry.id)) {
        parts.push(card, savantProfile(entry.id, el('span')));
      } else parts.push(card, setCardText(el('p', 'item-description'), ruleOf(entry)));
      const earn = toEarn(entry);
      if (earn) parts.push(el('p', 'held-how', `Locked. ${earn}`));
      else if (!owned && entry.kind !== 'combo')
        parts.push(el('p', 'held-how', HOW_TO_COLLECT[entry.kind]));
      body.replaceChildren(...parts, turner);
      place.textContent = `${at + 1} / ${entries.length}`;
      const title = head();
      if (title) title.textContent = label(entry);
      const plate = card.firstElementChild as HTMLElement;
      if (owned && entry.kind !== 'combo') holdCard(plate);
      if (from) {
        liftCard(card, from);
        if (owned && entry.kind !== 'combo') greetCard(card, entry.rarity, 360);
      }
    };
    const step = (by: number) => {
      at = (at + by + entries.length) % entries.length;
      handlers.onLift();
      show();
      pockets[at]?.scrollIntoView({ block: 'nearest' });
    };
    const turner = el('div', 'held-turner');
    const back = button('‹', 'btn', () => step(-1));
    back.setAttribute('aria-label', 'Previous card');
    const next = button('›', 'btn', () => step(1));
    next.setAttribute('aria-label', 'Next card');
    const place = el('span', 'held-place');
    turner.append(back, place, next);
    body.append(turner);
    turner.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      event.stopPropagation();
      step(event.key === 'ArrowRight' ? 1 : -1);
    });
    const from = pockets[at]!.firstElementChild!.getBoundingClientRect();
    const modal = modals.open({
      title: label(entries[at]!),
      className: 'modal-small held-dialog',
      body,
      onClose: () => {
        for (const pocket of pockets) pocket.classList.remove('is-lifted');
        pockets[at]?.focus();
      },
    });
    handlers.onLift();
    show(from);
  }

  function leaf(tab: string): HTMLElement {
    const mine = pages.filter((page) => page.tab === tab);
    const entries = mine.flatMap((page) => page.entries);
    const pockets: HTMLElement[] = [];
    const wrap = el('div', 'album-leaf');
    let completed = false;
    for (const page of mine) {
      const count = got([page]);
      const full = count === page.entries.length;
      const news = page.entries.some((entry) => fresh.has(keyOf(entry)));
      const section = el('section', `album-page rarity-${page.rarity ?? 'rare'}`);
      section.classList.toggle('is-full', full);
      if (full && news) {
        section.classList.add('is-sealing');
        // As the light reaches the middle of the page.
        window.setTimeout(() => {
          const at = middle(section.isConnected ? section : null);
          const top = section.getBoundingClientRect().top;
          if (at)
            shower({
              x: at.x,
              y: Math.max(40, top + 20),
              count: 60,
              colours: GOLD_INKS,
              shape: 'foil',
              speed: 420,
              wide: at.w * 0.45,
              life: 1.6,
            });
        }, 800);
        completed = true;
      }
      const first = page.entries[0]!;
      const title =
        first.kind === 'combo'
          ? 'Combinations'
          : first.kind === 'relic' && page.rarity === 'legendary'
            ? 'Savants'
            : `${RARITY_LABEL[page.rarity!]} ${PLURALS[first.kind]}`;
      const heading = el('h3', 'album-heading');
      heading.append(
        el('span', '', title),
        el('b', '', full ? `Complete · ${count}` : `${count} / ${page.entries.length}`),
      );
      const grid = el('div', 'album-pockets');
      for (const entry of page.entries) {
        const index = pockets.length;
        const owned = has(entry);
        const isNew = fresh.has(keyOf(entry));
        const earn = toEarn(entry);
        const pocket = button('', `pocket kind-${entry.kind}`, () => lift(entries, index, pockets));
        pocket.classList.toggle('is-empty', !owned);
        pocket.classList.toggle('is-new', isNew);
        pocket.setAttribute(
          'aria-label',
          `${label(entry)}, ${owned ? (isNew ? 'new' : 'collected') : 'not collected'}${earn ? `, locked. ${earn}` : ''}`,
        );
        pocket.append(art(entry));
        // A printed plate already carries its name.
        if (!owned || entry.kind === 'combo')
          pocket.append(el('span', 'pocket-name', label(entry)));
        if (earn) pocket.append(el('small', 'pocket-earn', earn));
        pockets.push(pocket);
        grid.append(pocket);
      }
      section.append(heading, grid);
      wrap.append(section);
    }
    const seen = entries.map(keyOf).filter((key) => fresh.has(key));
    for (const key of seen) fresh.delete(key);
    if (seen.length) handlers.onSeen(seen);
    if (completed) handlers.onComplete();
    return wrap;
  }

  const body = el('div', 'modal-body card-album');
  const total = el('p', 'album-total');
  const meter = el('i', 'album-meter');
  meter.setAttribute('aria-hidden', 'true');
  meter.style.setProperty('--full', (got(pages) / size(pages)).toFixed(4));
  total.append(el('strong', '', `${got(pages)} of ${size(pages)}`), ' collected', meter);
  const list = el('div', 'tab-list');
  list.setAttribute('role', 'tablist');
  const panel = el('div', 'tab-panel');
  panel.setAttribute('role', 'tabpanel');
  const names = [...new Set(pages.map((page) => page.tab))];
  const tabs = names.map((name, i) => {
    const tab = button(name, 'tab', () => select(i));
    tab.setAttribute('role', 'tab');
    const mine = pages.filter((page) => page.tab === name);
    const news = mine.some((page) => page.entries.some((entry) => fresh.has(keyOf(entry))));
    tab.classList.toggle('has-news', news);
    tab.setAttribute(
      'aria-label',
      `${name}, ${got(mine)} of ${size(mine)}${news ? ', new cards' : ''}`,
    );
    tab.addEventListener('keydown', (event) => {
      const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      const next = (i + by + names.length) % names.length;
      select(next);
      tabs[next]!.focus();
    });
    return tab;
  });
  function select(index: number): void {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    tabs[index]!.classList.remove('has-news');
    panel.replaceChildren(leaf(names[index]!));
    panel.scrollTop = 0;
  }
  list.append(...tabs);
  body.append(total, list, panel);
  select(0);
  return body;
}
