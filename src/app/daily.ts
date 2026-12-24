import {
  beginTiltLaunch,
  dailyBoard,
  dailySample,
  decodeRun,
  decodeTilt,
  encodeRun,
  PHYSICS,
  tiltForce,
  withDailyGoal,
  DAILY,
  type RunState,
  type TiltJournal,
} from '../core/index.ts';
import { readText, writeText } from '../platform/storage.ts';
import { replayTilt, STALE, type LiveContract } from './controller.ts';

const KEY = 'daily/v1';
const DAY_MS = 86_400_000;
/** Day 1 of the daily board. Every player gets a day's board on that calendar date. */
const FIRST_DAY = Date.UTC(2026, 11, 24);
const KEPT_DAYS = 400;

export interface DailyResult {
  readonly day: number;
  readonly score: number;
  readonly goal: number;
  /** What each drop added to the score. */
  readonly drops: readonly number[];
}

interface DailySave {
  readonly results: readonly DailyResult[];
  /** The try in progress: the encoded run, with the steering of a drop still falling. */
  readonly board: { readonly text: string; readonly drops: readonly number[] } | null;
}

/** The player's own calendar date, counted from day 1. */
export function dayNumber(now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today - FIRST_DAY) / DAY_MS) + 1);
}

/** The date a board belongs to, at midnight UTC. */
export const dayDate = (day: number): Date => new Date(FIRST_DAY + (day - 1) * DAY_MS);

/** Days in a row, up to today or, before today's try, yesterday. */
export function dailyStreak(results: readonly DailyResult[], today: number): number {
  const played = new Set(results.map((r) => r.day));
  let day = played.has(today) ? today : today - 1;
  let streak = 0;
  while (played.has(day--)) streak++;
  return streak;
}

const isCount = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const isDrops = (list: unknown): list is number[] =>
  Array.isArray(list) && list.every((n) => Number.isSafeInteger(n));

function decode(text: string | null): DailySave {
  const none: DailySave = { results: [], board: null };
  if (!text) return none;
  try {
    const file = JSON.parse(text) as Partial<DailySave> | null;
    const results = (Array.isArray(file?.results) ? file.results : []).filter(
      (r: Partial<DailyResult> | null) =>
        r && isCount(r.day) && isCount(r.score) && isCount(r.goal) && isDrops(r.drops),
    );
    const board = file?.board;
    return {
      results,
      board: board && typeof board.text === 'string' && isDrops(board.drops) ? board : null,
    };
  } catch {
    return none;
  }
}

export interface Daily {
  /** The try on screen, ahead of the picture while a drop plays back. */
  run(): RunState | null;
  /** Today's try, if it has started and is not over. A drop left falling is settled first. */
  resume(today: number): RunState | null;
  /** Start today's one try. It is kept from here on, so a reload cannot take it back. */
  start(board: RunState): RunState;
  beginTilt(at: number): LiveContract | string;
  retrySave(): boolean;
  result(day: number): DailyResult | null;
  results(): readonly DailyResult[];
}

/**
 * The daily board keeps its own save. It never touches the player's run, seals or records, and
 * nothing a player owns reaches it, so everyone plays the same board.
 */
export function createDaily(): Daily {
  let text = readText(KEY);
  let save = decode(text);
  let run: RunState | null = null;
  let drops: readonly number[] = [];
  let pending: TiltJournal | null = null;
  let dirty = false;
  /** The latest save, while the browser has refused to store it. */
  let unsaved: string | null = null;

  const refresh = (): void => {
    const latest = readText(KEY);
    if (latest === text) return;
    unsaved = null;
    text = latest;
    save = decode(text);
  };
  const flush = (): boolean => {
    if (unsaved === null) return true;
    if (!writeText(KEY, unsaved)) return false;
    text = unsaved;
    unsaved = null;
    return true;
  };
  const write = (next: DailySave): boolean => {
    save = next;
    dirty = false;
    unsaved = JSON.stringify(next);
    return flush();
  };
  const persist = (): boolean =>
    write({
      ...save,
      board: run && { text: encodeRun(run, 0, 0, pending ?? undefined), drops },
    });
  const settle = (next: RunState, delta: number): void => {
    run = next;
    pending = null;
    drops = [...drops, delta];
    if (next.phase === 'aiming') {
      persist();
      return;
    }
    const { day, goal } = next.daily!;
    const result: DailyResult = { day, score: next.roundScore, goal, drops };
    write({
      results: [...save.results.filter((r) => r.day !== day), result].slice(-KEPT_DAYS),
      board: null,
    });
  };

  return {
    run: () => run,
    resume(today) {
      refresh();
      run = null;
      pending = null;
      const board = save.board;
      const saved = board && decodeRun(board.text);
      if (!board || !saved?.daily) return null;
      run = saved;
      drops = board.drops;
      const journal = decodeTilt(board.text);
      if (journal && saved.phase === 'aiming') {
        const result = replayTilt(saved, journal);
        settle(result.state, result.applied!.delta);
      }
      if (run.phase === 'aiming' && run.daily!.day === today) return run;
      // Yesterday's unfinished try counts for what it scored.
      if (run.phase === 'aiming') {
        const { day, goal } = saved.daily;
        write({
          results: [
            ...save.results.filter((r) => r.day !== day),
            ...(drops.length ? [{ day, score: run.roundScore, goal, drops }] : []),
          ],
          board: null,
        });
      }
      run = null;
      return null;
    },
    start(board) {
      run = board;
      drops = [];
      pending = null;
      persist();
      return board;
    },
    beginTilt(at) {
      if (pending || !run || run.phase !== 'aiming' || !Number.isFinite(at)) return 'Not aiming';
      if (readText(KEY) !== text) return STALE;
      const flight = beginTiltLaunch(run, at);
      const intervals: [number, number, number][] = [];
      const journal: TiltJournal = { at: flight.aim.at, intervals };
      pending = journal;
      persist();
      let checkpoint = 0;
      let finished: ReturnType<LiveContract['advance']>;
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
            if (pending === journal && readText(KEY) === text) {
              settle(result.state, result.applied!.delta);
              finished = { ...result, newRecords: [] };
            } else finished = { ...result, rejected: STALE, newRecords: [] };
            return finished;
          }
          if (pending !== journal || to <= from) return;
          if (force) {
            const last = intervals.at(-1);
            if (last && last[1] === from && last[2] === force) last[1] = to;
            else intervals.push([from, to, force]);
            dirty = true;
          }
          if (dirty && (!checkpoint || !force || to - checkpoint >= PHYSICS.tickHz / 6)) {
            checkpoint = to;
            if (readText(KEY) === text) persist();
          }
          return;
        },
      };
    },
    retrySave() {
      if (!dirty && unsaved === null) return true;
      // Never displace what another tab has saved since.
      return readText(KEY) === text && (dirty ? persist() : flush());
    },
    result: (day) => save.results.find((r) => r.day === day) ?? null,
    results: () => save.results,
  };
}

/**
 * Work out a day's board without holding up the page: one sample game per task.
 * Returns a cancel.
 */
export function prepareDaily(day: number, done: (board: RunState) => void): () => void {
  const board = dailyBoard(day);
  const samples: number[] = [];
  let timer = 0;
  const next = () => {
    if (samples.length === DAILY.goalRuns) return done(withDailyGoal(board, samples));
    samples.push(dailySample(board, samples.length));
    timer = window.setTimeout(next, 0);
  };
  timer = window.setTimeout(next, 120);
  return () => window.clearTimeout(timer);
}

/** The message that goes out with a result: a bar for each drop, against its share of the goal. */
export function dailyShareText(result: DailyResult, streak: number, link: string): string {
  const share = result.goal / DAILY.drops;
  const mark = (n: number) => (n >= share ? '🟨' : n >= share / 2 ? '🟦' : n > 0 ? '🟥' : '⬛');
  return [
    `PLÖNK Daily ${result.day} · ${result.score.toLocaleString('en-US')}`,
    result.drops.map(mark).join('') +
      (result.score >= result.goal ? ' Goal beaten' : '') +
      (streak > 1 ? ` · ${streak} days in a row` : ''),
    link,
  ].join('\n');
}
