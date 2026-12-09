// Usage: node tools/savantBalance.ts shots|levels|runs [count] [firstSeed] [starter|plonked] [redMissPercent]
// Writes one CSV row per trial. Forced squads isolate scoring; shop campaigns acquire cards via step().
import {
  AIM,
  bossFor,
  buildPegs,
  createRng,
  deriveSeed,
  meterFor,
  plantHazards,
  roundInfo,
  SAVANT_IDS,
  shopOfferPrice,
  relicPurchaseBlock,
  GALLERY_SLOTS,
  socketsFor,
  stageQuota,
  startContract,
  STARTER_CABINET as cabinet,
  step,
  TALLY_CAP,
  zoneAt,
  type RelicId,
  type RunState,
} from '../src/core/index.ts';
import { PLONK_RANK } from '../src/core/content/upgrades.ts';

const [mode = 'shots', size = '128', first = '1', board = 'starter', miss = '0'] =
  process.argv.slice(2);
const missPercent = Number(miss);
if (!Number.isInteger(missPercent) || missPercent < 0 || missPercent > 100)
  throw Error('redMissPercent must be 0–100');
if (!['starter', 'plonked'].includes(board) || (mode === 'runs' && board !== 'starter'))
  throw Error('Only controlled trials support plonked starter pegs');
const n = Number(size),
  start = Number(first);
if (
  !['shots', 'levels', 'runs'].includes(mode) ||
  !Number.isSafeInteger(n) ||
  n < 1 ||
  !Number.isSafeInteger(start) ||
  start < 0
)
  throw Error('Expected shots|levels|runs, positive trial count, and non-negative first seed');

const ids = SAVANT_IDS;
const pegs = buildPegs(cabinet);
const original = ids.filter((id) => id !== 'savantGalton' && id !== 'savantEuclid');
const newPair: RelicId[] = ['savantEuclid', 'savantGalton'];
const branchPair: RelicId[] = ['savantGalton', 'savantEscher'];
function stopFor(run: RunState) {
  const meter = meterFor(run);
  const red = meter.zones.find((z) => z.kind === 'red');
  if (
    missPercent &&
    red &&
    createRng(deriveSeed(run.seed, 'savantBalanceMiss', run.round, run.dropIndex)).int(100) <
      missPercent
  )
    return Math.floor((red.from + red.to) / 2);
  const rng = createRng(deriveSeed(run.seed, 'savantBalanceAim', run.round, run.dropIndex));
  const crit = meter.zones.find((z) => z.kind === 'crit');
  if (crit && rng.int(4) === 0) return Math.floor((crit.from + crit.to) / 2);
  for (let i = 0; i < 1000; i++) {
    const at = rng.int(AIM.span);
    if (!zoneAt(meter, at)) return at;
  }
  throw Error('No neutral aim');
}

function finalLevel(seed: number, relics: RelicId[]): RunState {
  const initial = startContract(seed);
  const placements =
    board === 'plonked'
      ? initial.placements.map((p) => ({ ...p, rank: PLONK_RANK }))
      : initial.placements;
  return {
    ...initial,
    round: 10,
    roundsCleared: 9,
    relics,
    placements,
    hazards: plantHazards(seed, 10, cabinet, placements, bossFor(seed, 10)),
  };
}

function shop(run: RunState, savants: boolean): RunState {
  const shelf = run.workshop!;
  const rng = createRng(deriveSeed(run.seed, 'savantBalanceDraft', shelf.nextRound));
  // Both policies take one random free part at an empty legal socket when possible.
  const index = rng.int(shelf.draft.length);
  const part = shelf.draft[index]!;
  const socket = rng.shuffle(pegs).find((p) => {
    const targets = socketsFor(cabinet, part, p.id);
    return (
      targets && targets.every((id) => !run.placements.some((existing) => existing.pegId === id))
    );
  });
  if (socket) {
    const picked = step(run, { type: 'pickDraft', index });
    if (picked.rejected) throw Error(picked.rejected);
    const placed = step(picked.state, { type: 'place', pegId: socket.id });
    if (placed.rejected) throw Error(placed.rejected);
    run = placed.state;
  }
  // Same budget: at most one affordable offered relic, never reroll. Savant-first falls back to standard.
  const offers = shelf.shopOffers ?? [];
  const affordable = offers.flatMap((o, i) =>
    o?.kind === 'relic' &&
    !relicPurchaseBlock(run.relics, o.relic, run.cardStamps) &&
    shopOfferPrice(o, run.workshop?.purchases) <= run.cash
      ? [{ i, id: o.relic }]
      : [],
  );
  const choice =
    (savants ? affordable.find((o) => ids.includes(o.id)) : undefined) ??
    affordable.find((o) => !ids.includes(o.id));
  if (choice) {
    const bought = step(run, { type: 'buyShopOffer', index: choice.i });
    if (bought.rejected) throw Error(bought.rejected);
    run = bought.state;
  }
  const left = step(run, { type: 'leaveWorkshop' });
  if (left.rejected) throw Error(left.rejected);
  return left.state;
}

// Explore shop commands on immutable states. A paid part or motif counts only after placing it.
function* legalPurchases(run: RunState): Generator<RunState> {
  for (const [index, offer] of (run.workshop?.shopOffers ?? []).entries()) {
    if (!offer || shopOfferPrice(offer, run.workshop?.purchases) <= 0) continue;
    const bought = step(run, { type: 'buyShopOffer', index });
    if (bought.rejected) continue;
    if (bought.state.phase !== 'placing') {
      yield bought.state;
      continue;
    }
    for (const peg of pegs) {
      const placed = step(bought.state, { type: 'place', pegId: peg.id });
      if (!placed.rejected && placed.state.phase === 'workshop') yield placed.state;
    }
    if (offer.kind === 'stamp') {
      for (const relic of run.relics) {
        const placed = step(bought.state, { type: 'stampCard', relic });
        if (!placed.rejected && placed.state.phase === 'workshop') yield placed.state;
      }
    }
  }
}

function canBuyTwo(run: RunState): boolean {
  for (const first of legalPurchases(run)) {
    if (!legalPurchases(first).next().done) return true;
  }
  return false;
}

function trial(seed: number, label: string, relics: RelicId[], purchaseLimit = 0) {
  let run = mode === 'runs' ? startContract(seed) : finalLevel(seed, relics);
  let shops = 0,
    twoPicks = 0;
  let drops = 0,
    firstPay = 0,
    firstQuota = 0,
    firstCrit = 0,
    capped = 0,
    firstDiscs = 0,
    firstCross = 0,
    best = 0,
    ceiling = 0,
    entering10 = -1,
    total = 0;
  while (run.phase === 'aiming') {
    if (run.round === 10 && entering10 < 0)
      entering10 = run.relics.filter((id) => ids.includes(id)).length;
    const r = step(run, { type: 'launch', at: stopFor(run) });
    if (!r.drop || r.rejected) throw Error(r.rejected ?? 'No drop');
    const d = r.drop,
      pay = d.settlement.payout;
    if (!Number.isSafeInteger(pay)) throw Error('Unsafe payout');
    if (!drops) {
      firstPay = pay;
      firstCrit = Number(r.aim?.zone === 'crit');
      firstDiscs = d.stats.discs;
      firstCross = d.stats.physicalCrossings;
      firstQuota = stageQuota(
        roundInfo(run.round, seed).quota,
        run.round,
        run.stage,
        run.extraSockets,
      );
    }
    drops++;
    total += r.aim?.zone === 'red' ? -pay : pay;
    best = Math.max(best, pay);
    if (d.ledger.some((e) => e.kind === 'cap')) capped++;
    if (d.finalTally.chips >= TALLY_CAP.chips || d.finalTally.multMilli >= TALLY_CAP.multMilli)
      ceiling++;
    run = r.state;
    if (mode === 'shots') break;
    if (run.phase === 'workshop') {
      shops++;
      twoPicks += Number(canBuyTwo(run));
      run = shop(run, run.relics.filter((id) => ids.includes(id)).length < purchaseLimit);
    }
  }
  if (mode !== 'shots' && run.phase !== 'won' && run.phase !== 'lost')
    throw Error('Incomplete run');
  console.log(
    [
      seed,
      label,
      firstPay,
      firstQuota,
      firstCrit,
      firstDiscs,
      firstCross,
      drops,
      total,
      best,
      capped,
      ceiling,
      run.roundsCleared,
      Number(run.phase === 'won'),
      entering10,
      run.relics.filter((id) => ids.includes(id)).length,
      shops,
      twoPicks,
    ].join(','),
  );
}

const pairs = ids.flatMap((id, i) => ids.slice(i + 1).map((other) => [id, other]));
const sixes = pairs.map((omitted) => ids.filter((id) => !omitted.includes(id)));
const squads: RelicId[][] =
  mode === 'shots'
    ? [[], ...ids.map((id) => [id]), ...pairs, ...sixes]
    : [
        [],
        ...ids.map((id) => [id]),
        newPair,
        branchPair,
        ['savantMiro', 'savantGalton'],
        ['savantGalton', 'savantEscher', 'savantMobius'],
        original,
      ];
console.log(
  'seed,squad,firstPay,firstQuota,crit,discs,crossings,drops,total,best,capped,ceiling,cleared,won,entering10,savants,shops,twoPicks',
);
for (let seed = start; seed < start + n; seed++) {
  if (mode === 'runs') {
    trial(seed, 'Standard-only', []);
    for (const limit of [1, 2, 3]) trial(seed, 'Limit-' + limit, [], limit);
    trial(seed, 'Savant-first', [], GALLERY_SLOTS);
  } else
    for (const squad of squads)
      trial(seed, squad.map((id) => id.replace('savant', '')).join('+') || 'None', squad);
}
