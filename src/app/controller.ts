import {
  beginTiltLaunch,
  decodeTilt,
  tiltForce,
  PHYSICS,
  type TiltJournal,
  decodeRun,
  decodeRewardEarned,
  encodeRun,
  lockedCards,
  type CollectibleId,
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
import { earnedBetween } from './unlocks.ts';
import { afterDrop, loadRecords, saveRecords, startedContract, type Records } from './records.ts';

/**
 * The only place commands run (docs/architecture.md §6): handler → `dispatch` → core `step` →
 * save → records. Interactive launches (automatic and steered) reserve the
 * drop immediately, then commit once the physics finishes, even after a reload.
 */
export interface Controller {
  /** The committed run (ahead of the screen while a drop plays back). */
  run(): RunState | null;
  savedRun(): RunState | null;
  /** `locked` is what the player has not earned; by default, what the records say. */
  start(
    seed: number,
    pick?: InventionPick,
    cabinetId?: string,
    rung?: number,
    locked?: readonly CollectibleId[],
  ): RunState;
  deliver(pick: InventionPick): RunState;
  /** Continue the saved Contract, if there is one this version can read. */
  resume(): RunState | null;
  dispatch(command: Command): DispatchResult;
  beginTilt(at: number): LiveContract | string;
  /** Give up the current Contract and delete its save. */
  abandon(): void;
  records(): Records;
  syncRewards(): void;
  /** Flush the latest in-memory snapshot without replaying its commands. */
  retrySave(): boolean;
}

export type DispatchResult = StepResult & {
  readonly newRecords: readonly RecordKey[];
  /** Cards this drop earned, for the next run. */
  readonly newCards?: readonly CollectibleId[];
  readonly rewardPendingSave?: boolean;
};

export interface LiveContract extends Pick<ReturnType<typeof beginTiltLaunch>, 'frame' | 'aim'> {
  advance(tick: number, force: number): DispatchResult | undefined;
}

export const STALE = 'This run changed in another tab. Reopen it from the Mint.';

export type RecordKey = 'bestDrop' | 'bestRound' | 'bestTotal';

/** Settle a drop a reload cut short. No sensor survives one, so the unseen rest falls like Skip. */
export function replayTilt(run: RunState, journal: TiltJournal): StepResult {
  const flight = beginTiltLaunch(run, journal.at);
  for (const [from, to, force] of journal.intervals) {
    flight.advance(from);
    flight.advance(to, force);
  }
  return flight.advance(Infinity)!;
}

export function createController(
  mint: MintController,
  reconcileOnOpen = true,
  onPendingSave?: (pending: boolean) => void,
): Controller {
  let current: RunState | null = null;
  let pending: TiltJournal | undefined;
  let dirty = false;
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

  const persist = (run: RunState | null, journal?: TiltJournal): boolean => {
    dirty = false;
    sessionText = encodeRun(run?.phase === 'lost' ? null : run, legacyBrass, earned, journal);
    const saved = saveSession();
    if (!saved) onPendingSave?.(sessionText !== savedText);
    return saved;
  };

  const retrySave = (): boolean => {
    if (pending && dirty) return readText(SAVE_KEY) === savedText && persist(current, pending);
    if (sessionText === savedText) return true;
    // A timer or a returning tab must never displace a newer Contract.
    return readText(SAVE_KEY) === savedText && saveSession();
  };

  const savedRun = (): RunState | null => {
    const latest = readText(SAVE_KEY);
    const text = latest === savedText ? sessionText : latest;
    return text ? decodeRun(text) : null;
  };

  const commit = (result: StepResult): DispatchResult => {
    if (result.rejected) return { ...result, newRecords: [] };
    current = result.state;
    earned += result.seals ?? 0;
    const saved = persist(current);
    const newRecords: RecordKey[] = [];
    let newCards: readonly CollectibleId[] = [];
    if (result.drop) {
      const before = records;
      records = afterDrop(
        records,
        current,
        result.drop.stats.physicalCrossings,
        result.outcome === 'won',
      );
      saveRecords(records);
      newCards = earnedBetween(before, records);
      for (const key of ['bestDrop', 'bestRound', 'bestTotal'] as const) {
        if (records[key] > before[key] && before[key] > 0) newRecords.push(key);
      }
    }
    return { ...result, newRecords, newCards, rewardPendingSave: !saved && !!result.seals };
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
    start(seed, pick, cabinetId, rung, locked = lockedCards(records)) {
      pending = undefined;
      refresh();
      // Older versions could bank a clear whose Contract write failed. A fresh run earns
      // from the already-paid total, even if that older Contract save is behind.
      earned = Math.max(earned, mint.state().contractSeals);
      legacyBrass = Math.max(legacyBrass, mint.state().contractBrass);
      const error = mint.refresh();
      if (error) throw new Error(error);
      const base = startWithInvention(seed, mint.state(), pick, cabinetId, rung);
      const run: RunState = locked.length ? { ...base, locked } : base;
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
      if (pending || !current || readText(SAVE_KEY) !== savedText)
        throw Error('Reopen the current Contract.');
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
      pending = undefined;
      current = sessionText ? decodeRun(sessionText) : null;
      const journal = sessionText && decodeTilt(sessionText);
      if (journal && current?.phase === 'aiming') commit(replayTilt(current, journal));
      return current;
    },
    beginTilt(at) {
      if (pending || !current || current.phase !== 'aiming' || !Number.isFinite(at))
        return 'Not aiming';
      if (readText(SAVE_KEY) !== savedText) return STALE;
      const before = current;
      const flight = beginTiltLaunch(before, at);
      const intervals: [number, number, number][] = [];
      const journal = { at: flight.aim.at, intervals };
      pending = journal;
      persist(before, journal);
      let checkpoint = 0;
      let finished: DispatchResult | undefined;
      return {
        aim: flight.aim,
        frame: flight.frame,
        advance(tick, milli) {
          if (finished) return finished;
          const from = flight.frame.ticks;
          const force = tiltForce(milli);
          const result = flight.advance(tick, force);
          const to = flight.frame.ticks;
          if (result) {
            const owner = pending === journal;
            if (owner) pending = undefined;
            finished =
              owner && readText(SAVE_KEY) === savedText
                ? commit(result)
                : { ...result, rejected: STALE, newRecords: [] };
            return finished;
          }
          if (pending !== journal || to <= from) return;
          if (force) {
            const last = intervals.at(-1);
            if (last && last[1] === from && last[2] === force) last[1] = to;
            else intervals.push([from, to, force]);
            dirty = true;
          }
          // Batch synchronous browser writes. Pause and pagehide flush the tail via retrySave.
          if (dirty && (!checkpoint || !force || to - checkpoint >= PHYSICS.tickHz / 6)) {
            checkpoint = to;
            retrySave();
          }
          return;
        },
      };
    },
    dispatch(command) {
      if (!current) return { state: startContract(0), rejected: 'No Contract', newRecords: [] };
      if (pending || readText(SAVE_KEY) !== savedText)
        return { state: current, rejected: pending ? 'Drop in progress' : STALE, newRecords: [] };
      const result = step(current, command);
      return commit(result);
    },
    abandon() {
      pending = undefined;
      current = null;
      if (readText(SAVE_KEY) === savedText) persist(null);
    },
    records: () => records,
  };
}
