/**
 * Workshop packs. Every workshop opens a free Peg Pack (the draft); a Relic Pack and a PLONK
 * Pack can be bought. Each reveals three cards and the player keeps one or skips.
 *
 * A revealed card first rolls its rarity from `PACK_ODDS`, then a card of that rarity uniformly.
 * A rarity with no card left in the pool drops out and the rest share its weight.
 */

import type { CardRarity } from './rarity.ts';

export type PackKind = 'peg' | 'relic' | 'plonk';

/** The two packs a player pays for. */
export type PaidPackKind = Exclude<PackKind, 'peg'>;

export const PAID_PACKS: readonly PaidPackKind[] = ['relic', 'plonk'];

export interface PackDef {
  readonly name: string;
  /** Run cash; the Peg Pack is free. */
  readonly price: number;
  /** Cards revealed when the pack opens. */
  readonly cards: number;
  /** Cards the player may keep. */
  readonly picks: number;
  /** Chance per revealed card of a Savant (Legendary), taken out of Common. Percent. */
  readonly legendary: number;
}

export const PACKS: Readonly<Record<PackKind, PackDef>> = {
  peg: { name: 'Peg Pack', price: 0, cards: 3, picks: 1, legendary: 0 },
  relic: { name: 'Relic Pack', price: 6, cards: 3, picks: 1, legendary: 2 },
  plonk: { name: 'PLONK Pack', price: 4, cards: 3, picks: 1, legendary: 0 },
};

/** Percent chance of each rarity per revealed card, before any Savant share. */
export const PACK_ODDS: Readonly<Record<Exclude<CardRarity, 'legendary'>, number>> = {
  common: 60,
  uncommon: 27,
  rare: 10,
  epic: 3,
};

/** The Workshop rolls for a Savant separately, then uses PACK_ODDS for regular relics. */
export const SHELF_SAVANT_CHANCE = 0.28;
