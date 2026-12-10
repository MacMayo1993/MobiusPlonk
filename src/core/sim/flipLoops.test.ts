import { describe, expect, it } from 'vitest';
import { auditAim, auditRun } from '../../../tools/scoring/fixtures.ts';
import {
  buildPegs,
  PHYSICS,
  PLONK_RANK,
  RESOLUTION,
  STARTER_CABINET as cabinet,
  step,
} from '../index.ts';

describe('flip loop rebounds', () => {
  it.each([
    [17, 'left', 0, 6],
    [176, 'left', 0, 12],
    [27, 'right', 1, 9],
  ] as const)(
    'keeps the chip on the same rail and face on Mint seed %i',
    (seed, side, face, priorCrossings) => {
      const run = auditRun(seed, 'mint');
      const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
      const bounce = drop.ledger.find((e) => e.kind === 'railBounce')!;
      expect(bounce).toMatchObject({ from: side, face });
      const events = drop.ledger.filter((e) => 'discId' in e && e.discId === bounce.discId);
      const flips = events.filter((e) => e.kind === 'cross' && e.tick < bounce.tick);
      expect(flips).toHaveLength(priorCrossings);
      expect(flips.at(-1)).toMatchObject({ face });
      const track = drop.tracks.find((t) => t.discId === bounce.discId)!;
      const i = bounce.tick - track.startTick;
      const rail = side === 'left' ? cabinet.railLeft : cabinet.railRight;
      expect(Math.abs(track.xs[i]! - rail)).toBeLessThan(cabinet.discRadius);
      expect(track.faces[i]).toBe(track.faces[i - 1]);
      if (seed === 17) expect(track.xs[i + 1]).toBeGreaterThan(track.xs[i]!);
      expect(events.some((e) => e.kind === 'contact' && e.tick > bounce.tick)).toBe(true);
      expect(events.filter((e) => e.kind === 'bin')).toHaveLength(1);
      expect(drop.ledger.some((e) => e.kind === 'cap')).toBe(false);
      expect(drop.stats.physicalCrossings).toBe(
        drop.ledger.filter((e) => e.kind === 'cross').length,
      );
    },
  );

  it('counts gates and rails together and still scores a blocked gate contact', () => {
    const base = auditRun(13, 'mint');
    const placements = buildPegs(cabinet)
      .filter((p) => p.col === 0 || p.col === cabinet.rows[p.row]!.count - 1)
      .map((p) => ({ pegId: p.id, part: 'inverterGate' as const, rank: PLONK_RANK }));
    const run = { ...base, placements, hazards: [], relics: [] };
    const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
    const flips = drop.ledger.filter((e) => e.kind === 'cross' || e.kind === 'gateFlip');
    const blocked = drop.ledger.find(
      (e) =>
        e.kind === 'contact' &&
        e.part === 'inverterGate' &&
        !flips.some((f) => f.tick === e.tick && f.discId === e.discId),
    )!;
    const recent = flips.filter(
      (e) =>
        e.tick < blocked.tick &&
        e.tick >= blocked.tick - PHYSICS.tickHz * RESOLUTION.rapidFlipSeconds,
    );
    expect(recent).toHaveLength(RESOLUTION.rapidFlipCount);
    expect(recent.some((e) => e.kind === 'cross')).toBe(true);
    expect(flips.length).toBe(RESOLUTION.maxFlipsPerDisc);
    expect(flips.some((e) => e.tick > blocked.tick)).toBe(true);
  });

  it('lets the rail reopen after the burst and keeps sibling chips in play', () => {
    const run = {
      ...auditRun(1002, 'stack'),
      loadedDisc: 'seamTwin' as const,
      discRank: PLONK_RANK,
    };
    const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
    const first = drop.ledger.find((e) => e.kind === 'railBounce')!;
    const flips = drop.ledger.filter((e) => e.kind === 'cross' && e.discId === first.discId);
    const recent = flips.filter((e) => e.tick < first.tick).slice(-RESOLUTION.rapidFlipCount);
    expect(recent).toHaveLength(RESOLUTION.rapidFlipCount);
    const next = flips.find((e) => e.tick > first.tick)!;
    const window = RESOLUTION.rapidFlipSeconds * PHYSICS.tickHz;
    expect(first.tick - recent[0]!.tick).toBeLessThanOrEqual(window);
    expect(next.tick - recent[0]!.tick).toBeGreaterThan(window);
    expect(
      drop.ledger.some(
        (e) => e.kind === 'contact' && e.discId !== first.discId && e.tick > first.tick,
      ),
    ).toBe(true);
  });
});
