import { describe, expect, it } from 'vitest';
import { buildPegs, chuteX, pegContactDistance, STARTER_CABINET, type Peg } from '../cabinet.ts';
import type { HazardId } from '../content/hazards.ts';
import { HAZARDS } from '../content/hazards.ts';
import { PARTS, type PartId } from '../content/parts.ts';
import { PHYSICS } from '../content/physics.ts';
import type { DropResult, LedgerEvent } from '../events.ts';
import type { Facing } from '../facing.ts';
import { hazardDrain } from '../rules/hazards.ts';
import { deriveSeed } from '../rng.ts';
import { ScoreReplay } from '../scoreTrace.ts';
import { applyOps, settle, START_TALLY } from '../scoring.ts';
import { simulateDrop, type DropInput } from './simulateDrop.ts';

const cabinet = STARTER_CABINET;
const pegs = buildPegs(cabinet);
const pegAt = (row: number, col: number): Peg => pegs.find((p) => p.row === row && p.col === col)!;

const drops = (input: Omit<DropInput, 'seed'>, n = 80): DropResult[] =>
  Array.from({ length: n }, (_, s) =>
    simulateDrop({ ...input, seed: deriveSeed(s, 'drop', 1, 0) }),
  );

const events = <K extends LedgerEvent['kind']>(r: DropResult, kind: K) =>
  r.ledger.filter((e): e is Extract<LedgerEvent, { kind: K }> => e.kind === kind);

describe('Vane Magnet', () => {
  // A magnet in the middle of row 3, under a middle drop.
  const magnet = pegAt(3, 3);
  const placements = new Map<number, PartId>([[magnet.id, 'vaneMagnet']]);

  it('bends discs passing through the cone toward itself', () => {
    // Same seeds with and without the magnet: until the disc reaches its field the drops match.
    const near = (input: Omit<DropInput, 'seed'>) =>
      drops(input, 80).reduce((sum, r) => {
        const track = r.tracks[0]!;
        const i = track.ys.findIndex((y) => y > magnet.y - 5);
        return i < 0 ? sum : sum + Math.abs(track.xs[i]! - magnet.x);
      }, 0);
    const x = magnet.x - 60;
    const facingLeft = { cabinet, placements, facing: new Map([[magnet.id, 6 as Facing]]), x };
    const facingRight = { cabinet, placements, facing: new Map([[magnet.id, 2 as Facing]]), x };
    // Discs on its left come closer when the cone opens left than when it opens right.
    expect(near(facingLeft)).toBeLessThan(near(facingRight));
    expect(near(facingLeft)).toBeLessThan(near({ cabinet, placements: new Map(), x }));
  });

  it('kicks a disc along its arrow on contact', () => {
    const results = drops({ cabinet, placements, facing: new Map([[magnet.id, 4]]), x: magnet.x });
    const hits = results.flatMap((r) => events(r, 'contact').filter((e) => e.pegId === magnet.id));
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      expect(hit.ops).toEqual([{ kind: 'addChips', chips: PARTS.vaneMagnet.params.chips }]);
    }
  });
});

describe('Seam Magnet', () => {
  it('pulls passing discs inside its inward cone toward the magnet even when dropped off-centre', () => {
    const magnet = pegAt(3, 0); // left outer edge: cone opens inward (+x)
    const offX = magnet.x + 70; // well inside the inward cone, not aimed directly at the peg
    const plain = drops({ cabinet, placements: new Map(), x: offX }, 40);
    const withMagnet = drops(
      { cabinet, placements: new Map([[magnet.id, 'seamMagnet']]), x: offX },
      40,
    );
    const hitsOn = (list: DropResult[]): number =>
      list.filter((r) => events(r, 'contact').some((e) => e.pegId === magnet.id)).length;
    const leftCrossings = (list: DropResult[]): number =>
      list.filter((r) => events(r, 'cross').some((e) => e.from === 'left')).length;
    expect(hitsOn(withMagnet)).toBeGreaterThan(hitsOn(plain));
    expect(leftCrossings(withMagnet)).toBeGreaterThan(leftCrossings(plain));
  });
});

// Same off-centre entries on the opening side of each field. Count distinct drops that
// reach the peg so repeated contacts from a trapped disc cannot inflate the result.
it.each(['seamMagnet', 'vaneMagnet'] as const)(
  '%s attracts near misses and releases the chip',
  (part) => {
    const magnet = pegAt(2, 2);
    const placements = new Map([[magnet.id, part]]);
    const facing = new Map([[magnet.id, 2 as Facing]]);
    let hits = 0;
    let capped = 0;
    for (let seed = 0; seed < 240; seed++) {
      const result = simulateDrop({
        cabinet,
        placements,
        facing,
        x: magnet.x + 35 + (seed % 51),
        seed: deriveSeed(seed, 'drop', 1, 0),
      });
      if (events(result, 'contact').some((hit) => hit.pegId === magnet.id)) hits++;
      if (events(result, 'cap').length) capped++;
    }
    expect(hits).toBeGreaterThan(160);
    expect(capped).toBeLessThan(12);
  },
);

describe('Black Hole', () => {
  const hole = pegAt(2, 2);
  const placements = new Map<number, PartId>([[hole.id, 'blackHole']]);
  const results = drops({ cabinet, placements, x: hole.x }, 60);
  const { multMilli, touchChips, orbitTicks } = PARTS.blackHole.params;

  it('speeds up a ranked orbit and lets a PLONKed hole catch the same returning disc again', () => {
    const simulate = (rank: number) =>
      simulateDrop({ cabinet, placements, seed: 23, x: hole.x, ranks: [{ pegId: hole.id, rank }] });
    const distanceTurned = (result: DropResult) => {
      const tick = events(result, 'contact').find((e) => e.pegId === hole.id)!.tick;
      const t = result.tracks[0]!;
      const dx = t.xs[tick + 1]! - t.xs[tick]!;
      const dy = t.ys[tick + 1]! - t.ys[tick]!;
      return Math.sqrt(dx * dx + dy * dy);
    };
    expect(distanceTurned(simulate(1)) / distanceTurned(simulate(0))).toBeCloseTo(1.1, 2);
    const maxed = simulate(3);
    expect(events(maxed, 'fling').length).toBeGreaterThan(1);
    expect(
      events(maxed, 'fling')[0]!.tick -
        events(maxed, 'contact').find((e) => e.pegId === hole.id)!.tick,
    ).toBe(2 * orbitTicks);
    expect(events(simulate(0), 'fling')).toHaveLength(1);
  });

  it('catches a disc that reaches it, whips it round and flings it out once', () => {
    let caught = 0;
    for (const r of results) {
      const contacts = events(r, 'contact').filter((e) => e.pegId === hole.id);
      const flings = events(r, 'fling');
      if (contacts.length === 0) continue;
      caught++;
      // The first reach is the capture (+mult); any later touch by that disc is a plain one.
      expect(contacts[0]!.ops).toEqual([{ kind: 'addMult', milli: multMilli }]);
      for (const later of contacts.slice(1)) {
        expect(later.ops).toEqual([{ kind: 'addChips', chips: touchChips }]);
      }
      expect(flings).toHaveLength(1);
      expect(flings[0]!.tick - contacts[0]!.tick).toBe(orbitTicks);
      // On the orbit, the disc keeps its distance from the hole.
      const track = r.tracks[0]!;
      const radius = pegContactDistance(cabinet) + PHYSICS.separationSlop;
      for (let t = contacts[0]!.tick; t < flings[0]!.tick; t++) {
        const i = t - track.startTick;
        const d = Math.sqrt((track.xs[i]! - hole.x) ** 2 + (track.ys[i]! - hole.y) ** 2);
        expect(Math.abs(d - radius)).toBeLessThan(0.01);
      }
      // It leaves fast.
      const i = flings[0]!.tick - track.startTick;
      const step = Math.sqrt(
        (track.xs[i + 1]! - track.xs[i]!) ** 2 + (track.ys[i + 1]! - track.ys[i]!) ** 2,
      );
      expect(step).toBeGreaterThan(3);
    }
    // Its pull brings in a good share of the drops aimed at it.
    expect(caught).toBeGreaterThan(results.length / 4);
  });
});

describe('hazards', () => {
  const run = (hazard: HazardId, row: number, col: number, n = 60) => {
    const peg = pegAt(row, col);
    return {
      peg,
      results: drops(
        { cabinet, placements: new Map(), hazards: new Map([[peg.id, hazard]]), x: peg.x },
        n,
      ),
    };
  };

  it('a Rift costs nothing on touch and ejects the same disc through the seam to a bin', () => {
    const { peg, results } = run('rift', 2, 2);
    let captures = 0;
    for (const r of results) {
      const eject = events(r, 'eject');
      if (eject.length === 0) continue;
      captures++;
      const hit = events(r, 'contact').find((e) => e.pegId === peg.id)!;
      expect(hit.hazard).toBe('rift');
      expect(hit.part).toBeNull();
      expect(hit.ops).toEqual([]);
      expect(eject).toHaveLength(1);
      const capture = eject[0]!;
      const track = r.tracks[0]!;
      const [spell] = track.negadisc!;
      expect(spell!.from).toBe(capture.tick);
      expect(track.xs[capture.tick]).toBeCloseTo(peg.x, 4);
      expect(track.ys[capture.tick]).toBeCloseTo(peg.y, 4);
      // The spell runs a fixed time from the crossing back in, wherever the dive began.
      const back = events(r, 'cross').find((e) => e.tick > capture.tick && e.negadisc)!;
      expect(spell!.until).toBe(back.tick + HAZARDS.rift.params.negaTicks);
      expect(events(r, 'bin')).toHaveLength(1);
      expect(events(r, 'bin')[0]!.discId).toBe(capture.discId);
    }
    expect(captures).toBeGreaterThan(results.length / 4);
  });

  it('turns only the ejecta’s scores during its spell into losses on its own tally', () => {
    const peg = pegAt(2, 2);
    const r = simulateDrop({
      cabinet,
      placements: new Map(),
      hazards: new Map([[peg.id, 'rift']]),
      x: peg.x,
      seed: 1,
      discs: 2,
    });
    const [capture] = events(r, 'eject');
    expect(capture).toBeDefined();
    const dark = r.tracks.filter((t) => t.negadisc !== undefined);
    expect(dark).toHaveLength(1);
    const spell = dark[0]!.negadisc![0]!;
    const replay = new ScoreReplay();
    let darkScores = 0;
    for (const event of r.ledger) {
      replay.begin(event);
      if (!('after' in event)) continue;
      expect(replay.apply(event.ops)).toEqual(event.after);
      const inSpell =
        event.discId === capture!.discId && event.tick >= spell.from && event.tick < spell.until;
      if (!inSpell) continue;
      darkScores += event.ops.length;
      for (const op of event.ops) {
        if (op.kind === 'addChips') expect(op.chips).toBeLessThanOrEqual(0);
        if (op.kind === 'addMult') expect(op.milli).toBeLessThanOrEqual(0);
        if (op.kind === 'mulMult') expect(op.factorMilli).toBeLessThanOrEqual(1000);
      }
    }
    expect(darkScores).toBeGreaterThan(0);
    expect(events(r, 'bin')).toHaveLength(2);
    const tally = replay.total();
    expect(r.finalTally).toEqual(tally);
    expect(r.settlement.payout).toBe(settle(tally).payout);
    // A Rift can cost a drop its points, never take it below zero.
    expect(r.settlement.payout).toBeGreaterThanOrEqual(0);
  });
  it('gives a splitter twin born from a negadisc the rest of its parent’s spell', () => {
    const peg = pegAt(2, 2);
    const r = simulateDrop({
      cabinet,
      placements: new Map([[pegAt(2, 5).id, 'splitterPrism']]),
      hazards: new Map([[peg.id, 'rift']]),
      x: peg.x,
      seed: 2,
    });
    const twin = r.tracks[1]!;
    const parent = r.tracks[0]!.negadisc!.at(-1)!;
    // The twin is dark from birth until its parent's spell ends.
    expect(twin.negadisc?.[0]).toEqual({ from: twin.startTick, until: parent.until });
    expect(twin.startTick).toBeGreaterThan(parent.from);
    expect(events(r, 'bin')).toHaveLength(2);
  });

  it('Rust and Leech Pegs take chips and multiplier, never below zero', () => {
    for (const [hazard, op] of [
      ['rustPeg', { kind: 'addChips', chips: HAZARDS.rustPeg.params.chips }],
      ['leechPeg', { kind: 'addMult', milli: HAZARDS.leechPeg.params.multMilli }],
    ] as const) {
      const { peg, results } = run(hazard, 1, 3);
      const hits = results.flatMap((r) => events(r, 'contact').filter((e) => e.pegId === peg.id));
      expect(hits.length).toBeGreaterThan(0);
      for (const hit of hits) {
        expect(hit.hazard).toBe(hazard);
        expect(hit.ops).toEqual([op]);
        expect(hit.after.chips).toBeGreaterThanOrEqual(0);
        expect(hit.after.multMilli).toBeGreaterThanOrEqual(0);
      }
    }
    expect(applyOps(START_TALLY, [{ kind: 'addChips', chips: -20 }]).chips).toBe(0);
    expect(applyOps(START_TALLY, [{ kind: 'addMult', milli: -1300 }]).multMilli).toBe(0);
  });

  it('adds a second drain only on the excess, with each portion rounded separately', () => {
    expect(hazardDrain(500, 500, 2)).toBe(0);
    expect(hazardDrain(510, 500, 2)).toBe(2);
    expect(hazardDrain(1500, 500, 10)).toBe(650);
    expect(hazardDrain(10000, 10000, 6)).toBe(1000);
    expect(hazardDrain(25000, 10000, 10)).toBe(10500);
    expect(hazardDrain(502, 500, 6)).toBe(50);
  });

  it('scales late Rust and Leech losses against the tally before the hit and caps the rate in Endless', () => {
    const hazards = new Map(
      pegs
        .filter((p) => p.row === 2)
        .map((p) => [p.id, (p.col % 2 ? 'leechPeg' : 'rustPeg') as HazardId]),
    );
    for (const [cleared, rate] of [
      [4, 0],
      [5, 0.1],
      [7, 0.2],
      [9, 0.3],
      [20, 0.3],
    ] as const) {
      const seen = new Set<string>();
      for (const result of drops(
        { cabinet, placements: new Map(), x: cabinet.width / 2, hazards, roundsCleared: cleared },
        32,
      )) {
        let tally = START_TALLY;
        for (const e of result.ledger) {
          if (!('ops' in e)) continue;
          if (e.kind === 'contact' && e.hazard) {
            const rust = e.hazard === 'rustPeg';
            seen.add(e.hazard);
            expect(e.ops).toEqual([
              rust
                ? {
                    kind: 'addChips',
                    chips:
                      -20 -
                      Math.round(tally.chips * rate) -
                      Math.round(Math.max(0, tally.chips - 500) * 0.2),
                  }
                : {
                    kind: 'addMult',
                    milli:
                      -300 -
                      Math.round(tally.multMilli * rate) -
                      Math.round(Math.max(0, tally.multMilli - 10000) * 0.2),
                  },
            ]);
          }
          tally = e.after;
        }
      }
      expect(seen.size).toBe(2);
    }
  });
  it('a hazard is not pulsed and gives way to a part on the same peg', () => {
    const bell = pegAt(2, 2);
    const next = pegAt(2, 3);
    const results = drops({
      cabinet,
      placements: new Map([[bell.id, 'chainBell']]),
      hazards: new Map([
        [next.id, 'leechPeg'],
        [bell.id, 'rift'],
      ]),
      x: bell.x,
    });
    for (const r of results) {
      expect(events(r, 'pulse').some((e) => e.pegId === next.id)).toBe(false);
      expect(events(r, 'eject')).toHaveLength(0);
    }
  });
});

describe('negadisc dive', () => {
  it('dives to the nearer rail and through the twist before it touches anything', () => {
    for (const chute of [0, 2, 3, 5]) {
      const x = chuteX(cabinet, chute);
      for (const r of drops({ cabinet, placements: new Map(), x, dive: true, discs: 2 }, 20)) {
        const launches = events(r, 'launch');
        expect(launches.every((e) => e.dive === true)).toBe(true);
        const firsts = new Map<number, LedgerEvent>();
        for (const e of r.ledger) {
          if (e.kind === 'launch' || !('discId' in e) || firsts.has(e.discId)) continue;
          firsts.set(e.discId, e);
        }
        for (const id of [0, 1]) {
          const first = firsts.get(id)!;
          expect(first.kind).toBe('cross');
          if (first.kind === 'cross')
            expect(first.from).toBe(x * 2 < cabinet.width ? 'left' : 'right');
        }
      }
    }
  });

  it('plays without a dive by default', () => {
    const [r] = drops({ cabinet, placements: new Map(), x: chuteX(cabinet, 2) }, 1);
    expect(events(r!, 'launch')[0]!.dive).toBeUndefined();
  });
});
