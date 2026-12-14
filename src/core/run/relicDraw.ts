import { EXHIBITS, isExhibit } from '../content/exhibits.ts';
import { itemRarity, type CardRarity } from '../content/rarity.ts';
import type { RelicId } from '../content/relics.ts';
import type { Rng } from '../rng.ts';

function role(id: RelicId) {
  if (isExhibit(id)) return EXHIBITS[id].role;
  switch (id) {
    case 'sidecar':
    case 'twinHopper':
    case 'solarInversion':
    case 'ghostReel':
    case 'goldNotchMitosis':
      return 'launch';
    case 'moonDust':
    case 'ironHeart':
    case 'redshift':
      return 'gravity';
    case 'springRim':
    case 'velvetRim':
    case 'skippingStone':
      return 'bounce';
    case 'hinge':
    case 'dittoMark':
      return 'listener';
    case 'frontispiece':
    case 'colophon':
      return 'edge';
    default:
      return id;
  }
}

type Vertex = Set<Edge>;
interface Edge {
  tier: Vertex;
  group: Vertex;
  weight: number;
}

/**
 * Draw distinct relics with equal chances within a rarity and a mix of roles.
 * If k slots rolled a tier with n candidates, each card starts with k/n of
 * a slot. Replacing repeats after a draw would penalize larger role groups.
 *
 * Use bipartite dependent rounding. Each card connects a rarity to its role.
 * Round along even cycles, keeping each tier's slot count exact. Padding each
 * role to a whole slot lets its real count round either up or down. A role
 * with total weight <= 1 slot can therefore appear at most once.
 */
export function dealRelics(
  rng: Rng,
  pool: readonly RelicId[],
  tiers: readonly CardRarity[],
): RelicId[] {
  if (!tiers.length) return [];
  const buckets = new Map<CardRarity, RelicId[]>();
  for (const tier of new Set(tiers))
    buckets.set(
      tier,
      pool.filter((id) => itemRarity('relic', id) === tier),
    );
  if (tiers.length === 1) return [rng.pick(buckets.get(tiers[0]!)!)];

  // At most three slots. A common denominator keeps every step integral.
  const unit = Array.from(buckets.values()).reduce((n, ids) => n * ids.length, 1);
  const groups = new Map<string, Vertex>();
  const cards = new Map<RelicId, Edge>();
  function link(tier: Vertex, group: Vertex, weight: number) {
    const edge = { tier, group, weight };
    if (weight < unit) {
      tier.add(edge);
      group.add(edge);
    }
    return edge;
  }
  for (const [rarity, ids] of buckets) {
    const count = tiers.filter((t) => t === rarity).length;
    if (count > ids.length) throw Error('Too few relics for ' + rarity);
    const tier: Vertex = new Set();
    // Shuffle before pairing edges so catalog neighbors are not permanent rivals.
    for (const id of rng.shuffle(ids)) {
      const key = role(id);
      const group = groups.get(key) ?? new Set<Edge>();
      groups.set(key, group);
      cards.set(id, link(tier, group, count * (unit / ids.length)));
    }
  }
  const padding: Vertex = new Set();
  for (const group of groups.values()) {
    let total = 0;
    for (const e of group) total += e.weight;
    if (total % unit) link(padding, group, unit - (total % unit));
  }

  for (const group of groups.values()) {
    while (group.size) roundCycle(group, unit, rng);
  }
  // Randomize positions too, so the first frame is as fair as the last.
  for (const [tier, ids] of buckets)
    buckets.set(tier, rng.shuffle(ids.filter((id) => cards.get(id)!.weight === unit)));
  return tiers.map((tier) => buckets.get(tier)!.pop()!);
}

/** Every vertex with fractional edges has at least two. Following edges
 * until we revisit a vertex finds an even cycle, possibly just two cards. */
function roundCycle(start: Vertex, unit: number, rng: Rng) {
  const seen = new Map<Vertex, number>();
  const path: Edge[] = [];
  let node = start;
  while (!seen.has(node)) {
    seen.set(node, path.length);
    const it = node.values();
    let next = it.next().value!;
    if (next === path.at(-1)) next = it.next().value!;
    path.push(next);
    node = next.tier === node ? next.group : next.tier;
  }
  const cycle = path.slice(seen.get(node)!);
  let up = unit,
    down = unit;
  for (const [i, edge] of cycle.entries()) {
    const value = i % 2 ? unit - edge.weight : edge.weight;
    up = Math.min(up, unit - value);
    down = Math.min(down, value);
  }
  // Opposite probabilities make the expected change zero for every edge.
  const delta = rng.int(up + down) < down ? up : -down;
  for (const [i, edge] of cycle.entries()) {
    edge.weight += i % 2 ? -delta : delta;
    if (!edge.weight || edge.weight === unit) {
      edge.tier.delete(edge);
      edge.group.delete(edge);
    }
  }
}
