import { buildPegs, socketsFor, STARTER_CABINET, type Cabinet } from '../cabinet.ts';
import { AIM } from '../content/aim.ts';
import { DAILY, DAILY_PEGS, DAILY_RELICS, DAILY_SAVANTS } from '../content/daily.ts';
import type { PartId } from '../content/parts.ts';
import { PAIR_IDS, PAIR_RULES, type Synergy } from '../content/synergies.ts';
import { createRng, deriveSeed, type Rng } from '../rng.ts';
import { neighbourSockets } from '../rules/links.ts';
import { pegPairs } from '../rules/synergies.ts';
import { meterFor, zoneAt } from './aim.ts';
import { planHazards } from './hazards.ts';
import { dropsForRound, sortPlacements, startContract, type RunState } from './state.ts';
import { previewLaunch } from './step.ts';

/** The board for a day number, the same for everyone, before its goal is worked out. */
export function dailyBoard(day: number): RunState {
  if (!Number.isSafeInteger(day) || day < 1) throw new Error('Bad day');
  const cabinet = STARTER_CABINET;
  const rng = createRng(deriveSeed(DAILY.root, 'daily-board', day));
  const round = rng.pick(DAILY.rounds);
  const placements = sortPlacements(dailyPegs(cabinet, rng));
  const relics = [rng.pick(DAILY_SAVANTS), ...rng.shuffle(DAILY_RELICS).slice(0, DAILY.relics)];
  return {
    ...startContract(deriveSeed(DAILY.root, 'daily-seed', day), cabinet),
    round,
    stage: DAILY.stage,
    extraSockets: 0,
    dropsLeft: dropsForRound(relics, DAILY.stage),
    roundsCleared: round - 1,
    cash: 0,
    placements,
    hazards: planHazards(round, cabinet, placements).hazards,
    relics,
    daily: { day, goal: 0 },
  };
}

/** One working combination in the busy middle of the board, and single pegs around it. */
function dailyPegs(cabinet: Cabinet, rng: Rng): Map<number, PartId> {
  const pegs = buildPegs(cabinet);
  const inner = pegs.filter(
    (p) =>
      p.row > 1 && p.row < cabinet.rows.length - 2 && neighbourSockets(cabinet, p.id).length > 5,
  );
  const effect: Synergy = rng.pick(PAIR_IDS);
  const { a, b } = PAIR_RULES[effect];
  const works = (map: ReadonlyMap<number, PartId>) =>
    pegPairs(cabinet, map).some((pair) => pair.effect === effect);
  /** The board with `part` added, or null when it does not fit or breaks the combination. */
  const add = (map: Map<number, PartId>, part: PartId, id: number) => {
    const sockets = socketsFor(cabinet, part, id);
    if (!sockets || sockets.some((socket) => map.has(socket))) return null;
    return new Map([...map, ...sockets.map((socket) => [socket, part] as const)]);
  };

  let map = new Map<number, PartId>();
  for (const anchor of rng.shuffle(inner)) {
    const first = add(map, a, anchor.id);
    const beside = rng.shuffle(neighbourSockets(cabinet, anchor.id));
    const pair = first && beside.map((p) => add(first, b, p.id)).find((m) => m && works(m));
    if (!pair) continue;
    map = pair;
    break;
  }
  const extras = rng
    .shuffle(DAILY_PEGS.filter((part) => part !== a && part !== b))
    .slice(0, DAILY.pegs);
  const sockets = rng.shuffle(pegs);
  for (const part of extras) {
    const next = sockets.map((p) => add(map, part, p.id)).find((m) => m && works(m));
    if (next) map = next;
  }
  return map;
}

/** Anywhere on the meter but a dark edge. */
function safeStop(state: RunState, rng: Rng): number {
  const meter = meterFor(state);
  for (;;) {
    const at = rng.int(AIM.span + 1);
    const zone = zoneAt(meter, at);
    if (zone !== 'red' && zone !== 'void') return at;
  }
}

/** The total of one unsteered game, on streams no real drop uses. */
export function dailySample(board: RunState, game: number): number {
  const stops = createRng(deriveSeed(board.seed, 'daily-goal-stops', game));
  let state = board;
  for (let drop = 0; state.phase === 'aiming'; drop++)
    state = previewLaunch(
      state,
      safeStop(state, stops),
      deriveSeed(board.seed, 'daily-goal', game, drop),
    );
  return state.roundScore;
}

/** Set the goal from the sample games, rounded up to read as a goal. */
export function withDailyGoal(board: RunState, samples: readonly number[]): RunState {
  const total = [...samples].sort((x, y) => x - y)[DAILY.goalRank - 1] ?? 0;
  const step = DAILY.goalSteps.find((s) => total >= s.from)!.by;
  const goal = Math.max(step, Math.ceil(total / step) * step);
  return { ...board, daily: { day: board.daily!.day, goal } };
}

export function dailyRun(day: number): RunState {
  const board = dailyBoard(day);
  return withDailyGoal(
    board,
    Array.from({ length: DAILY.goalRuns }, (_, game) => dailySample(board, game)),
  );
}
