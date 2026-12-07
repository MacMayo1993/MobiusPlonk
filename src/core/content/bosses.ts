/**
 * Bosses: the house's named rules for the boss rounds (5 and 10, then every fifth Endless round).
 * Each run draws its bosses from its own stream, so the player can read the next one in the
 * workshop before it arrives and build against it. Data only; the rules live where they act
 * (rules/modifiers.ts, run/aim.ts, run/hazards.ts, sim/simulateDrop.ts).
 */

import type { RoundRuleId } from './contract.ts';

export interface BossDef {
  readonly name: string;
  /** Short, for the HUD badge. */
  readonly label: string;
  /** One sentence for the round banner, the workshop and the codex. */
  readonly summary: string;
  /** A round rule the boss brings with it, if its rule is one of those. */
  readonly rule?: RoundRuleId;
  readonly params: Readonly<Record<string, number>>;
}

export const BOSSES = {
  customsHouse: {
    name: 'The Customs House',
    label: 'Watch the loaded rail',
    summary:
      'A counterweight tips toward the tolled rail. Use the free side or send a spare PLONK first.',
    params: {},
  },
  auditor: {
    name: 'Half Measure',
    label: 'Cross for full pay',
    summary: 'A drop where no PLONK crosses a rail pays half.',
    rule: 'parityAudit',
    params: {},
  },
  seamstress: {
    name: 'Dead Seam',
    label: 'Seams pay nothing',
    summary: 'Rail crossings still flip the PLONK, but add no PLONKS and no multiplier.',
    params: {},
  },
  blank: {
    name: 'Dull Steel',
    label: 'Plain pegs pay half',
    summary: 'Plain pegs score half. Your parts, stamps, seams and bins carry the round.',
    // What a plain peg keeps of its chips and multiplier, in thousandths.
    params: { plainMilli: 500 },
  },
  leechKing: {
    name: 'Double Drain',
    label: 'Hazards ×2',
    summary: 'Every hazard takes twice as much, and two extra Leech Pegs join the board.',
    // factor: how many times a hazard's loss is taken; extraLeeches: added to the round's hazards.
    params: { factor: 2, extraLeeches: 2 },
  },
  tyrant: {
    name: 'Red Sweep',
    label: 'Fast meter, more red',
    summary: 'The drop meter sweeps half again as fast and carries two extra red zones.',
    params: { meterSpeedMilli: 1500, extraRedZones: 2 },
  },
  pendulum: {
    name: 'Off Balance',
    label: 'The board leans',
    summary: 'The board leans left on one drop and right on the next, pulling PLONKS sideways.',
    // Sideways pull as thousandths of gravity; the first drop leans left.
    params: { leanMilli: 160 },
  },
} as const satisfies Record<string, BossDef>;

export type BossId = keyof typeof BOSSES;

export const BOSS_IDS = Object.keys(BOSSES) as BossId[];

export const BOSS_PLAN = {
  /** Standard rounds that are boss rounds (1-based). */
  rounds: [5, 10],
  /** In Endless, every round whose depth is a multiple of this is a boss round. */
  endlessEvery: 5,
  /** Extra workshop pay for beating a boss. */
  bounty: 5,
} as const;
