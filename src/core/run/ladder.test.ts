import { describe, expect, it } from 'vitest';
import { cabinetById } from '../cabinet.ts';
import { ECONOMY } from '../content/contract.ts';
import { isRung, LADDER, LADDER_RULES, termsOf, TOP_RUNG } from '../content/ladder.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { planHazards } from './hazards.ts';
import { overkill } from './overkill.ts';
import { runQuota, stageDrops, startContract, type RunState } from './state.ts';
import { step } from './step.ts';

const cab = cabinetById('starter')!;
const at = (rung: number, seed = 13): RunState => startContract(seed, cab, undefined, rung);
/** The last drop of a level, with the goal already met. */
const clearing = (rung: number): RunState => ({
  ...at(rung),
  round: 2,
  roundsCleared: 1,
  stage: 3,
  dropsLeft: 1,
  dropIndex: stageDrops({ ...at(rung), stage: 3 }) - 1,
  roundScore: 1e6,
});

describe('the difficulty ladder', () => {
  it('leaves the first step exactly as a run without one', () => {
    const plain = startContract(13, cab);
    expect(at(1)).toEqual(plain);
    expect(plain.rung).toBeUndefined();
    expect(plain.hazards).toEqual([]);
    expect(termsOf()).toEqual({
      columns: false,
      payCut: 0,
      hazardsEarly: 0,
      goalFactorMilli: 1000,
      closingCut: 0,
    });
  });

  it('adds one rule a step and keeps the ones below', () => {
    const changed = LADDER.map((_, i) => {
      const terms = Object.entries(termsOf(i + 1));
      const plain = termsOf(1) as Record<string, unknown>;
      return terms.filter(([key, value]) => value !== plain[key]).map(([key]) => key);
    });
    changed.forEach((keys, i) => {
      expect(keys).toHaveLength(i);
      if (i) expect(keys).toEqual(expect.arrayContaining(changed[i - 1]!));
    });
    expect([0, 1.5, TOP_RUNG + 1, '2', null].some(isRung)).toBe(false);
  });

  it('pays less for clearing a level from step 3', () => {
    const pay = (rung: number) => step(clearing(rung), { type: 'launch', at: 40 }).state.workshop!;
    expect(pay(2).pay - pay(3).pay).toBe(LADDER_RULES.purse.cut);
    expect(pay(3).pay).toBeGreaterThanOrEqual(ECONOMY.clearCash - LADDER_RULES.purse.cut);
  });

  it('brings each hazard forward one level from step 4, starting with level 1', () => {
    const first = at(4);
    expect(first.hazards).toEqual(planHazards(2, cab, first.placements).hazards);
    expect(first.hazards).toHaveLength(1);
    const early = planHazards(3, cab, first.placements, 1);
    expect(early.hazards).toEqual(planHazards(4, cab, first.placements).hazards);
    const before = planHazards(3, cab, first.placements).hazards.map((h) => h.pegId);
    expect(early.hazards.filter((h) => !before.includes(h.pegId))).toEqual([early.addition]);
  });

  it('raises every goal from step 5, and Overkill with it', () => {
    for (const stage of [1, 2, 3] as const) {
      const low = { ...at(4), stage };
      const high = { ...at(5), stage };
      expect(runQuota(high) / runQuota(low)).toBeCloseTo(1.2, 1);
    }
    const score = runQuota({ ...clearing(4) }) * 2;
    expect(overkill({ ...clearing(5), roundScore: score })).not.toEqual(
      overkill({ ...clearing(4), roundScore: score }),
    );
  });

  it('takes a drop from Closing alone on step 6', () => {
    const drops = (rung: number) =>
      ([1, 2, 3] as const).map((stage) => stageDrops({ ...at(rung), stage }));
    expect(drops(5)).toEqual([2, 3, 4]);
    expect(drops(6)).toEqual([2, 3, 3]);
  });

  it('saves and loads every step on every board, and reads old Hard Closing saves as step 2', () => {
    for (const id of ['starter', 'cylinder', 'klein'])
      for (let rung = 1; rung <= TOP_RUNG; rung++) {
        const run = startContract(13, cabinetById(id), undefined, rung);
        expect(decodeRun(encodeRun(run))).toEqual(run);
      }
    const saved = { ...at(1), hardClosing: true } as RunState;
    expect(decodeRun(encodeRun(saved))).toEqual(at(2));
    expect(decodeRun(encodeRun({ ...at(1), rung: TOP_RUNG + 1 }))).toBeNull();
    const columns = { round: 10, roundsCleared: 9, stage: 3 as const, closingColumns: [1] };
    expect(decodeRun(encodeRun({ ...at(1), ...columns }))).toBeNull();
  });
});
