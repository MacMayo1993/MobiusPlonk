import type { RunState } from '../core/index.ts';
import { readJson, writeText } from '../platform/storage.ts';

/** Lifetime bests, kept across Contracts on this device. */
export interface Records {
  readonly contracts: number;
  readonly wins: number;
  readonly bestDrop: number;
  /** Highest round reached (6 and up are Endless). */
  readonly bestRound: number;
  readonly bestTotal: number;
  readonly crossings: number;
}

export const EMPTY_RECORDS: Records = {
  contracts: 0,
  wins: 0,
  bestDrop: 0,
  bestRound: 0,
  bestTotal: 0,
  crossings: 0,
};

const KEY = 'records/v1';

export function loadRecords(): Records {
  return readJson(KEY, EMPTY_RECORDS);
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
  return {
    ...records,
    wins: records.wins + (newWin ? 1 : 0),
    bestDrop: Math.max(records.bestDrop, run.stats.bestDrop),
    bestRound: Math.max(records.bestRound, run.round),
    bestTotal: Math.max(records.bestTotal, run.stats.totalScore),
    crossings: records.crossings + crossings,
  };
}
