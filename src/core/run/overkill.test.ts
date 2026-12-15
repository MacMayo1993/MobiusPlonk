import { describe, expect, it } from 'vitest';
import {
  startContract,
  step,
  overkill,
  encodeRun,
  decodeRun,
  prizePegs,
  itemRarity,
  ROUNDS,
  stageQuota,
  roundInfo,
  SAVANT_IDS,
  sealsForRound,
  type Command,
  type RunState,
} from '../index.ts';

function act(run: RunState, ...commands: Command[]) {
  for (const command of commands) {
    const result = step(run, command);
    expect(result.rejected, command.type).toBeUndefined();
    expect(decodeRun(encodeRun(result.state)), command.type).toEqual(result.state);
    run = result.state;
  }
  return run;
}
const winning = (round = 1) => ({
  ...startContract(3),
  stage: 3 as const,
  round,
  roundScore: 1_000_000_000_000,
  cash: 50,
});
const launch = { type: 'launch' as const, at: 450 };
const shop = () => act(winning(), launch);
describe('Closing rewards', () => {
  it.each([
    [1, 0, false, false, false],
    [2, 1, false, false, false],
    [10, 3, false, false, false],
    [100, 3, true, false, false],
    [1000, 3, true, true, false],
    [1000000, 3, true, true, true],
  ] as const)(
    'pays once at %i× using the adjusted target',
    (multiple, seals, upgrade, pack, savant) => {
      const state = { ...winning(6), extraSockets: 4 };
      const quota = stageQuota(roundInfo(6, state.seed).quota, 6, 3, 4);
      expect(overkill({ ...state, roundScore: quota * multiple })).toEqual({
        multiple,
        seals,
        prizes: { upgrade, pack, savant },
      });
      expect(overkill({ ...state, roundScore: quota * multiple - 1 }).multiple).toBe(multiple - 1);
    },
  );
  it('leaves the first two stages alone and preserves the last reward into Endless', () => {
    for (const stage of [1, 2] as const) {
      const result = step({ ...winning(), stage }, launch);
      expect(result.outcome).toBe('stage');
      expect(result.seals).toBeUndefined();
    }
    const won = step(winning(ROUNDS.length), launch);
    expect(won.seals).toBe(sealsForRound(ROUNDS.length) + 3);
    expect(won.state.phase).toBe('won');
    const resumed = decodeRun(encodeRun(won.state))!;
    const endless = step(resumed, { type: 'continueEndless' });
    expect(endless.seals).toBeUndefined();
    expect(endless.state.workshop?.prizes?.savant).toBe(true);
    expect(endless.state.stats.overkillSeals).toBe(3);
    expect(act(endless.state, { type: 'leaveWorkshop' }).workshop).toBeNull();
  });
  it('keeps one separate pack through reroll, cancel, placement, undo and save', () => {
    const initial = shop();
    const options = prizePegs(initial);
    expect(new Set(options).size).toBe(3);
    for (const id of options)
      expect(['rare', 'epic', 'legendary']).toContain(itemRarity('part', id));
    const pick = { type: 'pickPrize' as const, part: options[0]! };
    const run = act(initial, pick, { type: 'cancelPlacement' }, { type: 'reroll' });
    expect(prizePegs(run)).toEqual(options);
    const placed = act(run, pick, { type: 'place', pegId: 0 });
    expect(placed.workshop?.prizes?.pack).toBe(false);
    expect(placed.cash).toBe(run.cash);
    expect(placed.workshop?.purchases).toBe(run.workshop?.purchases);
    expect(placed.workshop?.draftTaken).toBe(false);
    expect(step(placed, pick).rejected).toBeTruthy();
    expect(act(placed, { type: 'undo' }).workshop?.prizes?.pack).toBe(true);
    const pending = act(run, pick);
    const bad = JSON.parse(encodeRun(pending));
    bad.run.workshop.pending.part = 'mint';
    expect(decodeRun(JSON.stringify(bad))).toBeNull();
  });
  it('charges only subsequent upgrades, permits one Savant and restores both prizes on undo', () => {
    const run = shop();
    const choice = { type: 'claimSavant' as const, relic: SAVANT_IDS[0]! };
    const taken = act(run, choice);
    expect(taken.cash).toBe(run.cash);
    expect(step(taken, { ...choice, relic: SAVANT_IDS[1]! }).rejected).toBeTruthy();
    expect(step(run, { ...choice, relic: 'extraToken' }).rejected).toBeTruthy();
    const upgrade = { type: 'upgradeCard' as const, ability: 'mint' as const, pegId: 21, rank: 0 };
    const first = act(taken, upgrade);
    expect(first.cash).toBe(taken.cash);
    expect(first.workshop?.prizes?.upgrade).toBe(false);
    expect(act(first, { ...upgrade, rank: 1 }).cash).toBeLessThan(first.cash);
    expect(act(first, { type: 'undo' }, { type: 'undo' }).workshop?.prizes).toEqual(
      run.workshop?.prizes,
    );
    const bad = JSON.parse(encodeRun(first));
    bad.run.roundScore = 2000;
    expect(decodeRun(JSON.stringify(bad))).toBeNull();
  });
});
