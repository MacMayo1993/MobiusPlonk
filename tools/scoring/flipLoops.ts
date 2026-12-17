// node tools/scoring/flipLoops.ts [first seed] [seeds per board]
import { auditAim, auditRun } from './fixtures.ts';
import {
  buildPegs,
  PHYSICS,
  PLONK_RANK,
  STARTER_CABINET as cabinet,
  step,
  type RelicId,
  type RunState,
} from '../../src/core/index.ts';

const first = Number(process.argv[2] ?? 1001);
const count = Number(process.argv[3] ?? 256);
if (!Number.isSafeInteger(first) || first < 0 || !Number.isSafeInteger(count) || count < 1)
  throw Error('Expected a nonnegative first seed and a positive seed count');
const outer = buildPegs(cabinet).filter(
  (p) => p.col === 0 || p.col === cabinet.rows[p.row]!.count - 1,
);
function boards(seed: number): Record<string, RunState> {
  const mint = auditRun(seed, 'mint');
  const edge = (part: 'seamMagnet' | 'inverterGate', relics: RelicId[]): RunState => {
    const placements = outer.map((p) => ({ pegId: p.id, part, rank: PLONK_RANK }));
    return {
      ...mint,
      placements,
      hazards: mint.hazards.filter((h) => !placements.some((p) => p.pegId === h.pegId)),
      relics,
      relicRanks: Object.fromEntries(relics.map((id) => [id, PLONK_RANK])),
    };
  };
  const magnets = edge('seamMagnet', ['twistedRibbon', 'savantMobius', 'apertureShift']);
  const gallery = edge('seamMagnet', [...magnets.relics, 'savantMagritte', 'savantEuclid']);
  return {
    fresh: auditRun(seed, 'fresh'),
    mint,
    galtonEscher: auditRun(seed, 'stack'),
    magnetsOnly: edge('seamMagnet', []),
    mobiusOnly: edge('seamMagnet', ['savantMobius']),
    apertureOnly: edge('seamMagnet', ['apertureShift']),
    magnets,
    gallery,
    fractal: {
      ...gallery,
      cardStamps: { savantMobius: 'fractal', savantEuclid: 'fractal' },
      loadedDisc: 'seamTwin',
      discRank: PLONK_RANK,
    },
    gates: edge('inverterGate', ['twistedRibbon', 'savantMobius']),
  };
}
console.log(
  'board,seed,aim,payout,cash,maxRail,maxFlips,loop,releaseCount,globalCap,railCount,crossingChips,ticks,magritteSplits,mobiusGains,euclidProofs',
);
for (let seed = first; seed < first + count; seed++) {
  for (const [name, run] of Object.entries(boards(seed))) {
    const aim = auditAim(run);
    const drop = step(run, { type: 'launch', at: aim }).drop!;
    const rails = new Map<number, number>();
    const flips = new Map<number, number[]>();
    const savants = { savantMagritte: 0, savantMobius: 0, savantEuclid: 0 };
    let loop = false;
    for (const e of drop.ledger) {
      if (
        e.kind === 'relic' &&
        !e.cardStamp &&
        !e.landingBonus &&
        (e.relic === 'savantMagritte' || e.relic === 'savantMobius' || e.relic === 'savantEuclid')
      )
        savants[e.relic]++;
      if (e.kind !== 'cross' && e.kind !== 'gateFlip') continue;
      if (e.kind === 'cross') rails.set(e.discId, (rails.get(e.discId) ?? 0) + 1);
      const ticks = flips.get(e.discId) ?? [];
      ticks.push(e.tick);
      flips.set(e.discId, ticks);
      // Fixed across both revisions, so the same definition classifies the baseline.
      const sixth = ticks.at(-6);
      if (ticks.length >= 12 || (sixth !== undefined && e.tick - sixth <= 2 * PHYSICS.tickHz))
        loop = true;
    }
    console.log(
      [
        name,
        seed,
        aim,
        drop.settlement.payout,
        drop.cashEarned,
        Math.max(0, ...rails.values()),
        Math.max(0, ...Array.from(flips.values(), (t) => t.length)),
        Number(loop),
        drop.ledger.filter((e) => e.kind === 'loopRelease').length,
        Number(drop.ledger.some((e) => e.kind === 'cap')),
        drop.stats.physicalCrossings,
        rails.size,
        drop.ticks,
        savants.savantMagritte,
        savants.savantMobius,
        savants.savantEuclid,
      ].join(','),
    );
  }
}
