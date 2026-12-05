/**
 * The Mint's save: `{ schema, rulesVersion, mint }` as JSON, like a Contract's. Decoding checks
 * the shape and every id, so a corrupt save is dropped instead of crashing the game.
 */

import {
  buildPegs,
  cabinetById,
  MINT,
  PARTS,
  RULES_VERSION,
  TIERS,
  type PartId,
} from '../core/index.ts';
import type { MintState } from './mint.ts';

export const MINT_SCHEMA = 1;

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
const LATER_FIELDS = { shiftLevel: 0, seenAt: 0, contractBrass: 0 } as const;

/** The Mint in `text`, or null if it is not a save this version can read. */
export function decodeMint(text: string): MintState | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(file) || file.schema !== MINT_SCHEMA || !isRecord(file.mint)) return null;
  const mint: Record<string, unknown> = { ...LATER_FIELDS, ...file.mint };
  const cabinet = typeof mint.cabinetId === 'string' ? cabinetById(mint.cabinetId) : undefined;
  if (!cabinet) return null;
  const counts = [
    'seed',
    'chute',
    'brass',
    'contractBrass',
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
  const pegCount = buildPegs(cabinet).length;
  const placements = mint.placements;
  if (
    !Array.isArray(placements) ||
    !placements.every(
      (p) => isRecord(p) && isCount(p.pegId) && p.pegId < pegCount && isPart(p.part),
    )
  )
    return null;
  const rack = mint.rack;
  if (
    !Array.isArray(rack) ||
    rack.length < MINT.startingSlots ||
    rack.length > MINT.maxSlots ||
    !rack.every((slot) => slot === null || (isCount(slot) && slot < TIERS.length))
  )
    return null;
  const stats = mint.stats;
  const statKeys = ['drops', 'bestDrop', 'merges', 'crossings', 'topTier'];
  if (!isRecord(stats) || !statKeys.every((key) => isCount(stats[key]))) return null;
  return mint as unknown as MintState;
}
