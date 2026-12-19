import {
  AIM,
  bossFor,
  buildPegs,
  createRng,
  deriveSeed,
  meterFor,
  plantHazards,
  roundInfo,
  ROUNDS,
  stageQuota,
  step,
  startContract,
  STARTER_CABINET as cabinet,
  zoneAt,
  type Placement,
  type RunState,
} from '../../src/core/index.ts';

export const loadouts = ['fresh', 'midgame', 'mint', 'stack'] as const;
export type Loadout = (typeof loadouts)[number];
/** Golden replays only: a won Contract one point short of an Endless boss Closing. */
export type ReplayLoadout = Loadout | 'endless';

// Same neutral/crit policy and random streams as the Savant balance runner.
export function auditAim(run: RunState): number {
  const meter = meterFor(run);
  const rng = createRng(deriveSeed(run.seed, 'savantBalanceAim', run.round, run.dropIndex));
  const crit = meter.zones.find((zone) => zone.kind === 'crit');
  if (crit && rng.int(4) === 0) return Math.floor((crit.from + crit.to) / 2);
  for (let i = 0; i < 1000; i++) {
    const at = rng.int(AIM.span);
    if (!zoneAt(meter, at)) return at;
  }
  throw Error('No neutral aim');
}

const pegs = buildPegs(cabinet);
const mintParts = ['mint', 'echoChamber', 'sugarPeg', 'jackpotPeg'] as const;
const mintBoard: Placement[] = pegs
  .filter((peg) => peg.id % 3 === 1)
  .map((peg, i) => ({
    pegId: peg.id,
    part: mintParts[i % mintParts.length]!,
    rank: 3,
  }));

export function auditRun(seed: number, loadout: ReplayLoadout): RunState {
  const starter = startContract(seed);
  if (loadout === 'fresh') return starter;
  if (loadout === 'endless') return endlessRun(seed);
  const round = loadout === 'midgame' ? 5 : 10;
  const placements = loadout === 'mint' ? mintBoard : starter.placements;
  const run = loadout === 'mint' ? startContract(seed, cabinet, placements) : starter;
  return {
    ...run,
    round,
    roundsCleared: round - 1,
    hazards: plantHazards(seed, round, cabinet, placements, bossFor(seed, round)),
    ...(loadout === 'midgame'
      ? { relics: ['steadyHand', 'brassResonance'], cash: 12 }
      : loadout === 'mint'
        ? {
            relics: ['savantDali', 'steadyHand', 'brassResonance'],
            cash: 35,
            stamps: placements
              .filter((_, i) => i % 2 === 0)
              .map(({ pegId }, i) => ({ pegId, stamp: i % 2 === 0 ? 'abstract' : 'renaissance' })),
          }
        : { relics: ['savantGalton', 'savantEscher'] }),
  };
}

// The second boss of Endless: the clear pays the cycle carry, the boss Seals and a Savant
// choice. The Closing is one point short, so the first drop clears whatever it scores.
function endlessRun(seed: number): RunState {
  const run = { ...auditRun(seed, 'stack'), stage: 3 as const, won: true };
  const round = ROUNDS.length + 10;
  return {
    ...run,
    round,
    roundsCleared: round - 1,
    hazards: plantHazards(seed, round, cabinet, run.placements, bossFor(seed, round)),
    roundScore: stageQuota(roundInfo(round, seed).quota, round, 3, run.extraSockets) - 1,
  };
}

// These saved 0.60.1 Mint boards exercise specific rebound paths. Keep their original
// hazards so a change to the next-level plan cannot erase the rail regression.
export function reboundRun(seed: 3 | 49): RunState {
  return {
    ...auditRun(seed, 'mint'),
    hazards:
      seed === 3
        ? [
            { pegId: 24, hazard: 'rustPeg' },
            { pegId: 33, hazard: 'toll' },
            { pegId: 36, hazard: 'counterweight' },
            { pegId: 53, hazard: 'rustPeg' },
            { pegId: 65, hazard: 'shutter' },
            { pegId: 68, hazard: 'wetInk' },
          ]
        : [
            { pegId: 9, hazard: 'shutter' },
            { pegId: 29, hazard: 'rustPeg' },
            { pegId: 36, hazard: 'rustPeg' },
            { pegId: 39, hazard: 'toll' },
            { pegId: 56, hazard: 'rustPeg' },
            { pegId: 59, hazard: 'rift' },
          ],
  };
}

export const quotaOf = (run: RunState): number =>
  stageQuota(roundInfo(run.round, run.seed).quota, run.round, run.stage, run.extraSockets);

export const replayCases = [
  { loadout: 'fresh', seed: 5 },
  { loadout: 'midgame', seed: 21 },
  { loadout: 'mint', seed: 48 },
  { loadout: 'stack', seed: 77 },
  { loadout: 'stack', seed: 1027 },
  // Additional Gala coverage for the Mint and paired Savant boards.
  { loadout: 'mint', seed: 10 },
  { loadout: 'stack', seed: 8 },
  // Endless cycle rewards (rules 0.81.0).
  { loadout: 'endless', seed: 77 },
] as const;

export function replayCommands(start: RunState, maxDrops = 4) {
  const records = [];
  let run = start;
  for (let i = 0; i < maxDrops && run.phase === 'aiming'; i++) {
    const at = auditAim(run);
    const result = step(run, { type: 'launch', at });
    if (!result.drop || result.rejected) throw Error(result.rejected ?? 'No drop');
    records.push({
      at,
      outcome: result.outcome,
      state: result.state,
      applied: result.applied!,
      drop: result.drop,
    });
    run = result.state;
  }
  return records;
}
