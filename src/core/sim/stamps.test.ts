import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet, type Peg } from '../cabinet.ts';
import { PARTS, type PartId } from '../content/parts.ts';
import { PLAIN_PEG } from '../content/rules.ts';
import { STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import type { DropResult, LedgerEvent } from '../events.ts';
import { deriveSeed } from '../rng.ts';
import { shopStock } from '../run/offers.ts';
import { startContract, type RunState } from '../run/state.ts';
import { step } from '../run/step.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { simulateDrop } from './simulateDrop.ts';

const pegs = buildPegs(cabinet);
const pegAt = (row: number, col: number): Peg => pegs.find((p) => p.row === row && p.col === col)!;
const events = <K extends LedgerEvent['kind']>(r: DropResult, kind: K) =>
  r.ledger.filter((e): e is Extract<LedgerEvent, { kind: K }> => e.kind === kind);

const target = pegAt(0, 2);
const drops = (
  stamp: StampId | null,
  placements = new Map<number, PartId>(),
  n = 120,
): DropResult[] =>
  Array.from({ length: n }, (_, s) =>
    simulateDrop({
      cabinet,
      placements,
      stamps: new Map(stamp ? [[target.id, stamp]] : []),
      x: target.x,
      seed: deriveSeed(s, 'drop', 1, 0),
    }),
  );
const hitsOn = (results: DropResult[]) =>
  results.flatMap((r) => events(r, 'contact').filter((e) => e.pegId === target.id));

describe('stamps in a drop', () => {
  it('Euclidean, Surreal and Abstract add to every hit on the peg', () => {
    for (const [stamp, op] of [
      ['euclidean', { kind: 'addChips', chips: STAMPS.euclidean.params.chips }],
      ['surreal', { kind: 'addMult', milli: STAMPS.surreal.params.multMilli }],
      ['abstract', { kind: 'mulMult', factorMilli: STAMPS.abstract.params.factorMilli }],
    ] as const) {
      const hits = hitsOn(drops(stamp));
      expect(hits.length).toBeGreaterThan(10);
      for (const e of hits) {
        expect(e.stamp).toBe(stamp);
        expect(e.ops[e.ops.length - 1]).toEqual(op);
      }
    }
  });

  it('a stamp leaves the drop as it was apart from what it adds', () => {
    // Same seeds, same path: a stamp only scores, it never moves a disc.
    const plain = drops(null);
    const euclidean = drops('euclidean');
    plain.forEach((r, i) => expect(euclidean[i]!.tracks[0]!.xs).toEqual(r.tracks[0]!.xs));
  });

  it('Renaissance pays $1 for each hit when a disc revisits the same plain peg', () => {
    const input = { cabinet, placements: new Map<number, PartId>(), x: cabinet.width / 2, seed: 0 };
    const plain = simulateDrop(input);
    const gold = simulateDrop({
      ...input,
      stamps: new Map(pegs.map((p) => [p.id, 'renaissance'])),
    });
    const hits = events(gold, 'contact');
    expect(hits.length).toBeGreaterThan(new Set(hits.map((e) => e.pegId)).size);
    for (const hit of hits) {
      expect(hit.stamp).toBe('renaissance');
      expect(hit.cash).toBe(1);
    }
    expect(gold.cashEarned - plain.cashEarned).toBe(hits.length);
  });

  it('an Fractal scores the peg and its part twice', () => {
    const hits = hitsOn(drops('fractal', new Map([[target.id, 'mint']])));
    expect(hits.length).toBeGreaterThan(10);
    const chips = PARTS.mint.params.chips;
    for (const e of hits) {
      expect(e.ops).toEqual([
        { kind: 'addChips', chips },
        { kind: 'addChips', chips },
      ]);
    }
    for (const e of hitsOn(drops('fractal')).filter((h) => h.face === 0)) {
      expect(e.ops).toEqual([
        { kind: 'addChips', chips: PLAIN_PEG.cobaltChips },
        { kind: 'addChips', chips: PLAIN_PEG.cobaltChips },
      ]);
    }
  });

  it('Minimalist pays ×1.2 at the end of a drop that never touched it, and nothing otherwise', () => {
    // On the far edge of a lower row, where only some drops reach.
    const edge = pegAt(4, 0);
    let paid = 0;
    let touchedDrops = 0;
    for (let s = 0; s < 200; s++) {
      const r = simulateDrop({
        cabinet,
        placements: new Map(),
        stamps: new Map([[edge.id, 'minimalist']]),
        x: target.x,
        seed: deriveSeed(s, 'drop', 1, 0),
      });
      const touched = events(r, 'contact').some((e) => e.pegId === edge.id);
      if (touched) touchedDrops++;
      const minimalist = events(r, 'stamp');
      if (touched) expect(minimalist).toEqual([]);
      else {
        expect(minimalist).toHaveLength(1);
        expect(minimalist[0]!.ops).toEqual([{ kind: 'mulMult', factorMilli: 1200 }]);
        paid++;
      }
    }
    expect(paid).toBeGreaterThan(0);
    expect(touchedDrops).toBeGreaterThan(0);
  });

  it('a stamp sleeps under a hazard', () => {
    const results = Array.from({ length: 80 }, (_, s) =>
      simulateDrop({
        cabinet,
        placements: new Map(),
        hazards: new Map([[target.id, 'rustPeg']]),
        stamps: new Map([[target.id, 'euclidean']]),
        x: target.x,
        seed: deriveSeed(s, 'drop', 1, 0),
      }),
    );
    const hits = hitsOn(results);
    expect(hits.length).toBeGreaterThan(10);
    for (const e of hits) expect(e.stamp).toBeUndefined();
  });
});

describe('stamps in a run', () => {
  const workshop = (): RunState => {
    const won = step(
      { ...startContract(5), stage: 3 as const, roundScore: 1_000_000 },
      { type: 'launch', at: 500 },
    );
    expect(won.state.phase).toBe('workshop');
    return { ...won.state, cash: 40 };
  };

  it('fits Non-Euclidean to a held card, reveals precisely one slot, and restores it on undo', () => {
    const base = workshop();
    const state: RunState = {
      ...base,
      relics: [
        'savantMiro',
        'brassResonance',
        'fullHouse',
        'extraToken',
        'twinHopper',
        'steadyHand',
      ],
      workshop: {
        ...base.workshop!,
        purchases: 0,
        shopOffers: [
          { kind: 'stamp', stamp: 'nonEuclidean' },
          { kind: 'relic', relic: 'savantEuclid' },
          { kind: 'stamp', stamp: 'nonEuclidean' },
        ],
      },
    };
    const buy = (s: RunState, index: number) => step(s, { type: 'buyShopOffer', index });
    expect(buy(state, 1).rejected).toBe('Gallery full');
    const placing = buy(state, 0).state;
    expect(step(placing, { type: 'place', pegId: 0 }).state).toBe(placing);
    expect(step(placing, { type: 'stampCard', relic: 'savantGalton' }).state).toBe(placing);
    const stamped = step(placing, { type: 'stampCard', relic: 'savantMiro' }).state;
    expect(stamped.cash).toBe(state.cash - STAMPS.nonEuclidean.price);
    expect(stamped.workshop?.purchases).toBe(1);
    expect(buy(stamped, 2).rejected).toBeTruthy();
    const seven = buy(stamped, 1).state;
    expect(seven.relics).toHaveLength(7);
    const saved = decodeRun(encodeRun(seven))!;
    expect(saved.cardStamps).toEqual({ savantMiro: 'nonEuclidean' });
    expect(saved.relics).toEqual(seven.relics);
    const shelf: RunState = {
      ...saved,
      workshop: {
        ...saved.workshop!,
        purchases: 0,
        shopOffers: [
          { kind: 'stamp', stamp: 'euclidean' },
          { kind: 'relic', relic: 'savantGalton' },
        ],
      },
    };
    expect(buy(shelf, 1).rejected).toBe('Gallery full');
    const euclidean = buy(shelf, 0).state;
    expect(step(euclidean, { type: 'stampCard', relic: 'savantMiro' }).state).toBe(euclidean);
    const sold = step(shelf, { type: 'sellRelic', relic: 'savantMiro' }).state;
    expect(sold.cardStamps).toEqual({});
    expect(sold.relics).toHaveLength(6);
    expect(buy(sold, 1).rejected).toBe('Gallery full');
    expect(step(sold, { type: 'undo' }).state.cardStamps).toEqual(stamped.cardStamps);
    const undone = step(step(saved, { type: 'undo' }).state, { type: 'undo' }).state;
    expect(undone.relics).toEqual(state.relics);
    expect(undone.cash).toBe(state.cash);
    expect(undone.cardStamps).toEqual({});
  });
  it('settles card stamps in the reading order of the last chip to land', () => {
    const gallery = [
      'steadyHand',
      'fullHouse',
      'savantMiro',
      'extraToken',
      'twinHopper',
      'brassResonance',
    ] as const;
    const editions = [
      'euclidean',
      'surreal',
      'abstract',
      'renaissance',
      'minimalist',
      'fractal',
    ] as const;
    const settleDrop = (seed: number) =>
      simulateDrop({
        cabinet,
        placements: new Map(),
        seed,
        x: target.x,
        relics: gallery,
        cardStamps: Object.fromEntries(gallery.map((id, i) => [id, editions[i]])),
      });
    const lastFace = (drop: DropResult) => events(drop, 'bin').at(-1)!.face;
    const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
    const blue = settleDrop(seeds.find((seed) => lastFace(settleDrop(seed)) === 0)!);
    const red = settleDrop(seeds.find((seed) => lastFace(settleDrop(seed)) === 1)!);
    for (const [drop, step] of [
      [blue, 1],
      [red, -1],
    ] as const) {
      expect(events(drop, 'settle')[0]!.read).toBe(step);
      const payouts = events(drop, 'relic').filter((e) => e.cardStamp);
      const frames = step === 1 ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
      expect(payouts.map((e) => e.slot)).toEqual(frames);
      expect(payouts.map((e) => e.cardStamp)).toEqual(frames.map((i) => editions[i]));
      expect(payouts.every((e) => e.read === step)).toBe(true);
      const paid = (stamp: string) => payouts.find((e) => e.cardStamp === stamp)!;
      expect(paid('euclidean').ops).toEqual([{ kind: 'addChips', chips: 30 }]);
      expect(paid('surreal').ops).toEqual([{ kind: 'addMult', milli: 400 }]);
      expect(paid('abstract').ops).toEqual([{ kind: 'mulMult', factorMilli: 1250 }]);
      expect(paid('renaissance').cash).toBe(1);
      expect(paid('minimalist').ops).toEqual([{ kind: 'mulMult', factorMilli: 1200 }]);
      expect(paid('fractal').ops).toEqual(
        events(drop, 'relic').find((e) => e.relic === 'brassResonance' && !e.cardStamp)?.ops,
      );
    }
  });
  it('the shop offers two different stamps, and stocking them changes no relic or part', () => {
    for (let seed = 0; seed < 50; seed++) {
      const stock = shopStock(seed, 3, 0, []);
      expect(stock.stamps).toHaveLength(2);
      expect(new Set(stock.stamps).size).toBe(2);
      for (const s of stock.stamps) expect(STAMP_IDS).toContain(s);
    }
  });

  it('buying a stamp places it on a peg, charges for it, and undo takes it back', () => {
    const before = workshop();
    const stamp = before.workshop!.shopStamps![0]!;
    const bought = step(before, { type: 'buyStamp', index: 0 });
    expect(bought.state.phase).toBe('placing');
    const placed = step(bought.state, { type: 'place', pegId: target.id }).state;
    expect(placed.phase).toBe('workshop');
    expect(placed.stamps).toEqual([{ pegId: target.id, stamp }]);
    expect(placed.cash).toBe(before.cash - STAMPS[stamp].price);
    expect(placed.workshop!.shopStamps).toEqual(before.workshop!.shopStamps!.slice(1));
    // A part placed over it keeps the stamp.
    expect(placed.placements).toEqual(before.placements);
    const undone = step(placed, { type: 'undo' }).state;
    expect(undone.stamps).toEqual([]);
    expect(undone.cash).toBe(before.cash);
    expect(undone.workshop!.shopStamps).toEqual(before.workshop!.shopStamps);
  });

  it('a new stamp replaces the old one on the same peg', () => {
    let state = workshop();
    for (let i = 0; i < 2; i++) {
      state = step(state, { type: 'buyStamp', index: 0 }).state;
      state = step(state, { type: 'place', pegId: target.id }).state;
    }
    expect(state.stamps).toHaveLength(1);
  });

  it('rejects a stamp it cannot afford', () => {
    const poor = { ...workshop(), cash: 0 };
    expect(step(poor, { type: 'buyStamp', index: 0 }).rejected).toBe('Not enough cash');
  });

  it('a stamped run survives a save, and saves from before stamps still load', () => {
    let state = workshop();
    state = step(state, { type: 'buyStamp', index: 0 }).state;
    // Mid-placement too: the pending stamp is saved.
    expect(decodeRun(encodeRun(state))).toEqual(state);
    state = step(state, { type: 'place', pegId: target.id }).state;
    expect(decodeRun(encodeRun(state))).toEqual(state);
    const old = { ...state, workshop: { ...state.workshop! } } as Record<string, unknown>;
    delete old.stamps;
    delete (old.workshop as Record<string, unknown>).shopStamps;
    (old.workshop as Record<string, unknown>).undo = [];
    expect(decodeRun(encodeRun(old as unknown as RunState))).not.toBeNull();
  });

  it('a run saved with the old stamps loads with their styles', () => {
    const state = workshop();
    const old = JSON.parse(
      encodeRun({
        ...state,
        relics: ['steadyHand'],
        stamps: [{ pegId: target.id, stamp: 'euclidean' }],
        cardStamps: { steadyHand: 'nonEuclidean' },
      }),
    ) as { run: Record<string, unknown> };
    old.run.stamps = [{ pegId: target.id, stamp: 'foil' }];
    old.run.cardStamps = { steadyHand: 'negative' };
    (old.run.workshop as Record<string, unknown>).shopStamps = ['echoSeal', 'steel'];
    const loaded = decodeRun(JSON.stringify(old))!;
    expect(loaded.stamps).toEqual([{ pegId: target.id, stamp: 'euclidean' }]);
    expect(loaded.cardStamps).toEqual({ steadyHand: 'nonEuclidean' });
    expect(loaded.workshop!.shopStamps).toEqual(['fractal', 'minimalist']);
  });
});
