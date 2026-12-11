import {
  decodeRun,
  decodeRewardEarned,
  encodeRun,
  startContract,
  step,
  type Command,
  type RunState,
  type StepResult,
} from '../core/index.ts';
import { startWithInvention, tradeDraft, type InventionPick } from '../meta/inventions.ts';
import { readText, writeText } from '../platform/storage.ts';
import type { MintController } from './mintController.ts';
import { RUN_SAVE_KEY as SAVE_KEY } from './saveRecovery.ts';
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
  start(seed: number, pick?: InventionPick, hardClosing?: boolean): RunState;
  deliver(pick: InventionPick): RunState;
  /** Continue the saved Contract, if there is one this version can read. */
  resume(): RunState | null;
  dispatch(command: Command): StepResult & {
    readonly newRecords: readonly RecordKey[];
    readonly rewardPendingSave?: boolean;
  };
  /** Give up the current Contract and delete its save. */
  abandon(): void;
  records(): Records;
  syncRewards(): void;
  /** Flush the latest in-memory snapshot without replaying its commands. */
  retrySave(): boolean;
}

export type RecordKey = 'bestDrop' | 'bestRound' | 'bestTotal';

export function createController(
  mint: MintController,
  reconcileOnOpen = true,
  onPendingSave?: (pending: boolean) => void,
): Controller {
  let current: RunState | null = null;
  let records = loadRecords();

  let savedText = readText(SAVE_KEY);
  let sessionText = savedText;
  let earned = decodeRewardEarned(savedText, 'sealsEarned');
  let legacyBrass = decodeRewardEarned(savedText, 'mintBrassEarned');
  // Only a durable Contract total can authorize a Mint deposit.
  const deposit = (durableTotal: number, brass: number): void => {
    if (durableTotal > mint.state().contractSeals || brass > mint.state().contractBrass)
      mint.dispatch({ type: 'depositContracts', earned: brass, seals: durableTotal });
  };
  if (reconcileOnOpen) deposit(earned, legacyBrass);

  const markSaved = (text: string | null): void => {
    savedText = sessionText = text;
    onPendingSave?.(false);
  };

  const refresh = (): void => {
    const latest = readText(SAVE_KEY);
    const durableTotal = decodeRewardEarned(latest, 'sealsEarned');
    const brass = decodeRewardEarned(latest, 'mintBrassEarned');
    if (latest !== savedText) {
      markSaved(latest);
      earned = durableTotal;
      legacyBrass = brass;
    }
    deposit(durableTotal, brass);
  };

  const saveSession = (): boolean => {
    if (sessionText === null || !writeText(SAVE_KEY, sessionText)) return false;
    markSaved(sessionText);
    deposit(earned, legacyBrass);
    return true;
  };

  const persist = (run: RunState | null): boolean => {
    sessionText = encodeRun(run?.phase === 'lost' ? null : run, legacyBrass, earned);
    const saved = saveSession();
    if (!saved) onPendingSave?.(sessionText !== savedText);
    return saved;
  };

  const retrySave = (): boolean => {
    if (sessionText === savedText) return true;
    // A timer or a returning tab must never displace a newer Contract.
    return readText(SAVE_KEY) === savedText && saveSession();
  };

  const savedRun = (): RunState | null => {
    const latest = readText(SAVE_KEY);
    const text = latest === savedText ? sessionText : latest;
    return text ? decodeRun(text) : null;
  };

  return {
    run: () => current,
    savedRun,
    retrySave,
    syncRewards() {
      // Only start/resume may adopt a different tab's snapshot.
      const text = readText(SAVE_KEY);
      deposit(decodeRewardEarned(text, 'sealsEarned'), decodeRewardEarned(text, 'mintBrassEarned'));
    },
    start(seed, pick, hardClosing = false) {
      refresh();
      // Older versions could bank a clear whose Contract write failed. A fresh run earns
      // from the already-paid total, even if that older Contract save is behind.
      earned = Math.max(earned, mint.state().contractSeals);
      legacyBrass = Math.max(legacyBrass, mint.state().contractBrass);
      const error = mint.refresh();
      if (error) throw new Error(error);
      const base = startWithInvention(seed, mint.state(), pick);
      const run: RunState = hardClosing ? { ...base, hardClosing: true } : base;
      if (pick) {
        const text = encodeRun(run, legacyBrass, earned);
        if (!mint.issueInvention(text, savedText, pick.source, true))
          throw new Error('Could not save the new Contract and its peg charges. Please try again.');
        markSaved(text);
      } else {
        persist(run);
      }
      current = run;
      records = startedContract(records);
      saveRecords(records);
      return current;
    },
    deliver(pick) {
      if (!current || readText(SAVE_KEY) !== savedText) throw Error('Reopen the current Contract.');
      const error = mint.refresh();
      if (error) throw Error(error);
      const run = tradeDraft(current, mint.state(), pick);
      const text = encodeRun(run, legacyBrass, earned);
      if (!mint.issueInvention(text, savedText, pick.source, false))
        throw Error('Could not save the delivery. Your free pack and charge are still available.');
      markSaved(text);
      current = run;
      return run;
    },
    resume() {
      refresh();
      retrySave();
      current = sessionText ? decodeRun(sessionText) : null;
      return current;
    },
    dispatch(command) {
      if (!current) return { state: startContract(0), rejected: 'No Contract', newRecords: [] };
      if (readText(SAVE_KEY) !== savedText)
        return {
          state: current,
          rejected: 'This run changed in another tab. Reopen it from the Mint.',
          newRecords: [],
        };
      const result = step(current, command);
      if (result.rejected) return { ...result, newRecords: [] };
      current = result.state;
      earned += result.seals ?? 0;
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
      return { ...result, newRecords, rewardPendingSave: !saved && !!result.seals };
    },
    abandon() {
      current = null;
      if (readText(SAVE_KEY) === savedText) persist(null);
    },
    records: () => records,
  };
}
