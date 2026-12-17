import { expect, it } from 'vitest';
import {
  simulateDrop,
  pegPairs,
  STARTER_CABINET as cabinet,
  EMPTY_BOARD,
  ScoreReplay,
  settle,
  type DropInput,
  type PartId,
} from '../index.ts';
function play(parts: [number, PartId][], input: Partial<DropInput> = {}) {
  const result = simulateDrop({ cabinet, x: 302, seed: 1, placements: new Map(parts), ...input });
  const replay = new ScoreReplay();
  for (const e of result.ledger) {
    replay.begin(e);
    if ('ops' in e) expect(replay.apply(e.ops)).toEqual(e.after);
  }
  expect(settle(replay.total())).toEqual(result.settlement);
  return result;
}
it('pairs in socket order and ignores a lone band endpoint', () => {
  const layout = new Map<number, PartId>([
    [3, 'springCup'],
    [9, 'rubberBandPeg'],
  ]);
  expect(pegPairs(cabinet, layout)).toEqual([]);
  layout.set(10, 'rubberBandPeg');
  layout.set(4, 'springCup');
  const links = pegPairs(cabinet, layout);
  expect(links).toHaveLength(1);
  expect(pegPairs(cabinet, new Map([...layout].reverse()))).toEqual(links);
});
it('Quasar detonates from a neighboring contact once, using both centers', () => {
  const d = play(
    [
      [5, 'supernovaPeg'],
      [4, 'blackHole'],
    ],
    { memory: { ...EMPTY_BOARD, pegs: { 5: 399 } } },
  );
  expect(d.ledger.filter((e) => e.kind === 'contact' && e.synergy === 'quasar')).toHaveLength(1);
  expect(new Set(d.ledger.filter((e) => e.kind === 'pulse').map((e) => e.sourcePegId))).toEqual(
    new Set([4, 5]),
  );
  expect(d.memory.pegs[5]).toBe(0);
  const novaBursts = [{ pegId: 5, bonusMilli: 500 }];
  expect(d.ledger.find((e) => e.kind === 'contact' && e.synergy === 'quasar')).toMatchObject({
    novaBursts,
  });
  expect(d.ledger.find((e) => e.kind === 'transfer' && e.part === 'supernovaPeg')).toMatchObject({
    novaBursts,
  });
});
it('Slingshot sends the held chip sideways when a whole band is beside the cup', () => {
  const d = play([
    [3, 'springCup'],
    [9, 'rubberBandPeg'],
    [10, 'rubberBandPeg'],
  ]);
  const fling = d.ledger.find((e) => e.kind === 'fling')!;
  expect(d.ledger.some((e) => e.kind === 'contact' && e.synergy === 'slingshot')).toBe(true);
  const track = d.tracks[0]!;
  expect(Math.abs(track.xs[fling.tick + 1]! - track.xs[fling.tick]!)).toBeGreaterThan(1);
});
it('Screen Print repeats the first dry reward only, without another cash payment', () => {
  const parts: [number, PartId][] = [
    [3, 'mint'],
    [4, 'stencilPeg'],
    [5, 'wetPaintPeg'],
  ];
  const d = play(parts, { discs: 3, memory: { ...EMPTY_BOARD, coats: { 3: 100 } } });
  const prints = d.ledger.filter((e) => e.kind === 'transfer' && e.synergy === 'screenPrint');
  expect(prints).toHaveLength(1);
  expect(prints[0]).toMatchObject({ cash: 0, ops: [{ kind: 'addChips', chips: 35 }] });
  expect(play(parts).ledger.some((e) => e.kind === 'transfer' && e.synergy === 'screenPrint')).toBe(
    false,
  );
});
it('Bloodline copies stolen base to a child without making another withdrawal', () => {
  const d = play(
    [
      [3, 'vampirePeg'],
      [4, 'inheritancePeg'],
    ],
    { seed: 3, discs: 3, relics: ['savantMagritte'], special: 'seamTwin' },
  );
  const gift = d.ledger.find((e) => e.kind === 'transfer' && e.synergy === 'bloodline');
  expect(gift).toMatchObject({
    part: 'inheritancePeg',
    discId: 3,
    ops: [{ kind: 'addChips', chips: 28 }],
  });
});
it('Hall of Mirrors switches the source on consecutive hits of the same copier', () => {
  const d = play(
    [
      [3, 'tracingPeg'],
      [2, 'mirrorPeg'],
      [4, 'escrowPeg'],
    ],
    { discs: 1 },
  );
  const hits = d.ledger.filter((e) => e.kind === 'contact').filter((e) => e.synergy === 'hall');
  expect(hits.length).toBeGreaterThan(1);
  expect(hits.slice(0, 3).map((e) => [e.pegId, e.ops[0]])).toEqual([
    [3, { kind: 'addChips', chips: 8 }],
    [3, { kind: 'addMult', milli: 150 }],
    [3, { kind: 'addChips', chips: 8 }],
  ]);
});
it('Molten Glass fires only on an actual shatter', () => {
  const parts: [number, PartId][] = [
    [3, 'glassPeg'],
    [4, 'furnace'],
  ];
  const d = play(parts, { seed: 2 });
  expect(d.spent).toContain(3);
  expect(
    d.ledger.some((e) => e.kind === 'pulse' && e.sourcePegId === 3 && e.strengthMilli === 2000),
  ).toBe(true);
  const solid = play(parts, { seed: 2, ranks: [{ pegId: 3, rank: 3 }] });
  expect(solid.ledger.some((e) => e.kind === 'contact' && e.synergy === 'molten')).toBe(false);
});
