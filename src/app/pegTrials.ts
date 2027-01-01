import {
  AIM,
  buildPegs,
  displacedBy,
  encounter,
  hazardGuards,
  hazardMap,
  setupHazards,
  isGuardPeg,
  type HazardId,
  meterFor,
  openPack,
  pegPairs,
  placementMap,
  previewPegLaunch,
  socketsFor,
  sortPlacements,
  step,
  zoneAt,
  type Cabinet,
  type PartId,
  type RunState,
  type StampId,
} from '../core/index.ts';
import type { RoundContributions } from './roundContributions.ts';

export interface PegOffer {
  id: PartId;
  price: number;
  edition?: StampId;
  prize?: boolean;
}
export function fittedLinks(
  cab: Cabinet,
  before: ReadonlyMap<number, PartId>,
  sockets: readonly number[],
  part: PartId,
  run?: RunState,
) {
  const after = new Map(before);
  for (const id of displacedBy(cab, before, sockets)) after.delete(id);
  for (const id of sockets) after.set(id, part);
  if (run) {
    const plan = encounter({ ...run, placements: sortPlacements(after) }, cab);
    for (const id of plan.taken) after.delete(id);
    if (run.exhibits?.pawn !== undefined) after.delete(run.exhibits.pawn);
  }
  return pegPairs(cab, after).filter((p) => sockets.includes(p.a) || sockets.includes(p.b));
}

// The Collector or a pawn can disable a guard. Resolve ties exactly as the live drop does.
export function activeBoard(cab: Cabinet, state: RunState) {
  const active = placementMap(state.placements);
  const ranks = new Map(state.placements.map((p) => [p.pegId, p.rank ?? 0]));
  for (const id of encounter(state, cab).taken) active.delete(id);
  if (state.exhibits?.pawn !== undefined) active.delete(state.exhibits.pawn);
  return { active, ranks };
}
export function forecastGuards(
  cab: Cabinet,
  state: RunState,
  hazards: ReadonlyMap<number, HazardId>,
) {
  const { active, ranks } = activeBoard(cab, state);
  return hazardGuards(cab, active, hazards, ranks);
}

/** Both alternatives take the normal placement and level-start paths on copies.
 * Use the same independent streams for each column of the comparison. */
export function pegTrial(
  cab: Cabinet,
  run: RunState,
  offer: PegOffer,
  stats?: RoundContributions | null,
) {
  const w = run.workshop;
  if (run.phase !== 'workshop' || !w || openPack(w)) return null;
  const { id: part, price, edition } = offer;
  const before = placementMap(run.placements);
  const paid = price > 0;
  const placing: RunState = {
    ...run,
    cash: Math.max(run.cash, price),
    phase: 'placing',
    workshop: {
      ...w,
      pending: {
        part,
        price,
        source: offer.prize ? 'prize' : paid ? 'shop' : 'draft',
        ...(edition && { stamp: edition }),
      },
    },
  };
  const base = step(run, { type: 'leaveWorkshop' }).state;
  const meter = meterFor(base);
  const safe = Array.from({ length: AIM.span + 1 }, (_, i) => i).filter(
    (i) => !['red', 'void'].includes(zoneAt(meter, i) ?? ''),
  );
  const aims = [0.15, 0.33, 0.5, 0.67, 0.85].map((f) => safe[Math.round((safe.length - 1) * f)]!);
  function protects(pegId: number): HazardId[] {
    if (!isGuardPeg(part) || part === 'aegisPeg') return [];
    // Replacing a peg can move a hazard. Use the post-placement forecast.
    const state = step(placing, { type: 'place', pegId }).state;
    const hazards = hazardMap(setupHazards(state, cab));
    return [...forecastGuards(cab, state, hazards)].flatMap(([id, source]) =>
      source === pegId ? [hazards.get(id)!] : [],
    );
  }
  const options = buildPegs(cab).flatMap((p) => {
    const ids = socketsFor(cab, part, p.id);
    if (!ids || ids[0] !== p.id || ids.includes(run.exhibits?.pawn ?? -1)) return [];
    const removed = displacedBy(cab, before, ids);
    if (removed.includes(run.exhibits?.pawn ?? -1)) return [];
    const partners = fittedLinks(cab, before, ids, part, run);
    const hits = ids.reduce((n, id) => n + (stats?.pegHits?.[id] ?? 0), 0);
    const occupied = removed.map((id) => before.get(id)!);
    return [
      {
        pegId: p.id,
        ids,
        partners,
        protects: protects(p.id),
        occupied,
        hits,
        label: 'R' + (p.row + 1) + ' · ' + (p.col + 1),
        row: p.row,
        col: p.col,
      },
    ];
  });
  const sorted = options
    .slice()
    .sort(
      (a, b) =>
        Number(!!a.occupied.length) - Number(!!b.occupied.length) ||
        b.protects.length - a.protects.length ||
        b.partners.length - a.partners.length ||
        b.hits - a.hits ||
        a.row - b.row ||
        Math.abs(a.col - 3) - Math.abs(b.col - 3),
    );
  const trialState = (pegId: number | null) => {
    if (pegId === null) return base;
    const placed = step(placing, { type: 'place', pegId });
    if (placed.rejected) throw Error(placed.rejected);
    return step(placed.state, { type: 'leaveWorkshop' }).state;
  };
  function measure(pegId: number | null) {
    const state = trialState(pegId);
    const sockets = options.find((p) => p.pegId === pegId)?.ids ?? [];
    const absent = encounter(state, cab).taken.some((id) => sockets.includes(id));
    function sample(i: number) {
      const result = previewPegLaunch(state, aims[i]!, i)!;
      const hit = result.ledger.some(
        (e) => (e.kind === 'contact' || e.kind === 'bandBounce') && sockets.includes(e.pegId),
      );
      return { payout: result.settlement.payout, hit: hit && !absent };
    }
    return { absent, sample };
  }
  return { options, sorted, aims, measure };
}

export interface TrialRow {
  payout: number;
  hit: boolean;
}
export function trialResults(rows: readonly TrialRow[], base: readonly TrialRow[]) {
  const median = (a: readonly TrialRow[]) =>
    a.map((v) => v.payout).sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  const payout = median(rows);
  return {
    payout,
    delta: payout - median(base),
    wins: rows.filter((r, i) => r.payout > base[i]!.payout).length,
    hits: rows.filter((r) => r.hit).length,
  };
}
