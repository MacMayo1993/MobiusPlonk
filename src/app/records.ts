import {
  ADDED_CONTRACT_ROUNDS,
  BOARD_IDS,
  boardIdOf,
  isRung,
  ROUNDS,
  type RunState,
} from '../core/index.ts';
import { highestWon, type LadderMarks } from './ladder.ts';
import { readJson, readText, writeText } from '../platform/storage.ts';

/** Lifetime bests, kept across Contracts on this device. */
export interface Records {
  readonly contracts: number;
  readonly wins: number;
  readonly bestDrop: number;
  /** Highest round reached, including Endless. */
  readonly bestRound: number;
  readonly bestTotal: number;
  readonly crossings: number;
  /** Highest level cleared on any board. */
  readonly cleared: number;
  readonly ladder: LadderMarks;
}

export const EMPTY_RECORDS: Records = {
  contracts: 0,
  wins: 0,
  bestDrop: 0,
  bestRound: 0,
  bestTotal: 0,
  crossings: 0,
  cleared: 0,
  ladder: {},
};

const KEY = 'records/v2';

export function loadRecords(): Records {
  if (readText(KEY) !== null) return withMarks(readJson(KEY, EMPTY_RECORDS));
  const old = readJson('records/v1', EMPTY_RECORDS);
  // Only rounds past the old finale were Endless.
  const added = old.bestRound > 5 ? ADDED_CONTRACT_ROUNDS : 0;
  return withMarks({ ...old, bestRound: old.bestRound + added });
}

/**
 * Keep only marks that name a real board and step. Wins from before the ladder were all on the
 * first board, and which of them were Hard Closings was never recorded, so they count as step 1.
 * Reaching a level means the one before it was cleared, which credits play from before `cleared`.
 */
function withMarks(records: Records): Records {
  const saved: LadderMarks = records.ladder ?? {};
  const ladder = Object.fromEntries(
    BOARD_IDS.flatMap((id) => (isRung(saved[id]) ? [[id, saved[id]]] : [])),
  ) as LadderMarks;
  const early = records.wins > 0 && !Object.keys(ladder).length;
  const cleared = Math.max(
    records.cleared,
    records.bestRound - 1,
    records.wins > 0 ? ROUNDS.length : 0,
  );
  return { ...records, cleared, ladder: early ? { starter: 1 } : ladder };
}

export function saveRecords(records: Records): void {
  writeText(KEY, JSON.stringify(records));
}

export function startedContract(records: Records): Records {
  return { ...records, contracts: records.contracts + 1 };
}

/** Fold a finished drop's run state into the records. `newWin` is true on the winning drop. */
export function afterDrop(
  records: Records,
  run: RunState,
  crossings: number,
  newWin: boolean,
): Records {
  const board = boardIdOf(run.cabinetId);
  const won = Math.max(highestWon(records.ladder, board), run.rung ?? 1);
  return {
    ...records,
    ...(newWin && { ladder: { ...records.ladder, [board]: won } }),
    wins: records.wins + (newWin ? 1 : 0),
    bestDrop: Math.max(records.bestDrop, run.stats.bestDrop),
    bestRound: Math.max(records.bestRound, run.round),
    cleared: Math.max(records.cleared, run.roundsCleared),
    bestTotal: Math.max(records.bestTotal, run.stats.totalScore),
    crossings: records.crossings + crossings,
  };
}
