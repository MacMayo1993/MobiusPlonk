/**
 * The Mint's save: `{ schema, rulesVersion, mint }` as JSON, like a Contract's. Decoding checks
 * the shape and every id, so a corrupt save is dropped instead of crashing the game.
 */

import {
  socketsFor,
  pegCarryOk,
  validRank,
  buildPegs,
  isFacing,
  MINT,
  PARTS,
  PLONK_RANK,
  TALLY_CAP,
  RULES_VERSION,
  TIERS,
  type Cabinet,
  type PartId,
} from '../core/index.ts';
import { SEAL_SHOP, type MintPlacement, type MintState } from './mint.ts';
import { savedCabinet } from '../core/save/cabinet.ts';
import { migrateLegacyCardRanks } from '../core/save/cardRanks.ts';

export const MINT_SCHEMA = 2;

export function encodeMint(mint: MintState): string {
  return JSON.stringify({ schema: MINT_SCHEMA, rulesVersion: RULES_VERSION, mint });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isPart = (value: unknown): value is PartId =>
  typeof value === 'string' && Object.hasOwn(PARTS, value);

/** Fields added after the first Mint saves, with the value an older save gets. */
const LATER_FIELDS = {
  readyAt: [],
  queuedSlot: null,
  shiftLevel: 0,
  seenAt: 0,
  contractBrass: 0,
  seals: 0,
  contractSeals: 0,
  stampLevel: 0,
  skins: [],
  skin: null,
  doubleUntil: 0,
  pendingPack: null,
  packsOpened: 0,
  anchorsUsed: 0,
} as const;

/** The Mint in `text`, or null if it is not a save this version can read. */
export function decodeMint(text: string): MintState | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(file) || (file.schema !== 1 && file.schema !== MINT_SCHEMA) || !isRecord(file.mint))
    return null;
  const mint: Record<string, unknown> = { ...LATER_FIELDS, ...file.mint };
  if (file.rulesVersion === '0.25.0') migrateLegacyCardRanks(mint);
  const cabinet = savedCabinet(mint.cabinetId, file.rulesVersion);
  if (!cabinet) return null;
  mint.cabinetId = cabinet.id;
  if (
    mint.boostKind !== undefined &&
    mint.boostKind !== 'doubleDiscs' &&
    mint.boostKind !== 'quadBrass'
  )
    return null;
  const counts = [
    'seed',
    'chute',
    'brass',
    'contractBrass',
    'contractSeals',
    'seals',
    'stampLevel',
    'doubleUntil',
    'packsOpened',
    'anchorsUsed',
    'lifetime',
    'chipsBought',
    'hopperLevel',
    'polishLevel',
    'shiftLevel',
    'seenAt',
  ];
  if (!counts.every((key) => isCount(mint[key]))) return null;
  if ((mint.chute as number) >= cabinet.chutes) return null;
  if ((mint.contractBrass as number) > (mint.lifetime as number)) return null;
  if ((mint.brass as number) > (mint.lifetime as number)) return null;
  if ((mint.hopperLevel as number) > MINT.hopper.maxLevel) return null;
  if ((mint.polishLevel as number) > MINT.polish.maxLevel) return null;
  if ((mint.shiftLevel as number) > MINT.shift.maxLevel) return null;
  if (
    (mint.seals as number) > (mint.contractSeals as number) + SEAL_SHOP.startingSeals ||
    (mint.stampLevel as number) > SEAL_SHOP.stampPrices.length
  )
    return null;
  if (
    !Array.isArray(mint.skins) ||
    !mint.skins.every((id) => typeof id === 'string' && Object.hasOwn(SEAL_SHOP.skins, id)) ||
    (mint.skin !== null && !mint.skins.includes(mint.skin))
  )
    return null;
  if (
    mint.pendingPack !== null &&
    (!Array.isArray(mint.pendingPack) ||
      mint.pendingPack.length === 0 ||
      mint.pendingPack.length > SEAL_SHOP.packChoices ||
      !mint.pendingPack.every(isPart))
  )
    return null;
  const pegCount = buildPegs(cabinet).length;
  const placements = mint.placements;
  if (
    !Array.isArray(placements) ||
    !placements.every(
      (p) =>
        isRecord(p) &&
        isCount(p.pegId) &&
        p.pegId < pegCount &&
        isPart(p.part) &&
        validRank(p.rank) &&
        (p.starter === undefined || (p.starter === true && p.runsLeft === undefined)) &&
        (p.onLoan === undefined || p.onLoan === true) &&
        (p.facing === undefined || isFacing(p.facing)) &&
        (p.runsLeft === undefined ||
          (isCount(p.runsLeft) && p.runsLeft >= 1 && p.runsLeft <= SEAL_SHOP.partRuns)),
    )
  )
    return null;
  const carry = mint.pegCarry;
  if (carry !== undefined) {
    if (!isRecord(carry) || !pegCarryOk(carry, pegCount) || !isRecord(carry.pegs)) return null;
    for (const [key, value] of Object.entries(carry.pegs)) {
      const peg = placements.find((p) => String(p.pegId) === key);
      if (!peg || typeof value !== 'number' || !Number.isSafeInteger(value)) return null;
      if (peg.part === 'supernovaPeg') {
        if (value < 0 || value >= PARTS.supernovaPeg.params.threshold) return null;
      } else if (
        peg.rank !== PLONK_RANK ||
        Math.abs(value) > TALLY_CAP.chips ||
        !(peg.part === 'escrowPeg' || (peg.part === 'tallyPeg' && value >= 0))
      )
        return null;
    }
  }
  const rack = mint.rack;
  if (
    !Array.isArray(rack) ||
    rack.length < MINT.startingSlots ||
    rack.length > MINT.maxSlots ||
    !rack.every((slot) => slot === null || (isCount(slot) && slot < TIERS.length))
  )
    return null;
  const stats = mint.stats;
  if (
    !Array.isArray(mint.readyAt) ||
    mint.readyAt.length > rack.length ||
    !mint.readyAt.every(isCount)
  )
    return null;
  if (mint.queuedSlot !== null && (!isCount(mint.queuedSlot) || rack[mint.queuedSlot] == null))
    return null;
  const statKeys = ['drops', 'bestDrop', 'merges', 'crossings', 'topTier'];
  if (!isRecord(stats) || !statKeys.every((key) => isCount(stats[key]))) return null;
  if (stats.lastDrop !== undefined && !isCount(stats.lastDrop)) return null;
  const state = mint as unknown as MintState;
  return file.schema === 1
    ? { ...state, placements: migrateStarterIdentity(state, cabinet) }
    : state;
}

/** Old saves lack provenance. If a spent anchor could belong to a stock design, keep it selectable. */
function migrateStarterIdentity(state: MintState, cabinet: Cabinet): MintPlacement[] {
  const stockDesigns = new Set(cabinet.starterParts.map((p) => p.part));
  const accountedAnchors = state.placements.filter(
    (p) =>
      p.runsLeft === undefined &&
      !stockDesigns.has(p.part) &&
      socketsFor(cabinet, p.part, p.pegId)?.[0] === p.pegId,
  ).length;
  if (state.anchorsUsed > accountedAnchors) return [...state.placements];
  return state.placements.map((p) =>
    p.runsLeft === undefined && stockDesigns.has(p.part) ? { ...p, starter: true } : p,
  );
}
