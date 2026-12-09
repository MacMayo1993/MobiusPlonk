// node tools/scoring/rankAudit.ts [first seed] [seed count] [stage]
import { sharesOf } from '../../src/app/receipt.ts';
import { auditAim, auditRun, quotaOf } from './fixtures.ts';
import { PLONK_RANK, STAGES, step, TALLY_CAP, type RunState } from '../../src/core/index.ts';

const [first = 1, count = 256, stage = 1] = process.argv.slice(2).map(Number);
if (!Number.isSafeInteger(first) || !Number.isSafeInteger(count) || first < 0 || count < 1)
  throw Error('Expected a nonnegative first seed and a positive count');

if (stage !== 1 && stage !== 2 && stage !== 3) throw Error('Expected stage 1, 2 or 3');

function boards(seed: number): Record<string, RunState> {
  const stack = auditRun(seed, 'stack');
  const mint = auditRun(seed, 'mint');
  const fractal: RunState = { ...stack, cardStamps: { savantGalton: 'fractal' } };
  const maxMint: RunState = {
    ...mint,
    placements: mint.placements.map((p) => ({ ...p, rank: PLONK_RANK })),
    stamps: mint.stamps!.map((p) => ({ ...p, rank: PLONK_RANK })),
    relicRanks: { steadyHand: PLONK_RANK, brassResonance: PLONK_RANK },
    loadedDisc: 'carbonCopy',
    discRank: PLONK_RANK,
  };
  return {
    fresh: auditRun(seed, 'fresh'),
    midgame: auditRun(seed, 'midgame'),
    stack,
    fractal,
    mint,
    maxMint,
    sympathetic: {
      ...fractal,
      relics: [...fractal.relics, 'sympatheticBins', 'dittoMark'],
      relicRanks: { sympatheticBins: PLONK_RANK, dittoMark: PLONK_RANK },
    },
    bankedFractal: { ...fractal, galtonCenterChips: 12, dropIndex: 1, dropsLeft: 1 },
    maxStack: {
      ...maxMint,
      relics: [...fractal.relics, ...maxMint.relics],
      cardStamps: fractal.cardStamps!,
    },
  };
}

for (const key of Object.keys(boards(first))) {
  const ratios: number[] = [];
  const cashBySource: Record<string, number> = {};
  let cleared = 0,
    cash = 0,
    capped = 0,
    saturated = 0,
    sectionClears = 0;
  for (let seed = first; seed < first + count; seed++) {
    let run = boards(seed)[key]!;
    if (stage !== 1) {
      run = { ...run, stage, dropsLeft: key === 'bankedFractal' ? 1 : STAGES[stage].drops };
    }
    const quota = quotaOf(run);
    const opening = run.dropIndex;
    while (run.phase === 'aiming' && run.stage === stage) {
      const result = step(run, { type: 'launch', at: auditAim(run) });
      if (!result.drop) throw Error(result.rejected);
      const drop = result.drop;
      const clear =
        result.outcome === 'stage' || result.outcome === 'cleared' || result.outcome === 'won';
      if (!Number.isSafeInteger(drop.settlement.payout) || !Number.isSafeInteger(result.state.cash))
        throw Error('Unsafe settlement');
      if (run.dropIndex === opening) {
        ratios.push(drop.settlement.payout / quota);
        cleared += Number(clear);
        cash += drop.cashEarned;
        let accounted = 0;
        const partAt = (id: number) => run.placements.find((p) => p.pegId === id)?.part;
        for (const event of drop.ledger) {
          if (!('cash' in event) || !event.cash) continue;
          for (const share of sharesOf(event, partAt)) {
            if (!share.cash) continue;
            cashBySource[share.source.id] = (cashBySource[share.source.id] ?? 0) + share.cash;
            accounted += share.cash;
          }
        }
        if (accounted !== drop.cashEarned) throw Error('Cash attribution mismatch');
        capped += Number(drop.ledger.some((e) => e.kind === 'cap'));
        saturated += Number(
          drop.ledger.some(
            (e) =>
              'after' in e &&
              (e.after.multMilli >= TALLY_CAP.multMilli || e.after.chips >= TALLY_CAP.chips),
          ),
        );
      }
      sectionClears += Number(clear);
      run = result.state;
    }
  }
  ratios.sort((a, b) => a - b);
  const percentile = (p: number) => Number(ratios[Math.ceil(p * count) - 1]!.toFixed(3));
  if (process.argv.includes('--guard')) {
    if (first !== 20001 || count !== 256)
      throw Error('Balance guard requires the fixed 20001–20256 cohort.');
    const ordinaryFloor = key === 'fresh' ? 240 : key === 'mint' ? [80, 55, 40][stage - 1]! : 0;
    if (sectionClears < ordinaryFloor)
      throw Error(`${key} stage ${stage}: only ${sectionClears} clears`);
    if (key === 'maxStack' && (saturated > 1 || percentile(0.95) > [6000, 2500, 1500][stage - 1]!))
      throw Error(`Max stack stage ${stage}: P95 ${percentile(0.95)}, ceiling hits ${saturated}`);
  }
  console.log(
    JSON.stringify({
      key,
      first,
      stage,
      count,
      median: percentile(0.5),
      p95: percentile(0.95),
      cleared,
      sectionClears,
      cash,
      cashBySource,
      capped,
      saturated,
    }),
  );
}
