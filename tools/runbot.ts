// Whole-run balance bot: plays PLÖNK RUNs through the real step function and reports how far
// boards get, and what each part and stamp is worth.
//
//   node tools/runbot.ts [--runs 100] [--strategy greedy|random|both] [--seed 1]
//   --steer casual|practiced|rails|perfect plays real drops with a hand on the board (tools/steeringHand.ts).
//   --cabinet cylinder|klein plays another board.
//   --rung 1..6 plays a step of the difficulty ladder (src/core/content/ladder.ts).
//   --cards new|levels locks what a new player, or one with no wins, has not earned (content/unlocks.ts).
//   --goals 'a,b,…' tries other base quotas for levels 1 to 10 without editing the content.
//   --json prints one line of counts, for adding up batches run side by side.
//   node tools/runbot.ts --flip-trials 32 --strategy random --seed 1 --runs 64
//   --trial-offset starts an independent batch of bot decisions for a repeat measurement.
//
// Aiming previews meter stops on preview seeds (never a real drop's stream), takes the best stop
// that is not red, and misses it by a little as a person would. Workshops see only what a player is
// shown: the draft and the unified shop shelf (shopOffers, bought with uyShopOffer). Greedy tries
// each part on offer (stamped ones included) at a handful of sockets and keeps the placement whose
// preview pays best, keeps a disc that clearly helps the next drop, strikes stamps on the busiest
// pegs, and buys one relic when cash allows. Random buys on a coin flip and places at random.
//
// A part's worth is the receipt's: how much a drop's payout falls without it (src/app/receipt.ts).
import {
  AIM,
  BOSS_IDS,
  BOSSES,
  cabinetById,
  bossFor,
  buildPegs,
  createRng,
  deriveSeed,
  isRung,
  lockedCards,
  meterFor,
  PART_IDS,
  PARTS,
  ROUNDS,
  shopOfferPrice,
  socketsFor,
  STAMP_IDS,
  STAMPS,
  STARTER_CABINET,
  startContract,
  step,
  zoneAt,
  type BossId,
  type DropResult,
  type PartId,
  type Rng,
  type RunState,
  type ShopOffer,
  type StampId,
} from '../src/core/index.ts';
import { dropReceipt, lineText } from '../src/app/receipt.ts';

import { HANDS, steeredLaunch, type HandName } from './steeringHand.ts';

type Strategy = 'greedy' | 'random';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const runs = Number(arg('runs') ?? 100);
const firstSeed = Number(arg('seed') ?? 1);
const which = arg('strategy') ?? 'both';
const strategies: Strategy[] = which === 'both' ? ['greedy', 'random'] : [which as Strategy];

const steer = arg('steer') as HandName | undefined;
if (steer !== undefined && !(steer in HANDS))
  throw new Error('Use --steer casual, practiced, rails or perfect.');
const goals = arg('goals')?.split(',').map(Number);
if (goals) {
  if (goals.length !== ROUNDS.length || goals.some((g) => !Number.isSafeInteger(g) || g < 1))
    throw new Error('Use ten whole goals.');
  // This process only: the content file stays as it is.
  goals.forEach((quota, i) => ((ROUNDS[i] as { quota: number }).quota = quota));
}

const rung = Number(arg('rung') ?? 1);
if (!isRung(rung)) throw new Error('Use --rung 1 to 6.');
const cards = arg('cards') ?? 'all';
if (!['all', 'levels', 'new'].includes(cards)) throw new Error('Use --cards all, levels or new.');
const locked =
  cards === 'all' ? [] : lockedCards({ cleared: cards === 'new' ? 0 : 10, ladder: {} });
const board = cabinetById(arg('cabinet') ?? STARTER_CABINET.id);
if (!board) throw new Error('Use --cabinet starter, cylinder or klein.');
const cabinet = board;
const pegs = buildPegs(cabinet);
/** Meter stops the bot considers. */
const STOPS = Array.from({ length: 10 }, (_, i) => Math.round(((i + 0.5) * AIM.span) / 10));
/** How far off its chosen stop the bot's hand lands, either way. */
const MISS = Math.round(AIM.span * 0.02);
const PREVIEWS = 3;
/** Preview drops use drop indexes from here up: far past any real drop in a round. */
const PREVIEW_INDEX = 10_000;
const SOCKET_TRIES = 6;

/** Mean payout of launching at `at` on preview seeds: the drop's own stream is never used. */
function preview(state: RunState, at: number, seeds = PREVIEWS): number {
  let sum = 0;
  for (let i = 0; i < seeds; i++) {
    // A drop index no real drop reaches gives a fresh stream, while the run seed (which picks the
    // bosses) and the drop's parity (which way the Pendulum leans) stay the drop's own.
    const trial = { ...state, dropIndex: PREVIEW_INDEX + 2 * i + (state.dropIndex % 2) };
    const result = step({ ...trial, phase: 'aiming' }, { type: 'launch', at });
    sum += result.drop?.settlement.payout ?? 0;
  }
  return sum / seeds;
}

/** The board's best stops this round, best first, on a state ready to aim. */
function rankStops(state: RunState): number[] {
  return STOPS.map((at) => ({ at, value: preview(state, at) }))
    .sort((a, b) => b.value - a.value)
    .map((s) => s.at);
}

/** How good a board is: the best of its top stops, previewed again. */
function boardValue(state: RunState, stops: readonly number[]): number {
  return Math.max(...stops.slice(0, 2).map((at) => preview(state, at, 2)));
}

/** The first ranked stop that the drop's meter does not make red, give or take a hand's miss. */
function chooseStop(state: RunState, ranked: readonly number[], rng: Rng): number {
  const meter = meterFor(state);
  const crit = meter.zones.find((z) => z.kind === 'crit');
  // A crit notch near a good stop is worth aiming for: it adds a disc.
  const good = ranked.slice(0, 3);
  if (crit && good.some((at) => Math.abs(at - (crit.from + crit.to) / 2) < AIM.span * 0.08)) {
    return Math.round((crit.from + crit.to) / 2);
  }
  for (const at of ranked) {
    const hand = at + rng.int(2 * MISS + 1) - MISS;
    const stop = Math.max(0, Math.min(AIM.span, hand));
    if (zoneAt(meter, stop) !== 'red') return stop;
  }
  return ranked[0]!;
}

interface Tracker {
  /** Contacts per peg over the run, for choosing where stamps go. */
  readonly contacts: Map<number, number>;
  stops: number[];
}

interface PartStats {
  offered: number;
  taken: number;
  drops: number;
  /** Worth per drop it was on the board for (medians: a few runaway drops swamp a mean). */
  worths: number[];
  /** Its share of each paying drop's payout. */
  shares: number[];
  cash: number;
  runsOwned: number;
  wins: number;
}
const blank = (): PartStats => ({
  offered: 0,
  taken: 0,
  drops: 0,
  worths: [],
  shares: [],
  cash: 0,
  runsOwned: 0,
  wins: 0,
});

interface Report {
  strategy: Strategy;
  runs: number;
  won: number;
  clearedRounds: number[];
  reached: number[];
  cleared: number[];
  dropPayouts: number[][];
  /** Boss rounds reached and cleared, by boss. */
  bosses: Map<BossId, { reached: number; cleared: number }>;
  parts: Map<string, PartStats>;
  /** Drops with a tally or payout outside the safe integer range. */
  runaway: number;
  biggest: number;
  /** What the first runaway drop was built on. */
  runawayCause: string;
}

function record(report: Report, drop: DropResult, before: RunState): void {
  const payout = drop.settlement.payout;
  const runaway =
    !Number.isSafeInteger(payout) ||
    !Number.isSafeInteger(drop.finalTally.chips) ||
    !Number.isSafeInteger(drop.finalTally.multMilli);
  if (runaway) report.runaway++;
  report.biggest = Math.max(report.biggest, payout);
  const map = new Map(before.placements.map((p) => [p.pegId, p.part]));
  const receipt = dropReceipt(drop, (id) => map.get(id));
  if (runaway && !report.runawayCause) {
    const crossings = drop.stats.physicalCrossings;
    report.runawayCause =
      `${crossings} crossings, ${drop.stats.contacts} contacts; ` +
      receipt.lines
        .slice(0, 4)
        .map((l) => `${l.source.label} (${l.hits} hits, ${lineText(l)})`)
        .join('; ');
  }
  const present = new Set<string>([
    ...before.placements.map((p) => `part:${p.part}`),
    ...(before.stamps ?? []).map((s) => `stamp:${s.stamp}`),
  ]);
  for (const id of present) {
    const stats = report.parts.get(id) ?? blank();
    const line = receipt.lines.find((l) => l.source.id === id);
    stats.drops++;
    stats.cash += line?.cash ?? 0;
    // Worth and share are taken over the drops it scored in; how often that is, is its hit rate.
    if (!line) continue;
    stats.worths.push(line.worth);
    if (payout > 0) stats.shares.push(line.worth / payout);
    report.parts.set(id, stats);
  }
}

const statsFor = (report: Report, id: string): PartStats => {
  const stats = report.parts.get(id) ?? blank();
  report.parts.set(id, stats);
  return stats;
};

/** Every socket a part can take, as peg ids it would be placed from. */
const socketsOf = (part: PartId): number[] =>
  pegs.filter((peg) => socketsFor(cabinet, part, peg.id) !== null).map((peg) => peg.id);

/** Try `part` at a few sockets (from `place`), keep the best by preview; null if none is better. */
function bestPlacement(
  state: RunState,
  part: PartId,
  rng: Rng,
  tracker: Tracker,
  place: (state: RunState) => RunState | null,
): { state: RunState; value: number } | null {
  const candidates = rng.shuffle(socketsOf(part)).slice(0, SOCKET_TRIES);
  let best: { state: RunState; value: number } | null = null;
  for (const pegId of candidates) {
    const pending = place(state);
    if (!pending) return null;
    const placed = step(pending, { type: 'place', pegId });
    if (placed.rejected) continue;
    const value = boardValue(aimingCopy(placed.state), tracker.stops);
    if (!best || value > best.value) best = { state: placed.state, value };
  }
  return best;
}

/** A workshop state as if the next round had started, for previews. */
function aimingCopy(state: RunState): RunState {
  const left = step(state, { type: 'leaveWorkshop' });
  return left.rejected ? state : left.state;
}

function workshop(
  state: RunState,
  strategy: Strategy,
  rng: Rng,
  tracker: Tracker,
  report: Report,
): RunState {
  const w = state.workshop!;
  for (const part of w.draft) statsFor(report, `part:${part}`).offered++;
  // Only the unified shelf the player is shown: never the legacy split stock.
  const shelf = w.shopOffers ?? [];
  for (const offer of shelf) {
    if (offer?.kind === 'part') statsFor(report, `part:${offer.part}`).offered++;
    if (offer && (offer.kind === 'stamp' || (offer.kind === 'part' && offer.stamp)))
      statsFor(report, `stamp:${offer.stamp!}`).offered++;
  }
  const took = (offer: ShopOffer): void => {
    if (offer.kind === 'part') statsFor(report, `part:${offer.part}`).taken++;
    if (offer.kind === 'stamp' || (offer.kind === 'part' && offer.stamp))
      statsFor(report, `stamp:${offer.stamp!}`).taken++;
  };
  const buy = (s: RunState, index: number): RunState | null => {
    const r = step(s, { type: 'buyShopOffer', index });
    return r.rejected ? null : r.state;
  };

  if (strategy === 'random') {
    const index = rng.int(w.draft.length);
    const part = w.draft[index]!;
    const picked = step(state, { type: 'pickDraft', index }).state;
    const sockets = socketsOf(part);
    const placed = step(picked, { type: 'place', pegId: sockets[rng.int(sockets.length)]! });
    state = placed.rejected ? step(picked, { type: 'cancelPlacement' }).state : placed.state;
    if (!placed.rejected) statsFor(report, `part:${part}`).taken++;
    // Each affordable offer on the shelf, bought on a coin flip and placed at random.
    for (let i = 0; i < shelf.length; i++) {
      const offer = state.workshop!.shopOffers?.[i];
      if (
        !offer ||
        shopOfferPrice(offer, state.workshop?.purchases) > state.cash ||
        rng.next() < 0.5
      )
        continue;
      const bought = buy(state, i);
      if (!bought) continue;
      if (bought.phase !== 'placing') {
        state = bought;
        took(offer);
        continue;
      }
      const targets = offer.kind === 'part' ? socketsOf(offer.part) : pegs.map((p) => p.id);
      const done = step(bought, { type: 'place', pegId: targets[rng.int(targets.length)]! });
      if (done.rejected) state = step(bought, { type: 'cancelPlacement' }).state;
      else {
        state = done.state;
        took(offer);
      }
    }
    return state;
  }

  // Greedy: the draft pick whose best placement previews best (or none, if nothing helps).
  const now = boardValue(aimingCopy(state), tracker.stops);
  let pick: { state: RunState; value: number; part: PartId } | null = null;
  w.draft.forEach((part, index) => {
    const best = bestPlacement(state, part, rng, tracker, (s) => {
      const r = step(s, { type: 'pickDraft', index });
      return r.rejected ? null : r.state;
    });
    if (best && (!pick || best.value > pick.value)) pick = { ...best, part };
  });
  const chosen = pick as { state: RunState; value: number; part: PartId } | null;
  if (chosen && chosen.value >= now) {
    state = chosen.state;
    statsFor(report, `part:${chosen.part}`).taken++;
  }
  // The shelf, in the order a player reads it: parts (stamped ones included) and discs when the
  // preview says they help, stamps on the right peg, and one relic with cash to spare.
  const busiest = [...tracker.contacts].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  let relicBought = false;
  for (let i = 0; i < shelf.length; i++) {
    const offer = state.workshop!.shopOffers?.[i];
    if (!offer || shopOfferPrice(offer, state.workshop?.purchases) > state.cash) continue;
    if (offer.kind === 'part') {
      const base = boardValue(aimingCopy(state), tracker.stops);
      const best = bestPlacement(state, offer.part, rng, tracker, (s) => buy(s, i));
      if (best && best.value > base * 1.05) {
        state = best.state;
        took(offer);
      }
    } else if (offer.kind === 'stamp') {
      const stamped = new Set((state.stamps ?? []).map((s) => s.pegId));
      // Minimalist pays where PLONKS do not go: the quietest peg; the rest go where they go.
      const order = offer.stamp === 'minimalist' ? [...busiest].reverse() : busiest;
      const target = order.find((id) => !stamped.has(id)) ?? rng.int(pegs.length);
      const bought = buy(state, i);
      if (!bought) continue;
      const done = step(bought, { type: 'place', pegId: target });
      if (done.rejected) state = step(bought, { type: 'cancelPlacement' }).state;
      else {
        state = done.state;
        took(offer);
      }
    } else if (offer.kind === 'disc') {
      // A disc plays the next drop only: keep it if that drop previews clearly better.
      const bought = buy(state, i);
      if (!bought) continue;
      const base = boardValue(aimingCopy(state), tracker.stops);
      if (boardValue(aimingCopy(bought), tracker.stops) > base * 1.1) state = bought;
    } else if (!relicBought && shopOfferPrice(offer, state.workshop?.purchases) + 2 <= state.cash) {
      const bought = buy(state, i);
      if (bought) {
        state = bought;
        relicBought = true;
      }
    }
  }
  return state;
}

function playRun(
  seed: number,
  strategy: Strategy,
  report: Report,
  rng = createRng(deriveSeed(seed, 'bot')),
  onDrop?: (drop: DropResult) => void,
): void {
  let state = startContract(seed, cabinet, undefined, rung);
  if (locked.length) state = { ...state, locked };
  // The hand has its own stream, so the bot shops and aims alike with or without it.
  const hand = createRng(deriveSeed(seed, 'bot-hand'));
  const tracker: Tracker = { contacts: new Map(), stops: [] };
  let rankedRound = -1;
  for (let guard = 0; guard < 400; guard++) {
    if (state.phase === 'aiming') {
      if (rankedRound !== state.round) {
        tracker.stops = strategy === 'random' ? rng.shuffle([...STOPS]) : rankStops(state);
        rankedRound = state.round;
        report.reached[state.round] = (report.reached[state.round] ?? 0) + 1;
        const boss = bossFor(state.seed, state.round);
        if (boss) {
          const b = report.bosses.get(boss) ?? { reached: 0, cleared: 0 };
          b.reached++;
          report.bosses.set(boss, b);
        }
      }
      const at = chooseStop(state, tracker.stops, rng);
      const before = state;
      // Dark launches are left to fall: a lean toward a big catcher would only cost more.
      const zone = zoneAt(meterFor(state), at);
      const result =
        steer && zone !== 'red' && zone !== 'void'
          ? steeredLaunch(state, cabinet, at, HANDS[steer], () => hand.next())
          : step(state, { type: 'launch', at });
      if (result.rejected || !result.drop) break;
      if (onDrop) onDrop(result.drop);
      else record(report, result.drop, before);
      (report.dropPayouts[before.round] ??= []).push(result.drop.settlement.payout);
      for (const e of result.drop.ledger)
        if (e.kind === 'contact')
          tracker.contacts.set(e.pegId, (tracker.contacts.get(e.pegId) ?? 0) + 1);
      state = result.state;
      if (result.outcome === 'cleared' || result.outcome === 'won') {
        report.cleared[before.round] = (report.cleared[before.round] ?? 0) + 1;
        const boss = bossFor(before.seed, before.round);
        if (boss) report.bosses.get(boss)!.cleared++;
      }
    } else if (state.phase === 'workshop') {
      state = workshop(state, strategy, rng, tracker, report);
      const left = step(state, { type: 'leaveWorkshop' });
      if (left.rejected) break;
      state = left.state;
    } else break;
  }
  if (onDrop && state.phase !== 'won' && state.phase !== 'lost')
    throw new Error('Incomplete trial for seed ' + seed);
  const won = state.phase === 'won';
  if (won) report.won++;
  report.clearedRounds.push(state.roundsCleared);
  const owned = new Set([
    ...state.placements.map((p) => `part:${p.part}`),
    ...(state.stamps ?? []).map((s) => `stamp:${s.stamp}`),
  ]);
  for (const id of owned) {
    const stats = statsFor(report, id);
    stats.runsOwned++;
    if (won) stats.wins++;
  }
}

const median = (values: readonly number[]): number => {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length / 2;
  return s.length % 2 ? s[Math.floor(m)]! : (s[m - 1]! + s[m]!) / 2;
};
const pct = (n: number, d: number): string => (d ? `${((100 * n) / d).toFixed(0)}%` : '-');
const pad = (s: string | number, n: number): string => String(s).padStart(n);

function print(report: Report): void {
  const r = report.runs;
  if (process.argv.includes('--json')) {
    const { strategy, runs: n, won, reached, cleared, dropPayouts } = report;
    const medians = dropPayouts.map((d) => median(d ?? []));
    console.log(JSON.stringify({ strategy, steer, runs: n, won, reached, cleared, medians }));
    return;
  }
  console.log(`\n=== ${report.strategy}: ${r} runs ===`);
  console.log(
    `won ${report.won} (${pct(report.won, r)}), median rounds cleared ${median(report.clearedRounds)}`,
  );
  console.log(
    `runaway drops (past exact arithmetic): ${report.runaway}; biggest payout ${report.biggest.toPrecision(3)}`,
  );
  if (report.runawayCause) console.log(`first runaway built on: ${report.runawayCause}`);
  console.log('boss              reached  cleared');
  for (const id of BOSS_IDS) {
    const b = report.bosses.get(id) ?? { reached: 0, cleared: 0 };
    console.log(
      `${BOSSES[id].name.padEnd(16)}  ${pad(b.reached, 7)}  ${pad(pct(b.cleared, b.reached), 7)}`,
    );
  }
  console.log('round  quota    reached  cleared  median drop');
  ROUNDS.forEach((round, i) => {
    const n = i + 1;
    const reached = report.reached[n] ?? 0;
    console.log(
      `${pad(n, 5)}  ${pad(round.quota, 6)}  ${pad(reached, 7)}  ${pad(pct(report.cleared[n] ?? 0, reached), 7)}  ${pad(median(report.dropPayouts[n] ?? []), 11)}`,
    );
  });
  console.log(
    '\nitem                 rarity    offered  taken  drops   scored  med worth  med share  cash/drop  owned  win%',
  );
  const ids = [...PART_IDS.map((p) => `part:${p}`), ...STAMP_IDS.map((s) => `stamp:${s}`)];
  const rows = ids
    .map((id) => ({ id, s: report.parts.get(id) ?? blank() }))
    .sort((a, b) => median(b.s.shares) - median(a.s.shares) || b.s.drops - a.s.drops);
  for (const { id, s } of rows) {
    const [kind, key] = id.split(':') as ['part' | 'stamp', string];
    const name =
      kind === 'part' ? PARTS[key as PartId].name : `${STAMPS[key as StampId].name} (stamp)`;
    const rarity = kind === 'part' ? PARTS[key as PartId].rarity : '';
    const worth = s.worths.length ? Math.round(median(s.worths)) : '-';
    const scored = pct(s.worths.length, s.drops);
    const share = s.shares.length ? `${(100 * median(s.shares)).toFixed(0)}%` : '-';
    const cash = s.drops ? (s.cash / s.drops).toFixed(2) : '-';
    console.log(
      `${name.padEnd(20)} ${rarity.padEnd(9)} ${pad(s.offered || '', 7)}  ${pad(s.taken, 5)}  ${pad(s.drops, 5)}  ${pad(scored, 7)}  ${pad(worth, 9)}  ${pad(share, 9)}  ${pad(cash, 9)}  ${pad(s.runsOwned, 5)}  ${pad(pct(s.wins, s.runsOwned), 4)}`,
    );
  }
}

function newReport(strategy: Strategy, runs: number): Report {
  return {
    strategy,
    runs,
    won: 0,
    clearedRounds: [],
    reached: [],
    cleared: [],
    dropPayouts: [],
    bosses: new Map(),
    parts: new Map(),
    runaway: 0,
    biggest: 0,
    runawayCause: '',
  };
}

function rankFlipSeeds(strategy: Strategy, trials: number, offset: number): void {
  const rows = [];
  for (let seed = firstSeed; seed < firstSeed + runs; seed++) {
    let chips = 0,
      crossed = 0,
      flipped = 0,
      drops = 0,
      crossingDrops = 0;
    const report = newReport(strategy, trials);
    for (let i = 0; i < trials; i++) {
      // Vary the player's choices, keeping the actual contract seed fixed. Give every
      // seed the same starting set of decision streams for a fairer comparison.
      const rng = createRng(deriveSeed(offset + i, 'flipSurvey', strategy));
      playRun(seed, strategy, report, rng, (drop) => {
        const seam = new Set<number>(),
          any = new Set<number>();
        for (const event of drop.ledger) {
          if (event.kind === 'cross') seam.add(event.discId);
          if ((event.kind === 'cross' && !event.straight) || event.kind === 'gateFlip')
            any.add(event.discId);
        }
        chips += drop.tracks.length;
        crossed += seam.size;
        flipped += any.size;
        drops++;
        if (seam.size) crossingDrops++;
      });
    }
    rows.push({ seed, chips, crossed, flipped, drops, crossingDrops });
  }
  rows.sort((a, b) => b.crossed / b.chips - a.crossed / a.chips || a.seed - b.seed);
  console.log(
    `\n${strategy}: ${trials} complete starter-board runs per seed, trial offset ${offset}`,
  );
  console.log(
    'seed,discs,seam_flipped_discs,any_flipped_discs,drops,drops_with_cross,seam_pct,any_flip_pct,cross_drop_pct',
  );
  for (const r of rows)
    console.log(
      [
        r.seed,
        r.chips,
        r.crossed,
        r.flipped,
        r.drops,
        r.crossingDrops,
        ((100 * r.crossed) / r.chips).toFixed(2),
        ((100 * r.flipped) / r.chips).toFixed(2),
        ((100 * r.crossingDrops) / r.drops).toFixed(2),
      ].join(','),
    );
}

const started = Date.now();
const survey = process.argv.includes('--flip-trials');
const trials = Number(arg('flip-trials'));
const offset = Number(arg('trial-offset') ?? 0);
if (
  !Number.isSafeInteger(runs) ||
  runs < 1 ||
  !Number.isSafeInteger(firstSeed) ||
  firstSeed < 0 ||
  firstSeed + runs > 0x100000000 ||
  !['greedy', 'random', 'both'].includes(which) ||
  (survey &&
    (!Number.isSafeInteger(trials) ||
      trials < 1 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset + trials > 0x100000000))
) {
  throw new Error(
    'Use a valid seed range, positive run and trial counts, and --strategy greedy, random or both.',
  );
}
for (const strategy of strategies) {
  if (survey) rankFlipSeeds(strategy, trials, offset);
  else {
    const report = newReport(strategy, runs);
    for (let i = 0; i < runs; i++) playRun(firstSeed + i, strategy, report);
    print(report);
  }
}
// To stderr, so that --json leaves nothing but records on stdout.
console.error(`\n${((Date.now() - started) / 1000).toFixed(1)}s`);
