/**
 * Relics and round rules. They adjust base values and react to events; hooks run after the
 * part's own effect, relics in gallery reading order (rules/gallery.ts), then the round rule.
 * Base values (Twisted Ribbon, Polarity Polish) are part of the event itself, so where those
 * cards hang does not change them.
 */

import { BOSSES, type BossId } from '../content/bosses.ts';
import { ROUND_RULES, type RoundRuleId } from '../content/contract.ts';
import { RELICS, type RelicId } from '../content/relics.ts';
import { PLAIN_PEG, SEAM_CROSSING } from '../content/rules.ts';
import { MILLI, mulMilli } from '../fixed.ts';
import type { RelicContext } from './contexts.ts';

export interface BaseValues {
  readonly plainCobaltChips: number;
  readonly plainVermilionMultMilli: number;
  readonly seamChips: number;
  readonly seamMultMilli: number;
}

export interface RelicHook {
  readonly relic: RelicId;
  apply(ctx: RelicContext): void;
}

export interface Modifiers {
  readonly base: BaseValues;
  readonly afterContact: readonly RelicHook[];
  readonly onLand: readonly RelicHook[];
  /** Settlement factor in thousandths for a drop with this many physical crossings. */
  taxMilli(physicalCrossings: number): number;
}

export function settlementTaxMilli(rule: RoundRuleId | null, crossed: boolean): number {
  return rule === 'parityAudit' && !crossed ? ROUND_RULES.parityAudit.uncrossedPayoutMilli : MILLI;
}

export function buildModifiers(
  relics: readonly RelicId[],
  roundRule: RoundRuleId | null,
  boss: BossId | null = null,
): Modifiers {
  let base: BaseValues = {
    plainCobaltChips: PLAIN_PEG.cobaltChips,
    plainVermilionMultMilli: PLAIN_PEG.vermilionMultMilli,
    seamChips: SEAM_CROSSING.chips,
    seamMultMilli: SEAM_CROSSING.multMilli,
  };
  const afterContact: RelicHook[] = [];
  const onLand: RelicHook[] = [];

  for (const relic of relics) {
    switch (relic) {
      case 'twistedRibbon':
        base = { ...base, seamMultMilli: RELICS.twistedRibbon.params.seamMultMilli };
        break;
      case 'polarityPolish':
        base = {
          ...base,
          plainCobaltChips: RELICS.polarityPolish.params.cobaltChips,
          plainVermilionMultMilli: RELICS.polarityPolish.params.vermilionMultMilli,
        };
        break;
      case 'brassResonance': {
        const { every, multMilli } = RELICS.brassResonance.params;
        afterContact.push({
          relic,
          apply: (ctx) => {
            if (ctx.contacts % every === 0) ctx.addMult(multMilli);
          },
        });
        break;
      }
      case 'pocketMagnet':
        onLand.push({
          relic,
          apply: (ctx) => {
            if (ctx.disc.face === 1) ctx.addCash(RELICS.pocketMagnet.params.cash);
          },
        });
        break;
      case 'twinHopper':
      case 'extraToken':
        break; // Run-level: handled by core/run, not during a drop.
    }
  }

  if (roundRule === 'highTension') {
    base = {
      ...base,
      seamMultMilli: mulMilli(base.seamMultMilli, ROUND_RULES.highTension.seamMultFactorMilli),
    };
  }
  // Bosses act last, so a relic cannot buy back what the boss takes.
  if (boss === 'seamstress') base = { ...base, seamChips: 0, seamMultMilli: 0 };
  if (boss === 'blank') {
    const keep = BOSSES.blank.params.plainMilli;
    base = {
      ...base,
      plainCobaltChips: mulMilli(base.plainCobaltChips, keep),
      plainVermilionMultMilli: mulMilli(base.plainVermilionMultMilli, keep),
    };
  }

  return {
    base,
    afterContact,
    onLand,
    taxMilli: (physicalCrossings) => settlementTaxMilli(roundRule, physicalCrossings > 0),
  };
}
