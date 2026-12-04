import {
  decodeRun,
  encodeRun,
  startContract,
  step,
  type Command,
  type RunState,
  type StepResult,
} from '../core/index.ts';
import { readText, removeKey, writeText } from '../platform/storage.ts';
import { afterDrop, loadRecords, saveRecords, startedContract, type Records } from './records.ts';

/**
 * The only place commands run (docs/architecture.md §6): handler → `dispatch` → core `step` →
 * save → records. A launch is committed and saved the moment it is simulated, before playback,
 * so closing the tab mid-drop cannot undo or replay it.
 */
export interface Controller {
  /** The committed run (ahead of the screen while a drop plays back). */
  run(): RunState | null;
  savedRun(): RunState | null;
  start(seed: number, chute: number): RunState;
  /** Continue the saved Contract, if there is one this version can read. */
  resume(): RunState | null;
  dispatch(command: Command): StepResult & { readonly newRecords: readonly RecordKey[] };
  /** Give up the current Contract and delete its save. */
  abandon(): void;
  records(): Records;
}

export type RecordKey = 'bestDrop' | 'bestRound' | 'bestTotal';

const SAVE_KEY = 'run/v1';

export function createController(): Controller {
  let current: RunState | null = null;
  let records = loadRecords();

  const persist = (run: RunState): void => {
    // A lost Contract is over: nothing to continue.
    if (run.phase === 'lost') removeKey(SAVE_KEY);
    else writeText(SAVE_KEY, encodeRun(run));
  };

  const savedRun = (): RunState | null => {
    const text = readText(SAVE_KEY);
    return text ? decodeRun(text) : null;
  };

  return {
    run: () => current,
    savedRun,
    start(seed, chute) {
      current = startContract(seed, chute);
      records = startedContract(records);
      saveRecords(records);
      persist(current);
      return current;
    },
    resume() {
      current = savedRun();
      return current;
    },
    dispatch(command) {
      if (!current) return { state: startContract(0), rejected: 'No Contract', newRecords: [] };
      const result = step(current, command);
      if (result.rejected) return { ...result, newRecords: [] };
      current = result.state;
      persist(current);
      const newRecords: RecordKey[] = [];
      if (result.drop) {
        const before = records;
        records = afterDrop(
          records,
          current,
          result.drop.stats.physicalCrossings,
          result.outcome === 'won',
        );
        saveRecords(records);
        for (const key of ['bestDrop', 'bestRound', 'bestTotal'] as const) {
          if (records[key] > before[key] && before[key] > 0) newRecords.push(key);
        }
      }
      return { ...result, newRecords };
    },
    abandon() {
      current = null;
      removeKey(SAVE_KEY);
    },
    records: () => records,
  };
}
