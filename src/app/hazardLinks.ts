import {
  HAZARDS,
  HAZARD_COUNTER,
  PARTS,
  PLONK_RANK,
  displacedBy,
  encounter,
  hazardGuards,
  hazardMap,
  isGuardPeg,
  neighbourSockets,
  planHazards,
  socketsFor,
  termsOf,
  type Cabinet,
  type HazardId,
  type HazardPlacement,
  type PartId,
  type RunState,
} from '../core/index.ts';
import { activeBoard } from './pegTrials.ts';

/** A peg that answers a hazard post, and how: see `HAZARD_COUNTER` and the Quotient Peg. */
export interface HazardLink {
  readonly part: PartId;
  readonly socket: number;
  readonly hazard: HazardId;
  readonly target: number;
}

/** What a Quotient Peg calms beside it. A Rift still throws the PLONK, but it comes back clean. */
const CALMS: ReadonlySet<HazardId> = new Set<HazardId>(['rustPeg', 'leechPeg', 'rift']);

/** The Quotient Peg that answers each hazard, by hazard post. A guard peg comes first. */
export function hazardCalms(
  cab: Cabinet,
  placements: ReadonlyMap<number, PartId>,
  hazards: ReadonlyMap<number, HazardId>,
  ranks?: ReadonlyMap<number, number>,
): Map<number, number> {
  const guards = hazardGuards(cab, placements, hazards, ranks);
  const calms = new Map<number, number>();
  for (const [id, hazard] of hazards) {
    if (!CALMS.has(hazard) || placements.has(id) || guards.has(id)) continue;
    const beside = neighbourSockets(cab, id).filter((p) => placements.get(p.id) === 'quotientPeg');
    const source = beside.find((p) => ranks?.get(p.id) === PLONK_RANK) ?? beside[0];
    if (source) calms.set(id, source.id);
  }
  return calms;
}

/** The hazards the next drop meets: the plan for the next level in the Shoppe, else the board's. */
export function comingHazards(cab: Cabinet, run: RunState): readonly HazardPlacement[] {
  return run.workshop
    ? planHazards(run.workshop.nextRound, cab, run.placements, termsOf(run.rung).hazardsEarly)
        .hazards
    : run.hazards;
}

/**
 * The hazards that the `part` on `sockets` answers and nothing else on the board did. Aegis sends
 * its shield with the PLONK, so it answers every drain no Quotient Peg covers, wherever it stands.
 * Under Turnabout every hazard already pays, so there is nothing to answer.
 */
export function hazardLinks(
  cab: Cabinet,
  run: RunState,
  part: PartId,
  sockets: readonly number[],
): HazardLink[] {
  if (!isGuardPeg(part) && part !== 'quotientPeg') return [];
  const { covered } = encounter(run, cab);
  if (run.relics.some((id, i) => id === 'turnabout' && !covered.includes(i))) return [];
  const hazards = hazardMap(comingHazards(cab, run));
  const { active, ranks } = activeBoard(cab, run);
  const standing = new Map(active);
  for (const id of sockets) standing.delete(id);
  const calms = hazardCalms(cab, active, hazards, ranks);
  const guards = hazardGuards(cab, active, hazards, ranks);
  const before = [
    hazardCalms(cab, standing, hazards, ranks),
    hazardGuards(cab, standing, hazards, ranks),
  ];
  const links: HazardLink[] = [];
  for (const [target, hazard] of hazards) {
    let socket: number | undefined;
    if (part === 'aegisPeg') {
      if (HAZARD_COUNTER[hazard] === part && !calms.has(target))
        socket = sockets.find((id) => active.get(id) === part);
    } else if (!before.some((answered) => answered.has(target))) {
      socket = (part === 'quotientPeg' ? calms : guards).get(target);
    }
    if (socket !== undefined && sockets.includes(socket))
      links.push({ part, socket, hazard, target });
  }
  return links;
}

/** The run with `part` standing on `sockets`, as the placement command would leave the board. */
export function fitted(
  cab: Cabinet,
  run: RunState,
  part: PartId,
  sockets: readonly number[],
): RunState {
  const gone = new Set([
    ...sockets,
    ...displacedBy(cab, new Map(run.placements.map((p) => [p.pegId, p.part])), sockets),
  ]);
  const rest = run.placements.filter((p) => !gone.has(p.pegId));
  return {
    ...run,
    placements: [...rest, ...sockets.map((pegId) => ({ pegId, part }))].sort(
      (a, b) => a.pegId - b.pegId,
    ),
  };
}

/** Every socket beside a hazard where `part` would answer it. Aegis works from any socket. */
export function readyHazardLinks(
  cab: Cabinet,
  run: RunState,
  part: PartId,
  candidates: ReadonlySet<number>,
): HazardLink[] {
  if (part === 'aegisPeg' || (!isGuardPeg(part) && part !== 'quotientPeg')) return [];
  const beside = new Set<number>();
  for (const { pegId, hazard } of comingHazards(cab, run)) {
    if (part === 'quotientPeg' ? !CALMS.has(hazard) : HAZARD_COUNTER[hazard] !== part) continue;
    for (const p of neighbourSockets(cab, pegId)) if (candidates.has(p.id)) beside.add(p.id);
  }
  return [...beside].flatMap((id) => {
    const sockets = socketsFor(cab, part, id);
    return sockets ? hazardLinks(cab, fitted(cab, run, part, sockets), part, sockets) : [];
  });
}

const EFFECT: Record<HazardId, string> = {
  toll: 'Crossings skip the fee and keep their bonuses.',
  crowdGate: 'PLONKS pass with no fee and no hold.',
  wetInk: 'Its marked pegs pay on every hit.',
  shutter: 'Its catcher stays open for repeats.',
  counterweight: 'Neither pan can kick.',
  rift: 'PLONKS bounce off it like a plain peg.',
  rustPeg: `Hits on it now pay up to +${PARTS.quotientPeg.params.rustCap} PLONKS.`,
  leechPeg: `Hits on it now pay up to +${PARTS.quotientPeg.params.leechCapMilli / 1000} mult.`,
};

/** The big words, the line under them, and the placard's sentence for what was just answered. */
export function linkWords(links: readonly HazardLink[]): {
  title: string;
  detail: string;
  line: string;
} {
  const { part } = links[0]!;
  const kinds = [...new Set(links.map((l) => l.hazard))];
  const names = kinds.map((id) => HAZARDS[id].name);
  const many = links.length > 1 ? `${links.length} hazards` : 'Hazard';
  if (part === 'aegisPeg')
    return {
      title: 'Shield ready',
      detail: `Against ${names.join(' + ')}`,
      line: `Hit Aegis first, and the next ${names.join(' or ')} can’t drain that PLONK.`,
    };
  const quotient = part === 'quotientPeg';
  const effect = (id: HazardId) =>
    quotient && id === 'rift' ? 'PLONKS come back from it clean.' : EFFECT[id];
  const verb = (id: HazardId) => (!quotient ? 'guarded' : id === 'rift' ? 'calmed' : 'reversed');
  return {
    title: `${many} ${verb(kinds.find((id) => id !== 'rift') ?? 'rift')}`,
    detail: names.join(' + '),
    line: kinds.map((id) => `${HAZARDS[id].name} ${verb(id)} · ${effect(id)}`).join(' '),
  };
}
