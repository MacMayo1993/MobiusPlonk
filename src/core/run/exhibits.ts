import { buildPegs, type Cabinet, type Peg, type BinSpec } from '../cabinet.ts';
import {
  EXHIBIT_RULES as limits,
  EXHIBITS,
  isExhibit,
  strength,
  type Exhibit,
} from '../content/exhibits.ts';
import type { DropResult, Face } from '../events.ts';
import { termsOf } from '../content/ladder.ts';
import { MILLI, mulMilli } from '../fixed.ts';
import { settle } from '../scoring.ts';
import { neighbourSockets } from '../rules/links.ts';
import type { RunState, ShopOffer, HazardPlacement } from './state.ts';
import { planHazards } from './hazards.ts';

export interface TraceHit {
  event: number;
  peg: number;
  chip: number;
  face: Face;
  base: number;
  loss: number;
  drain: number;
}
export interface Trace {
  peak: number;
  trail: number[];
  paint: TraceHit[];
  stops: TraceHit[];
  prints: TraceHit[];
  refunds: TraceHit[];
}
export interface ExhibitState {
  choices?: Partial<Record<Exhibit, readonly number[]>>;
  trace?: Trace;
  used?: Partial<Record<'allIn' | 'bookmark' | 'safetyPin', true>>;
  pawn?: number;
  hold?: { offer: ShopOffer; due: number; price: number };
}
export function rememberPath(drop: DropResult): Trace {
  const best = drop.discScores.reduce((a, b) => (b.points > a.points ? b : a));
  const result: Trace = { peak: 0, trail: [], paint: [], stops: [], prints: [], refunds: [] };
  const landed = new Set<number>();
  const push = (list: TraceHit[], hit: TraceHit) => {
    list.push(hit);
    if (list.length > limits.historyLimit) list.shift();
  };
  drop.ledger.forEach((e, event) => {
    if (e.kind === 'bin') landed.add(e.discId);
    if ('after' in e && !e.global && !landed.has(e.discId))
      result.peak = Math.max(result.peak, settle(e.after).raw);
    if (e.kind !== 'contact' || e.passed) return;
    const hit = {
      event,
      peg: e.pegId,
      chip: e.discId,
      face: e.face,
      base: e.directBase ?? 0,
      loss: e.lostBase ?? 0,
      drain: e.lostMult ?? 0,
    };
    if (
      e.discId === best.discId &&
      result.trail.length < limits.historyLimit &&
      !result.trail.includes(hit.peg)
    )
      result.trail.push(hit.peg);
    if (
      !e.hazard &&
      !e.part &&
      !e.stamp &&
      result.paint.length < 10 &&
      !result.paint.some((p) => p.peg === hit.peg)
    )
      result.paint.push(hit);
    push(result.stops, hit);
    if (e.part && hit.base > 0) push(result.prints, hit);
    if (hit.loss || hit.drain) push(result.refunds, hit);
  });
  return result;
}
export function rotatedBins(bins: readonly BinSpec[], shift: number): readonly BinSpec[] {
  return !shift
    ? bins
    : bins.map((b, i) => ({ ...bins[(i - shift + bins.length) % bins.length]!, centre: b.centre }));
}
export function catcherBins(cab: Cabinet, top: boolean, shift: number, swapped = false) {
  const bins = top !== swapped ? (cab.topBins?.bins ?? cab.bins) : cab.bins;
  return rotatedBins(bins, top ? shift : -shift);
}
export function trapdoorCatches(bin: BinSpec, slab: number, selected?: number) {
  return selected === undefined ? bin.effect.kind === 'chips' : selected === slab;
}
export function bandAllowed(cab: Cabinet, pegs: readonly Peg[], a: number, b: number): boolean {
  const p = pegs[a],
    q = pegs[b];
  if (!p || !q || p === q) return false;
  const dx = q.x - p.x,
    dy = q.y - p.y,
    d2 = dx * dx + dy * dy;
  const spacing = cab.rows[0]!.span / (cab.rows[0]!.count - 1);
  if (d2 > 9 * spacing * spacing) return false;
  return !pegs.some((r) => {
    const u = ((r.x - p.x) * dx + (r.y - p.y) * dy) / d2;
    if (u <= 0 || u >= 1) return false;
    const x = p.x + dx * u - r.x,
      y = p.y + dy * u - r.y;
    return x * x + y * y <= cab.pegRadius * cab.pegRadius;
  });
}
// Auto follows the sockets phased for this drop. Covered cards can still have saved choices.
export function bandAnchors(
  cab: Cabinet,
  pegs: readonly Peg[],
  hidden: ReadonlySet<number>,
  manual?: readonly number[],
) {
  if (manual) return manual;
  const center = (cab.railLeft + cab.railRight) / 2;
  // Prefer the first gap centered on the chute. Move down if a socket is phased.
  for (const a of pegs) {
    const b = pegs[a.id + 1];
    if (
      b &&
      a.row === b.row &&
      a.x < center &&
      b.x > center &&
      !hidden.has(a.id) &&
      !hidden.has(b.id) &&
      bandAllowed(cab, pegs, a.id, b.id)
    )
      return [a.id, b.id];
  }
  return [];
}
export function setupHazards(run: RunState, cab: Cabinet): readonly HazardPlacement[] {
  return run.workshop
    ? planHazards(run.workshop.nextRound, cab, run.placements, termsOf(run.rung).hazardsEarly)
        .hazards
    : run.hazards;
}
export function plainTargets(run: RunState, cab: Cabinet) {
  const hazards = setupHazards(run, cab);
  return buildPegs(cab).filter(
    (p) =>
      !hazards.some((h) => h.pegId === p.id) &&
      !run.placements.some((x) => x.pegId === p.id) &&
      !run.stamps?.some((s) => s.pegId === p.id),
  );
}
export function drainTargets(run: RunState, cab: Cabinet, exposed: boolean) {
  return setupHazards(run, cab).filter(
    (h) =>
      (h.hazard === 'rustPeg' || h.hazard === 'leechPeg') &&
      (!exposed ||
        !neighbourSockets(cab, h.pegId).some((p) =>
          run.placements.some(
            (x) => x.pegId === p.id && x.pegId !== run.exhibits?.pawn && x.part === 'quotientPeg',
          ),
        )),
  );
}
export function traceOptions(id: Exhibit, t?: Trace) {
  return (id === 'bookmark' ? t?.stops : id === 'stencil' ? t?.prints : t?.refunds) ?? [];
}
/** Index a source by event, not the peg ID. Two hits on one peg can pay differently. */
export function validSetup(
  run: RunState,
  cab: Cabinet,
  id: Exhibit,
  v: readonly number[],
): boolean {
  if (!v.length) return true;
  const [a = -1, b = -1] = v;
  if (!v.every((n) => Number.isSafeInteger(n) && n >= 0) || v.length > 2) return false;
  const pegs = buildPegs(cab);
  const plain = (n: number) => plainTargets(run, cab).some((p) => p.id === n);
  const drain = (n: number) =>
    drainTargets(run, cab, id === 'forbiddenFruit').some((h) => h.pegId === n);
  const one = v.length === 1;
  switch (EXHIBITS[id].mode) {
    case 'slab':
      return one && a < cab.bins.length * (cab.topBins ? 2 : 1);
    case 'column':
      return one && a < cab.bins.length;
    case 'row':
      return one && a < cab.rows.length;
    case 'cut':
      return one && a + 1 < cab.rows.length;
    case 'toggle':
    case 'side':
      return one && a <= 1;
    case 'shift':
      return one && a <= 2;
    case 'print':
    case 'refund':
    case 'bookmark':
      return (
        (id === 'bookmark' ? one : plain(b)) &&
        traceOptions(id, run.exhibits?.trace).some((t) => t.event === a)
      );
    case 'fruit':
      return one && drain(a);
    case 'pin':
      return !one && drain(a) && plain(b);
    case 'hide':
      return (
        a !== b &&
        v.every(
          (n) =>
            plain(n) && !run.chord?.includes(n) && !run.exhibits?.choices?.rubberBand?.includes(n),
        )
      );
    case 'band':
      return (
        !one &&
        bandAllowed(cab, pegs, a, b) &&
        v.every((n) => !run.exhibits?.choices?.vanishingPoint?.includes(n))
      );
    case 'stake':
      return one && a === Math.min(limits.maxStake, run.cash);
    default:
      return false;
  }
}
export function activeChoices(run: RunState, cab: Cabinet) {
  const choices: NonNullable<ExhibitState['choices']> = {};
  for (const id of run.relics) {
    if (!isExhibit(id)) continue;
    const v = run.exhibits?.choices?.[id];
    if (
      v &&
      (id === 'safetyPin' ? run.hazards.some((h) => h.pegId === v[1]) : validSetup(run, cab, id, v))
    )
      choices[id] = v;
  }
  return choices;
}
export function stakeAmount(run: RunState) {
  return Math.min(limits.maxStake, run.cash);
}
export function refundFor(hit: TraceHit, rank = 0) {
  const pct = strength('badPress', rank);
  return {
    base: Math.min(limits.refundBase, mulMilli(hit.loss, pct)),
    mult: Math.min(limits.refundMult, mulMilli(hit.drain, pct)),
  };
}

// Rank raises both the conversion rate and the ceiling, so small hits benefit too.
export function scaledCredit(id: 'stencil' | 'forbiddenFruit', value: number, rank = 0, units = 1) {
  const limit = strength(id) * units;
  return mulMilli(Math.min(limit, value), (MILLI * strength(id, rank)) / strength(id));
}

/** A manual imprint trades a guaranteed first-plain payout for a larger, aimed one. */
export function imprintFor(id: 'stencil' | 'badPress', trace?: Trace, rank = 0, event?: number) {
  const hits = traceOptions(id, trace);
  const hit =
    event !== undefined
      ? hits.find((h) => h.event === event)
      : id === 'badPress'
        ? hits.at(-1)
        : hits.reduce<TraceHit | undefined>(
            (best, h) => (!best || h.base > best.base ? h : best),
            undefined,
          );
  if (!hit) return;
  const reward =
    id === 'badPress'
      ? refundFor(hit, rank)
      : { base: scaledCredit('stencil', hit.base, rank), mult: 0 };
  return {
    event: hit.event,
    base: reward.base + (event === undefined ? 0 : limits.aimedPrintBase),
    mult: reward.mult,
  };
}
