import type { Synergy } from './content/synergies.ts';
import type { CARD_BONUSES } from './content/upgrades.ts';
/**
 * The drop ledger: what the simulation reports and the presentation plays back.
 *
 * This is the contract between src/core and everything that draws, sounds or explains a drop.
 * Each scoring event carries its score operations, cash and the tally after it, so any frame
 * of playback can show running totals without recomputing, and the end-of-drop strip can
 * reconstruct every term.
 *
 * Within a tick, discs are processed in id order; for each disc: seam, then contacts in peg-id
 * order, then landing. A scoring contact is followed by its markers (gate flip, split, Stitch),
 * then the pulses it caused (peg-id order), then relic effects (gallery reading order: left to
 * right for a blue chip, right to left for a red one; rules/gallery.ts).
 */

import type { Side } from './cabinet.ts';
import type { GuardPeg } from './content/hazards.ts';
import type { HazardId } from './content/hazards.ts';
import type { PartId } from './content/parts.ts';
import type { RelicId } from './content/relics.ts';
import { STAMPS, type StampId } from './content/stamps.ts';
import type { BoardMemory } from './run/state.ts';
import type { DiscId } from './content/discs.ts';
import type { DropTally, ScoreOp, Settlement } from './scoring.ts';

/** 0 = cobalt (one punched dot), 1 = vermilion (two stamped bars). */
export type Face = 0 | 1;

export type BinRow = 'top' | 'bottom';

/** The face a disc wore on its way into a rail. */
export const faceBefore = (event: { readonly face: Face; readonly straight?: true }): Face =>
  event.straight ? event.face : event.face === 0 ? 1 : 0;

/** A single Quotient Peg can protect a hit. Euclid may replay several such hits. */
export interface QuotientLink {
  readonly source: number;
  readonly target: number;
  readonly hazard: 'rustPeg' | 'leechPeg' | 'rift';
}

export interface Scored {
  /** A printed additive reward grew with this PLONK's own score. */
  readonly scaled?: true;
  /** This socket paid a factor for the fourth time or later on this PLONK. */
  readonly repeatReduced?: true;
  readonly synergy?: Synergy;
  readonly quotientLinks?: readonly QuotientLink[];
  /** A factor granted by THIS event, never the cumulative factor. */
  readonly payoutFactor?: number;
  /** Sub-shares embedded in an existing operation. Preserve peg, echo and motif order. */
  readonly credits?: readonly {
    index: number;
    relic: RelicId;
    op: ScoreOp;
    slot: number;
    read: 1 | -1;
  }[];
  readonly ops: readonly ScoreOp[];
  readonly cash: number;
  /** This PLONK's running tally, or the pooled tally for a global effect. */
  readonly after: DropTally;
  readonly global?: true;
  /** Live total, including the other PLONKs and any payout factor. */
  readonly dropAfter?: DropTally;
  /** Audit-only repeat ranges in the committed operation list. */
  readonly audit?: {
    readonly echo?: { readonly start: number; readonly count: number; readonly cash: number };
    readonly copiedOps?: number;
    readonly hazardOps?: number;
    readonly galtonClosing?: true;
    readonly proof?: readonly {
      readonly pegId: number;
      readonly ops: number;
      readonly cash: number;
    }[];
  };
}

/** A socket's share of the additive Supernova rate, in thousandths. */
export interface NovaBurst {
  readonly pegId: number;
  readonly bonusMilli: number;
}

export type LedgerEvent =
  | {
      /** A real penalty was prevented. The transfer at landing carries the actual score. */
      readonly kind: 'guard';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly part: GuardPeg;
      readonly hazardId: number;
      readonly hazard: HazardId;
      readonly bonusMilli: number;
    }
  | {
      readonly kind: 'bandBounce';
      readonly synergy?: 'slingshot';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly partnerPegId: number;
      readonly left: number;
    }
  | (Scored & {
      readonly kind: 'transfer';
      /** Realized points per socket after rounding and score caps, before global effects. */
      readonly novaBursts?: readonly (NovaBurst & { readonly points: number })[];
      /** Deferred personal peg bonus, paid once after a real landing. */
      readonly landingBonus?: number;
      readonly tick: number;
      readonly part: PartId;
      readonly pegId: number;
      readonly discId: number;
      readonly fromId: number;
    })
  | (Scored & {
      readonly kind: 'verdict';
      readonly tick: number;
      readonly discId: number;
      readonly label: string;
    })
  | {
      readonly kind: 'house';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly targetId: number;
      readonly hazard: HazardId;
      readonly value: number;
      readonly action: 'load' | 'block' | 'release' | 'tip' | 'hold';
    }
  | (Scored & {
      readonly kind: 'upgrade';
      readonly landingBonus?: number;
      readonly ability: keyof typeof CARD_BONUSES;
      readonly discId: number;
      readonly tick: number;
    })
  | {
      readonly kind: 'launch';
      readonly dropAfter?: DropTally;
      readonly sourceRelic?: RelicId;
      readonly tick: number;
      readonly discId: number;
      /** Where the disc starts on the launch line, in cabinet units. */
      readonly x: number;
      readonly face: Face;
      /** One of the two opposite-mouth chips released by a gold notch. */
      readonly critPair?: true;
      /** A negadisc: it dives to the nearer rail and through the twist before it plays. */
      readonly dive?: boolean;
    }
  /**
   * A disc touched a peg (after the per disc/peg re-hit cooldown). `face` is before the part
   * acts. `passed`: the peg was open to the disc's face (One-Sided Peg), so it went straight
   * through instead of bouncing. `hazard`: the peg is a hazard the house planted (no part).
   */
  | (Scored & {
      readonly kind: 'contact';
      readonly novaBursts?: readonly NovaBurst[];
      readonly quasarCharges?: readonly { pegId: number; amount: number }[];
      /** Realized direct component, before extra cards and stamps. */
      readonly directBase?: number;
      readonly lostBase?: number;
      readonly lostMult?: number;
      readonly compounded?: true;
      readonly keptMult?: true;
      /** Polarity Polish changed a plain face reward on this contact. */
      readonly polished?: true;
      readonly rowsClimbed?: number;
      readonly bankRemaining?: number;
      /** Contact side in cabinet coordinates, for the minimalist rim highlight. */
      readonly rim?: { readonly x: number; readonly y: number };
      readonly jackpot?: { readonly bin: number; readonly total: number };
      /** This contact added the peg to Miró's constellation for this drop. */
      readonly miroLink?: true;
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly part: PartId | null;
      readonly hazard?: HazardId;
      /** The guard or reversal can be recorded separately from the physical hit. */
      readonly guarded?: true;
      readonly reversed?: true;
      readonly face: Face;
      readonly passed: boolean;
      readonly pegMemory?: number;
      readonly held?: true;
      /** An Echo Chamber's echo: this part scored twice. */
      readonly echoed?: true;
      /** The peg's stamp that added to this contact. */
      readonly stamp?: StampId;
    })
  /** A Black Hole let go of a disc it had whipped round (its contact event marks the capture). */
  | {
      readonly kind: 'fling';
      readonly spring?: true;
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    }
  /** A Minimalist stamp no disc touched, paying at the end of the drop. */
  | (Scored & {
      readonly kind: 'stamp';
      readonly tick: number;
      /** The drop's first disc: Minimalist pays the drop, not a disc. */
      readonly discId: number;
      readonly pegId: number;
      readonly stamp: StampId;
    })
  /** A Wormhole Pair sent the disc from one socket out of the other. */
  | {
      readonly kind: 'warp';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly toPegId: number;
    }
  /** A Glass Peg broke: it plays as a plain peg for the rest of the drop and is then removed. */
  | {
      readonly kind: 'shatter';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    }
  /** A Rift still throws a protected disc, but does not corrupt it. */
  | {
      readonly kind: 'eject';
      readonly protectedByQuotient?: true;
      readonly protectedByTurnabout?: true;
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    }
  /** A part fired a neighbouring peg without a disc touching it. Pulses never chain. */
  | (Scored & {
      readonly kind: 'pulse';
      readonly pulseRelic?: 'antipodalTwins' | 'supernova' | 'vanishingPoint';
      readonly tick: number;
      readonly discId: number;
      readonly sourcePegId: number;
      readonly pegId: number;
      readonly part: PartId | null;
      readonly strengthMilli: number;
      readonly polished?: true;
    })
  /** A physical seam crossing: the disc left through one rail and entered the other. */
  | (Scored & {
      readonly kind: 'cross';
      /** Second disc emerging from this crossing, for a Split Disc. */
      readonly twinId?: number;
      readonly special?: DiscId;
      readonly mark?: number;
      /** The charged rail took mult instead of paying the seam. */
      readonly tolled?: true;
      readonly bankShot?: true;
      readonly negadisc?: true;
      readonly tick: number;
      readonly discId: number;
      readonly from: Side;
      readonly y: number;
      /** Face after crossing. */
      readonly face: Face;
      /** The rails join without a twist here, so the disc kept its face. */
      readonly straight?: true;
    })
  /** A disc left through an open column and came back in at its other end, on the same face. */
  | {
      readonly kind: 'wrap';
      readonly tick: number;
      readonly discId: number;
      readonly from: BinRow;
      readonly column: number;
      readonly x: number;
      /** Where it left, and where it came back in. */
      readonly exitY: number;
      readonly y: number;
      readonly face: Face;
    }
  /** A chip used its flip allowance and now rebounds on its current face. */
  | {
      readonly kind: 'loopRelease';
      readonly tick: number;
      readonly discId: number;
      readonly x: number;
      readonly y: number;
      readonly face: Face;
    }
  /** An Inverter Gate flipped the disc in place. Not a physical crossing. */
  | {
      readonly kind: 'gateFlip';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly face: Face;
    }
  | {
      readonly kind: 'split';
      readonly dropAfter?: DropTally;
      readonly sourceRelic?: RelicId;
      readonly tick: number;
      readonly discId: number;
      readonly twinId: number;
      readonly pegId: number;
      readonly twinFace: Face;
    }
  | {
      readonly kind: 'stitchCharge';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    }
  | {
      readonly kind: 'stitchRelease';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly partnerPegId: number;
    }
  /**
   * A relic's own effect (e.g. Brass Resonance, Pocket Magnet, Euclid Return Proof). Cards woken
   * by one event answer in reading order (rules/gallery.ts): `slot` is the card's frame from the
   * left, and `read` the direction the gallery was read, 1 left to right (blue), −1 right to left
   * (red).
   */
  | (Scored & {
      readonly kind: 'relic';
      /** A physical operation or a transfer must never be replayed by a copy. */
      readonly structural?: true;
      /** Extra share of this chip's landing score, in thousandths. */
      readonly landingBonus?: number;
      readonly targetPeg?: number;
      readonly partnerId?: number;
      readonly note?: string;
      readonly tick: number;
      readonly discId: number;
      readonly relic: RelicId;
      readonly slot?: number;
      readonly read?: 1 | -1;
      readonly cardStamp?: StampId;
      /** The linked peg that triggered Miró's reward. */
      readonly webPeg?: number;
      readonly splashes?: readonly number[];
      /** Present only at a Violet Fusion collision, never on its landing bonus. */
      readonly fusion?: {
        readonly otherId: number;
        readonly face: Face;
        readonly x: number;
        readonly y: number;
      };
      /** Reversed peg sequence retraced by Euclid — The Return Proof. */
      readonly proofPegs?: readonly number[];
      /** Face the proof line was drawn in (0 blue, 1 red). */
      readonly proofFace?: Face;
    })
  | (Scored & {
      readonly kind: 'bin';
      /** Catcher ops before disc and jackpot bonuses. */
      readonly binOps: number;
      readonly jackpotCollected?: number;
      readonly discBonus?: DiscId;
      readonly copyStamp?: true;
      readonly tick: number;
      readonly discId: number;
      readonly row: BinRow;
      readonly bin: number;
      readonly face: Face;
    })
  /** The drop hit a safety cap; remaining discs were swept into the bins beneath them. */
  | { readonly kind: 'cap'; readonly tick: number; readonly reason: 'contacts' | 'time' }
  | (Settlement & {
      readonly kind: 'settle';
      readonly tick: number;
      readonly physicalCrossings: number;
      /** How the gallery read the settlement: the way the last chip to land reads it. */
      readonly read?: 1 | -1;
    });

/** The stamp scores last on a contact. Split the recorded ops after any dark-disc reversal. */
export function splitStampReward(stamp: StampId, ops: readonly ScoreOp[], cash: number) {
  let cut = ops.length;
  let stampCash = 0;
  if (stamp === 'fractal') {
    cut = Math.floor(ops.length / 2);
    stampCash = cash - Math.floor(cash / 2);
  } else if (stamp === 'renaissance') {
    stampCash = Math.min(cash, STAMPS.renaissance.params.cash);
  } else {
    cut = Math.max(0, ops.length - 1);
  }
  return {
    base: { ops: ops.slice(0, cut), cash: cash - stampCash },
    reward: { ops: ops.slice(cut), cash: stampCash },
  };
}

/** Disc state per simulation tick, for playback. Render-only, so Float32 is fine. */
export interface DiscTrack {
  readonly special?: DiscId;
  readonly marks?: readonly { tick: number; value: number }[];
  readonly groundedAt?: number;
  readonly purpleAt?: number;
  readonly bankChanges?: readonly { tick: number; active: boolean }[];
  readonly discId: number;
  /** Tick of the first sample; sample i is at tick `startTick + i`. */
  readonly startTick: number;
  /**
   * A Rift's dark spells, absolute ticks, `until` exclusive: from the eject through the dive
   * and the timed spell after it, including those inherited by splitter twins.
   */
  readonly negadisc?: readonly { readonly from: number; readonly until: number }[];
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly faces: Uint8Array;
}

export interface DropStats {
  readonly collisions?: number;
  readonly sharedContacts?: number;
  readonly discs: number;
  readonly contacts: number;
  readonly physicalCrossings: number;
  readonly gateFlips: number;
  /** Distinct pegs with parts hit by direct contact (the Night Mint's T). */
  readonly partsHit: number;
  readonly landedTop: number;
  readonly landedBottom: number;
}

export interface DropResult {
  /** Hard Closing progress after this drop, including earlier catcher visits. */
  readonly closingColumns?: readonly number[];
  /** Galton's running center count, including this drop's landings. */
  readonly galtonCenterChips?: number;
  readonly memory: BoardMemory;
  readonly ledger: readonly LedgerEvent[];
  readonly tracks: readonly DiscTrack[];
  readonly settlement: Settlement;
  readonly finalTally: DropTally;
  /** Scores before global settlement. Consumed fusion partners have no second payout. */
  readonly discScores: readonly {
    discId: number;
    chips: number;
    multMilli: number;
    points: number;
  }[];
  readonly cashEarned: number;
  /** Pegs whose parts were used up this drop (shattered, burnt out, dissolved): the run removes them. */
  readonly spent: readonly number[];
  readonly ticks: number;
  readonly stats: DropStats;
}

/** Distinguish a real drain or Rift from a shield, rescue or conversion.
 * Audio, haptics and the moving cap all use the resolved ledger. */
export function hazardApplied(event: Extract<LedgerEvent, { kind: 'contact' }>): boolean {
  if (event.guarded || event.reversed || event.quotientLinks?.length) return false;
  // A Safety Pin can cancel the drain without setting the guard flag.
  if (event.hazard === 'rustPeg')
    return event.ops.some((op) => op.kind === 'addChips' && op.chips < 0);
  if (event.hazard === 'leechPeg')
    return event.ops.some((op) => op.kind === 'addMult' && op.milli < 0);
  return event.hazard === 'rift';
}
