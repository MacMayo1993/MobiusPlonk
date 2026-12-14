/** Paired, unranked trials. Keep the same previous route, board, wallet and release with and without the card.
 * Run with node tools/scoring/exhibitAudit.ts [seeds] [early|mint] [--auto]. Workshop purchases are tested separately.
 */
import {
  STARTER_CABINET as cab,
  EXHIBITS,
  step,
  startContract,
  planHazards,
  meterX,
  meterFor,
  buildPegs,
  plainTargets,
  drainTargets,
  rememberPath,
  type RunState,
  type Exhibit,
} from '../../src/core/index.ts';
import { auditAim, auditRun } from './fixtures.ts';

const count = Number(process.argv[2] ?? 256);
const mint = process.argv[3] === 'mint';
const auto = process.argv.includes('--auto');
if (
  !Number.isSafeInteger(count) ||
  count < 1 ||
  !['early', 'mint'].includes(process.argv[3] ?? 'early')
)
  throw Error('Expected a positive seed count and early or mint board');
const pegs = buildPegs(cab);
const ids = (Object.keys(EXHIBITS) as Exhibit[]).filter(
  (id) => !['pawnShop', 'layaway'].includes(id),
);
const stats = new Map(
  ids.map((id) => [id, { fired: 0, higher: 0, lower: 0, cash: 0, lifts: [] as number[] }]),
);
function drop(run: RunState, at: number) {
  const result = step(run, { type: 'launch', at });
  if (!result.drop) throw Error(result.rejected);
  return result.drop;
}
for (let seed = 52001; seed < 52001 + count; seed++) {
  const starter = startContract(seed);
  const state: RunState = mint
    ? auditRun(seed, 'mint')
    : {
        ...starter,
        round: 3,
        roundsCleared: 2,
        cash: 10,
        hazards: planHazards(3, cab, starter.placements).hazards,
      };
  // Harvest a separate Closing route so replay rewards cannot see the next drop.
  const previous: RunState = {
    ...state,
    round: state.round - 1,
    roundsCleared: state.round - 2,
    stage: 3,
    dropIndex: 5,
    dropsLeft: 1,
    hazards: planHazards(state.round - 1, cab, state.placements).hazards,
  };
  const last = drop(previous, auditAim(previous));
  const trace = rememberPath(last);
  const run: RunState = { ...state, boardMemory: last.memory, exhibits: { trace } };
  const gold = meterFor(run).zones.find((z) => z.kind === 'crit')!;
  const aims = [auditAim(run), Math.floor((gold.from + gold.to) / 2)];
  const refs = aims.map((at) => drop(run, at));
  const x = meterX(cab, aims[0]!);
  const distance = (i: number) => Math.abs(pegs[i]!.x - x);
  const plain = plainTargets(run, cab).sort(
    (a, b) => a.row - b.row || distance(a.id) - distance(b.id),
  );
  const target = plain[0]!.id;
  const drain = drainTargets(run, cab, false)[0];
  const print = trace.prints.toSorted((a, b) => b.base - a.base)[0];
  const refund = trace.refunds[0];
  const mark = trace.stops.find((h) =>
    h.face === 0 ? pegs[h.peg]!.row >= 7 : pegs[h.peg]!.row <= 3,
  );
  const settings: Partial<Record<Exhibit, number[]>> = {
    carousel: [1],
    allIn: [8],
    rubberBand: [2, 3],
    vanishingPoint: [target],
    ...(mark && { bookmark: [mark.event] }),
    ...(print && { stencil: [print.event, target] }),
    ...(refund && { badPress: [refund.event, target] }),
    ...(drain && { safetyPin: [drain.pegId, plain.at(-1)!.id] }),
  };
  for (const id of ids) {
    const index = Number(['pair', 'collision'].includes(EXHIBITS[id].role));
    const control = refs[index]!;
    let equipped: RunState = { ...run, relics: [...run.relics, id] };
    // Compare automatic and aimed play only where both are available.
    const values =
      auto &&
      ['carousel', 'stencil', 'badPress', 'safetyPin', 'rubberBand', 'vanishingPoint'].includes(id)
        ? undefined
        : settings[id];
    if (values) {
      const result = step(equipped, { type: 'configure', id, values });
      if (result.rejected) throw Error(id + ' ' + result.rejected);
      equipped = result.state;
    }
    const trial = drop(equipped, aims[index]!);
    const s = stats.get(id)!;
    const diff = trial.settlement.payout - control.settlement.payout;
    s.higher += Number(diff > 0);
    s.lower += Number(diff < 0);
    s.cash += trial.cashEarned - control.cashEarned;
    s.fired += Number(
      trial.ledger.some((e) => e.kind === 'relic' && e.relic === id && !e.cardStamp),
    );
    s.lifts.push(diff / Math.max(1, control.settlement.payout));
  }
}
console.table(
  [...stats].map(([id, { lifts, ...counts }]) => ({
    id,
    ...counts,
    medianPct: Math.round(
      50 *
        (lifts.sort((a, b) => a - b)[Math.floor((count - 1) / 2)]! + lifts[Math.floor(count / 2)]!),
    ),
  })),
);
