import { socketsFor, type Cabinet } from '../cabinet.ts';
import { PAIR_IDS, PAIR_RULES, type Synergy } from '../content/synergies.ts';
import type { PartId } from '../content/parts.ts';
import { neighbourTable } from './links.ts';

export interface PegPair {
  readonly effect: Synergy;
  readonly a: number;
  readonly b: number;
}
/** Fixed socket order makes every preview, save and simulation agree. One link per
 * socket. The two ends of a band share one Cup, connected to an adjacent anchor. */
export function pegPairs(cab: Cabinet, parts: ReadonlyMap<number, PartId>): PegPair[] {
  const pairs: PegPair[] = [];
  if (parts.size < 2) return pairs;
  const neighbours = neighbourTable(cab);
  const used = new Set<number>();
  for (const [a, id] of [...parts].sort(([x], [y]) => x - y)) {
    const effect = PAIR_IDS.find((key) => PAIR_RULES[key].a === id);
    if (!effect || used.has(a)) continue;
    const anchors = effect === 'slingshot' ? socketsFor(cab, id, a) : [a];
    if (!anchors || !anchors.every((i) => parts.get(i) === id)) continue;
    const partner = neighbours[a]?.find(
      (p) => parts.get(p.id) === PAIR_RULES[effect].b && !used.has(p.id),
    );
    if (!partner) continue;
    pairs.push({ a, b: partner.id, effect });
    for (const i of anchors) used.add(i);
    used.add(partner.id);
  }
  return pairs;
}
