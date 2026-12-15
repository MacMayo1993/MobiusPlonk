import { describe, expect, it } from 'vitest';
import { isExhibit } from '../content/exhibits.ts';
import { itemRarity, type CardRarity } from '../content/rarity.ts';
import { RELIC_IDS, isSavant, type RelicId } from '../content/relics.ts';
import { createRng } from '../rng.ts';
import { packCards, shopOffers, shopStock } from './offers.ts';
import { dealRelics } from './relicDraw.ts';
import { startContract, type RunState } from './state.ts';

describe('first Workshop relic eligibility', () => {
  it('can show every new relic on a starter board without an earlier hit, a high score or a pair engine', () => {
    const starter = startContract(1);
    const all = RELIC_IDS.filter(isExhibit).sort();
    expect(all).toHaveLength(19);
    const seen = [new Set<string>(), new Set<string>(), new Set<string>()];
    for (let seed = 1; seed <= 5000; seed++) {
      if (seen.every((group) => group.size === all.length)) break;
      const shelf = shopOffers(seed, 2, 0, [], starter);
      const stock = shelf.flatMap((o) => (o.kind === 'relic' ? [o.relic] : []));
      const pack = packCards(seed, 'relic', 2, 0, [], {
        ...starter,
        workshop: {
          nextRound: 2,
          pay: 4,
          purchases: 0,
          draft: [],
          draftTaken: false,
          shopOffers: shelf,
          shopRelics: [],
          shopPart: null,
          shopStamps: [],
          rerolls: 0,
          pending: null,
          undo: [],
        },
      });
      const legacy = shopStock(seed, 2, 0, [], starter).relics;
      if (new Set([...stock, ...pack]).size !== stock.length + pack.length)
        throw Error('duplicate on seed ' + seed);
      for (const [i, ids] of [stock, pack, legacy].entries()) {
        for (const id of ids) if (isExhibit(id)) seen[i]!.add(id);
      }
    }
    for (const group of seen) expect([...group].sort()).toEqual(all);
  }, 15000);
  it('keeps owned and reserved cards out of stock through rerolls, including both Ledger axes', () => {
    const state: RunState = {
      ...startContract(10),
      relics: ['glassCannon'],
      exhibits: { hold: { offer: { kind: 'relic', relic: 'columnLedger' }, due: 3, price: 5 } },
    };
    for (let roll = 0; roll < 100; roll++) {
      const shelf = shopOffers(10, 2, roll, state.relics, state);
      const all = [
        ...shelf.flatMap((o) => (o.kind === 'relic' ? [o.relic] : [])),
        ...packCards(10, 'relic', 2, roll, state.relics, state),
        ...shopStock(10, 2, roll, state.relics, state).relics,
      ];
      for (const id of ['glassCannon', 'columnLedger', 'rowLedger']) expect(all).not.toContain(id);
    }
  });
});

describe('equal chances within the rolled tier', () => {
  const pool = RELIC_IDS.filter((id) => id !== 'columnLedger');
  const tier = (id: RelicId) => itemRarity('relic', id);
  it('gives each card the same share even when several cards share a role', () => {
    // A fixed sample per tier gives Epic cards just as much coverage as Common.
    const rng = createRng(7213475);
    const trials = 4000;
    for (const rarity of ['common', 'uncommon', 'rare', 'epic'] as const) {
      const candidates = pool.filter((id) => tier(id) === rarity);
      const hits = new Map<RelicId, number>();
      const first = new Map<RelicId, number>();
      for (let i = 0; i < trials; i++) {
        const hand = dealRelics(rng, pool, [rarity, rarity, rarity]);
        if (new Set(hand).size !== 3 || hand.some((id) => tier(id) !== rarity))
          throw Error('invalid hand');
        for (const id of hand) hits.set(id, (hits.get(id) ?? 0) + 1);
        first.set(hand[0]!, (first.get(hand[0]!) ?? 0) + 1);
      }
      for (const [counts, slots] of [
        [hits, 3],
        [first, 1],
      ] as const) {
        const p = slots / candidates.length;
        const tolerance = 5 * Math.sqrt(trials * p * (1 - p));
        for (const id of candidates)
          expect(Math.abs((counts.get(id) ?? 0) - trials * p), id).toBeLessThan(tolerance);
      }
    }
  }, 15000);
  it('respects mixed tiers and role totals even with only a few options', () => {
    const rng = createRng(2301);
    const tiers: CardRarity[] = ['common', 'epic', 'rare'];
    const choices: RelicId[] = [
      'glassCannon',
      'calledShot',
      'binaryStar',
      'bookmark',
      'trapdoor',
      'quantumEntanglement',
    ];
    // Three roles, each split evenly across two tiers. Both possible hands must remain reachable.
    const observed = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const cards = dealRelics(rng, choices, tiers);
      expect(cards.map(tier)).toEqual(tiers);
      observed.add(cards.join(','));
    }
    expect([...observed].sort()).toEqual([
      'calledShot,bookmark,quantumEntanglement',
      'glassCannon,binaryStar,trapdoor',
    ]);
    expect(dealRelics(rng, ['twinHopper', 'sidecar'], ['epic', 'epic']).sort()).toEqual([
      'sidecar',
      'twinHopper',
    ]);
  });
  it('uses the regular rarity weights on a shelf while retaining the Savant roll', () => {
    const counts: Record<CardRarity, number> = {
      common: 0,
      uncommon: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    };
    const starter = startContract(1);
    let regular = 0;
    for (let seed = 1; seed <= 5000; seed++) {
      for (const item of shopOffers(seed, 2, 1, [], starter)) {
        if (item.kind !== 'relic') continue;
        counts[tier(item.relic)]++;
        if (!isSavant(item.relic)) regular++;
      }
    }
    expect(counts.legendary / (regular + counts.legendary)).toBeCloseTo(0.28, 1);
    for (const [r, p] of Object.entries({ common: 0.6, uncommon: 0.27, rare: 0.1, epic: 0.03 })) {
      expect(Math.abs(counts[r as CardRarity] / regular - p), r).toBeLessThan(0.03);
    }
  });
});
