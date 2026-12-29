import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startContract, TOP_RUNG, cabinetById } from '../core/index.ts';
import { hardestOpen, highestWon, runTag, stepAfter } from './ladder.ts';
import { afterDrop, EMPTY_RECORDS, loadRecords, saveRecords } from './records.ts';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const run = (id: string, rung: number) => startContract(1, cabinetById(id), undefined, rung);

describe('ladder marks', () => {
  it('opens one step above the last won, on that board only', () => {
    let records = EMPTY_RECORDS;
    expect(hardestOpen(records.ladder, 'klein')).toBe(1);
    records = afterDrop(records, run('klein', 1), 0, true);
    records = afterDrop(records, run('klein', 2), 0, true);
    expect(hardestOpen(records.ladder, 'klein')).toBe(3);
    expect(hardestOpen(records.ladder, 'cylinder')).toBe(1);
    // Losing, or winning a lower step again, never lowers the mark.
    records = afterDrop(records, run('klein', 1), 0, true);
    records = afterDrop(records, run('klein', 3), 0, false);
    expect(highestWon(records.ladder, 'klein')).toBe(2);
    saveRecords(records);
    expect(loadRecords().ladder).toEqual({ klein: 2 });
  });

  it('counts earlier wins as step 1 of the first board and drops damaged marks', () => {
    saveRecords({ ...EMPTY_RECORDS, wins: 3 });
    expect(loadRecords().ladder).toEqual({ starter: 1 });
    saveRecords({ ...EMPTY_RECORDS, ladder: { klein: 99, cylinder: 2, moon: 1 } as never });
    expect(loadRecords().ladder).toEqual({ cylinder: 2 });
  });

  it('names the board and step, and stops at the top', () => {
    expect(runTag(run('starter', 1))).toBe('');
    expect(runTag(run('klein', 3))).toBe('Klein · Step 3');
    expect(stepAfter(run('starter', 1))).toBe(2);
    expect(stepAfter(run('starter', TOP_RUNG))).toBeNull();
    expect(hardestOpen({ starter: TOP_RUNG }, 'starter')).toBe(TOP_RUNG);
  });
});
