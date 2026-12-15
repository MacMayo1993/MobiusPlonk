import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET } from '../cabinet.ts';
import { DISCS } from '../content/discs.ts';
import { PACKS } from '../content/packs.ts';
import { itemRarity } from '../content/rarity.ts';
import { RELICS, isSavant, type RelicId } from '../content/relics.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { draftOffers, packCards, packRarityWeights } from './offers.ts';
import { EMPTY_BOARD, startContract, type RunState, type Workshop } from './state.ts';
import { step, type Command } from './step.ts';

const run = (state: RunState, ...commands: Command[]): RunState =>
  commands.reduce((s, command) => {
    const result = step(s, command);
    if (result.rejected) throw new Error(`${command.type}: ${result.rejected}`);
    return result.state;
  }, state);

/** A workshop leading into round 2 with plenty of cash, built directly. */
function shop(cash = 40, relics: RelicId[] = []): RunState {
  const base = startContract(11);
  const workshop: Workshop = {
    nextRound: 2,
    purchases: 0,
    pay: 4,
    draft: draftOffers(11, 2, []),
    draftTaken: false,
    shopOffers: [],
    shopRelics: [],
    shopPart: null,
    shopStamps: [],
    rerolls: 0,
    pending: null,
    undo: [],
  };
  return { ...base, phase: 'workshop', cash, relics, workshop };
}

describe('pack odds', () => {
  it('checks for paying neighbours and usable board targets before offering a relic', () => {
    const draws = (owned: RelicId[], partial: Partial<RunState> = {}, round = 2) =>
      Array.from({ length: 300 }, (_, seed) =>
        packCards(seed, 'relic', round, 0, owned, { ...shop(), ...partial }),
      ).flat();
    for (const cards of [draws([]), draws(['steadyHand', 'kingmaker'])]) {
      expect(cards).not.toContain('hinge');
      expect(cards).not.toContain('dittoMark');
    }
    for (const cards of [
      draws(['brassResonance']),
      draws(['steadyHand'], { cardStamps: { steadyHand: 'euclidean' } }),
    ]) {
      expect(cards).toEqual(expect.arrayContaining(['hinge', 'dittoMark']));
    }
    expect(draws([], {}, 9)).toContain('groundingStrap');
    expect(draws([], { placements: [{ pegId: 52, part: 'quotientPeg' }] }, 9)).not.toContain(
      'groundingStrap',
    );
    expect(
      draws([], {
        placements: buildPegs(STARTER_CABINET).map((p) => ({ pegId: p.id, part: 'mint' })),
      }),
    ).not.toContain('skippingStone');
  });
  it('keeps shelf relics and alternate Ledger orientations out of a paid pack', () => {
    const base = shop();
    const shelf: RelicId[] = ['steadyHand', 'columnLedger', 'savantGalton'];
    for (let seed = 0; seed < 150; seed++) {
      const opened = run(
        {
          ...base,
          seed,
          workshop: {
            ...base.workshop!,
            shopOffers: shelf.map((relic) => ({ kind: 'relic', relic })),
          },
        },
        { type: 'buyPack', pack: 'relic' },
      );
      const cards = opened.workshop!.packs!.relic!.cards;
      for (const id of [...shelf, 'rowLedger']) expect(cards).not.toContain(id);
    }
  });
  it('varies launch and gravity choices in a fresh pack', () => {
    for (let seed = 0; seed < 500; seed++) {
      const cards = packCards(seed, 'relic', 3, 0, ['brassResonance']);
      for (const role of [
        ['twinHopper', 'sidecar', 'solarInversion'],
        ['moonDust', 'ironHeart', 'redshift'],
      ])
        expect(cards.filter((id) => role.includes(id)).length).toBeLessThanOrEqual(1);
    }
  });
  it('takes the Savant share out of Common and sums to 100', () => {
    const relic = packRarityWeights(PACKS.relic.legendary);
    expect(relic.common).toBe(58);
    expect(relic.legendary).toBe(2);
    expect(Object.values(relic).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('reveals distinct cards of the right kind, roughly at the printed odds', () => {
    const counts = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
    let draws = 0;
    for (let seed = 0; seed < 2000; seed++) {
      const cards = packCards(seed, 'relic', 2, 0, []);
      expect(cards).toHaveLength(PACKS.relic.cards);
      expect(new Set(cards).size).toBe(cards.length);
      for (const id of cards) {
        expect(Object.hasOwn(RELICS, id)).toBe(true);
        counts[itemRarity('relic', id as RelicId)]++;
        draws++;
      }
    }
    // Without replacement within a pack, so the shares drift a little from the printed odds.
    expect(counts.common / draws).toBeGreaterThan(0.5);
    expect(counts.uncommon / draws).toBeGreaterThan(0.2);
    expect(counts.rare / draws).toBeGreaterThan(0.07);
    expect(counts.epic / draws).toBeGreaterThan(0.015);
    expect(counts.epic / draws).toBeLessThan(0.06);
    expect(counts.legendary / draws).toBeGreaterThan(0.01);
    expect(counts.legendary / draws).toBeLessThan(0.04);
  });

  it('never offers an owned relic and only offers PLONKS in a PLONK Pack', () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(packCards(seed, 'relic', 3, 0, ['bookends'])).not.toContain('bookends');
      for (const id of packCards(seed, 'plonk', 3, 0, []))
        expect(Object.hasOwn(DISCS, id)).toBe(true);
    }
  });

  it('is stable for a seed and changes with a restock', () => {
    expect(packCards(5, 'relic', 2, 0, [])).toEqual(packCards(5, 'relic', 2, 0, []));
    const restocks = new Set(
      Array.from({ length: 6 }, (_, r) => packCards(5, 'relic', 2, r, []).join()),
    );
    expect(restocks.size).toBeGreaterThan(1);
  });
});

describe('buying packs', () => {
  it('charges, reveals three cards, keeps one and closes the pack', () => {
    const s = shop();
    const opened = run(s, { type: 'buyPack', pack: 'relic' });
    expect(opened.cash).toBe(s.cash - PACKS.relic.price);
    const cards = opened.workshop!.packs!.relic!.cards;
    expect(cards).toHaveLength(3);
    expect(opened.workshop!.undo).toEqual([]);
    const kept = run(opened, { type: 'pickPack', pack: 'relic', index: 1 });
    expect(kept.relics).toEqual([cards[1]]);
    expect(kept.workshop!.packs!.relic!.done).toBe(true);
    expect(step(kept, { type: 'pickPack', pack: 'relic', index: 0 }).rejected).toBeDefined();
    expect(step(kept, { type: 'buyPack', pack: 'relic' }).rejected).toBeDefined();
    // Undoing the keep reopens the pack, never refunds it.
    const undone = run(kept, { type: 'undo' });
    expect(undone.relics).toEqual([]);
    expect(undone.cash).toBe(opened.cash);
    expect(undone.workshop!.packs!.relic!.done).toBe(false);
  });

  it('stores a PLONK and only blocks purchases at three copies', () => {
    const kept = run(
      shop(),
      { type: 'buyPack', pack: 'plonk' },
      { type: 'pickPack', pack: 'plonk', index: 0 },
    );
    expect(kept.discRack).toEqual([kept.workshop!.packs!.plonk!.cards[0]]);
    const again = run({ ...kept, workshop: { ...kept.workshop!, packs: {} } }, { type: 'undo' });
    expect(again.loadedDisc).toBeNull();
    expect(again.discRack).toEqual([]);
    const loaded = { ...shop(), loadedDisc: 'washer' as const };
    expect(step(loaded, { type: 'buyPack', pack: 'plonk' }).rejected).toBeUndefined();
    expect(
      step(
        { ...loaded, discRack: ['washer', 'washer', 'flywheel'] },
        { type: 'buyPack', pack: 'plonk' },
      ).rejected,
    ).toBe('PLONK rack full');
  });

  it('refuses a Relic Pack when the gallery is full or cash is short', () => {
    const full = shop(40, [
      'bookends',
      'fullHouse',
      'pocketMagnet',
      'ghostReel',
      'binEcho',
      'hinge',
    ]);
    expect(step(full, { type: 'buyPack', pack: 'relic' }).rejected).toBe('Gallery full');
    expect(step(shop(PACKS.relic.price - 1), { type: 'buyPack', pack: 'relic' }).rejected).toBe(
      'Not enough cash',
    );
  });

  it('holds the workshop until the open pack is kept or skipped, and a reroll restocks packs', () => {
    const opened = run(shop(), { type: 'buyPack', pack: 'relic' });
    expect(step(opened, { type: 'leaveWorkshop' }).rejected).toBeDefined();
    expect(step(opened, { type: 'reroll' }).rejected).toBeDefined();
    const skipped = run(opened, { type: 'skipPack', pack: 'relic' });
    expect(skipped.relics).toEqual([]);
    const rerolled = run(skipped, { type: 'reroll' });
    expect(rerolled.workshop!.packs).toEqual({});
    expect(step(rerolled, { type: 'leaveWorkshop' }).rejected).toBeUndefined();
  });

  it('counts a pack as one of the two paid picks', () => {
    const s = run(shop(), { type: 'buyPack', pack: 'relic' }, { type: 'skipPack', pack: 'relic' });
    expect(s.workshop!.purchases).toBe(1);
  });

  it('round-trips an open pack through a save', () => {
    const opened = run(shop(), { type: 'buyPack', pack: 'plonk' });
    expect(decodeRun(encodeRun(opened))).toEqual(opened);
  });

  it('sometimes shows a Savant', () => {
    let savants = 0;
    for (let seed = 0; seed < 400; seed++)
      savants += packCards(seed, 'relic', 2, 0, []).filter((id) => isSavant(id as RelicId)).length;
    expect(savants).toBeGreaterThan(0);
  });
});

it('offers one Ledger and installs the chosen orientation on shelves and in packs', () => {
  const start = shop();
  const w = start.workshop!;
  for (const axis of ['row', 'column'] as const) {
    const expected = axis === 'row' ? 'rowLedger' : 'columnLedger';
    const shelf = {
      ...start,
      workshop: { ...w, shopOffers: [{ kind: 'relic', relic: 'rowLedger' }] as const },
    };
    const bought = run(shelf, { type: 'buyShopOffer', index: 0, ledgerAxis: axis });
    expect(bought.relics).toEqual([expected]);
    expect(bought.cash).toBe(start.cash - RELICS[expected].price);
    const open = {
      ...start,
      workshop: { ...w, packs: { relic: { cards: ['rowLedger'], done: false } } },
    };
    expect(
      run(open, { type: 'pickPack', pack: 'relic', index: 0, ledgerAxis: axis }).relics,
    ).toEqual([expected]);
    expect(
      step({ ...shelf, relics: [expected] }, { type: 'buyShopOffer', index: 0 }).rejected,
    ).toBe('Already owned');
    for (let seed = 1; seed <= 20; seed++) {
      const cards = packCards(seed, 'relic', 2, 0, [expected]);
      expect(cards).not.toContain('rowLedger');
      expect(cards).not.toContain('columnLedger');
    }
  }
  const legacy = { ...start, workshop: { ...w, shopRelics: ['columnLedger'] as RelicId[] } };
  expect(run(legacy, { type: 'buyRelic', index: 0 }).relics).toEqual(['columnLedger']);
  const both = {
    ...startContract(11),
    relics: ['rowLedger', 'columnLedger'] as RelicId[],
    boardMemory: {
      ...EMPTY_BOARD,
      rowLedgerHits: { 0: 3 },
      columnLedgerHits: { [Math.round(buildPegs(STARTER_CABINET)[0]!.x)]: 7 },
    },
  };
  expect(decodeRun(encodeRun(both))).toMatchObject({
    relics: both.relics,
    boardMemory: both.boardMemory,
  });
});
