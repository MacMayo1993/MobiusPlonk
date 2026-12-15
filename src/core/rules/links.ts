/**
 * What a part placed on a socket would reach: the pegs it copies, pairs with, pulses or relays to,
 * and its field. The placement preview draws this; the simulation uses the same helpers
 * (`neighbourSockets`, `rightSocket`, `mirrorSocket`, `fieldStrength`), so the two always agree.
 */

import {
  buildPegs,
  edgeSockets,
  mirrorSocket,
  rightSocket,
  socketsFor,
  type Cabinet,
  type Peg,
} from '../cabinet.ts';
import { HAZARD_COUNTER, type HazardId } from '../content/hazards.ts';
import { EVOLUTION } from '../content/parts.ts';
import { PLONK_RANK } from '../content/upgrades.ts';
import { RESOLUTION } from '../content/rules.ts';
import type { PartId } from '../content/parts.ts';
import { defaultFacing, FACING_VECTORS, type Facing } from '../facing.ts';
import { seamMagnetArrow, type Arrow } from './fields.ts';
import { PART_BEHAVIOURS, type FieldSpec } from './parts.ts';

/** Use the same portal sockets for preview and simulation. */
export function chordEndpoints(
  cab: Cabinet,
  pegs: readonly Peg[],
  pair?: readonly [number, number],
): readonly [Peg, Peg] | null {
  if (cab.rows.length < 2) return null;
  if (pair && pair[0] !== pair[1] && pegs[pair[0]] && pegs[pair[1]])
    return [pegs[pair[0]]!, pegs[pair[1]]!];
  const low = Math.max(1, cab.rows.length - 3);
  const a = pegs.find((p) => p.row === low && p.col === Math.min(2, cab.rows[low]!.count - 1));
  const b = pegs.find(
    (p) => p.row === low - 1 && p.col === Math.floor(cab.rows[low - 1]!.count / 2),
  );
  return a && b && a.id !== b.id ? [a, b] : null;
}

const neighbourCache = new WeakMap<Cabinet, readonly (readonly Peg[])[]>();

/** Pegs within the adjacency radius of each peg (itself excluded), by peg id. */
export function neighbourTable(cabinet: Cabinet): readonly (readonly Peg[])[] {
  let table = neighbourCache.get(cabinet);
  if (!table) {
    const pegs = buildPegs(cabinet);
    const r2 = RESOLUTION.adjacencyRadius * RESOLUTION.adjacencyRadius;
    table = pegs.map((a) =>
      pegs.filter((b) => {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return b.id !== a.id && dx * dx + dy * dy < r2;
      }),
    );
    neighbourCache.set(cabinet, table);
  }
  return table;
}

/** Pegs a Chain Bell, Furnace, Keystone or Quotient Peg on `pegId` counts as beside it. */
export function neighbourSockets(cabinet: Cabinet, pegId: number): readonly Peg[] {
  return neighbourTable(cabinet)[pegId] ?? [];
}

/** Resolve one source per post. A higher rank wins, then the lower socket number. */
export function hazardGuards(
  cabinet: Cabinet,
  placements: ReadonlyMap<number, PartId>,
  hazards: ReadonlyMap<number, HazardId>,
  ranks?: ReadonlyMap<number, number>,
) {
  const guards = new Map<number, number>();
  for (const [id, hazard] of hazards) {
    const part = HAZARD_COUNTER[hazard];
    if (part === 'aegisPeg' || placements.has(id)) continue;
    let source: number | undefined;
    for (const p of neighbourSockets(cabinet, id)) {
      if (placements.get(p.id) !== part) continue;
      if (source === undefined || (ranks?.get(p.id) ?? 0) > (ranks?.get(source) ?? 0))
        source = p.id;
    }
    if (source !== undefined) guards.set(id, source);
  }
  return guards;
}

/**
 * The peg a Relay on `peg` passes a pulse to for a disc moving along `gravityDir`: the nearer of
 * the two in the next row; on a tie both are candidates (the disc's heading picks one).
 */
export function relayReceivers(cabinet: Cabinet, peg: Peg, gravityDir: 1 | -1): Peg[] {
  const row = peg.row + gravityDir;
  let best: Peg[] = [];
  let bestD = Infinity;
  for (const next of neighbourSockets(cabinet, peg.id)) {
    if (next.row !== row) continue;
    const d = Math.abs(next.x - peg.x);
    if (d < bestD) {
      best = [next];
      bestD = d;
    } else if (d === bestD) best.push(next);
  }
  return best;
}

// Search the row once, wrapping at the rail. A copier can never copy itself or
// another copier. Use the same order in the inspector and in live play.
export function traceSources(
  cabinet: Cabinet,
  peg: Peg,
  partAt: (id: number) => PartId | null | undefined,
) {
  const sources: number[] = [];
  const width = cabinet.rows[peg.row]!.count;
  for (let i = 1; i < width && sources.length < EVOLUTION.traceLimit; i++) {
    const id = peg.id - peg.col + ((peg.col + i) % width);
    const part = partAt(id);
    if (part && !PART_BEHAVIOURS[part].uncopyable) sources.push(id);
  }
  return sources;
}

export type LinkRole = 'source' | 'pair' | 'receiver' | 'neighbour';

export interface PlacementLink {
  readonly pegId: number;
  readonly role: LinkRole;
}

export interface PlacementPreview {
  readonly links: readonly PlacementLink[];
  /** A Tracing or Mirror Peg: the part it would play as, or null when it plays its own fallback. */
  readonly copies?: PartId | null;
  /** The socket it copies from, for a copier. */
  readonly sourceId?: number;
  /** A Keystone: parts beside it once placed. */
  readonly neighbourParts?: number;
  /** A field part: where it pulls (cabinet units, peg-relative) and which way. */
  readonly field?: { readonly spec: FieldSpec; readonly arrow: Arrow };
  /** A Seam Magnet: the way a touch throws the disc (toward the nearer rail, upward). */
  readonly kick?: Arrow;
}

/**
 * The preview for `part` going onto `sockets` (the first is the one chosen; a pair names both),
 * judged on the board as it will be after the placement replaces whatever is there.
 */
export function placementPreview(
  cabinet: Cabinet,
  placements: ReadonlyMap<number, PartId>,
  sockets: readonly number[],
  part: PartId,
  facing?: ReadonlyMap<number, Facing>,
  rank = 0,
): PlacementPreview {
  const pegs = buildPegs(cabinet);
  const pegId = sockets[0];
  const peg = pegId === undefined ? undefined : pegs[pegId];
  if (!peg) return { links: [] };
  const after = new Map(placements);
  for (const id of sockets) after.set(id, part);
  const near = (role: LinkRole): PlacementLink[] =>
    neighbourSockets(cabinet, peg.id).map((p) => ({ pegId: p.id, role }));
  const behaviour = PART_BEHAVIOURS[part];

  if (part === 'tracingPeg' && rank === PLONK_RANK) {
    const ids = traceSources(cabinet, peg, (id) => after.get(id));
    const first = ids[0];
    return {
      links: ids.map((pegId) => ({ pegId, role: 'source' })),
      ...(first === undefined ? { copies: null } : { sourceId: first, copies: after.get(first)! }),
    };
  }
  if (behaviour.copies) {
    const source =
      behaviour.copies === 'right' ? rightSocket(cabinet, peg) : mirrorSocket(cabinet, peg);
    const copied = source.id === peg.id ? undefined : after.get(source.id);
    const copies = copied && !PART_BEHAVIOURS[copied].uncopyable ? copied : null;
    return {
      links: source.id === peg.id ? [] : [{ pegId: source.id, role: 'source' }],
      copies,
      sourceId: source.id,
    };
  }
  if (behaviour.field) {
    const arrow =
      part === 'seamMagnet'
        ? seamMagnetArrow(cabinet, peg)
        : FACING_VECTORS[facing?.get(peg.id) ?? defaultFacing(cabinet, peg)]!;
    return {
      links: [],
      field: { spec: behaviour.field, arrow },
      ...(part === 'seamMagnet' ? { kick: { x: -arrow.x, y: -1 } } : {}),
    };
  }
  switch (part) {
    case 'rubberBandPeg':
      return {
        links: (socketsFor(cabinet, part, peg.id) ?? [])
          .filter((id) => id !== peg.id)
          .map((pegId) => ({ pegId, role: 'pair' })),
      };
    case 'supernovaPeg':
    case 'vanishingPointPeg':
    case 'wetPaintPeg':
      return { links: near('receiver') };
    case 'wormholePair': {
      const mate = mirrorSocket(cabinet, peg);
      return { links: mate.id === peg.id ? [] : [{ pegId: mate.id, role: 'pair' }] };
    }
    case 'stitchPair': {
      const edges = edgeSockets(cabinet, peg.row);
      return {
        links: (edges ?? [])
          .filter((p) => p.id !== peg.id)
          .map((p) => ({ pegId: p.id, role: 'pair' })),
      };
    }
    case 'relay': {
      const receivers = relayReceivers(cabinet, peg, 1);
      if (cabinet.gravityFollowsFace) receivers.push(...relayReceivers(cabinet, peg, -1));
      return { links: receivers.map((p) => ({ pegId: p.id, role: 'receiver' })) };
    }
    case 'brassBumper':
    case 'chiralBumper':
      return {
        links: near('receiver').filter(({ pegId }) => {
          const target = pegs[pegId]!;
          return part === 'brassBumper'
            ? target.row < peg.row
            : target.col !== peg.col && target.row === peg.row;
        }),
      };
    case 'keystone':
      return {
        links: near('neighbour'),
        neighbourParts: neighbourSockets(cabinet, peg.id).filter((p) => after.has(p.id)).length,
      };
    case 'springCup':
    case 'chainBell':
    case 'furnace':
    case 'fastPassPeg':
    case 'skeletonKeyPeg':
    case 'gyroscopePeg':
    case 'quotientPeg':
      return { links: near('neighbour') };
    case 'crucible':
      return { links: peg.col > 0 ? [{ pegId: peg.id - 1, role: 'source' }] : [] };
    default:
      return { links: [] };
  }
}
