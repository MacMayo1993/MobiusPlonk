import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  encounter,
  startContract,
  EMPTY_BOARD,
  simulateDrop,
  STARTER_CABINET as cabinet,
  traceDrop,
  TALLY_CAP,
  type ScoreOp,
} from '../index.ts';
import { HitScaling } from '../rules/hitScaling.ts';

const pegs = buildPegs(cabinet);
const input = { cabinet, x: pegs[2]!.x, seed: 1, crit: true, placements: new Map<number, never>() };
const reward = (...ops: ScoreOp[]) => ({ ops, scaled: false, repeatReduced: false });
const base = (chips: number): ScoreOp => ({ kind: 'addChips', chips });
const plus = (milli: number): ScoreOp => ({ kind: 'addMult', milli });
const factor = (factorMilli: number): ScoreOp => ({ kind: 'mulMult', factorMilli });
const rich = { chips: 1_000_000, multMilli: 1_000_000 };

describe('personal hit scaling', () => {
  it('keeps small awards intact, then scales each axis independently on three paid hits', () => {
    const chip = new HitScaling();
    const face = () => reward(base(8), plus(150));
    const low = face();
    chip.apply(low, { chips: 1000, multMilli: 20000 }, 1);
    expect(low).toEqual(face());
    for (let i = 0; i < 3; i++) {
      const hit = face();
      chip.apply(hit, rich, 1);
      expect(hit.ops).toEqual([base(8000), plus(7500)]);
    }
    const spent = face();
    chip.apply(spent, rich, 1);
    expect(spent).toEqual(face());
    const other = face();
    chip.apply(other, { ...rich, multMilli: 1000 }, 2);
    expect(other.ops).toEqual([base(8000), plus(150)]);
    const fresh = face();
    new HitScaling().apply(fresh, { ...rich, chips: 8 }, 1);
    expect(fresh.ops).toEqual([base(8), plus(7500)]);
  });

  it('bounds the extra amount and preserves the printed upgrade difference, losses and caps', () => {
    const hit = reward(base(80), base(120), base(-10), plus(-75), factor(500));
    new HitScaling().apply(hit, rich, 2);
    expect(hit.ops).toEqual([base(80000), base(80040), base(-10), plus(-75), factor(500)]);
    const capped = reward(base(8), plus(150));
    new HitScaling().apply(
      capped,
      { chips: TALLY_CAP.chips - 10, multMilli: TALLY_CAP.multMilli - 180 },
      2,
    );
    expect(capped.ops).toEqual([base(10), plus(180)]);
  });

  it('counts multiplier contacts separately by socket even on alternating routes', () => {
    const chip = new HitScaling();
    for (let i = 0; i < 4; i++) {
      for (const peg of [1, 2]) {
        const hit = reward(factor(2400), factor(2000));
        chip.apply(hit, rich, peg);
        expect(hit.ops).toEqual(
          i < 3 ? [factor(2400), factor(2000)] : [factor(1700), factor(1500)],
        );
        expect(hit.repeatReduced).toBe(i === 3);
      }
    }
    const gain = reward(base(8));
    chip.apply(gain, rich, 1);
    expect(gain.ops).toEqual([base(8000)]);
  });

  it('scales the plain and polished shares, then copies the resolved amount once for Fractal', () => {
    const drop = simulateDrop({
      ...input,
      relics: ['polarityPolish', 'rowLedger', 'columnLedger'],
      placements: new Map(pegs.filter((p) => p.id % 3 === 0).map((p) => [p.id, 'glassPeg'])),
      stamps: new Map(pegs.map((p) => [p.id, 'fractal'])),
    });
    const trace = traceDrop(drop);
    const frame = trace.events.find(
      ({ event: e }) => e.kind === 'contact' && !e.part && e.scaled && e.face === 1,
    )!;
    expect(frame.before.multMilli).toBe(131200);
    expect(frame.event).toMatchObject({
      ops: [plus(1968), base(1), base(2), plus(1968), base(1), base(2)],
      credits: [
        { index: 0, relic: 'polarityPolish', op: plus(984) },
        { index: 1, op: base(1) },
        { index: 2, op: base(2) },
      ],
    });
    expect(trace.tally).toEqual(drop.finalTally);
  });

  it.each(['abacusPeg', 'keystone'] as const)(
    'pays %s and each full ledger just once per chip',
    (part) => {
      const drop = simulateDrop({
        ...input,
        placements: new Map(pegs.map((p) => [p.id, part])),
        relics: ['rowLedger', 'columnLedger'],
        memory: {
          ...EMPTY_BOARD,
          pegs: Object.fromEntries(pegs.map((p) => [p.id, 44])),
          rowLedgerHits: Object.fromEntries(pegs.map((p) => [p.row, 29])),
          columnLedgerHits: Object.fromEntries(pegs.map((p) => [Math.round(p.x), 17])),
        },
      });
      for (const id of [0, 1]) {
        const bonuses = drop.ledger.filter(
          (e) => 'landingBonus' in e && e.discId === id && e.landingBonus,
        );
        expect(bonuses).toHaveLength(3);
        expect(bonuses).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ part, landingBonus: 500 }),
            expect.objectContaining({ relic: 'rowLedger', landingBonus: 250, structural: true }),
            expect.objectContaining({ relic: 'columnLedger', landingBonus: 250, structural: true }),
          ]),
        );
      }
      expect(traceDrop(drop).tally).toEqual(drop.finalTally);
    },
  );
  it('requires two real plain faces on the same chip and respects covered and negative drops', () => {
    const run = { ...input, x: 450, relics: ['polarityPolish'] as const };
    const bonuses = (d: ReturnType<typeof simulateDrop>) =>
      d.ledger.filter((e) => e.kind === 'relic' && e.relic === 'polarityPolish' && e.landingBonus);
    expect(
      bonuses(simulateDrop(run))
        .map((e) => 'discId' in e && e.discId)
        .sort(),
    ).toEqual([0, 1]);
    expect(bonuses(simulateDrop({ ...run, x: 175 }))).toHaveLength(0);
    expect(bonuses(simulateDrop({ ...run, dive: true, crit: false }))).toHaveLength(0);
    const covered = simulateDrop({
      ...run,
      encounter: { ...encounter(startContract(1), cabinet), covered: [0] },
    });
    expect(bonuses(covered)).toHaveLength(0);
  });
});
