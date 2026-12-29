/**
 * Workshop stock: the free draft and the unified rerollable shop. Each comes from its own seeded
 * stream (docs/architecture.md §4.2), so rerolling the offers never changes the next drop.
 */

import { dealRelics } from './relicDraw.ts';
import { neighbourSockets } from '../rules/links.ts';
import { HAZARD_COUNTER, isGuardPeg } from '../content/hazards.ts';
import { DRAFT, ECONOMY } from '../content/contract.ts';
import { DISCS, DISC_IDS } from '../content/discs.ts';
import { isPairedPart, PARTS, PART_IDS, RARITY_WEIGHTS, type PartId } from '../content/parts.ts';
import {
  RELICS,
  RELIC_IDS,
  SAVANT_IDS,
  fractalBlock,
  isLedger,
  type RelicId,
} from '../content/relics.ts';
import { SHOP_STAMPS, PEG_STAMP_IDS, STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import { PACKS, PACK_ODDS, SHELF_SAVANT_CHANCE, type PaidPackKind } from '../content/packs.ts';
import { itemRarity, type CardRarity } from '../content/rarity.ts';
import { canDeal } from '../content/boards.ts';
import { termsOf } from '../content/ladder.ts';
import { createRng, deriveSeed, type Rng } from '../rng.ts';
import { buildPegs, cabinetById, STARTER_CABINET, type Cabinet } from '../cabinet.ts';
import { planHazards, unshieldedRift } from './hazards.ts';
import {
  bossFor,
  startContract,
  type RunState,
  roundInfo,
  type Placement,
  type ShopOffer,
} from './state.ts';

// A Ledger is offered once. The player chooses its orientation when framing it.
function unownedRelics(owned: readonly RelicId[]): RelicId[] {
  return RELIC_IDS.filter(
    (id) => id !== 'columnLedger' && !owned.includes(id) && !(isLedger(id) && owned.some(isLedger)),
  );
}

type OfferBoard = Pick<
  RunState,
  | 'cabinetId'
  | 'placements'
  | 'relicRanks'
  | 'cardStamps'
  | 'workshop'
  | 'exhibits'
  | 'stamps'
  | 'rung'
  | 'locked'
>;

/** What decides which cards may be offered. Without a board, the first one with nothing locked. */
const dealTo = (board?: Pick<RunState, 'cabinetId' | 'locked'>) => ({
  cabinetId: board?.cabinetId ?? STARTER_CABINET.id,
  locked: board?.locked,
});
function relicPool(
  seed: number,
  round: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): RelicId[] {
  const cab = board ? cabinetById(board.cabinetId)! : STARTER_CABINET;
  const parts = board?.placements ?? startContract(seed, cab).placements;
  const { hazards } = planHazards(round, cab, parts, termsOf(board?.rung).hazardsEarly);
  const blocked = new Set<RelicId>();
  const hold = board?.exhibits?.hold?.offer;
  if (hold?.kind === 'relic') blocked.add(isLedger(hold.relic) ? 'rowLedger' : hold.relic);
  const pegs = buildPegs(cab);
  const active = parts.filter((p) => p.pegId !== board?.exhibits?.pawn);
  const plain = pegs.some(
    (p) =>
      !parts.some((x) => x.pegId === p.id) &&
      !hazards.some((h) => h.pegId === p.id) &&
      !board?.stamps?.some((s) => s.pegId === p.id),
  );
  const drains = hazards.filter((h) => h.hazard === 'rustPeg' || h.hazard === 'leechPeg');
  const unprotected = drains.some(
    (h) =>
      !neighbourSockets(cab, h.pegId).some((q) =>
        active.some((p) => p.pegId === q.id && p.part === 'quotientPeg'),
      ),
  );
  if (!hazards.length) blocked.add('turnabout');
  if (!unprotected) blocked.add('forbiddenFruit');
  if (!plain || !drains.length) blocked.add('safetyPin');
  if (!active.length) {
    blocked.add('antipodalTwins');
    blocked.add('lodestone');
  }
  if (!active.some((p) => !isPairedPart(p.part))) blocked.add('pawnShop');
  if (!unshieldedRift(cab, active, hazards) || owned.includes('turnabout'))
    blocked.add('groundingStrap');
  if (owned.includes('turnabout')) blocked.add('forbiddenFruit');
  const deadSeam = bossFor(seed, round) === 'seamstress';
  if (deadSeam) {
    blocked.add('twistedRibbon');
    blocked.add('windingNumber');
  }
  if (parts.length + hazards.length >= pegs.length && !parts.some((p) => p.part === 'glassPeg'))
    blocked.add('skippingStone');
  // Kingmaker pays outside gallery order. A paying motif can still trigger a listener.
  const payer = owned.some((id) => {
    const stamp = board?.cardStamps?.[id];
    if (stamp && stamp !== 'nonEuclidean' && stamp !== 'fractal') return true;
    if (id === 'hinge' || id === 'dittoMark') return false;
    if (id === 'kingmaker') return stamp === 'fractal';
    if (id === 'twistedRibbon' && deadSeam) return false;
    return !fractalBlock(id, board?.relicRanks?.[id]);
  });
  if (!payer) {
    blocked.add('hinge');
    blocked.add('dittoMark');
  }
  const run = dealTo(board);
  return unownedRelics(owned).filter((id) => !blocked.has(id) && canDeal(run, id));
}
const isIn =
  (list: readonly PartId[]) =>
  (part: PartId): boolean =>
    list.includes(part);

const weight = (part: PartId): number => RARITY_WEIGHTS[PARTS[part].rarity];

/** One part, drawn by rarity weight. */
function weightedPick(rng: Rng, parts: readonly PartId[]): PartId {
  const total = parts.reduce((sum, part) => sum + weight(part), 0);
  let roll = rng.next() * total;
  for (const part of parts) {
    roll -= weight(part);
    if (roll < 0) return part;
  }
  return parts[parts.length - 1]!;
}

/** Percent weight of each rarity in a pack; a Savant share comes out of Common. */
export function packRarityWeights(legendary: number): Readonly<Record<CardRarity, number>> {
  return { ...PACK_ODDS, common: PACK_ODDS.common - legendary, legendary };
}

const regularWeights = packRarityWeights(0);

function rarityCounts<T>(pool: readonly T[], rarityOf: (id: T) => CardRarity) {
  const available = new Map<CardRarity, number>();
  for (const card of pool) {
    const tier = rarityOf(card);
    available.set(tier, (available.get(tier) ?? 0) + 1);
  }
  return available;
}

function takeRarity(
  rng: Rng,
  available: Map<CardRarity, number>,
  weights: Readonly<Record<CardRarity, number>>,
): CardRarity {
  const present = (Object.keys(weights) as CardRarity[]).filter(
    (r) => weights[r] > 0 && available.has(r),
  );
  const total = present.reduce((sum, r) => sum + weights[r], 0);
  let roll = rng.next() * total;
  for (const r of present) {
    roll -= weights[r];
    if (roll < 0) {
      const left = available.get(r)! - 1;
      if (left === 0) available.delete(r);
      else available.set(r, left);
      return r;
    }
  }
  throw Error('No eligible card rarity');
}

/**
 * Cards in pack order: each draw rolls a rarity from the pack odds (rarities with nothing left
 * share out their weight), then takes a card of that rarity uniformly.
 */
function packOrder<T>(
  rng: Rng,
  pool: readonly T[],
  rarityOf: (id: T) => CardRarity,
  legendary: number,
  count = pool.length,
): T[] {
  const weights = packRarityWeights(legendary);
  const left = [...pool];
  const order: T[] = [];
  const available = rarityCounts(left, rarityOf);
  while (left.length > 0 && order.length < count) {
    const rarity = takeRarity(rng, available, weights);
    const bucket = left.filter((id) => rarityOf(id) === rarity);
    const card = bucket[Math.floor(rng.next() * bucket.length)]!;
    order.push(card);
    left.splice(left.indexOf(card), 1);
  }
  return order;
}

const relicRarity = (id: RelicId) => itemRarity('relic', id);
const partRarity = (part: PartId): CardRarity => itemRarity('part', part);

/**
 * The cards a paid pack reveals: relics not already owned (Savants at the pack's Legendary
 * share) or PLONKS. Drawn from its own stream, so buying a pack never moves the shop or a drop.
 */
export function packCards(
  seed: number,
  pack: PaidPackKind,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): string[] {
  const rng = createRng(deriveSeed(seed, 'pack', pack, nextRound, rerolls));
  const def = PACKS[pack];
  const run = dealTo(board);
  if (pack === 'plonk')
    return packOrder(
      rng,
      DISC_IDS.filter((id) => canDeal(run, id)),
      (id) => itemRarity('disc', id),
      0,
      def.cards,
    );
  const shop = board?.workshop;
  const shelf =
    shop?.shopOffers?.flatMap((o) => (o?.kind === 'relic' ? [o.relic] : [])) ??
    shop?.shopRelics ??
    [];
  const held = board?.exhibits?.hold?.offer;
  const pool = [
    ...relicPool(seed, nextRound, owned, board),
    ...SAVANT_IDS.filter(
      (id) =>
        canDeal(run, id) && !owned.includes(id) && !(held?.kind === 'relic' && held.relic === id),
    ),
  ].filter((id) => !shelf.includes(id) && !(isLedger(id) && shelf.some(isLedger)));
  // Keep the pack's rarity rolls and Legendary picks on their original stream.
  const drawn = packOrder(rng, pool, relicRarity, def.legendary, def.cards);
  const dealt = dealRelics(
    rng,
    pool,
    drawn.filter((id) => relicRarity(id) !== 'legendary').map(relicRarity),
  );
  let index = 0;
  return drawn.map((id) => (relicRarity(id) === 'legendary' ? id : dealt[index++]!));
}

/**
 * Unified shop category rarity weights:
 * Relative weights for the gear slots. The remaining slots offer distinct discs.
 */
export const SHOP_CATEGORY_WEIGHTS = {
  part: 46,
  relic: 20,
  stamp: 10,
} as const;

/** Chance a Part rolled in the shop arrives with a pre-attached stamp. */
export const STAMPED_PART_CHANCE = 0.28;

const STAMP_WEIGHTS: Record<StampId, number> = {
  nonEuclidean: 4,
  euclidean: 26,
  surreal: 24,
  renaissance: 20,
  minimalist: 14,
  fractal: 10,
  abstract: 6,
};

function pickStamp(rng: Rng, pool: readonly StampId[]): StampId {
  const total = pool.reduce((sum, id) => sum + STAMP_WEIGHTS[id], 0);
  let roll = rng.next() * total;
  for (const id of pool) {
    roll -= STAMP_WEIGHTS[id];
    if (roll < 0) return id;
  }
  return pool[pool.length - 1]!;
}

/** Price of a shop Part, including a bundled discount when it comes pre-stamped. */
export function shopPartPrice(part: PartId, stamp?: StampId): number {
  const base = PARTS[part].price;
  return stamp ? base + Math.ceil(STAMPS[stamp].price / 2) : base;
}

/** Price of any unified ShopOffer. */
export function shopOfferPrice(offer: ShopOffer, purchases = 0): number {
  const markup = purchases * ECONOMY.shelfMarkupPerPurchase;
  switch (offer.kind) {
    case 'part':
      return markup + shopPartPrice(offer.part, offer.stamp);
    case 'relic':
      return markup + RELICS[offer.relic].price;
    case 'disc':
      return markup + DISCS[offer.disc].price;
    case 'stamp':
      return markup + STAMPS[offer.stamp].price;
  }
}

/** The parts of a run that decide its pegs beyond the board: hazard timing and locked cards. */
type DealRules = Pick<RunState, 'rung' | 'locked'>;

// Only deal new counters when the next cabinet actually has a matching hazard.
function availablePegs(
  round: number,
  cab: Cabinet,
  placements: readonly Placement[],
  run: DealRules = {},
) {
  const { hazards } = planHazards(round, cab, placements, termsOf(run.rung).hazardsEarly);
  const deal = dealTo({ ...run, cabinetId: cab.id });
  const useful = new Set(hazards.map((h) => HAZARD_COUNTER[h.hazard]));
  return PART_IDS.filter((id) => (!isGuardPeg(id) || useful.has(id)) && canDeal(deal, id));
}

function shelfPegs(round: number, board?: OfferBoard) {
  return availablePegs(
    round,
    board ? cabinetById(board.cabinetId)! : STARTER_CABINET,
    board?.placements ?? [],
    board,
  );
}

/**
 * The free Peg Pack: three distinct parts, by pack odds. The first standard workshop always offers a routing part, and the one
 * before the audit round offers physical routing if the board has none (GDD §5).
 */
export function draftOffers(
  seed: number,
  nextRound: number,
  placements: readonly Placement[],
  rerolls = 0,
  cabinet = STARTER_CABINET,
  run: DealRules = {},
): PartId[] {
  // Reroll 0 keeps the original stream, so a workshop's first draft is unchanged.
  const stream = rerolls
    ? deriveSeed(seed, 'draft', nextRound, rerolls)
    : deriveSeed(seed, 'draft', nextRound);
  const pool = packOrder(
    createRng(stream),
    availablePegs(nextRound, cabinet, placements, run),
    partRarity,
    PACKS.peg.legendary,
  );
  const picks = pool.slice(0, ECONOMY.draftChoices);
  const guarantee = (list: readonly PartId[]): void => {
    if (picks.some(isIn(list))) return;
    const fallback = pool.find(isIn(list));
    if (fallback) picks[picks.length - 1] = fallback;
  };
  if (nextRound === DRAFT.routingRound) guarantee(DRAFT.routing);
  const hasPhysical = placements.some((p) => isIn(DRAFT.physicalRouting)(p.part));
  if (roundInfo(nextRound, seed).rule === 'parityAudit' && !hasPhysical)
    guarantee(DRAFT.physicalRouting);
  return picks;
}

/**
 * Unified rerollable shop shelf (`ECONOMY.shopSlots` offers): stamps are rarest, then relics,
 * then parts (weighted by part rarity). Parts have a chance to arrive with a
 * pre-attached stamp.
 */
export function shopOffers(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): ShopOffer[] {
  const rng = createRng(deriveSeed(seed, 'shopOffers', nextRound, rerolls));
  const run = dealTo(board);
  const parts = shelfPegs(nextRound, board);
  const usedParts = new Set<PartId>();
  const standardRelics = relicPool(seed, nextRound, owned, board);
  const usedRelics = new Set<RelicId>(owned);
  const usedStamps = new Set<StampId>();
  const pegStamps = PEG_STAMP_IDS.filter((id) => canDeal(run, id));
  const held = board?.exhibits?.hold?.offer;
  if (held?.kind === 'part') usedParts.add(held.part);
  if (held?.kind === 'stamp') usedStamps.add(held.stamp);
  if (held?.kind === 'relic') usedRelics.add(held.relic);
  const offers: (ShopOffer | CardRarity)[] = [];
  const regular = rarityCounts(standardRelics, relicRarity);

  for (let i = 0; i < ECONOMY.shopSlots - ECONOMY.shopDiscSlots; i++) {
    const availParts = parts.filter((id) => !usedParts.has(id));
    const hasRegular = regular.size > 0;
    const availSavants = SAVANT_IDS.filter((id) => !usedRelics.has(id) && canDeal(run, id));
    const availStamps = STAMP_IDS.filter((id) => !usedStamps.has(id) && canDeal(run, id));

    const buckets: { kind: ShopOffer['kind']; w: number }[] = [];
    if (availParts.length > 0) buckets.push({ kind: 'part', w: SHOP_CATEGORY_WEIGHTS.part });
    if (hasRegular || availSavants.length > 0)
      buckets.push({ kind: 'relic', w: SHOP_CATEGORY_WEIGHTS.relic });
    if (availStamps.length > 0) buckets.push({ kind: 'stamp', w: SHOP_CATEGORY_WEIGHTS.stamp });
    if (buckets.length === 0) break;

    const total = buckets.reduce((sum, b) => sum + b.w, 0);
    let roll = rng.next() * total;
    let kind = buckets[buckets.length - 1]!.kind;
    for (const b of buckets) {
      roll -= b.w;
      if (roll < 0) {
        kind = b.kind;
        break;
      }
    }

    if (kind === 'part') {
      const part = weightedPick(rng, availParts);
      usedParts.add(part);
      const stamp = rng.next() < STAMPED_PART_CHANCE ? pickStamp(rng, pegStamps) : undefined;
      offers.push(stamp ? { kind: 'part', part, stamp } : { kind: 'part', part });
    } else if (kind === 'relic') {
      // As before, one roll decides Savant and one picks the reward. Defer
      // regular identities so later slot categories and Savants stay unchanged.
      if (availSavants.length && (!hasRegular || rng.next() < SHELF_SAVANT_CHANCE)) {
        const relic = rng.pick(availSavants);
        usedRelics.add(relic);
        offers.push({ kind: 'relic', relic });
      } else {
        offers.push(takeRarity(rng, regular, regularWeights));
      }
    } else {
      const stamp = pickStamp(rng, availStamps);
      usedStamps.add(stamp);
      offers.push({ kind: 'stamp', stamp });
    }
  }
  for (const disc of rng
    .shuffle(DISC_IDS.filter((id) => canDeal(run, id)))
    .filter((d) => held?.kind !== 'disc' || d !== held.disc)
    .slice(0, ECONOMY.shopDiscSlots))
    offers.push({ kind: 'disc', disc });
  const cards = dealRelics(
    rng,
    standardRelics,
    offers.filter((o) => typeof o === 'string'),
  );
  let index = 0;
  return offers.map((o) => (typeof o === 'string' ? { kind: 'relic', relic: cards[index++]! } : o));
}

/** Legacy split-shelf stock helper (preserved for backwards-compatible commands and tests). */
export function shopStock(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): { relics: RelicId[]; part: PartId; stamps: StampId[] } {
  const rng = createRng(deriveSeed(seed, 'shop', nextRound, rerolls));
  const pool = relicPool(seed, nextRound, owned, board);
  // Preserve the legacy shuffle before drawing parts and motifs.
  const deck = rng.shuffle(unownedRelics(owned)).filter((id) => pool.includes(id));
  const part = weightedPick(rng, shelfPegs(nextRound, board));
  // Keep the part and stamps at their original positions on this stream.
  const run = dealTo(board);
  const stamps = rng.shuffle(STAMP_IDS.filter((id) => canDeal(run, id))).slice(0, SHOP_STAMPS);
  const counts = rarityCounts(deck, relicRarity);
  const tiers = Array.from({ length: Math.min(deck.length, ECONOMY.shopRelics) }, () =>
    takeRarity(rng, counts, regularWeights),
  );
  return { relics: dealRelics(rng, deck, tiers), part, stamps };
}
