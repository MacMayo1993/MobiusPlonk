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
  const sockets = shuffled.slice(0, count);
  let rifts = 0;
  const planted = sockets.map((peg) => {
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
    return { pegId: peg.id, hazard };
  });
  for (const peg of shuffled.slice(count, count + extra))
    planted.push({ pegId: peg.id, hazard: 'leechPeg' });
  return planted.sort((a, b) => a.pegId - b.pegId);
}
