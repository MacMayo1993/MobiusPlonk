import { formatMilli, MILLI, settle, type DropResult } from '../core/index.ts';
import { compactScore, score } from './dom.ts';

export interface TallyStep {
  readonly kind: 'base' | 'mult' | 'plonk' | 'factor';
  readonly label: string;
  readonly text: string;
  /** The drop's score once this step has landed. */
  readonly running: number;
}

/** PLONKS named one at a time before the rest are counted together. */
const NAMED = 4;

const figure = (n: number): string => (n < 1e7 ? score(n) : compactScore(n));

/**
 * How a drop's score was built, in the order the rules settle it: base × mult for one PLONK, or
 * each PLONK's own score added up, then the mirror and the audit. The last step always reaches
 * the payout.
 */
export function tallySteps(
  drop: Pick<DropResult, 'settlement' | 'finalTally' | 'discScores'>,
): TallyStep[] {
  const { finalTally: tally, settlement } = drop;
  if (!settlement.payout) return [];
  const factor = tally.mirrorFactor;
  // The score before the mirror and the audit.
  const net = settle({ chips: tally.chips, multMilli: tally.multMilli }).raw;
  const steps: TallyStep[] = [];
  if ((tally.discCount ?? 1) > 1) {
    const paid = drop.discScores.filter((disc) => disc.points > 0);
    const ranked = [...paid].sort((a, b) => a.points - b.points || a.discId - b.discId);
    // The best PLONK lands last. Small ones are gathered into the first step.
    const rest = ranked.length > NAMED + 1 ? ranked.splice(0, ranked.length - NAMED) : [];
    let running = 0;
    if (rest.length) {
      const sum = rest.reduce((n, disc) => n + disc.points, 0);
      running = Math.min(net, sum);
      steps.push({ kind: 'plonk', label: `${rest.length} PLONKS`, text: figure(sum), running });
    }
    for (const disc of ranked) {
      running = Math.min(net, running + disc.points);
      steps.push({
        kind: 'plonk',
        label: `PLONK ${disc.discId + 1}`,
        text: figure(disc.points),
        running,
      });
    }
  } else {
    steps.push({ kind: 'base', label: 'base', text: figure(tally.chips), running: tally.chips });
    if (tally.multMilli !== MILLI)
      steps.push({
        kind: 'mult',
        label: 'mult',
        text: '×' + formatMilli(tally.multMilli, tally.multMilli % 10 ? 3 : 2),
        running: net,
      });
  }
  if (factor)
    steps.push({
      kind: 'factor',
      label: 'mirror',
      text: '×' + factor / MILLI,
      running: settlement.raw,
    });
  if (settlement.taxMilli !== MILLI)
    steps.push({
      kind: 'factor',
      label: 'audit',
      text: '×' + settlement.taxMilli / MILLI,
      running: settlement.payout,
    });
  const last = steps.pop();
  return last ? [...steps, { ...last, running: settlement.payout }] : [];
}

/** 0 for a small drop, 1 for one worth the round's whole goal or more. */
export const tallyWeight = (payout: number, goal: number): number =>
  goal > 0 ? Math.min(1, Math.sqrt(Math.max(0, payout) / goal)) : 0;

/** A drop is counted over the live board once it is worth a quarter of the goal. */
export const COUNT_FROM = 0.5;

/** The whole count, from 0.7 to 1.5 seconds. Fast playback keeps every count short. */
export const tallyLength = (weight: number, fast: boolean): number =>
  fast ? 600 : 700 + 800 * weight;
