import { contactReader, type ContactLinks } from '../render/contactLinks.ts';
import {
  ABILITIES,
  PAIR_RULES,
  DISC_START,
  DISCS,
  HAZARDS,
  PARTS,
  RELICS,
  STAMPS,
  settle,
  type DiscTrack,
  type HazardId,
  type LedgerEvent,
  type StampId,
  type PartId,
  type Placement,
  type QuotientLink,
  type DropResult,
  type RunState,
  type RelicId,
} from '../core/index.ts';

export type PathPoint = [x: number, y: number, ink: number, cut: number];
export type PersonalScore = DropResult['discScores'][number];
export interface Stop {
  /** Absolute ledger tick, including adjustments after this chip landed. */
  tick: number;
  event?: number;
  link?: ContactLinks;
  /** A card or stamp answering this socket, kept separate in the ledger. */
  answerOf?: number;
  allocations?: readonly { pegId: number; points: number }[];
  label: string;
  point: number;
  peg?: number;
  pulseSource?: number;
  /** Secondary lights are recorded separately from physical contacts. */
  mirrorSource?: number;
  /** Reference only the ledger entries used by the cabinet lights, never the entire drop. */
  effect?: LedgerEvent;
  flip?: Extract<LedgerEvent, { kind: 'gateFlip' }>;
  /** Only a real recorded birth can play the corresponding Savant signature. */
  spawn?: { item: RelicId; twin: number };
  bin?: { row: 'top' | 'bottom'; index: number };
  part?: PartId;
  stamp?: Exclude<StampId, 'nonEuclidean'>;
  hazard?: HazardId;
  guard?: { source: number; target: number; part: PartId; bonusMilli: number };
  reversed?: boolean;
  quotientLinks?: readonly QuotientLink[];
  cash?: number;
  factorMilli?: number;
  points: number;
  chips: number;
  multMilli: number;
}
export interface SpawnOrigin {
  parent: number;
  item: RelicId | PartId | 'seamTwin';
  name: string;
  peg?: number;
  bin?: NonNullable<Stop['bin']>;
}
export interface Journey {
  origin?: SpawnOrigin;
  route: PathPoint[];
  /** Absolute sample times for the small route guide, never written to a print. */
  routeTicks: number[];
  stops: Stop[];
  score: PersonalScore;
  number: number;
}
export interface PrintRecord {
  seed: number;
  cabinetId: string;
  number: number;
  round: number;
  route: PathPoint[];
  points: number;
  relics: RelicId[];
  pegs: readonly Placement[];
}
const inkAt = (t: DiscTrack, i: number, negative: boolean) => {
  const tick = t.startTick + i;
  if (negative || t.negadisc?.some((n) => tick >= n.from && tick < n.until)) return 3;
  if (t.purpleAt !== undefined && tick >= t.purpleAt) return 2;
  return t.faces[i] === 1 ? 1 : 0;
};

function sourceName(e: Extract<LedgerEvent, { after: unknown }>): string {
  switch (e.kind) {
    case 'contact': {
      const peg = e.part ? PARTS[e.part].name : e.hazard ? HAZARDS[e.hazard].name : 'Plain peg';
      const names = [peg];
      if (e.novaBursts) {
        const rate = e.novaBursts.reduce((sum, b) => sum + b.bonusMilli, 0);
        names[0] +=
          (e.part === 'supernovaPeg' ? ' fired' : ' · Supernova fired') +
          ' · +' +
          rate / 10 +
          '% at landing';
      } else if (e.part === 'supernovaPeg' && e.pegMemory)
        names[0] += ' · Charge ' + e.pegMemory + '/' + PARTS.supernovaPeg.params.threshold;
      if (e.keptMult) names.push('Second bank · kept mult');
      if (e.quotientLinks)
        names[0] = e.hazard === 'rift' ? 'Quotient Peg shields Rift' : 'Quotient Peg → ' + peg;
      if (e.reversed) names.push(RELICS.turnabout.name);
      if (e.stamp) names.push(STAMPS[e.stamp].name);
      if (e.echoed) names.push(PARTS.echoChamber.name);
      for (const credit of e.credits ?? []) names.push(RELICS[credit.relic].name);
      return [...new Set(names)].join(' + ');
    }
    case 'pulse':
      return (
        (e.pulseRelic ? RELICS[e.pulseRelic].name : 'Pulse') +
        ' · ' +
        (e.part ? PARTS[e.part].name : 'Plain peg')
      );
    case 'transfer':
      return (
        (e.novaBursts && e.novaBursts.length > 1
          ? e.novaBursts.length + ' Supernovas'
          : PARTS[e.part].name) +
        (e.landingBonus ? ' · Landing +' + e.landingBonus / 10 + '%' : ' transfer')
      );
    case 'relic':
      if (e.quotientLinks) {
        const hazards = new Set(e.quotientLinks.map(({ hazard }) => HAZARDS[hazard].name));
        return RELICS[e.relic].name + ' · Quotient Peg → ' + [...hazards].join(' + ');
      }
      return (
        RELICS[e.relic].name +
        (e.note ? ' · ' + e.note : '') +
        (e.partnerId !== undefined ? ' · PLÖNK ' + (e.partnerId + 1) : '') +
        (e.cardStamp ? ' · ' + STAMPS[e.cardStamp].name : '')
      );
    case 'upgrade':
      return (
        ABILITIES[e.ability].name +
        (e.landingBonus ? ' · Landing +' + e.landingBonus / 10 + '%' : ' upgrade')
      );
    case 'stamp':
      return STAMPS[e.stamp].name;
    case 'cross':
      return (
        (e.from === 'left' ? 'Left rail' : 'Right rail') +
        (e.tolled ? ' · ' + HAZARDS.toll.name : '')
      );
    case 'bin':
      return (e.row === 'top' ? 'Top' : 'Bottom') + ' slot ' + (e.bin + 1);
    case 'verdict':
      return e.label;
  }
}

/** Keep the guide and its timing separate from the full-resolution flight. A rail or wormhole move
 * starts a new stroke. Global bonuses never enter the personal account. */
export function traceJourneys(
  drop: DropResult,
  number: number,
  negative = false,
  stamps?: RunState['stamps'],
) {
  // Minimalist doesn't add a scoring operation on contact. Record which PLÖNK
  // broke the ring, even if that chip later merged into a sibling.
  const intact = new Set(stamps?.filter((s) => s.stamp === 'minimalist').map((s) => s.pegId));
  const byId = new Map<number, Journey>();
  const reader = contactReader();
  const warps = new Map<number, Set<number>>();
  const tracks = new Map(drop.tracks.map((t) => [t.discId, t]));
  for (const score of drop.discScores) {
    const t = tracks.get(score.discId);
    if (!t?.xs.length) continue;
    const route: PathPoint[] = [];
    byId.set(score.discId, {
      number,
      score,
      route,
      routeTicks: [],
      stops: [
        {
          tick: t.startTick,
          label: 'Launch',
          point: 0,
          ...DISC_START,
          points: settle(DISC_START).raw,
        },
      ],
    });
  }
  // Index events in a single ledger pass even when a drop spawned dozens of chips.
  for (const [event, e] of drop.ledger.entries()) {
    const link = reader.read(e);
    if (!('discId' in e)) continue;
    // The parent's track survives even when its own score was absorbed in a fusion.
    // A re-entry uses a dummy peg id of zero. Never light that socket as its source.
    if ((e.kind === 'split' || e.kind === 'cross') && e.twinId !== undefined) {
      const child = byId.get(e.twinId);
      if (child && e.tick > 0 && tracks.get(e.twinId)?.startTick === e.tick) {
        const parent = e.discId;
        const relic = e.kind === 'split' ? e.sourceRelic : undefined;
        const returning = relic === 'savantEscher' || relic === 'binEcho';
        const contact = byId
          .get(parent)
          ?.stops.findLast((s) => s.tick === e.tick && s.event !== undefined);
        const part = contact?.part ?? 'splitterPrism';
        const catchStop = returning
          ? byId.get(parent)?.stops.findLast((s) => s.tick === e.tick && s.bin)
          : undefined;
        const bin = catchStop?.bin;
        if (relic === 'savantGalton' || relic === 'savantEscher' || relic === 'savantMagritte') {
          const source = returning
            ? catchStop
            : (contact ??
              byId
                .get(parent)
                ?.stops.findLast((s) => s.tick === e.tick && s.effect?.kind === 'cross'));
          if (source) source.spawn = { item: relic, twin: e.twinId };
        }
        const peg =
          e.kind === 'split' &&
          !returning &&
          relic !== 'mobiusScissors' &&
          (relic !== 'savantMagritte' || contact?.peg === e.pegId)
            ? e.pegId
            : undefined;
        const item = e.kind === 'cross' ? 'seamTwin' : (relic ?? part);
        const name =
          e.kind === 'cross' ? DISCS.seamTwin.name : relic ? RELICS[relic].name : PARTS[part].name;
        child.origin = {
          parent,
          item,
          name,
          ...(peg !== undefined && { peg }),
          ...(bin && { bin }),
        };
        child.stops[0]!.label = name + ' · from PLONK ' + (parent + 1);
      }
    }
    const broke = e.kind === 'contact' && !e.hazard && intact.delete(e.pegId);
    const j = byId.get(e.discId);
    if (!j) continue;
    const t = tracks.get(e.discId)!;
    const i = Math.max(0, Math.min(t.xs.length - 1, e.tick - t.startTick));
    if (e.kind === 'guard') {
      const prior = j.stops.at(-1)!;
      j.stops.push({
        tick: e.tick,
        label: PARTS[e.part].name + ' → ' + HAZARDS[e.hazard].name,
        point: i,
        peg: e.hazardId,
        guard: { source: e.pegId, target: e.hazardId, part: e.part, bonusMilli: e.bonusMilli },
        chips: prior.chips,
        multMilli: prior.multMilli,
        points: prior.points,
      });
      continue;
    }
    if (e.kind === 'wrap') {
      const prior = j.stops.at(-1)!;
      j.stops.push({
        tick: e.tick,
        label: 'Open column · Round again',
        point: i,
        chips: prior.chips,
        multMilli: prior.multMilli,
        points: prior.points,
      });
      continue;
    }
    if (e.kind === 'gateFlip' || e.kind === 'warp' || (e.kind === 'bandBounce' && e.synergy)) {
      // A locked Inverter can score without turning. Keep a real flip with its
      // contact so that the separate zero-point row never restarts the action.
      if (e.kind === 'gateFlip') {
        const hit = j.stops.findLast(
          (s) => s.tick === e.tick && s.peg === e.pegId && s.effect?.kind === 'contact',
        );
        if (hit) hit.flip = e;
      }
      // Adjacent portals can be closer than the distance threshold for a rail jump.
      if (e.kind === 'warp') {
        const ticks = warps.get(e.discId) ?? new Set<number>();
        ticks.add(i);
        warps.set(e.discId, ticks);
      }
      const prior = j.stops.at(-1)!;
      j.stops.push({
        tick: e.tick,
        label:
          e.kind === 'bandBounce' ? 'Slingshot' : e.kind === 'gateFlip' ? 'Gate flip' : 'Wormhole',
        point: i,
        peg: e.kind === 'warp' ? e.toPegId : e.pegId,
        ...(e.kind === 'bandBounce' && { effect: e }),
        chips: prior.chips,
        multMilli: prior.multMilli,
        points: prior.points,
      });
      continue;
    }
    if (!('after' in e) || e.global) continue;
    // The guard stop already explains a blocked hit. Preserve any score or stamp on it.
    if (
      e.kind === 'contact' &&
      !broke &&
      (e.passed || (e.guarded && !e.reversed)) &&
      !e.ops.length &&
      !e.cash
    )
      continue;
    const peg = 'pegId' in e ? e.pegId : e.kind === 'relic' ? (e.targetPeg ?? e.webPeg) : undefined;
    const op = e.ops.length === 1 ? e.ops[0] : undefined;
    const stamp = broke ? 'minimalist' : e.kind === 'contact' ? e.stamp : undefined;
    // Pulses, flips and other PLONKs can intervene before the gallery answers.
    // Only a real contact on this PLONK at this tick can have made the reflection.
    const mirrorSource =
      e.kind === 'relic' && e.relic === 'savantChirico'
        ? j.stops.findLast((s) => s.tick === e.tick && s.event !== undefined)?.peg
        : undefined;
    j.stops.push({
      tick: e.tick,
      label:
        (e.synergy ? PAIR_RULES[e.synergy].name + ' · ' : '') +
        sourceName(e) +
        (broke ? ' · Minimalist lost' : '') +
        (e.scaled ? ' · Scaled' : '') +
        (e.repeatReduced ? ' · Half bonus' : ''),
      ...(e.kind === 'contact' && !e.passed && { event, ...(link && { link }) }),
      ...(e.kind === 'pulse' && { pulseSource: e.sourcePegId }),
      ...(link && (e.kind === 'relic' || e.kind === 'stamp') && { answerOf: link.peg }),
      ...(e.kind === 'transfer' && e.novaBursts && { allocations: e.novaBursts }),
      ...(mirrorSource !== undefined && { mirrorSource }),
      ...((e.kind === 'contact' ||
        e.kind === 'cross' ||
        e.kind === 'stamp' ||
        e.kind === 'pulse' ||
        (e.kind === 'transfer' && e.synergy) ||
        (e.kind === 'relic' && e.proofPegs?.length)) && { effect: e }),
      ...(e.kind === 'bin' && { bin: { row: e.row, index: e.bin } }),
      point: i,
      ...(peg !== undefined && { peg }),
      ...((e.kind === 'contact' || e.kind === 'pulse' || e.kind === 'transfer') &&
        e.part && { part: e.part }),
      ...(stamp && stamp !== 'nonEuclidean' && { stamp }),
      ...(e.kind === 'contact' && e.hazard && { hazard: e.hazard }),
      ...(((e.kind === 'relic' && e.relic === 'turnabout' && e.targetPeg !== undefined) ||
        (e.kind === 'contact' && e.reversed)) && { reversed: true }),
      ...(e.quotientLinks && { quotientLinks: e.quotientLinks }),
      ...(e.cash && { cash: e.cash }),
      ...(op?.kind === 'mulMult' && { factorMilli: op.factorMilli }),
      points: settle(e.after).raw,
      chips: e.after.chips,
      multMilli: e.after.multMilli,
    });
  }
  for (const [id, j] of byId) {
    j.route = sampleRoute(tracks.get(id)!, negative, j.stops, warps.get(id), j.routeTicks);
    j.stops.push({
      tick: Math.max(j.stops.at(-1)!.tick, j.routeTicks.at(-1)!),
      label: 'Final score',
      point: j.route.length - 1,
      points: j.score.points,
      chips: j.score.chips,
      multMilli: j.score.multMilli,
    });
  }
  return byId;
}

function sampleRoute(
  t: DiscTrack,
  negative: boolean,
  stops: Stop[] = [],
  warps?: ReadonlySet<number>,
  ticks?: number[],
) {
  // Map the event ticks onto the sampled route, including extra samples at each
  // face change. Preserve exact impact locations between regular samples.
  let k = 1;
  const points: PathPoint[] = [];
  for (let i = 0; i < t.xs.length; i++) {
    const x = t.xs[i]!,
      y = t.ys[i]!,
      ink = inkAt(t, i, negative);
    const cut =
      i > 0 &&
      (warps?.has(i) || Math.abs(x - t.xs[i - 1]!) > 55 || Math.abs(y - t.ys[i - 1]!) > 55);
    if (
      i % 5 &&
      !cut &&
      ink === points.at(-1)?.[2] &&
      i !== t.xs.length - 1 &&
      stops[k]?.point !== i
    )
      continue;
    // Pin the outgoing tip as well as the return, even between regular samples.
    if (cut) {
      const px = Math.round(t.xs[i - 1]!),
        py = Math.round(t.ys[i - 1]!);
      const last = points.at(-1)!;
      if (px !== last[0] || py !== last[1] || (ticks && ticks.at(-1) !== t.startTick + i - 1)) {
        points.push([px, py, last[2], 0]);
        ticks?.push(t.startTick + i - 1);
      }
    }
    ticks?.push(t.startTick + i);
    points.push([Math.round(x), Math.round(y), ink, Number(cut)]);
    while (k < stops.length && stops[k]!.point <= i) stops[k++]!.point = points.length - 1;
  }
  return points;
}

/** An absorbed fusion partner has a physical track but no independent payout. */
export function clearRoutes(
  drop: DropResult,
  journeys: ReadonlyMap<number, Journey>,
  negative: boolean,
) {
  return drop.tracks.map(
    (track) => journeys.get(track.discId)?.route ?? sampleRoute(track, negative),
  );
}

function topJourney(journeys: ReadonlyMap<number, Journey>) {
  let best: Journey | undefined;
  for (const j of journeys.values()) if (!best || j.score.points > best.score.points) best = j;
  return best;
}

/** Only this drop's independently scored tracks compete. A Nega drop
 * deducts from the run, so don't present its largest loss as an award. */
export function landingFocus(
  drop: DropResult,
  journeys: ReadonlyMap<number, Journey>,
  negative: boolean,
) {
  const journey = negative ? undefined : topJourney(journeys);
  if (!journey || journey.score.points <= 0) return undefined;
  const catcher = drop.ledger.findLast(
    (e): e is Extract<LedgerEvent, { kind: 'bin' }> =>
      e.kind === 'bin' && e.discId === journey.score.discId,
  );
  return { journey, catcher };
}

export type LandingFocus = NonNullable<ReturnType<typeof landingFocus>>;

export function strongestPrint(
  run: RunState,
  journeys: ReadonlyMap<number, Journey>,
  previous: PrintRecord | null,
  negative: boolean,
): PrintRecord | null {
  const best = topJourney(journeys);
  if (!best || negative || (previous && previous.points >= best.score.points)) return previous;
  return {
    seed: run.seed,
    cabinetId: run.cabinetId,
    number: best.number,
    round: run.round,
    route: best.route,
    points: best.score.points,
    relics: [...run.relics],
    pegs: run.placements,
  };
}

export function savedPrint(value: unknown, run: RunState): PrintRecord | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as PrintRecord;
  if (
    p.seed !== run.seed ||
    p.cabinetId !== run.cabinetId ||
    !Number.isSafeInteger(p.number) ||
    p.number < 1 ||
    p.number > run.stats.drops ||
    !Number.isSafeInteger(p.round) ||
    p.round > run.round ||
    p.round < 1 ||
    !Number.isFinite(p.points) ||
    !Array.isArray(p.pegs) ||
    p.pegs.length > 256 ||
    !p.pegs.every(
      (peg) =>
        peg &&
        Number.isSafeInteger(peg.pegId) &&
        typeof peg.part === 'string' &&
        Object.hasOwn(PARTS, peg.part) &&
        (peg.rank === undefined || Number.isSafeInteger(peg.rank)),
    ) ||
    !Array.isArray(p.relics) ||
    p.relics.length > 7 ||
    !p.relics.every((id) => typeof id === 'string' && Object.hasOwn(RELICS, id)) ||
    !Array.isArray(p.route) ||
    !p.route.length ||
    p.route.length > 20000 ||
    !p.route.every(
      (a) =>
        Array.isArray(a) &&
        a.length === 4 &&
        a.every(Number.isSafeInteger) &&
        a[2] >= 0 &&
        a[2] <= 3,
    )
  )
    return null;
  return p;
}
