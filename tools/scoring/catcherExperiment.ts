// Run baseline and candidate in separate Node processes so the game and its build never load
// the experiment. The candidate differs only at the direct catcher scoring operation.
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const [variant, first = '1', count = '256'] = process.argv.slice(2);
if (!variant) {
  throw Error('Usage: node tools/scoring/catcherExperiment.ts compare [firstSeed] [count]');
}

if (variant === 'compare') {
  const script = fileURLToPath(import.meta.url);
  const baseline = JSON.parse(
    execFileSync(process.execPath, [script, 'baseline', first, count], { encoding: 'utf8' }),
  );
  const candidate = JSON.parse(
    execFileSync(process.execPath, [script, 'candidate', first, count], { encoding: 'utf8' }),
  );
  console.log(
    JSON.stringify({ first: Number(first), count: Number(count), baseline, candidate }, null, 2),
  );
} else {
  if (variant !== 'candidate' && variant !== 'baseline') throw Error('Unknown variant');
  if (variant === 'candidate') {
    const simulator = new URL('../../src/core/sim/simulateDrop.ts', import.meta.url).href;
    const original = "if (bin.effect.kind === 'mult') collector.mulMult(bin.effect.factorMilli);";
    const replacement = `if (bin.effect.kind === 'mult') {
      const repeated = binLandCounts.has(slabOffset + index);
      if (repeated && bin.effect.factorMilli === 4000) collector.addMult(500);
      else collector.mulMult(bin.effect.factorMilli);
    }`;
    registerHooks({
      load(url, context, nextLoad) {
        const result = nextLoad(url, context);
        if (url !== simulator) return result;
        const source = String(result.source);
        if (source.split(original).length !== 2)
          throw Error('Catcher experiment patch no longer matches');
        return { ...result, source: source.replace(original, replacement) };
      },
    });
  }

  const { auditAim, auditRun, quotaOf, loadouts } = await import('./fixtures.ts');
  const { step, TALLY_CAP } = await import('../../src/core/index.ts');
  const from = Number(first);
  const samples = Number(count);
  if (!Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(samples) || samples < 1)
    throw Error('Expected non-negative first seed and positive count');

  function quantile(values: number[], p: number): number {
    return values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]!;
  }
  const rows = [];
  for (const loadout of loadouts) {
    for (const stage of [1, 2, 3] as const) {
      const ratios: number[] = [];
      const payouts: number[] = [];
      let cash = 0;
      let clears = 0;
      let capped = 0;
      let repeats = 0;
      let ceiling = 0;
      let galton = 0;
      for (let seed = from; seed < from + samples; seed++) {
        const run = { ...auditRun(seed, loadout), stage };
        const { drop, rejected } = step(run, { type: 'launch', at: auditAim(run) });
        if (!drop || rejected) throw Error(rejected ?? 'No drop');
        const seen = new Set<string>();
        for (const e of drop.ledger) {
          if (e.kind !== 'bin') continue;
          const op = e.ops[0];
          const timesFour =
            op?.kind === 'mulMult' && (op.factorMilli === 4000 || op.factorMilli === 250);
          const softened =
            variant === 'candidate' && op?.kind === 'addMult' && Math.abs(op.milli) === 500;
          if (!timesFour && !softened) continue;
          const slab = `${e.row}:${e.bin}`;
          if (seen.has(slab)) repeats++;
          seen.add(slab);
        }
        const payout = drop.settlement.payout;
        const quota = quotaOf(run);
        if (!Number.isSafeInteger(payout) || !Number.isSafeInteger(drop.cashEarned))
          throw Error(`Unsafe scoring result for ${loadout}/${stage}/${seed}`);
        cash += drop.cashEarned;
        payouts.push(payout);
        ratios.push(payout / quota);
        clears += Number(payout >= quota);
        capped += Number(drop.ledger.some((e) => e.kind === 'cap'));
        ceiling += Number(
          drop.ledger.some(
            (e) =>
              'after' in e &&
              (e.after.chips >= TALLY_CAP.chips || e.after.multMilli >= TALLY_CAP.multMilli),
          ),
        );
        galton += Number(drop.ledger.some((e) => e.kind === 'relic' && e.audit?.galtonClosing));
      }
      rows.push({
        loadout,
        stage,
        medianPayout: quantile(payouts, 0.5),
        medianRatio: quantile(ratios, 0.5),
        p95Ratio: quantile(ratios, 0.95),
        clears,
        cash,
        repeats,
        capped,
        ceiling,
        galton,
      });
    }
  }
  console.log(JSON.stringify(rows));
}
