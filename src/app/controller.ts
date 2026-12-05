import {
  decodeRun,
  decodeMintBrassEarned,
  encodeRun,
  startContract,
  step,
  type Command,
  type RunState,
  type StepResult,
} from '../core/index.ts';
import { readText, writeText } from '../platform/storage.ts';
import type { MintController } from './mintController.ts';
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
  start(seed: number): RunState;
  /** Continue the saved Contract, if there is one this version can read. */
  resume(): RunState | null;
  dispatch(command: Command): StepResult & {
    readonly newRecords: readonly RecordKey[];
    readonly rewardPendingSave?: boolean;
  };
  /** Give up the current Contract and delete its save. */
  abandon(): void;
  records(): Records;
}

export type RecordKey = 'bestDrop' | 'bestRound' | 'bestTotal';

const SAVE_KEY = 'run/v1';

export function createController(mint: MintController): Controller {
  let current: RunState | null = null;
  let records = loadRecords();

  let savedText = readText(SAVE_KEY);
  let sessionText = savedText;
  let earned = decodeMintBrassEarned(savedText);
  // Only a durable Contract total can authorize a Mint deposit.
  const deposit = (durableTotal: number): void => {
    if (durableTotal > mint.state().contractBrass)
      mint.dispatch({ type: 'depositContracts', earned: durableTotal });
  };
  deposit(earned);

  const refresh = (): void => {
    const latest = readText(SAVE_KEY);
    const durableTotal = decodeMintBrassEarned(latest);
    if (latest !== savedText) {
      savedText = latest;
      sessionText = latest;
      earned = durableTotal;
    }
    deposit(durableTotal);
  };

  const saveSession = (): boolean => {
    if (sessionText === null || !writeText(SAVE_KEY, sessionText)) return false;
    savedText = sessionText;
    deposit(earned);
    return true;
  };

  const persist = (run: RunState | null): boolean => {
    sessionText = encodeRun(run?.phase === 'lost' ? null : run, earned);
    return saveSession();
  };

  const savedRun = (): RunState | null => {
    const latest = readText(SAVE_KEY);
    const text = latest === savedText ? sessionText : latest;
    return text ? decodeRun(text) : null;
  };

  return {
    run: () => current,
    savedRun,
    start(seed) {
      refresh();
      // Older versions could bank a clear whose Contract write failed. A fresh run earns
      // from the already-paid total, even if that older Contract save is behind.
      earned = Math.max(earned, mint.state().contractBrass);
      current = startContract(seed);
      records = startedContract(records);
      saveRecords(records);
      persist(current);
      return current;
    },
    resume() {
      refresh();
      if (sessionText !== savedText) saveSession();
      current = sessionText ? decodeRun(sessionText) : null;
      return current;
    },
    dispatch(command) {
      if (!current) return { state: startContract(0), rejected: 'No Contract', newRecords: [] };
      if (readText(SAVE_KEY) !== savedText)
        return {
          state: current,
          rejected: 'Contract changed in another tab. Reopen it from the Mint.',
          newRecords: [],
        };
      const result = step(current, command);
      if (result.rejected) return { ...result, newRecords: [] };
      current = result.state;
      earned += result.mintBrass ?? 0;
      const saved = persist(current);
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
      return { ...result, newRecords, rewardPendingSave: !saved && !!result.mintBrass };
    },
    abandon() {
      current = null;
      if (readText(SAVE_KEY) === savedText) persist(null);
    },
    records: () => records,
  };
}
