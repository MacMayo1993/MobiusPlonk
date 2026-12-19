import { BOSS_PLAN } from '../content/bosses.ts';
import { ENDLESS, ROUNDS, sealsForRound } from '../content/contract.ts';
import { overkill, type Prizes } from './overkill.ts';
import type { RunState } from './state.ts';

const milestones: Partial<Record<number, keyof Prizes>> = ENDLESS.milestones;
const names = { upgrade: 'Free upgrade', pack: 'Rare Peg Pack', savant: 'Savant choice' };
const { carry, maxCarry, bossSeals, duplicateSeals } = ENDLESS;
export const MAX_ENDLESS_BONUS =
  BOSS_PLAN.endlessEvery - 1 + carry * maxCarry + bossSeals + duplicateSeals;

/** Group Endless by its existing boss cadence. Every completed cycle raises
 * the starting payout until the fourth. Progress follows the saved round. */
export function endlessProgress(round: number) {
  const depth = round - ROUNDS.length;
  if (depth <= 0) return null;
  const length = BOSS_PLAN.endlessEvery;
  const completed = Math.floor((depth - 1) / length);
  const step = ((depth - 1) % length) + 1;
  const boss = step === length;
  const prize: keyof Prizes | undefined = boss ? ENDLESS.bossPrize : milestones[step];
  const extra = step - 1 + carry * Math.min(completed, maxCarry) + (boss ? bossSeals : 0);
  return {
    depth,
    cycle: completed + 1,
    step,
    length,
    extra,
    seals: sealsForRound(round) + extra,
    prize,
    label: prize ? names[prize] : null,
  };
}

/** A matching Overkill prize is still selectable once. Pay the duplicate
 * immediately in permanent seals through the normal clear transaction. */
export function clearRewards(run: RunState) {
  const earned = overkill(run);
  const progress = run.stage === 1 || run.stage === 2 ? null : endlessProgress(run.round);
  const prize = progress?.prize;
  const exchange = prize && earned.prizes[prize] ? duplicateSeals : 0;
  const endlessBonus = (progress?.extra ?? 0) + exchange;
  const prizes = prize ? { ...earned.prizes, [prize]: true } : earned.prizes;
  return { earned, prizes, progress, exchange, endlessBonus };
}
