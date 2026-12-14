/**
 * node tools/scoring/rounds.ts [runs] [mixed|gold] [first seed]
 * Compare real Contracts on the same seeds. Choose from the visible offers, put
 * parts on busy pegs and buy extra launches before other relics. No preview of
 * future drops, free purchases, retries or inspection of a drop's RNG stream.
 */
import {
  ROUNDS,
  STARTER_CABINET,
  STAGES,
  buildPegs,
  meterFor,
  startContract,
  step,
  type RunState,
} from '../../src/core/index.ts';
import { auditAim, quotaOf } from './fixtures.ts';

const runs = Number(process.argv[2] ?? 200);
const aim = process.argv[3] ?? 'mixed';
const first = Number(process.argv[4] ?? 1);
if (
  !['mixed', 'gold'].includes(aim) ||
  !Number.isSafeInteger(runs) ||
  runs < 1 ||
  !Number.isSafeInteger(first) ||
  first < 0 ||
  first + runs > 2 ** 32
)
  throw Error('Expected [runs] [mixed|gold] [first seed]');
const pegs = buildPegs(STARTER_CABINET);
const priorities = [
  'solarInversion',
  'sidecar',
  'goldNotchMitosis',
  'kingmaker',
  'twinHopper',
  'extraToken',
  'wishbone',
  'prismCascade',
  'lookingGlass',
  'brassResonance',
  'polarityPolish',
  'violetFusion',
];
const priority = (id: string) =>
  priorities.length - (priorities.includes(id) ? priorities.indexOf(id) : priorities.length);

function shop(start: RunState, hits: number[]) {
  let run = start;
  const busy = [...pegs].sort((a, b) => hits[b.id]! - hits[a.id]!);
  const empty = busy.filter(
    (p) =>
      !start.placements.some((x) => x.pegId === p.id) &&
      !start.hazards.some((x) => x.pegId === p.id),
  );
  draft: for (const [index] of start.workshop!.draft.entries()) {
    const pick = step(start, { type: 'pickDraft', index });
    if (pick.rejected) continue;
    for (const { id } of empty) {
      const place = step(pick.state, { type: 'place', pegId: id });
      if (!place.rejected) {
        run = place.state;
        break draft;
      }
    }
  }
  const pack = step(run, { type: 'buyPack', pack: 'relic' });
  if (!pack.rejected) {
    run = pack.state;
    const options = run
      .workshop!.packs!.relic!.cards.map((id, index) => ({ id, index }))
      .sort((a, b) => priority(b.id) - priority(a.id));
    for (const { index } of options) {
      const pick = step(run, { type: 'pickPack', pack: 'relic', index });
      if (!pick.rejected) {
        run = pick.state;
        break;
      }
    }
    if (!run.workshop!.packs!.relic!.done)
      run = step(run, { type: 'skipPack', pack: 'relic' }).state;
  }
  for (const [index, offer] of (run.workshop!.shopOffers ?? []).entries()) {
    if (offer?.kind === 'relic') run = step(run, { type: 'buyShopOffer', index }).state;
  }
  for (const ability of [...run.relics].sort((a, b) => priority(b) - priority(a))) {
    const upgrade = step(run, {
      type: 'upgradeCard',
      ability,
      rank: run.relicRanks?.[ability] ?? 0,
    });
    if (!upgrade.rejected) {
      run = upgrade.state;
      break;
    }
  }
  const next = step(run, { type: 'leaveWorkshop' });
  if (next.rejected) throw Error(next.rejected);
  return next.state;
}

const stats = ROUNDS.map(() =>
  [1, 2, 3].map(() => ({
    reached: 0,
    one: 0,
    cleared: 0,
    last: 0,
    drops: 0,
    firstScores: [] as number[],
    target: 0,
  })),
);
let won = 0;
for (let seed = first; seed < first + runs; seed++) {
  let run = startContract(seed);
  const hits = pegs.map(() => 0);
  let attempt = 0;
  while (run.phase === 'aiming') {
    const meter = meterFor(run);
    const crit = meter.zones.find((z) => z.kind === 'crit');
    const at = aim === 'gold' && crit ? Math.floor((crit.from + crit.to) / 2) : auditAim(run);
    const res = step(run, { type: 'launch', at });
    if (!res.drop) throw Error(res.rejected ?? 'Missing drop');
    for (const event of res.drop.ledger) if (event.kind === 'contact') hits[event.pegId]!++;
    const row = stats[run.round - 1]![run.stage! - 1]!;
    attempt++;
    if (attempt === 1) {
      row.target = quotaOf(run);
      row.reached++;
      row.firstScores.push(res.applied!.after);
    }
    row.drops++;
    if (run.dropsLeft === 1) row.last++;
    if (res.outcome !== 'continue' && res.outcome !== 'lost') {
      row.cleared++;
      if (attempt === 1) row.one++;
      attempt = 0;
    }
    run = res.state;
    if (run.phase === 'workshop') run = shop(run, hits);
  }
  if (run.phase === 'won') won++;
  else if (run.phase !== 'lost') throw Error(run.phase);
}
console.log(aim, runs, 'seeds from', first, 'wins', won);
console.log('Level Stage Target Reached Cleared One-drop Final-drop Mean-drops Median-opener');
for (const [i, level] of stats.entries())
  for (const [j, s] of level.entries()) {
    if (!s.reached) continue;
    s.firstScores.sort((a, b) => a - b);
    const mid = Math.floor(s.reached / 2);
    const median =
      s.reached % 2 ? s.firstScores[mid]! : (s.firstScores[mid - 1]! + s.firstScores[mid]!) / 2;
    console.log(
      i + 1,
      STAGES[(j + 1) as 1 | 2 | 3].name,
      s.target,
      s.reached,
      s.cleared,
      s.one,
      s.last,
      (s.drops / s.reached).toFixed(2),
      median,
    );
  }
