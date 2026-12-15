import { expect, it, describe } from 'vitest';
import {
  simulateDrop,
  STARTER_CABINET as cabinet,
  EMPTY_BOARD,
  ScoreReplay,
  settle,
  DISC_IDS,
  decodeRun,
  encodeRun,
  startContract,
  placementPreview,
  type PartId,
  type DropInput,
  type DropResult,
} from '../index.ts';

type Parts = [number, PartId][];
const play = (parts: Parts, input: Partial<DropInput> = {}) =>
  simulateDrop({
    seed: 1,
    x: 302,
    cabinet,
    placements: new Map(parts),
    ranks: parts.map(([pegId]) => ({ pegId, rank: 3 })),
    ...input,
  });
const contacts = (d: DropResult) => d.ledger.filter((e) => e.kind === 'contact');
const transfers = (d: DropResult) => d.ledger.filter((e) => e.kind === 'transfer');
const bonus = (d: DropResult) => transfers(d).map((e) => e.landingBonus);
const pulses = (d: DropResult) => d.ledger.filter((e) => e.kind === 'pulse');
function replay(d: DropResult) {
  const scores = new ScoreReplay();
  for (const event of d.ledger) {
    scores.begin(event);
    if ('ops' in event) expect(scores.apply(event.ops)).toEqual(event.after);
  }
  expect(scores.total()).toEqual(d.finalTally);
}

describe('personal PLONK landing rewards', () => {
  it.each(DISC_IDS)('%s pays on the lead, never an independent second launch', (special) => {
    const trial = play([[3, 'mint']], {
      special,
      discRank: 3,
      discs: 2,
      seed: special === 'deadeye' ? 2 : 1,
    });
    const payouts = trial.ledger.filter((e) => e.kind === 'upgrade').filter((e) => e.landingBonus);
    expect(payouts.some((e) => e.ability === special && e.discId === 0)).toBe(true);
    expect(payouts.some((e) => e.discId === 1)).toBe(false);
    expect(payouts.every((e) => e.landingBonus! > 300)).toBe(true);
    replay(trial);
  });
  it('rewards each actual split separately with the lead collecting once per twin', () => {
    const d = play([], { x: 65, seed: 4, special: 'seamTwin', discRank: 3 });
    const split = d.ledger.filter((e) => e.kind === 'cross').filter((e) => e.twinId !== undefined);
    expect(split.length).toBeGreaterThan(0);
    const paid = d.ledger.filter((e) => e.kind === 'upgrade').filter((e) => e.landingBonus);
    expect(paid.find((e) => e.discId === 0)?.landingBonus).toBe(300 + 750 * split.length);
    for (const e of split) expect(paid.find((p) => p.discId === e.twinId)?.landingBonus).toBe(1050);
    replay(d);
  });
  it('pays each of three Washer passes and sends only one layer of pulses', () => {
    const result = play([], { special: 'washer', discRank: 3 });
    const through = contacts(result).filter((e) => e.passed);
    expect(through).toHaveLength(3);
    for (const e of through)
      expect(pulses(result).some((p) => p.sourcePegId === e.pegId && p.tick === e.tick)).toBe(true);
    expect(result.ledger.some((e) => e.kind === 'upgrade' && e.landingBonus === 4800)).toBe(true);
  });
});

describe('PLONK peg evolutions', () => {
  it('copies two eligible parts in order, skipping blanks and copiers across the rail', () => {
    const parts: Parts = [
      [3, 'tracingPeg'],
      [4, 'mirrorPeg'],
      [5, 'mint'],
      [1, 'furnace'],
    ];
    const d = play(parts);
    expect(contacts(d)[0]!.ops).toEqual([
      { kind: 'addChips', chips: 65 },
      { kind: 'addChips', chips: 60 },
      { kind: 'addMult', milli: 1000 },
    ]);
    expect(
      placementPreview(cabinet, new Map(parts), [3], 'tracingPeg', undefined, 3).links.map(
        (l) => l.pegId,
      ),
    ).toEqual([5, 1]);
    expect(contacts(play(parts, { ranks: [{ pegId: 3, rank: 2 }] }))[0]!.cash).toBe(0);
    replay(d);
  });
  it('mirror reads both faces without changing the source memory', () => {
    const d = play(
      [
        [2, 'mirrorPeg'],
        [4, 'escrowPeg'],
      ],
      { x: 225 },
    );
    expect(contacts(d)[0]!.ops.slice(1)).toEqual([
      { kind: 'addMult', milli: 150 },
      { kind: 'addChips', chips: 8 },
    ]);
    expect(contacts(d)[0]!.pegMemory).toBeUndefined();
  });
  it('accepts a double Knot print and rejects longer forged prints', () => {
    const print = {
      part: 'mirrorPeg' as const,
      ops: [
        { kind: 'addChips' as const, chips: 65 },
        ...Array.from({ length: 8 }, () => ({ kind: 'mulMult' as const, factorMilli: 1350 })),
      ],
    };
    const run = { ...startContract(2), boardMemory: { ...EMPTY_BOARD, stencilPrint: print } };
    expect(decodeRun(encodeRun(run))).toEqual(run);
    print.ops.push(print.ops[0]!);
    expect(decodeRun(encodeRun(run))).toBeNull();
  });
  it('spreads only dried coats when a rank III Wet Paint is installed', () => {
    const parts: Parts = [[3, 'wetPaintPeg']];
    const first = play(parts);
    expect(first.memory.coats?.[16]).toBeUndefined();
    const second = play(parts, { memory: first.memory });
    expect(second.memory.coats?.[16]).toBe(100);
    expect(bonus(second)).toEqual([200]);
    expect(play(parts, { memory: first.memory, ranks: [] }).memory.coats?.[16]).toBeUndefined();
  });
  it('pulses from a reversed drain and leaves Bad Press empty', () => {
    const d = play(
      [
        [3, 'ballast'],
        [9, 'quotientPeg'],
        [16, 'badPressPeg'],
      ],
      { hazards: new Map([[10, 'rustPeg']]) },
    );
    expect(pulses(d).length).toBeGreaterThan(0);
    expect(pulses(d).every((p) => p.sourcePegId === 10)).toBe(true);
    expect(d.memory.pressBank).toBeUndefined();
    replay(d);
  });
  it('adds 35% of the parent score once to a real Prism twin', () => {
    const d = play([[3, 'splitterPrism']]);
    expect(transfers(d)).toHaveLength(1);
    const child = transfers(d)[0]!;
    expect(child).toMatchObject({ part: 'splitterPrism', fromId: 0, discId: 1 });
    expect(settle(child.after).raw).toBe(8 + Math.round(settle(contacts(d)[0]!.after).raw * 0.35));
    replay(d);
  });
  it('rebalances only profitable Equalizer contacts', () => {
    const parts: Parts = [
      [3, 'equalizerPeg'],
      [2, 'glassPeg'],
      [4, 'mint'],
      [9, 'furnace'],
      [10, 'furnace'],
    ];
    const trial = (seed: number, x: number, rank: number) =>
      play(parts, { seed, x, discs: 2, ranks: [{ pegId: 3, rank }] });
    expect(transfers(trial(3, 211, 2)).length).toBeGreaterThan(0);
    expect(transfers(trial(3, 211, 3))).toEqual([]);
    const d = trial(4, 248, 3);
    expect(transfers(d).length).toBeGreaterThan(0);
    replay(d);
  });
  it('cashes stored Tally growth on red and caps the rate per collection', () => {
    for (const [growth, rate] of [
      [45, 750],
      [300, 2000],
    ] as const) {
      const d = play([[68, 'tallyPeg']], {
        relics: ['antipodeLauncher'],
        memory: { ...EMPTY_BOARD, pegs: { 68: growth } },
      });
      expect(bonus(d)).toEqual([rate]);
      expect(contacts(d)[0]!.pegMemory).toBe(0);
    }
  });
  it('brass bounces pulse once and odd hits prime a single echo', () => {
    const brass = play([[3, 'brassBumper']]);
    expect(pulses(brass).filter((p) => p.tick === contacts(brass)[0]!.tick)).toHaveLength(4);
    const odd = play([[3, 'oddPeg']]);
    expect(contacts(odd)[1]!.echoed).toBe(true);
    expect(contacts(odd)[1]!.ops).toEqual([
      { kind: 'addChips', chips: 8 },
      { kind: 'addChips', chips: 8 },
    ]);
  });
  it('escrow requires collection and Plumb Bob rewards a clean uninterrupted descent once', () => {
    expect(bonus(play([[3, 'escrowPeg']]))).toEqual([]);
    expect(
      bonus(play([[3, 'escrowPeg']], { memory: { ...EMPTY_BOARD, pegs: { 3: -15 } } })),
    ).toEqual([1000]);
    expect(bonus(play([[3, 'plumbBob']]))).toEqual([750]);
    expect(
      bonus(
        play([
          [3, 'plumbBob'],
          [10, 'inverterGate'],
        ]),
      ),
    ).toEqual([]);
  });
});
