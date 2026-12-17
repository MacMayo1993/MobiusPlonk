import { isExhibit } from '../content/exhibits.ts';
import { describe, expect, it } from 'vitest';
import { buildPegs, chuteX, PROTOTYPE_CABINET, STARTER_CABINET, type Cabinet } from '../cabinet.ts';
import { PART_IDS, PARTS, type PartId } from '../content/parts.ts';
import { PHYSICS } from '../content/physics.ts';
import { RELIC_IDS } from '../content/relics.ts';
import type { DropResult, Face } from '../events.ts';
import { deriveSeed } from '../rng.ts';
import { settle } from '../scoring.ts';
import { ScoreReplay } from '../scoreTrace.ts';
import { simulateDrop, type DropInput } from './simulateDrop.ts';

function placementsFor(cabinet: Cabinet, entries: [row: number, col: number, part: PartId][]) {
  const pegs = buildPegs(cabinet);
  return new Map(
    entries.map(([row, col, part]) => [pegs.find((p) => p.row === row && p.col === col)!.id, part]),
  );
}

const starterPlacements = (cabinet: Cabinet) =>
  placementsFor(
    cabinet,
    cabinet.starterParts.map((s) => [s.row, s.col, s.part]),
  );

/** Every part somewhere, a Stitch Pair on row 1's outer sockets, everything else plain. */
function busyPlacements(cabinet: Cabinet): Map<number, PartId> {
  const pegs = buildPegs(cabinet);
  const parts = PART_IDS.filter((p) => p !== 'stitchPair');
  const map = new Map<number, PartId>();
  pegs.forEach((peg, i) => {
    if (i % 2 === 0) map.set(peg.id, parts[(i / 2) % parts.length]!);
  });
  const row1 = pegs.filter((p) => p.row === 1);
  map.set(row1[0]!.id, 'stitchPair');
  map.set(row1[row1.length - 1]!.id, 'stitchPair');
  return map;
}

const drops = (base: Omit<DropInput, 'seed' | 'x'>, n: number): DropResult[] =>
  Array.from({ length: n }, (_, i) =>
    simulateDrop({
      ...base,
      x: chuteX(base.cabinet, i % base.cabinet.chutes),
      seed: deriveSeed(i, 'drop', 1, 0),
    }),
  );

const busy: Omit<DropInput, 'seed' | 'x'> = {
  cabinet: STARTER_CABINET,
  placements: busyPlacements(STARTER_CABINET),
  // Keep the existing gallery order for this golden; new relics have their own scoring fixtures.
  relics: RELIC_IDS.filter(
    (id) =>
      !isExhibit(id) &&
      ![
        'rowLedger',
        'columnLedger',
        'violetFusion',
        'heavyCoin',
        'lodestone',
        'returnTrip',
        'tallyStick',
        'kingmaker',
        'kickStart',
        'moonDust',
        'ironHeart',
        'springRim',
        'velvetRim',
        'sidecar',
        'railJet',
        'redshift',
        'skippingStone',
        'turnabout',
        'wishbone',
      ].includes(id),
  ),
  roundRule: 'parityAudit',
  wallet: 7,
  roundsCleared: 3,
};

describe('simulateDrop', () => {
  it('preserves all scoring, crossings and tick counts without replay samples', () => {
    for (const discs of [1, 2])
      for (const seed of [1, 42, 30006]) {
        const input = { ...busy, x: 300, seed, discs };
        const full = simulateDrop(input);
        expect(simulateDrop({ ...input, recordTracks: false })).toEqual({ ...full, tracks: [] });
      }
  });
  it('deflects both approaching discs before they reach the first peg', () => {
    const diameter = STARTER_CABINET.discRadius * 2;
    const result = simulateDrop({
      cabinet: STARTER_CABINET,
      placements: new Map(),
      x: 300,
      discs: 2,
      launchSpacing: diameter + 0.2,
      seed: 29,
    });
    const [left, right] = result.tracks;
    const l = left!.xs,
      r = right!.xs;
    expect(r[1]! - l[1]!).toBeLessThan(r[0]! - l[0]!);
    expect(r[4]! - l[4]!).toBeGreaterThan(r[3]! - l[3]!);
    expect(l[4]! - l[3]!).toBeLessThan(l[1]! - l[0]!);
    expect(r[4]! - r[3]!).toBeGreaterThan(r[1]! - r[0]!);
    expect(result.ledger.some((e) => e.kind === 'contact' && e.tick <= 4)).toBe(false);
  });

  it('is deterministic', () => {
    const input: DropInput = { ...busy, x: chuteX(busy.cabinet, 0), seed: 42 };
    const a = simulateDrop(input);
    const b = simulateDrop(input);
    expect(b.ledger).toEqual(a.ledger);
    expect(b.tracks).toEqual(a.tracks);
    expect(simulateDrop({ ...input, seed: 43 }).ledger).not.toEqual(a.ledger);
  });

  it('matches golden results (changing these changes outcomes: bump RULES_VERSION)', () => {
    const plain = simulateDrop({
      cabinet: STARTER_CABINET,
      placements: starterPlacements(STARTER_CABINET),
      x: chuteX(STARTER_CABINET, 2),
      seed: 7,
    });
    const crowded = simulateDrop({ ...busy, x: chuteX(busy.cabinet, 0), seed: 42 });
    expect([plain.settlement.payout, plain.ticks, plain.ledger.length]).toEqual(GOLDEN.plain);
    expect([crowded.settlement.payout, crowded.ticks, crowded.ledger.length]).toEqual(
      GOLDEN.crowded,
    );
  });

  const sample = [...drops(busy, 240), ...drops({ ...busy, discs: 2 }, 60)];

  it('keeps the ledger consistent: every tally follows from its operations', () => {
    for (const result of sample) {
      const replay = new ScoreReplay();
      let lastTick = 0;
      for (const event of result.ledger) {
        expect(event.tick).toBeGreaterThanOrEqual(lastTick);
        lastTick = event.tick;
        replay.begin(event);
        if ('after' in event) {
          const tally = replay.apply(event.ops);
          expect(event.after).toEqual(tally);
        }
      }
      const settleEvent = result.ledger.at(-1)!;
      expect(settleEvent.kind).toBe('settle');
      expect(result.settlement).toEqual(settle(replay.total(), result.settlement.taxMilli));
    }
  });

  it('flips gravity with the face: rising discs land on top, falling ones below', () => {
    let top = 0;
    for (const result of sample) {
      const initial = new Map<number, Face>();
      const flips = new Map<number, number>();
      for (const e of result.ledger) {
        if (e.kind === 'launch') initial.set(e.discId, e.face);
        if (e.kind === 'split') initial.set(e.twinId, e.twinFace);
        if (e.kind === 'cross' || e.kind === 'gateFlip')
          flips.set(e.discId, (flips.get(e.discId) ?? 0) + 1);
        if (e.kind === 'bin') {
          // Face = (birth face + physical crossings + gate flips) mod 2 (GDD §4).
          expect(e.face).toBe(((initial.get(e.discId)! + (flips.get(e.discId) ?? 0)) % 2) as Face);
          expect(e.row).toBe(e.face === 1 ? 'top' : 'bottom');
          if (e.row === 'top') top++;
        }
      }
      expect(result.ledger.filter((e) => e.kind === 'bin')).toHaveLength(result.stats.discs);
    }
    expect(top).toBeGreaterThan(0);
  });

  it('enforces pulse limits: no chains, no cash, twins only from direct contact', () => {
    let pulses = 0;
    let splits = 0;
    for (const result of sample) {
      result.ledger.forEach((e, i) => {
        if (e.kind === 'pulse') {
          pulses++;
          expect(e.cash).toBe(0);
          const source = result.ledger
            .slice(0, i)
            .findLast((p) => p.kind === 'contact' || p.kind === 'pulse');
          // The nearest preceding contact-or-pulse chain starts at a direct contact on the source.
          const origin = result.ledger
            .slice(0, i)
            .findLast((p) => p.kind === 'contact' && p.tick === e.tick && p.discId === e.discId);
          expect(source).toBeDefined();
          expect(origin && origin.kind === 'contact' && origin.pegId).toBe(e.sourcePegId);
        }
        if (e.kind === 'split') {
          splits++;
          const next = result.ledger[i + 1];
          const fromRelic =
            next?.kind === 'relic' && (next.relic === 'prismCascade' || next.relic === 'binEcho');
          if (!fromRelic) {
            const contact = result.ledger.slice(0, i).findLast((p) => p.kind === 'contact');
            expect(contact && contact.kind === 'contact' && contact.pegId).toBe(e.pegId);
            expect(contact && contact.kind === 'contact' && contact.part).toBe('splitterPrism');
          }
        }
      });
      expect(result.stats.discs).toBeLessThanOrEqual(1 + 6 * 2);
    }
    expect(pulses).toBeGreaterThan(0);
    expect(splits).toBeGreaterThan(0);
  });

  it('releases a Stitch only after a charge and a physical crossing', () => {
    let releases = 0;
    for (const result of sample) {
      result.ledger.forEach((e, i) => {
        if (e.kind !== 'stitchRelease') return;
        releases++;
        const before = result.ledger.slice(0, i);
        const charge = before.findLast((p) => p.kind === 'stitchCharge' && p.discId === e.discId);
        expect(charge && charge.kind === 'stitchCharge' && charge.pegId).toBe(e.partnerPegId);
        const chargeIndex = before.lastIndexOf(charge!);
        expect(
          before.slice(chargeIndex).some((p) => p.kind === 'cross' && p.discId === e.discId),
        ).toBe(true);
      });
    }
    expect(releases).toBeGreaterThan(0);
  });

  it('Parity Audit taxes drops without a physical crossing, even if an Inverter flipped the disc', () => {
    const cabinet = STARTER_CABINET;
    const inverters = placementsFor(cabinet, [
      [0, 2, 'inverterGate'],
      [0, 3, 'inverterGate'],
      [1, 3, 'inverterGate'],
    ]);
    const results = Array.from({ length: 200 }, (_, s) =>
      simulateDrop({
        cabinet,
        placements: inverters,
        roundRule: 'parityAudit',
        x: chuteX(cabinet, 2 + (s % 2)),
        seed: s,
      }),
    );
    const inverterOnly = results.filter(
      (r) => r.stats.gateFlips > 0 && r.stats.physicalCrossings === 0,
    );
    // Edge drops always cross the seam.
    const crossed = Array.from({ length: 50 }, (_, s) =>
      simulateDrop({
        cabinet,
        placements: inverters,
        roundRule: 'parityAudit',
        x: chuteX(cabinet, 0),
        seed: s,
      }),
    ).filter((r) => r.stats.physicalCrossings > 0);
    expect(inverterOnly.length).toBeGreaterThan(0);
    expect(crossed.length).toBeGreaterThan(0);
    for (const r of inverterOnly) expect(r.settlement.taxMilli).toBe(500);
    for (const r of crossed) {
      expect(r.stats.physicalCrossings).toBeGreaterThan(0);
      expect(r.settlement.taxMilli).toBe(1000);
    }
  });

  it('One-Sided Pegs are open to cobalt and solid to vermilion', () => {
    const cabinet = STARTER_CABINET;
    const pegs = buildPegs(cabinet);
    const lastRow = Math.max(...pegs.map((p) => p.row));
    const run = (placements: Map<number, PartId>, chute: number) =>
      Array.from({ length: 60 }, (_, s) =>
        simulateDrop({
          cabinet,
          placements,
          x: chuteX(cabinet, chute),
          seed: deriveSeed(s, 'drop', 1, 0),
        }),
      );
    // Open everywhere: a middle drop that never reaches a rail falls straight through, scoring
    // each peg once on the way and bouncing off none of them.
    const open = new Map(pegs.map((peg) => [peg.id, 'oneSidedPeg' as PartId]));
    const straight = run(open, 2).filter((r) => r.stats.physicalCrossings === 0);
    expect(straight.length).toBeGreaterThan(0);
    for (const r of straight) {
      const track = r.tracks[0]!;
      // No bounce: the disc never moves against its gravity.
      for (let i = 1; i < track.ys.length; i++)
        expect(track.ys[i]!).toBeGreaterThan(track.ys[i - 1]!);
      const passes = r.ledger.filter((e) => e.kind === 'contact');
      expect(new Set(passes.map((e) => e.kind === 'contact' && e.pegId)).size).toBe(passes.length);
    }
    // Inverters along the bottom turn a cobalt disc vermilion, and it rises into the pegs above.
    const inverted = new Map(
      pegs.map((peg) => [peg.id, (peg.row === lastRow ? 'inverterGate' : 'oneSidedPeg') as PartId]),
    );
    const { passChips, multMilli } = PARTS.oneSidedPeg.params;
    const hits = { passes: 0, bounces: 0 };
    for (const result of [...run(inverted, 2), ...run(inverted, 3)]) {
      const replay = new ScoreReplay();
      const uses = new Map<number, number>();
      for (const e of result.ledger) {
        const before = replay.begin(e);
        if ('ops' in e) replay.apply(e.ops);
        if (e.kind !== 'contact' || e.part !== 'oneSidedPeg') continue;
        if (e.face === 0) {
          expect(e.ops).toEqual([{ kind: 'addChips', chips: passChips }]);
          hits.passes++;
        } else {
          const n = uses.get(e.pegId) ?? 0;
          const milli =
            n < 3
              ? Math.max(multMilli, Math.round((before.multMilli * multMilli) / 20_000))
              : multMilli;
          if (milli > multMilli) uses.set(e.pegId, n + 1);
          expect(e.ops).toEqual([{ kind: 'addMult', milli }]);
          hits.bounces++;
        }
      }
    }
    expect(hits.passes).toBeGreaterThan(0);
    expect(hits.bounces).toBeGreaterThan(0);
  });

  it('reproduces the prototype when gravity always points down', () => {
    const placements = starterPlacements(PROTOTYPE_CABINET);
    const rate = (chute: number) => {
      const rs = Array.from({ length: 300 }, (_, s) =>
        simulateDrop({
          cabinet: PROTOTYPE_CABINET,
          placements,
          x: chuteX(PROTOTYPE_CABINET, chute),
          seed: deriveSeed(s, 'drop', 1, 0),
        }),
      );
      for (const r of rs) expect(r.stats.landedTop).toBe(0);
      return rs.filter((r) => r.stats.physicalCrossings > 0).length / rs.length;
    };
    // Prototype (GDD §2): edge chutes 100%, chutes 3-4 about 40%.
    expect(rate(0)).toBeGreaterThan(0.95);
    expect(rate(2)).toBeGreaterThan(0.3);
    expect(rate(2)).toBeLessThan(0.55);
  });

  it.each([
    ['splitterPrism', 'contacts'],
    ['springCup', 'time'],
  ] as const)('settles every disc once when %s reaches the %s cap', (part, reason) => {
    const cabinet = STARTER_CABINET;
    const result = simulateDrop({
      cabinet,
      placements: new Map(buildPegs(cabinet).map((peg) => [peg.id, part])),
      x: chuteX(cabinet, 0),
      discs: 6,
      seed: 0,
    });
    expect(result.ledger.filter((e) => e.kind === 'cap')).toEqual([
      { kind: 'cap', reason, tick: result.ticks },
    ]);
    if (reason === 'contacts') {
      expect(result.stats.contacts).toBe(800);
      expect(result.ticks).toBeLessThanOrEqual(60 * PHYSICS.tickHz);
    } else {
      expect(result.ticks).toBe(60 * PHYSICS.tickHz + 1);
      expect(result.stats.contacts).toBeLessThan(800);
    }
    const landed = result.ledger.filter((e) => e.kind === 'bin').map((e) => e.discId);
    expect(landed.length).toBe(result.tracks.length);
    expect(new Set(landed)).toEqual(new Set(result.tracks.map((track) => track.discId)));
    expect(result.ledger.filter((e) => e.kind === 'settle')).toHaveLength(1);
  });
});

const GOLDEN = {
  plain: [2506, 983, 43],
  crowded: [10451878, 2167, 703],
};
