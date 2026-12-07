import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet, type Peg } from '../cabinet.ts';
import { PARTS, type PartId } from '../content/parts.ts';
import { PLAIN_PEG } from '../content/rules.ts';
import { STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import type { DropResult, LedgerEvent } from '../events.ts';
import { neighbourTable } from '../rules/links.ts';
import { scaleOp, type ScoreOp } from '../scoring.ts';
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

describe('styles in a drop', () => {
  /** Every peg styled the same, over a few seeds, with whether each contact's PLONK had crossed. */
  const everywhere = (stamp: StampId, seeds = 12, placements = new Map<number, PartId>()) =>
    Array.from({ length: seeds }, (_, s) => {
      const drop = simulateDrop({
        cabinet,
        placements,
        stamps: new Map(pegs.map((p) => [p.id, stamp])),
        x: target.x,
        seed: deriveSeed(s, 'drop', 1, 0),
      });
      const crossed = new Set<number>();
      const hits: { hit: Extract<LedgerEvent, { kind: 'contact' }>; crossed: boolean }[] = [];
      for (const e of drop.ledger) {
        if (e.kind === 'cross') crossed.add(e.discId);
        if (e.kind === 'contact' && e.stamp === stamp)
          hits.push({ hit: e, crossed: crossed.has(e.discId) });
      }
      return { drop, hits };
    });

  it('Euclidean pays +40 until the PLONK first crosses a rail, and +20 after', () => {
    const hits = everywhere('euclidean').flatMap((d) => d.hits);
    const { flatChips, chips } = STAMPS.euclidean.params;
    expect(hits.some((h) => h.crossed)).toBe(true);
    expect(hits.some((h) => !h.crossed)).toBe(true);
    for (const { hit, crossed } of hits)
      expect(hit.ops.at(-1)).toEqual({ kind: 'addChips', chips: crossed ? chips : flatChips });
  });

  it('Surreal reverses a plain hit: mult from a blue PLONK, PLONKS from a red one', () => {
    const hits = everywhere('surreal').flatMap((d) => d.hits.map((h) => h.hit));
    expect(new Set(hits.map((h) => h.face))).toEqual(new Set([0, 1]));
    for (const hit of hits)
      expect(hit.ops.at(-1)).toEqual(
        hit.face === 0
          ? { kind: 'addMult', milli: STAMPS.surreal.params.multMilli }
          : { kind: 'addChips', chips: STAMPS.surreal.params.chips },
      );
  });

  it('Abstract multiplies more on a bare peg than on one with a part', () => {
    const { plainFactorMilli, factorMilli } = STAMPS.abstract.params;
    for (const e of hitsOn(drops('abstract')))
      expect(e.ops.at(-1)).toEqual({ kind: 'mulMult', factorMilli: plainFactorMilli });
    const withPart = hitsOn(drops('abstract', new Map([[target.id, 'mint']])));
    expect(withPart.length).toBeGreaterThan(10);
    for (const e of withPart) expect(e.ops.at(-1)).toEqual({ kind: 'mulMult', factorMilli });
  });

  it('Renaissance pays $1 a hit, or $2 from a red PLONK', () => {
    const results = everywhere('renaissance');
    const hits = results.flatMap((d) => d.hits.map((h) => h.hit));
    expect(new Set(hits.map((h) => h.face))).toEqual(new Set([0, 1]));
    const { cash, rebornCash } = STAMPS.renaissance.params;
    for (const hit of hits) expect(hit.cash).toBe(hit.face === 1 ? rebornCash : cash);
  });

  it('Fractal scores the peg again at half size, then at quarter size', () => {
    const { firstMilli, secondMilli } = STAMPS.fractal.params;
    const thrice = (op: ScoreOp) => [op, scaleOp(op, firstMilli), scaleOp(op, secondMilli)];
    const hits = hitsOn(drops('fractal', new Map([[target.id, 'mint']])));
    expect(hits.length).toBeGreaterThan(10);
    for (const e of hits)
      expect(e.ops).toEqual(thrice({ kind: 'addChips', chips: PARTS.mint.params.chips }));
    for (const e of hitsOn(drops('fractal')).filter((h) => h.face === 0))
      expect(e.ops).toEqual(thrice({ kind: 'addChips', chips: PLAIN_PEG.cobaltChips }));
    expect(scaleOp({ kind: 'mulMult', factorMilli: 2000 }, 500)).toEqual({
      kind: 'mulMult',
      factorMilli: 1500,
    });
  });

  it('Minimalist pays at drop end only when PLONKS struck a neighbour but never it', () => {
    const edge = pegAt(4, 0);
    const around = neighbourTable(cabinet)[edge.id]!.map((p) => p.id);
    const tally = { paid: 0, touched: 0 };
    for (let s = 0; s < 200; s++) {
      const r = simulateDrop({
        cabinet,
        placements: new Map(),
        stamps: new Map([[edge.id, 'minimalist']]),
        x: target.x,
        seed: deriveSeed(s, 'drop', 1, 0),
      });
      const struck = new Set(events(r, 'contact').map((e) => e.pegId));
      const pays = !struck.has(edge.id) && around.some((id) => struck.has(id));
      const ends = events(r, 'stamp');
      if (struck.has(edge.id)) tally.touched++;
      if (!pays) expect(ends).toEqual([]);
      else {
        expect(ends).toHaveLength(1);
        expect(ends[0]!.ops).toEqual([
          { kind: 'mulMult', factorMilli: STAMPS.minimalist.params.factorMilli },
        ]);
        tally.paid++;
      }
    }
    expect(tally.paid).toBeGreaterThan(0);
    expect(tally.touched).toBeGreaterThan(0);
  });

  it('a style leaves the drop as it was apart from what it adds', () => {
    // Same seeds, same path: a style only scores, it never moves a PLONK.
    const plain = drops(null);
    for (const stamp of ['euclidean', 'fractal'] as const) {
      const styled = drops(stamp);
      plain.forEach((r, i) => expect(styled[i]!.tracks[0]!.xs).toEqual(r.tracks[0]!.xs));
    }
  });

  it('a style sleeps under a hazard', () => {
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

describe('styles in a run', () => {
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
    const euclid = buy(shelf, 0).state;
    expect(step(euclid, { type: 'stampCard', relic: 'savantMiro' }).state).toBe(euclid);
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
  it('settles card styles in the reading order of the last PLONK to land', () => {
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
      const crossed = events(drop, 'settle')[0]!.physicalCrossings > 0;
      expect(paid('euclidean').ops).toEqual([{ kind: 'addChips', chips: crossed ? 20 : 40 }]);
      expect(paid('surreal').ops).toEqual(
        step === 1 ? [{ kind: 'addMult', milli: 400 }] : [{ kind: 'addChips', chips: 40 }],
      );
      expect(paid('abstract').ops).toEqual([{ kind: 'mulMult', factorMilli: 1250 }]);
      expect(paid('renaissance').cash).toBe(step === 1 ? 1 : 2);
      expect(paid('minimalist').ops).toEqual([{ kind: 'mulMult', factorMilli: 1200 }]);
      const first = events(drop, 'relic').find((e) => e.relic === 'brassResonance' && !e.cardStamp);
      if (first)
        expect(paid('fractal').ops).toEqual([
          ...first.ops.map((op) => scaleOp(op, 500)),
          ...first.ops.map((op) => scaleOp(op, 250)),
        ]);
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
});
