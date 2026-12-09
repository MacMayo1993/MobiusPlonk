import { describe, expect, it } from 'vitest';
import { auditAim, auditRun } from '../../../tools/scoring/fixtures.ts';
import {
  buildPegs,
  PHYSICS,
  PLONK_RANK,
  RESOLUTION,
  STARTER_CABINET as cabinet,
  step,
  type DropResult,
} from '../index.ts';

function checkReleases(drop: DropResult) {
  const releases = drop.ledger.filter((e) => e.kind === 'loopRelease');
  expect(releases.length).toBeGreaterThan(0);
  expect(drop.ledger.some((e) => e.kind === 'cap')).toBe(false);
  for (const cue of releases) {
    const events = drop.ledger.filter((e) => 'discId' in e && e.discId === cue.discId);
    const flips = events.filter((e) => e.kind === 'cross' || e.kind === 'gateFlip');
    expect(flips.at(-1)?.tick).toBe(cue.tick);
    expect(flips.length).toBeLessThanOrEqual(RESOLUTION.maxFlipsPerDisc);
    const sixth = flips.at(-RESOLUTION.rapidFlipCount)!;
    expect(
      flips.length === RESOLUTION.maxFlipsPerDisc ||
        cue.tick - sixth.tick <= PHYSICS.tickHz * RESOLUTION.rapidFlipSeconds,
    ).toBe(true);
    expect(events.filter((e) => e.kind === 'loopRelease')).toHaveLength(1);
    expect(events.some((e) => e.kind === 'contact' && e.tick > cue.tick)).toBe(false);
    const bins = events.filter((e) => e.kind === 'bin');
    expect(bins).toHaveLength(1);
    expect(bins[0]).toMatchObject({ face: cue.face, row: cue.face === 0 ? 'bottom' : 'top' });
    expect(bins[0]!.tick).toBeGreaterThan(cue.tick);
    const track = drop.tracks.find((t) => t.discId === cue.discId)!;
    const start = cue.tick - track.startTick;
    expect(track.xs.slice(start).every((x) => x === track.xs[start])).toBe(true);
    const sign = cue.face === 0 ? 1 : -1;
    expect(track.ys.slice(start + 1).every((y, i) => sign * (y - track.ys[start + i]!) >= 0)).toBe(
      true,
    );
  }
  expect(drop.ledger.filter((e) => e.kind === 'settle')).toHaveLength(1);
  return releases;
}
describe('flip loop release', () => {
  it.each([
    [17, 6],
    [176, 12],
  ] as const)(
    'pays the last flip and makes a single catcher landing on Mint seed %i',
    (seed, expected) => {
      const run = auditRun(seed, 'mint');
      const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
      const releases = checkReleases(drop);
      expect(
        releases.some(
          (cue) =>
            drop.ledger.filter((e) => e.kind === 'cross' && e.discId === cue.discId).length ===
            expected,
        ),
      ).toBe(true);
    },
  );
  it('counts in-place gate flips without manufacturing rail crossings', () => {
    const base = auditRun(1000, 'mint');
    const placements = buildPegs(cabinet)
      .filter((p) => p.col === 0 || p.col === cabinet.rows[p.row]!.count - 1)
      .map((p) => ({ pegId: p.id, part: 'inverterGate' as const, rank: PLONK_RANK }));
    const run = { ...base, placements, hazards: [], relics: [] };
    const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
    const cues = checkReleases(drop);
    expect(
      cues.some((cue) =>
        drop.ledger.some(
          (e) => e.kind === 'gateFlip' && e.tick === cue.tick && e.discId === cue.discId,
        ),
      ),
    ).toBe(true);
    expect(drop.stats.physicalCrossings).toBe(drop.ledger.filter((e) => e.kind === 'cross').length);
  });

  it('keeps sibling chips in play when one releases', () => {
    const run = {
      ...auditRun(1002, 'stack'),
      loadedDisc: 'seamTwin' as const,
      discRank: PLONK_RANK,
    };
    const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
    const [first] = checkReleases(drop);
    expect(
      drop.ledger.some(
        (e) => e.kind === 'contact' && e.discId !== first!.discId && e.tick > first!.tick,
      ),
    ).toBe(true);
  });
});
