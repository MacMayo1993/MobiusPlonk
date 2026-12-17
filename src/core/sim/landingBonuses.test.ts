import { describe, expect, it } from 'vitest';
import {
  applyOps,
  buildPegs,
  decodeRun,
  EMPTY_BOARD,
  encodeRun,
  encounter,
  landingOps,
  ScoreReplay,
  settle,
  simulateDrop,
  startContract,
  step,
  TALLY_CAP,
  STARTER_CABINET as cabinet,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type PartId,
  type RunState,
} from '../index.ts';

const pegs = buildPegs(cabinet);
const base: DropInput = { seed: 1, x: pegs[2]!.x + 2, discs: 1, cabinet, placements: new Map() };
const bonuses = (d: DropResult) =>
  d.ledger.filter(
    (e): e is Extract<LedgerEvent, { kind: 'relic' }> => e.kind === 'relic' && !!e.landingBonus,
  );

describe('personal landing bonuses', () => {
  it('pays the exact and adjacent chips separately after the rest of the landing', () => {
    const drop = simulateDrop({ ...base, seed: 3, discs: 2, relics: ['calledShot', 'carousel'] });
    expect(bonuses(drop).map((e) => [e.relic, e.discId, e.landingBonus])).toEqual([
      ['calledShot', 1, 750],
      ['carousel', 1, 200],
      ['calledShot', 0, 200],
    ]);
    for (const e of bonuses(drop)) {
      const landed = drop.ledger.find((hit) => hit.kind === 'bin' && hit.discId === e.discId)!;
      expect(e.tick).toBe(landed.tick);
      expect(drop.ledger.indexOf(e)).toBeGreaterThan(drop.ledger.indexOf(landed));
      expect(e.global).toBeUndefined();
      expect(e.ops).toEqual([{ kind: 'mulMult', factorMilli: 1000 + e.landingBonus! }]);
    }
  });
  it('adds bounces once per chip and never copies the landing bonus through a stamp', () => {
    const drop = simulateDrop({
      ...base,
      x: 301,
      relics: ['rubberBand', 'dittoMark'],
      cardStamps: { rubberBand: 'fractal' },
    });
    expect(bonuses(drop)).toMatchObject([
      { relic: 'rubberBand', landingBonus: 750, structural: true },
    ]);
    expect(
      drop.ledger.some(
        (e) =>
          e.kind === 'relic' &&
          (e.cardStamp || e.relic === 'dittoMark') &&
          e.ops.some((op) => op.kind === 'mulMult' && op.factorMilli === 1750),
      ),
    ).toBe(false);
  });
  it('inherits the absorbed chip’s bonuses and pays a shared pair benefit only once', () => {
    const drop = simulateDrop({
      ...base,
      seed: 65,
      discs: 2,
      x: 300,
      crit: true,
      placements: new Map([
        [21, 'mint'],
        [24, 'furnace'],
      ]),
      relics: ['binaryStar', 'tradingPlaces', 'supernova', 'violetFusion', 'hotPotato'],
    });
    expect(bonuses(drop).map((e) => [e.relic, e.discId, e.landingBonus])).toEqual([
      ['tradingPlaces', 0, 500],
      ['supernova', 1, 500],
      ['tradingPlaces', 1, 500],
      ['binaryStar', 1, 500],
    ]);
  });
  it('keeps separate column charges across drops, including both ends, and stops at double', () => {
    let memory = EMPTY_BOARD;
    const counts = new Map<number, number>();
    const ends = new Map<number, Set<string>>();
    for (let seed = 1; seed <= 20; seed++) {
      const d = simulateDrop({
        ...base,
        seed,
        discs: 6,
        relics: ['sympatheticBins', 'savantDali'],
        memory,
      });
      const landed = d.ledger.filter((e) => e.kind === 'bin');
      const paid = bonuses(d);
      expect(paid).toHaveLength(landed.length);
      for (const [i, hit] of landed.entries()) {
        const set = ends.get(hit.bin) ?? new Set<string>();
        set.add(hit.row);
        ends.set(hit.bin, set);
        const count = Math.min(10, (counts.get(hit.bin) ?? 0) + 1);
        counts.set(hit.bin, count);
        expect(paid[i]).toMatchObject({
          relic: 'sympatheticBins',
          discId: hit.discId,
          landingBonus: count * 100,
        });
      }
      memory = d.memory;
      expect(memory.columnLandings).toEqual(Object.fromEntries(counts));
    }
    expect(Math.max(...counts.values())).toBe(10);
    expect([...ends.values()].some((rows) => rows.size === 2)).toBe(true);
  });
  it('preserves charge through a cover and blocks a dark release from collecting or charging', () => {
    const memory = { ...EMPTY_BOARD, columnLandings: { 0: 4 } };
    const inputs: DropInput = { ...base, relics: ['sympatheticBins', 'carousel'], memory };
    for (const override of [
      { encounter: { ...encounter(startContract(1), cabinet), covered: [0, 1] } },
      { dive: true },
    ]) {
      const d = simulateDrop({ ...inputs, ...override });
      expect(bonuses(d)).toEqual([]);
      expect(d.memory.columnLandings).toEqual({ 0: 4 });
    }
  });
  it('saves real landings and rejects bad column counts and out-of-range keys', () => {
    const state: RunState = { ...startContract(4), relics: ['sympatheticBins'] };
    const next = step(state, { type: 'launch', at: 400 }).state;
    expect(next.boardMemory?.columnLandings).toBeDefined();
    expect(decodeRun(encodeRun(next))).toEqual(next);
    for (const [i, count] of [
      [0, 11],
      [1, -1],
      [cabinet.bins.length, 1],
      [2, 1.5],
    ] as const)
      expect(
        decodeRun(
          encodeRun({ ...state, boardMemory: { ...EMPTY_BOARD, columnLandings: { [i]: count } } }),
        ),
      ).toBeNull();
  });
  it('uses the remaining room on both axes without exceeding the subtotal ceiling', () => {
    for (const [chips, multMilli, bonus, expected] of [
      [1000, 1_000_000, 500, 1_500_000],
      [1000, 1_000_000_000, 500, 1_500_000_000],
      [1_000_000, 1_000_000_000, 500, 1_500_000_000_000],
      [800_000_000, 800_000_000, 500, 960_000_000_000_000],
      [900_000_000, 900_000_000, 1000, TALLY_CAP.subtotal],
    ] as const) {
      const start = { chips, multMilli };
      const after = applyOps(start, landingOps(start, bonus));
      expect(settle(after).payout).toBe(expected);
      expect(after.chips).toBeLessThanOrEqual(TALLY_CAP.chips);
      expect(after.multMilli).toBeLessThanOrEqual(TALLY_CAP.multMilli);
    }
  });
  it('replays millions, trillions and a capped second bank with Kingmaker', () => {
    const pattern: PartId[] = [
      'glassPeg',
      'ballast',
      'glassPeg',
      'glassPeg',
      'glassPeg',
      'compoundPeg',
    ];
    const placements = new Map(pegs.map(({ id }) => [id, pattern[id % pattern.length]!]));
    const ranks = pegs.map(({ id }) => ({ pegId: id, rank: 3 }));
    // Pin one- and two-bank paths as well as both capped finishes.
    for (const [seed, x, after, bankCount] of [
      [3, 341, 44_972_113, 2],
      [2, 244, 1_000_000_000_000_000, 2],
      [5, 535, 1_000_000_000_000_000, 2],
      [6, 92, 40_924_732_232, 1],
      [7, 189, 626_250_056_000_000, 2],
    ] as const) {
      const input: DropInput = {
        ...base,
        seed,
        x,
        placements,
        ranks,
        relics: ['sympatheticBins', 'carousel', 'supernova', 'kingmaker'],
      };
      const d = simulateDrop(input);
      expect(d.settlement.payout).toBe(after);
      expect(d.settlement.payout).toBeLessThanOrEqual(TALLY_CAP.subtotal);
      const banks = d.ledger.filter((e) => e.kind === 'contact' && e.compounded);
      expect(banks).toHaveLength(bankCount);
      expect(banks.filter((e) => e.kind === 'contact' && e.keptMult)).toHaveLength(bankCount - 1);
      const replay = new ScoreReplay();
      for (const e of d.ledger) {
        replay.begin(e);
        if ('ops' in e) expect(replay.apply(e.ops)).toEqual(e.after);
      }
      expect(replay.total()).toEqual(d.finalTally);
      expect(simulateDrop({ ...input, recordTracks: false }).ledger).toEqual(d.ledger);
    }
  });
});
