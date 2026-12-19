import { expect, it } from 'vitest';
import {
  startContract,
  step,
  clearRewards,
  endlessProgress,
  encodeRun,
  decodeRun,
  prizePegs,
  ROUNDS,
  stageQuota,
  roundInfo,
  SAVANT_IDS,
  type Command,
  type RunState,
} from '../index.ts';

const launch = { type: 'launch', at: 450 } as const;
function winning(depth: number, multiple = 1) {
  const round = ROUNDS.length + depth;
  const quota = stageQuota(roundInfo(round, 3).quota, round, 3);
  return {
    ...startContract(3),
    stage: 3 as const,
    round,
    roundsCleared: round - 1,
    won: true,
    roundScore: quota * multiple,
    cash: 50,
  };
}
function resume(run: RunState, command: Command) {
  const result = step(run, command);
  expect(result.rejected).toBeUndefined();
  const loaded = decodeRun(encodeRun(result.state));
  expect(loaded).toEqual(result.state);
  if (command.type !== 'launch') expect(result.seals).toBeUndefined();
  return loaded!;
}
it('tracks the boss cadence, raises the floor once per cycle and caps the carry', () => {
  expect(endlessProgress(ROUNDS.length)).toBeNull();
  const cycle = (index: number) =>
    Array.from({ length: 5 }, (_, i) => endlessProgress(ROUNDS.length + index * 5 + i + 1)!.seals);
  expect(cycle(0)).toEqual([3, 4, 5, 6, 10]);
  expect(cycle(1)).toEqual([4, 5, 6, 7, 11]);
  expect(cycle(3)).toEqual([6, 7, 8, 9, 13]);
  expect(cycle(40)).toEqual(cycle(3));
  for (let depth = 1; depth <= 20; depth++) {
    const { round } = winning(depth);
    expect(!!roundInfo(round, 3).boss).toBe(endlessProgress(round)?.step === 5);
  }
});
it('awards only the Closing and pays a duplicate Overkill prize once', () => {
  for (const stage of [1, 2] as const) {
    const early = step({ ...winning(2), stage }, launch);
    expect(early.outcome).toBe('stage');
    expect(early.seals).toBeUndefined();
    expect(early.state.stats.endlessSeals).toBeUndefined();
  }
  const run = winning(2, 100);
  const clear = step(run, launch);
  expect(clear.seals).toBe(4 + 3 + 2);
  expect(clear.state.stats.endlessSeals).toBe(3);
  expect(clear.state.stats.overkillSeals).toBe(3);
  expect(clearRewards(clear.state).exchange).toBe(2);
  const upgraded = resume(clear.state, {
    type: 'upgradeCard',
    ability: 'mint',
    pegId: 21,
    rank: 0,
  });
  expect(upgraded.cash).toBe(clear.state.cash);
  expect(upgraded.workshop?.prizes?.upgrade).toBe(false);
  expect(resume(upgraded, { type: 'leaveWorkshop' }).stats.endlessSeals).toBe(3);
});
it('retains a standalone Rare Peg Pack through reload, placement and undo', () => {
  const shop = resume(winning(4), launch);
  expect(shop.workshop?.prizes).toEqual({ upgrade: false, pack: true, savant: false });
  const pick = { type: 'pickPrize', part: prizePegs(shop)[0]! } as const;
  const placed = resume(resume(shop, pick), { type: 'place', pegId: 0 });
  expect(placed.cash).toBe(shop.cash);
  expect(step(placed, pick).rejected).toBeTruthy();
  expect(resume(placed, { type: 'undo' }).workshop?.prizes?.pack).toBe(true);
});
it('saves a single Savant choice independently of Overkill, and preserves old saves', () => {
  const boss = resume(winning(5), launch);
  expect(boss.workshop?.prizes).toEqual({ upgrade: false, pack: false, savant: true });
  const claim = { type: 'claimSavant', relic: SAVANT_IDS[0]! } as const;
  const claimed = resume(boss, claim);
  expect(step(claimed, { ...claim, relic: SAVANT_IDS[1]! }).rejected).toBeTruthy();
  expect(resume(claimed, { type: 'undo' }).workshop?.prizes?.savant).toBe(true);
  const old = JSON.parse(encodeRun(boss));
  delete old.run.stats.endlessSeals;
  delete old.run.workshop.prizes;
  const restored = decodeRun(JSON.stringify(old))!;
  expect(restored.workshop?.prizes).toBeUndefined();
  expect(restored.stats.endlessSeals).toBeUndefined();
  old.run.stats.endlessSeals = -1;
  expect(decodeRun(JSON.stringify(old))).toBeNull();
});
