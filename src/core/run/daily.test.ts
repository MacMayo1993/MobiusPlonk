import { describe, expect, it } from 'vitest';
import { STARTER_CABINET } from '../cabinet.ts';
import { DAILY, DAILY_PEGS } from '../content/daily.ts';
import { ROUNDS } from '../content/contract.ts';
import { pegPairs } from '../rules/synergies.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { dailyBoard, dailyRun } from './daily.ts';
import { placementMap, runQuota } from './state.ts';
import { step } from './step.ts';
import { visitorFor } from './visitors.ts';

const days = Array.from({ length: 200 }, (_, i) => i + 1);

describe('the daily board', () => {
  it('is the same every time and differs by day', () => {
    expect(dailyRun(5)).toEqual(dailyRun(5));
    expect(new Set(days.map((d) => JSON.stringify(dailyBoard(d)))).size).toBe(days.length);
  });

  it('always has a full board, a working combination and no visitor or boss', () => {
    for (const day of days) {
      const run = dailyBoard(day);
      expect(pegPairs(STARTER_CABINET, placementMap(run.placements)).length).toBeGreaterThan(0);
      expect(run.placements.length).toBeGreaterThanOrEqual(DAILY.pegs + 2);
      const taken = new Set(run.placements.map((p) => p.pegId));
      expect(run.hazards.some((h) => taken.has(h.pegId))).toBe(false);
      expect(visitorFor(run.seed, run.round)).toBeNull();
      expect(ROUNDS[run.round - 1]!.boss).toBeUndefined();
      expect(run.dropsLeft).toBe(DAILY.drops);
      expect(new Set(run.relics).size).toBe(run.relics.length);
    }
    expect(new Set(DAILY_PEGS).size).toBe(DAILY_PEGS.length);
  });

  it('plays every drop, passing the goal or not, then finishes', () => {
    const easy = dailyRun(3);
    let run = { ...easy, daily: { day: 3, goal: 1 } };
    const outcomes = [];
    for (let i = 0; i < DAILY.drops; i++) {
      const result = step(run, { type: 'launch', at: 500 });
      outcomes.push(result.outcome);
      expect(result.seals).toBeUndefined();
      run = result.state as typeof run;
      expect(decodeRun(encodeRun(run))).toEqual(run);
    }
    expect(outcomes).toEqual(['continue', 'continue', 'finished']);
    expect(run.phase).toBe('lost');
    expect(runQuota(easy)).toBe(easy.daily!.goal);
  });
});
