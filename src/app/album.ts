import {
  ALL_RELIC_IDS,
  DISC_IDS,
  itemRarity,
  PAIR_IDS,
  PAIR_RULES,
  PART_IDS,
  STAMP_IDS,
  type CardRarity,
  type CollectibleId,
  type RunState,
  type Synergy,
} from '../core/index.ts';
import { readJson, writeText } from '../platform/storage.ts';

export type AlbumKind = 'part' | 'relic' | 'disc' | 'stamp';
export type AlbumEntry =
  | { readonly kind: AlbumKind; readonly id: CollectibleId; readonly rarity: CardRarity }
  | { readonly kind: 'combo'; readonly id: Synergy };

/** One page of the album: every card of a kind and rarity, or every combination. */
export interface AlbumPage {
  readonly tab: string;
  readonly rarity: CardRarity | null;
  readonly entries: readonly AlbumEntry[];
}

const RARITIES: readonly CardRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

function pages(tab: string, kind: AlbumKind, ids: readonly CollectibleId[]): AlbumPage[] {
  return RARITIES.map((rarity) => ({
    tab,
    rarity,
    entries: ids
      .filter((id) => itemRarity(kind, id) === rarity)
      .map((id) => ({ kind, id, rarity })),
  })).filter((page) => page.entries.length > 0);
}

export const ALBUM_PAGES: readonly AlbumPage[] = [
  ...pages('Pegs', 'part', PART_IDS),
  ...pages('Relics', 'relic', ALL_RELIC_IDS),
  ...pages('PLONKS', 'disc', DISC_IDS),
  ...pages('Motifs', 'stamp', STAMP_IDS),
  { tab: 'Combos', rarity: null, entries: PAIR_IDS.map((id) => ({ kind: 'combo', id })) },
];

/** Combinations share the album's one list of keys with the cards. */
export const albumKey = (entry: AlbumEntry): string =>
  entry.kind === 'combo' ? `combo:${entry.id}` : entry.id;

const KNOWN = new Set(ALBUM_PAGES.flatMap((page) => page.entries.map(albumKey)));

/** Every card a Contract drop is played with: board, gallery, motifs and the loaded PLONK. */
export function cardsInPlay(
  run: Pick<RunState, 'placements' | 'relics' | 'stamps' | 'cardStamps' | 'loadedDisc'>,
): CollectibleId[] {
  return [
    ...run.placements.map((p) => p.part),
    ...run.relics,
    ...(run.stamps ?? []).map((s) => s.stamp),
    ...Object.values(run.cardStamps ?? {}),
    ...(run.loadedDisc ? [run.loadedDisc] : []),
  ];
}

const KEY = 'album/v1';

/** What this device has played with, and which of it the player has already looked at. */
export function createAlbum(combosFound: () => readonly Synergy[]) {
  const saved = readJson<{ cards: readonly string[]; seen: readonly string[] }>(KEY, {
    cards: [],
    seen: [],
  });
  const load = (list: unknown) =>
    new Set(
      Array.isArray(list) ? list.filter((key): key is string => KNOWN.has(key as string)) : [],
    );
  const cards = load(saved.cards);
  const seen = load(saved.seen);
  const save = () => writeText(KEY, JSON.stringify({ cards: [...cards], seen: [...seen] }));

  /** Cards played with, plus found combinations and both of their halves. */
  function collected(): ReadonlySet<string> {
    const all = new Set(cards);
    for (const id of combosFound())
      for (const key of [`combo:${id}`, PAIR_RULES[id].a, PAIR_RULES[id].b]) all.add(key);
    return all;
  }
  return {
    collected,
    total: KNOWN.size,
    collect(ids: readonly CollectibleId[]): void {
      const before = cards.size;
      for (const id of ids) cards.add(id);
      if (cards.size > before) save();
    },
    fresh(): ReadonlySet<string> {
      return new Set([...collected()].filter((key) => !seen.has(key)));
    },
    markSeen(keys: readonly string[]): void {
      const before = seen.size;
      for (const key of keys) seen.add(key);
      if (seen.size > before) save();
    },
  };
}
