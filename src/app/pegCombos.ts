import {
  PAIR_IDS,
  PAIR_RULES,
  PARTS,
  displacedBy,
  neighbourSockets,
  socketsFor,
  type Cabinet,
  type PartId,
  type RunState,
  type Synergy,
} from '../core/index.ts';
import { readJson, writeText } from '../platform/storage.ts';
import { candidateSockets } from './models.ts';
import { fittedLinks } from './pegTrials.ts';

/** Two pegs a combination joins: the socket being filled, and the peg it works with. */
export interface ComboPath {
  readonly effect: Synergy;
  readonly socket: number;
  readonly partner: number;
}

type Layout = ReadonlyMap<number, PartId>;

/** The combinations `part` takes a side of, and the part on the other side of each. */
export function comboPartners(part: PartId): { effect: Synergy; partner: PartId }[] {
  return PAIR_IDS.flatMap((effect): { effect: Synergy; partner: PartId }[] => {
    const { a, b } = PAIR_RULES[effect];
    return a === part ? [{ effect, partner: b }] : b === part ? [{ effect, partner: a }] : [];
  });
}

/** The combination filling `sockets` completes, by the simulation's own pairing. */
export function comboPath(
  cab: Cabinet,
  before: Layout,
  sockets: readonly number[],
  part: PartId,
  run?: RunState,
): ComboPath | null {
  const link = fittedLinks(cab, before, sockets, part, run)[0];
  if (!link) return null;
  const socket = sockets.includes(link.a) ? link.a : link.b;
  return { effect: link.effect, socket, partner: socket === link.a ? link.b : link.a };
}

/** Every socket that completes a combination with a peg already on the board. */
export function readyCombos(
  cab: Cabinet,
  before: Layout,
  part: PartId,
  run?: RunState,
  candidates: Iterable<number> = candidateSockets(cab, part),
): ComboPath[] {
  const partners = new Set(comboPartners(part).map((p) => p.partner));
  if (![...before.values()].some((id) => partners.has(id))) return [];
  const found = new Map<number, ComboPath>();
  for (const id of candidates) {
    const sockets = socketsFor(cab, part, id);
    const path = sockets && comboPath(cab, before, sockets, part, run);
    if (path) found.set(path.socket, path);
  }
  return [...found.values()];
}

/** The empty sockets beside a placement where its missing partner would complete a combination. */
export function openCombos(
  cab: Cabinet,
  before: Layout,
  sockets: readonly number[],
  part: PartId,
  run?: RunState,
): ComboPath[] {
  const partners = comboPartners(part);
  if (!partners.length || comboPath(cab, before, sockets, part, run)) return [];
  const after = new Map(before);
  for (const id of displacedBy(cab, before, sockets)) after.delete(id);
  for (const id of sockets) after.set(id, part);
  const beside = new Set(sockets.flatMap((id) => neighbourSockets(cab, id).map((p) => p.id)));
  const found = new Map<number, ComboPath>();
  for (const { effect, partner } of partners)
    for (const id of candidateSockets(cab, partner)) {
      const ends = socketsFor(cab, partner, id);
      if (!ends || ends.some((end) => after.has(end)) || !ends.some((end) => beside.has(end)))
        continue;
      const link = fittedLinks(cab, after, ends, partner, run).find(
        (p) => p.effect === effect && (sockets.includes(p.a) || sockets.includes(p.b)),
      );
      if (!link) continue;
      const [socket, open] = sockets.includes(link.a) ? [link.a, link.b] : [link.b, link.a];
      found.set(open, { effect, socket, partner: open });
    }
  return [...found.values()];
}

/** What a lone half still needs, or '' for a part with no combination or no room for one. */
export function comboHint(part: PartId, open: readonly ComboPath[]): string {
  const first = open[0];
  if (!first) return '';
  const partner = comboPartners(part).find((p) => p.effect === first.effect)!.partner;
  return `Add a ${PARTS[partner].name} beside it for ${PAIR_RULES[first.effect].name}`;
}

const KEY = 'combos-found/v1';

/** Combinations completed on this device, so the first of each can be a discovery. */
export function createComboLog() {
  const saved = readJson<{ found: readonly string[] }>(KEY, { found: [] }).found;
  const found = new Set(PAIR_IDS.filter((id) => Array.isArray(saved) && saved.includes(id)));
  return {
    list: (): readonly Synergy[] => [...found],
    /** Record a combination. `fresh` is true only the first time. */
    find(effect: Synergy): { fresh: boolean; count: number; total: number } {
      const fresh = !found.has(effect);
      if (fresh) {
        found.add(effect);
        writeText(KEY, JSON.stringify({ found: [...found] }));
      }
      return { fresh, count: found.size, total: PAIR_IDS.length };
    },
  };
}
