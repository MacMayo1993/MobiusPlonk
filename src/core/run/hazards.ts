import { buildPegs, type Cabinet, type Peg } from '../cabinet.ts';
import type { BossId } from '../content/bosses.ts';
import { HAZARD_PLAN, type HazardId } from '../content/hazards.ts';
import { neighbourSockets } from '../rules/links.ts';
import type { HazardPlacement, Placement } from './state.ts';

/** The Strap needs a Rift that will actually turn a PLONK dark. */
export function unshieldedRift(
  cabinet: Cabinet,
  placements: readonly Placement[],
  hazards: readonly HazardPlacement[],
) {
  return hazards.find(
    (h) =>
      h.hazard === 'rift' &&
      !neighbourSockets(cabinet, h.pegId).some((peg) =>
        placements.some(
          (p) => p.pegId === peg.id && (p.part === 'quotientPeg' || p.part === 'gyroscopePeg'),
        ),
      ),
  );
}

/** `early` is how many levels sooner each hazard arrives (content/ladder.ts). */
export function hazardCount(round: number, early = 0): number {
  return Math.max(0, Math.min(round - 1 + early, HAZARD_PLAN.endless));
}

/** The Workshop and the next level use the same plan. Never reroll a previous penalty. */
export function planHazards(
  round: number,
  cabinet: Cabinet,
  placements: readonly Placement[],
  early = 0,
) {
  const hazards: HazardPlacement[] = [];
  let addition: HazardPlacement | null = null;
  const count = hazardCount(round, early);
  if (!count) return { hazards, addition };

  const { firstRow, referenceLastRow, sequence } = HAZARD_PLAN;
  const lastRow = cabinet.rows.length - 1;
  const pegs = buildPegs(cabinet).filter((p) => p.row >= firstRow);
  const taken = new Set(placements.map((p) => p.pegId));
  const opposite = (p: Peg) => p.id + cabinet.rows[p.row]!.count - 1 - 2 * p.col;
  const legal = (kind: HazardId, p: Peg) => {
    if (kind === 'toll') return p.col === 0 || p.col === cabinet.rows[p.row]!.count - 1;
    if (kind === 'shutter') return p.row === lastRow || (cabinet.topBins && p.row === firstRow);
    if (kind === 'counterweight') {
      // The other pan can sit under a part but never another hazard.
      return opposite(p) !== p.id && !hazards.some((h) => h.pegId === opposite(p));
    }
    return true;
  };

  // Reserve future home sockets too. Blocking a single target should leave the rest in place.
  const homes = sequence.map(({ row, col }) =>
    pegs.find((p) => p.row === Math.round((row * lastRow) / referenceLastRow) && p.col === col),
  );
  const reserved = new Set<number>();
  homes.forEach((home, i) => {
    if (!home) return;
    reserved.add(home.id);
    if (sequence[i]!.hazard === 'counterweight') reserved.add(opposite(home));
  });

  for (let i = 0; i < count; i++) {
    const home = homes[i];
    let kind: HazardId = sequence[i]!.hazard;
    let peg = home;
    if (!peg || taken.has(peg.id) || !legal(kind, peg)) {
      // Closest free socket, with row-major ties. Prefer to leave later homes and pans free.
      const distance = (p: Peg) => {
        if (!home) return 0;
        const dx = p.x - home.x;
        const dy = p.y - home.y;
        return dx * dx + dy * dy;
      };
      const priority = (p: Peg) =>
        Number(reserved.has(p.id) || (kind === 'counterweight' && reserved.has(opposite(p))));
      const free = pegs.filter((p) => !taken.has(p.id));
      if (!free.length) break;
      const candidates = free.filter((p) => legal(kind, p));
      // Keep the old crowded-board fallback when a rail, catcher or pair cannot fit.
      if (!candidates.length) kind = 'rustPeg';
      peg = (candidates.length ? candidates : free).sort(
        (a, b) => priority(a) - priority(b) || distance(a) - distance(b) || a.id - b.id,
      )[0]!;
    }
    if (kind === 'counterweight') taken.add(opposite(peg));
    taken.add(peg.id);
    const hazard = { pegId: peg.id, hazard: kind };
    hazards.push(hazard);
    if (i === round - 2 + early) addition = hazard;
  }
  hazards.sort((a, b) => a.pegId - b.pegId);
  return { hazards, addition };
}

/** Keep the scoring tools' original API. Seed and boss no longer affect the plan. */
export const plantHazards: (
  seed: number,
  round: number,
  cabinet: Cabinet,
  placements: readonly Placement[],
  boss?: BossId | null,
) => HazardPlacement[] = (_seed, round, cabinet, placements) =>
  planHazards(round, cabinet, placements).hazards;
