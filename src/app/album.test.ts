import { beforeEach, expect, it, vi } from 'vitest';
import { PAIR_RULES, type Synergy } from '../core/index.ts';
import { ALBUM_PAGES, albumKey, cardsInPlay, createAlbum } from './album.ts';

let store: Record<string, string>;
beforeEach(() => {
  store = {};
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => void (store[key] = value),
      removeItem: (key: string) => void delete store[key],
    },
  });
});

const none = () => [];

it('files every card and combination on exactly one page', () => {
  const keys = ALBUM_PAGES.flatMap((page) => page.entries.map(albumKey));
  expect(new Set(keys).size).toBe(keys.length);
  expect(createAlbum(none).total).toBe(keys.length);
});

it('collects the board, gallery, motifs and loaded PLONK of a drop', () => {
  const played = cardsInPlay({
    placements: [{ pegId: 3, part: 'supernovaPeg' }],
    relics: ['trapdoor'],
    stamps: [{ pegId: 3, stamp: 'euclidean' }],
    cardStamps: { trapdoor: 'nonEuclidean' },
    loadedDisc: null,
  } as unknown as Parameters<typeof cardsInPlay>[0]);
  expect(played).toEqual(['supernovaPeg', 'trapdoor', 'euclidean', 'nonEuclidean']);
  createAlbum(none).collect(played);
  // Reopened on the same device.
  const again = createAlbum(none);
  expect([...again.collected()]).toEqual(played);
  expect(again.fresh().size).toBe(4);
  again.markSeen(played);
  expect(createAlbum(none).fresh().size).toBe(0);
});

it('counts a found combination and both of its halves', () => {
  const found: Synergy[] = ['quasar'];
  const got = createAlbum(() => found).collected();
  expect(got).toEqual(new Set(['combo:quasar', PAIR_RULES.quasar.a, PAIR_RULES.quasar.b]));
});

it('ignores damaged or unknown saved entries', () => {
  store['mobius-plonk/album/v1'] = '{"cards":["trapdoor","gone",7],"seen":"x"}';
  const album = createAlbum(none);
  expect([...album.collected()]).toEqual(['trapdoor']);
  expect(album.fresh().size).toBe(1);
});
