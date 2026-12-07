/**
 * Hazards the house plants at the start of a round (content/hazards.ts). Each round's come
 * from their own stream, ('hazards', round), so they never depend on drops, the shop or
 * rerolls. They stand only on pegs without a part, from `HAZARD_PLAN.firstRow` down.
 */

import { buildPegs, type Cabinet } from '../cabinet.ts';
import { BOSSES, type BossId } from '../content/bosses.ts';
import { HAZARD_IDS, HAZARD_PLAN, type HazardId } from '../content/hazards.ts';
import { createRng, deriveSeed } from '../rng.ts';
import type { HazardPlacement, Placement } from './state.ts';

/** How many hazards round `round` brings (1-based; Endless rounds bring the most). */
export function hazardCount(round: number): number {
  return HAZARD_PLAN.perRound[round - 1] ?? HAZARD_PLAN.endless;
}

export function plantHazards(
  seed: number,
  round: number,
  cabinet: Cabinet,
  placements: readonly Placement[],
  boss: BossId | null = null,
): HazardPlacement[] {
  // The Leech King brings his own Leech Pegs on top of the round's draw.
  const extra = boss === 'leechKing' ? BOSSES.leechKing.params.extraLeeches : 0;
  const count = hazardCount(round);
  if (count + extra <= 0) return [];
  const rng = createRng(deriveSeed(seed, 'hazards', round));
  const taken = new Set(placements.map((p) => p.pegId));
  const open = buildPegs(cabinet).filter(
    (peg) => peg.row >= HAZARD_PLAN.firstRow && !taken.has(peg.id),
  );
  const shuffled = rng.shuffle(open);
  const planted: HazardPlacement[] = [];
  const used = new Set<HazardId>();
  function plant(kind: HazardId): boolean {
    // Keep the second pan free of another hazard, although it can carry an installed part.
    const mirror = (p: (typeof open)[number]) => p.id + cabinet.rows[p.row]!.count - 1 - 2 * p.col;
    const eligible = shuffled.filter((p) => !taken.has(p.id));
    let peg = eligible[0];
    if (kind === 'counterweight') {
      peg = eligible
        .filter((p) => mirror(p) !== p.id && !planted.some((h) => h.pegId === mirror(p)))
        .sort(
          (a, b) =>
            Math.abs(a.x - cabinet.width / 2) - Math.abs(b.x - cabinet.width / 2) ||
            Math.abs(a.row - (cabinet.rows.length - 1) / 2) -
              Math.abs(b.row - (cabinet.rows.length - 1) / 2),
        )[0];
    } else if (kind === 'toll') {
      peg = eligible.find((p) => p.col === 0 || p.col === cabinet.rows[p.row]!.count - 1);
    } else if (kind === 'shutter') {
      peg = eligible.find(
        (p) =>
          p.row === cabinet.rows.length - 1 || (cabinet.topBins && p.row === HAZARD_PLAN.firstRow),
      );
    }
    if (!peg) return false;
    if (kind === 'counterweight') taken.add(mirror(peg));
    taken.add(peg.id);
    used.add(kind);
    planted.push({ pegId: peg.id, hazard: kind });
    return true;
  }
  if (boss === 'customsHouse') {
    plant('toll');
    plant('counterweight');
  }

  let rifts = 0;
  while (planted.length < count) {
    // Weighted draw; once the Rifts are used up, a Rift draw becomes the next kind along.
    const total = HAZARD_IDS.reduce((sum, id) => sum + HAZARD_PLAN.weights[id], 0);
    let roll = rng.int(total);
    let hazard: HazardId = HAZARD_IDS[0]!;
    for (const id of HAZARD_IDS) {
      roll -= HAZARD_PLAN.weights[id];
      if (roll < 0) {
        hazard = id;
        break;
      }
    }
    if (hazard === 'rift' && rifts++ >= HAZARD_PLAN.maxRifts) hazard = 'rustPeg';
    if (used.has(hazard) && hazard !== 'rustPeg' && hazard !== 'leechPeg' && hazard !== 'rift')
      hazard = 'rustPeg';
    if (!plant(hazard) && !plant('rustPeg')) break;
  }
  for (let i = 0; i < extra; i++) plant('leechPeg');
  return planted.sort((a, b) => a.pegId - b.pegId);
}
