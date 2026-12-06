import { expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet } from '../cabinet.ts';
import { RELICS } from '../content/relics.ts';
import { EMPTY_BOARD, startContract, type BoardMemory } from '../run/state.ts';
import { encodeRun, decodeRun } from '../save/save.ts';
import { simulateDrop } from './simulateDrop.ts';

const pegs = buildPegs(cabinet);
const placements = new Map(pegs.map((p) => [p.id, 'inverterGate' as const]));
const input = { cabinet, placements, seed: 0, x: pegs[2]!.x, relics: ['savantMagritte'] as const };
const { maxCopies, windowTicks } = RELICS.savantMagritte.params;
it('copies every eligible rail and gate flip, including flips by twins, with one rolling budget', () => {
  const result = simulateDrop(input);
  const flips = result.ledger.filter((e) => e.kind === 'cross' || e.kind === 'gateFlip');
  const splits = result.ledger.filter((e) => e.kind === 'split');
  const times: number[] = [];
  for (const flip of flips) {
    if (times.length >= maxCopies && flip.tick - times[times.length - maxCopies]! < windowTicks)
      continue;
    const split = splits[times.length]!;
    expect([split.tick, split.discId, split.twinFace]).toEqual([
      flip.tick,
      flip.discId,
      1 - flip.face,
    ]);
    if (flip.kind === 'gateFlip') expect(split.pegId).toBe(flip.pegId);
    else expect(split.at).toBeDefined();
    times.push(flip.tick);
  }
  expect(splits).toHaveLength(times.length);
  expect(times.length).toBeGreaterThan(maxCopies);
  expect(flips.length).toBeGreaterThan(times.length);
  expect(splits.some((e) => e.at)).toBe(true);
  expect(splits.some((e) => e.pegId !== undefined)).toBe(true);
  expect(splits.some((e) => e.discId > 0)).toBe(true);
  expect(new Set(splits.map((e) => e.discId)).size).toBeLessThan(splits.length);
  expect(
    result.ledger.filter((e) => e.kind === 'relic' && e.relic === 'savantMagritte'),
  ).toHaveLength(times.length);
});
it('restores outstanding copy slots from a save and frees a slot on its exact expiry tick', () => {
  const firstFlip = simulateDrop(input).ledger.find((e) => e.kind === 'gateFlip')!;
  const ready = [firstFlip.tick, ...Array<number>(maxCopies - 1).fill(windowTicks)];
  const memory: BoardMemory = { ...EMPTY_BOARD, magritteReadyTicks: ready };
  const saved = decodeRun(encodeRun({ ...startContract(0), boardMemory: memory }))!;
  const first = simulateDrop({ ...input, memory: saved.boardMemory! });
  const splits = first.ledger.filter((e) => e.kind === 'split');
  expect(splits[0]!.tick).toBe(firstFlip.tick);
  expect(first.ticks).toBeLessThan(windowTicks);
  expect(splits).toHaveLength(1);
  const next = simulateDrop({ ...input, memory: first.memory });
  expect(next.stats.gateFlips).toBeGreaterThan(0);
  expect(next.ledger.some((e) => e.kind === 'split')).toBe(false);
  const remaining = [...ready, ...splits.map((s) => s.tick + windowTicks)]
    .filter((t) => t > first.ticks)
    .map((t) => t - first.ticks);
  expect(first.memory.magritteReadyTicks ?? []).toEqual(remaining);
  expect(simulateDrop({ ...input, relics: [] }).ledger.some((e) => e.kind === 'split')).toBe(false);
});
