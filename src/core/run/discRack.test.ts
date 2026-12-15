import { describe, expect, it } from 'vitest';
import {
  decodeRun,
  encodeRun,
  designRanks,
  rackOf,
  startContract,
  step,
  meterFor,
  type Command,
  type RunState,
} from '../index.ts';

function act(state: RunState, ...cmds: Command[]) {
  for (const cmd of cmds) {
    const res = step(state, cmd);
    expect(res.rejected, cmd.type).toBeUndefined();
    state = res.state;
  }
  return state;
}
function shop() {
  return act(
    { ...startContract(19), stage: 3, cash: 80, roundScore: 1_000_000 },
    { type: 'launch', at: 400 },
  );
}
const resume = (run: RunState) => decodeRun(encodeRun(run))!;

describe('PLONK rack', () => {
  it('holds three, switches for free and spends one copy per armed launch', () => {
    const full = act(
      shop(),
      { type: 'buyDisc', disc: 'flywheel' },
      { type: 'buyDisc', disc: 'loadedDie' },
      { type: 'buyDisc', disc: 'flywheel' },
    );
    expect(rackOf(full)).toEqual(['flywheel', 'loadedDie', 'flywheel']);
    expect(full.loadedDisc).toBeNull();
    expect(step(full, { type: 'buyDisc', disc: 'deadeye' }).state).toBe(full);
    expect(step(full, { type: 'armDisc', disc: 'deadeye' }).rejected).toBeTruthy();
    const loaded = act(
      resume(full),
      { type: 'armDisc', disc: 'loadedDie' },
      { type: 'leaveWorkshop' },
      { type: 'armDisc', disc: null },
    );
    const hold = act(loaded, { type: 'launch', at: 430 });
    expect(hold.discRack).toEqual(full.discRack);
    const armed = act(
      hold,
      { type: 'armDisc', disc: 'loadedDie' },
      { type: 'armDisc', disc: 'flywheel' },
    );
    const crit = meterFor(armed).zones.find((z) => z.kind === 'crit')!;
    const result = step(resume(armed), { type: 'launch', at: crit.from });
    expect(result.drop!.tracks.filter((t) => t.special).map((t) => t.special)).toEqual([
      'flywheel',
    ]);
    expect(result.state.loadedDisc).toBeNull();
    expect(resume(result.state).discRack).toEqual(['loadedDie', 'flywheel']);
  });
  it('keeps design ranks across duplicate copies, repurchases and saves, isolated to this run', () => {
    const stocked = act(
      shop(),
      { type: 'buyDisc', disc: 'honeycomb' },
      { type: 'buyDisc', disc: 'washer' },
      { type: 'upgradeCard', ability: 'honeycomb', rank: 0 },
      { type: 'upgradeCard', ability: 'honeycomb', rank: 1 },
      { type: 'armDisc', disc: 'honeycomb' },
      { type: 'upgradeCard', ability: 'honeycomb', rank: 2 },
    );
    expect(stocked.discRank).toBe(3);
    const undone = act(resume(stocked), { type: 'undo' });
    expect(undone.discRank).toBe(2);
    expect(undone.discRanks).toEqual({ honeycomb: 2 });
    const spent = act(stocked, { type: 'leaveWorkshop' }, { type: 'launch', at: 350 });
    expect(spent.discRack).toEqual(['washer']);
    expect(designRanks(spent)).toEqual({ honeycomb: 3 });
    expect(act(spent, { type: 'armDisc', disc: 'washer' }).discRank).toBe(0);
    const returned = act(
      { ...resume(spent), stage: 3, roundScore: 1_000_000 },
      { type: 'launch', at: 350 },
      { type: 'buyDisc', disc: 'honeycomb' },
      { type: 'armDisc', disc: 'honeycomb' },
    );
    expect(returned.discRank).toBe(3);
    expect(designRanks(startContract(19))).toEqual({});
  });
  it('preserves an old armed PLONK and its rank through a dark launch', () => {
    const old = resume({ ...startContract(4), loadedDisc: 'washer', discRank: 2 });
    const dark = step(old, { type: 'launch', at: 0 });
    expect(dark.drop!.tracks[0]!.special).toBeUndefined();
    expect(dark.state.loadedDisc).toBe('washer');
    const switched = act(
      resume(dark.state),
      { type: 'armDisc', disc: null },
      { type: 'armDisc', disc: 'washer' },
    );
    expect(switched.discRank).toBe(2);
    const spent = act(switched, { type: 'launch', at: 300 });
    expect(spent.discRanks).toEqual({ washer: 2 });
    expect(rackOf(spent)).toEqual([]);
  });
  it('rejects invalid rack entries, capacity, rank mismatches and tampered undo records', () => {
    const s = act(shop(), { type: 'buyDisc', disc: 'washer' });
    for (const bad of [
      { discRack: ['washer', 'washer', 'washer', 'washer'] },
      { discRack: ['mint'] },
      { loadedDisc: 'deadeye' },
      { discRanks: { washer: 4 } },
      { discRanks: { fake: 1 } },
      { loadedDisc: 'washer', discRank: 2, discRanks: { washer: 1 } },
    ]) {
      const file = JSON.parse(encodeRun(s));
      Object.assign(file.run, bad);
      expect(decodeRun(JSON.stringify(file))).toBeNull();
      const file2 = JSON.parse(encodeRun(s));
      Object.assign(file2.run.workshop.undo[0], { discRack: ['washer'] }, bad);
      expect(decodeRun(JSON.stringify(file2))).toBeNull();
    }
  });
});
