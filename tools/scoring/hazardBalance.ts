// Compare the same boards across revisions. Run with Node >=22.18.
// node tools/scoring/hazardBalance.ts [seeds per board] [first seed]
import {
  STARTER_CABINET as cabinet,
  buildPegs,
  planHazards,
  step,
  startContract,
  dropsForRound,
  RULES_VERSION,
  type PartId,
  type RelicId,
  type Placement,
  type RunState,
} from '../../src/core/index.ts';
import { auditAim, auditRun } from './fixtures.ts';

const count = Number(process.argv[2] ?? 256),
  first = Number(process.argv[3] ?? 85001);
if (!Number.isSafeInteger(first) || !Number.isSafeInteger(count) || count < 1)
  throw Error('Expected a positive sample count and an integer starting seed');
const pegs = buildPegs(cabinet);
const parts: PartId[] = [
  'mint',
  'inverterGate',
  'furnace',
  'scalingCore',
  'chainBell',
  'oddPeg',
  'oneSidedPeg',
  'echoChamber',
  'evenPeg',
  'brassBumper',
  'springCup',
  'ledgerPeg',
];
const mixed = pegs
  .filter((p) => p.id % 6 === p.row % 6)
  .map((p, i) => ({ pegId: p.id, part: parts[i % parts.length]! }));
const ranked = pegs
  .filter((p) => p.id % 3 === 1)
  .map((p, i) => ({ pegId: p.id, part: parts[i % parts.length]!, rank: 2 }));
// These sockets neighbor the level 10 drains on this specific ranked board.
const protectedBoard: Placement[] = [
  ...ranked.filter((p) => ![15, 43, 17].includes(p.pegId)),
  ...[15, 43, 17].map((pegId) => ({ pegId, part: 'quotientPeg' as const })),
];
const combo: RelicId[] = [
  'savantGalton',
  'savantEscher',
  'prismCascade',
  'brassResonance',
  'savantMiro',
];
// Each row starts at Preview. Only the Mint fixture spends extra starting sockets.
const boards: [string, number, RelicId[], Placement[]?][] = [
  ['Starter', 2, []],
  ['Starter', 3, []],
  ['First boss', 5, ['steadyHand', 'brassResonance']],
  ['Mixed', 6, ['brassResonance', 'solarInversion'], mixed],
  ['Multi-chip', 8, ['twinHopper', 'prismCascade', 'savantDali', 'brassResonance'], mixed],
  ['Plain + Polish', 10, ['polarityPolish', 'rowLedger', 'savantMiro', 'twinHopper']],
  ['Mint', 10, []],
  ['Ranked', 10, combo, ranked],
  ['Ranked + Quotient', 10, combo, protectedBoard],
];
function quantile(sorted: number[], p: number) {
  const n = (sorted.length - 1) * p,
    i = Math.floor(n);
  return Math.round(sorted[i]! + (n - i) * (sorted[Math.ceil(n)]! - sorted[i]!));
}
const rows = [];
for (const [name, round, relics, parts] of boards) {
  const scores: number[] = [];
  let clears = 0;
  for (let i = 0; i < count; i++) {
    const seed = first + i;
    const initial = startContract(seed);
    const placements = parts ?? initial.placements;
    let run: RunState =
      name === 'Mint'
        ? auditRun(seed, 'mint')
        : {
            ...initial,
            round,
            roundsCleared: round - 1,
            placements,
            relics,
            hazards: planHazards(round, cabinet, placements).hazards,
            cash: 14,
            dropsLeft: dropsForRound(relics, 1),
          };
    let firstDrop = true;
    while (run.phase === 'aiming') {
      const { state, drop, rejected } = step(run, { type: 'launch', at: auditAim(run) });
      if (!drop) throw Error(rejected);
      if (firstDrop) scores.push(drop.settlement.payout);
      firstDrop = false;
      run = state;
    }
    if (run.phase === 'workshop' || run.phase === 'won') clears++;
  }
  scores.sort((a, b) => a - b);
  rows.push({
    name,
    round,
    median: quantile(scores, 0.5),
    p90: quantile(scores, 0.9),
    zeros: scores.filter((n) => !n).length,
    clears,
  });
}
console.log(JSON.stringify({ rules: RULES_VERSION, count, first, rows }, null, 2));
