import { buildPegs, socketsFor, type Cabinet } from '../cabinet.ts';
import {
  HOUSE_RULES,
  MACHINE_IDS,
  VISITOR_IDS,
  DRAWING,
  PLANS,
  type Visitor,
  type Machine,
  type PlanId,
} from '../content/expansion.ts';
import { MILLI, roundHalfUp } from '../fixed.ts';
import { createRng, deriveSeed } from '../rng.ts';
import { settle, type DropTally } from '../scoring.ts';
import type { LedgerEvent } from '../events.ts';
import { dropsForRound, type RunState } from './state.ts';

export interface Drawing {
  kind: PlanId;
  from: number;
  to: number;
  left: number;
}
export type Bid = 'pass' | 'premium';
export interface HouseMemory {
  column: number;
  peg: number | null;
  gain: number;
  progress: number;
}
export interface Encounter {
  visitor: Visitor | null;
  machine: Machine | null;
  center: number;
  phase: number;
  column: number;
  covered: number[];
  taken: number[];
  swapped: boolean;
  route: number[];
  progress: number;
  gain: number;
  price: number;
}
export function canDraw(
  cab: Cabinet,
  existing: readonly Drawing[],
  kind: PlanId,
  from: number,
  to: number,
  pegs = buildPegs(cab),
): boolean {
  if (
    existing.length >= DRAWING.slots ||
    !Object.hasOwn(PLANS, kind) ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from === to
  )
    return false;
  const a = pegs[from],
    b = pegs[to];
  if (!a || !b || existing.some((d) => [from, to].includes(d.from) || [from, to].includes(d.to)))
    return false;
  const distance = (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  return (
    distance <= DRAWING.reach * DRAWING.reach &&
    (kind !== 'incline' || a.y < b.y) &&
    (kind !== 'vesica' || distance <= DRAWING.lensReach * DRAWING.lensReach)
  );
}
export function visitorFor(seed: number, round: number): Visitor | null {
  const { firstVisitor, secondVisitor, interval } = HOUSE_RULES;
  const depth = round - secondVisitor;
  const i =
    round === firstVisitor ? 0 : depth >= 0 && depth % interval === 0 ? 1 + depth / interval : -1;
  return i < 0
    ? null
    : createRng(deriveSeed(seed, 'visitors')).shuffle(VISITOR_IDS)[i % VISITOR_IDS.length]!;
}
export function encounter(run: RunState, cab: Cabinet): Encounter {
  const round = run.workshop?.nextRound ?? run.round;
  const n = run.workshop ? 0 : run.dropIndex;
  const memory = run.house;
  const visitor = visitorFor(run.seed, round);
  const rng = createRng(deriveSeed(run.seed, 'encounter', round));
  const columns = rng.shuffle(cab.bins.map((_, i) => i));
  const route = columns.slice(0, 2);
  const covered: number[] = [];
  if (visitor === 'curator' && run.relics.length) {
    const start = (rng.int(run.relics.length) + n) % run.relics.length;
    for (let i = 0; i < Math.min(2, run.relics.length); i++)
      covered.push((start + i) % run.relics.length);
  }
  const target = run.placements.find((p) => p.pegId === memory?.peg) ?? run.placements[0];
  const taken =
    visitor === 'collector' && target
      ? [...(socketsFor(cab, target.part, target.pegId) ?? [target.pegId])]
      : [];
  const fixtures = createRng(deriveSeed(run.seed, 'fixtures')).shuffle(MACHINE_IDS);
  const field = createRng(deriveSeed(run.seed, 'motion', round, n));
  const candidates = buildPegs(cab).filter(
    (p) => p.row >= 2 && p.row < cab.rows.length - 2 && Math.abs(p.x - cab.width / 2) < 115,
  );
  const center = candidates.length ? field.pick(candidates).id : 0;
  const machine =
    round < HOUSE_RULES.firstRound || run.stage === 1 || !!run.workshop
      ? null
      : fixtures[(round - HOUSE_RULES.firstRound) % fixtures.length]!;
  return {
    visitor,
    machine,
    center,
    phase: field.int(360),
    column: memory?.column ?? columns[0]!,
    covered,
    taken,
    route,
    swapped: visitor === 'illusionist' && !!cab.topBins && n % 2 === 1,
    progress: run.workshop ? 0 : (memory?.progress ?? 0),
    gain: memory?.gain ?? 0,
    price:
      HOUSE_RULES.bid +
      Math.max(0, dropsForRound(run.relics, run.stage, run.relicRanks?.extraToken) - run.dropsLeft),
  };
}

/** Count only actual landings. A splash can pay a slot without lighting it. */
export function routeProgress(plan: Encounter, events: readonly LedgerEvent[]): number {
  let i = plan.progress;
  if (plan.visitor === 'cartographer')
    for (const e of events) if (e.kind === 'bin' && e.bin === plan.route[i]) i++;
  return i;
}
export function rememberDrop(plan: Encounter, events: readonly LedgerEvent[]): HouseMemory {
  let before = 0,
    gain = 0;
  const slots = new Map<number, number>(),
    pegs = new Map<number, number>();
  for (const e of events) {
    if (!('after' in e) || e.kind === 'verdict') continue;
    const points = settle(e.after, 1000).payout;
    const delta = Math.max(0, points - before);
    before = points;
    gain = Math.max(gain, delta);
    if (e.kind === 'bin') slots.set(e.bin, (slots.get(e.bin) ?? 0) + delta);
    if (e.kind === 'contact' && e.part) pegs.set(e.pegId, (pegs.get(e.pegId) ?? 0) + delta);
  }
  const best = (m: Map<number, number>) =>
    [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  return {
    column: best(slots) ?? plan.column,
    peg: best(pegs) ?? null,
    gain,
    progress: routeProgress(plan, events),
  };
}
export function verdict(
  plan: Encounter,
  events: readonly LedgerEvent[],
  tally: DropTally,
  bid?: Bid,
) {
  const h = HOUSE_RULES;
  let factor = 1000,
    cash = 0;
  switch (plan.visitor) {
    case 'bookmaker':
      if (events.some((e) => e.kind === 'bin' && e.bin === plan.column)) factor = h.bookTax;
      else cash = h.dodge;
      break;
    case 'cartographer':
      if (plan.progress < plan.route.length && plan.progress === routeProgress(plan, events))
        factor = h.mapTax;
      break;
    case 'mathematician':
      if (
        tally.chips * 1000 < tally.multMilli * h.lowRatio ||
        tally.chips * 1000 > tally.multMilli * h.highRatio
      )
        factor = h.balanceTax;
      break;
    case 'mimic': {
      const payout = settle(tally, 1000).payout;
      if (payout > 0) factor -= Math.min(h.mimicLimit, roundHalfUp((plan.gain / payout) * MILLI));
      break;
    }
    case 'auctioneer':
      factor = bid === 'premium' ? h.premium : bid ? 1000 : h.auctionTax;
  }
  return { factor, cash };
}
