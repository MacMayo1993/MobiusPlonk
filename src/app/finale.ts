import {
  CATCHER_RULES,
  HARD_CLOSING_COLUMNS,
  MILLI,
  START_TALLY,
  applyOps,
  applyRoundPayout,
  lightColumn,
  mulMilli,
  settle,
  type BinSpec,
  type DropTally,
  type ScoreOp,
  type Tally,
} from '../core/index.ts';

/** What the last PLONK in the air still needs, read from the live tally. */
export interface FinaleState {
  /** The row this PLONK falls toward, with any swap or shift applied. */
  readonly bins: readonly BinSpec[];
  /** Points in each bottom catcher's jackpot; absent for the top row. */
  readonly jackpots?: Readonly<Record<number, number>>;
  readonly tally: DropTally;
  /** The PLONK's own account. */
  readonly own: Tally;
  readonly taxMilli: number;
  readonly banked: number;
  readonly target: number;
  /** The boss's landing rule, where one applies. */
  readonly rule?: keyof typeof CATCHER_RULES | null;
  /** Hard Closing: the columns lit so far. */
  readonly columns?: readonly number[] | null;
}

/**
 * The catchers that would win the round if the PLONK landed now. Only the printed catcher
 * payment counts: relic bonuses paid on landing are left out, so a dark catcher can still win.
 */
export function winningCatchers(state: FinaleState): number[] {
  const { bins, tally, own, rule } = state;
  const others = settle(tally).raw - settle(own).raw;
  const wins: number[] = [];
  bins.forEach((bin, index) => {
    const ops: ScoreOp[] = [];
    if (bin.effect.kind === 'mult') {
      const bonus = bin.effect.factorMilli - MILLI;
      const kept = rule === 'blank' ? mulMilli(bonus, CATCHER_RULES.blank.keepMilli) : bonus;
      ops.push({ kind: 'mulMult', factorMilli: MILLI + kept });
    } else if (bin.effect.kind === 'chips') {
      ops.push({ kind: 'addChips', chips: bin.effect.chips });
    }
    if (
      rule === 'leechKing' ||
      (rule === 'customsHouse' && (index === 0 || index === bins.length - 1))
    )
      ops.push({ kind: 'mulMult', factorMilli: CATCHER_RULES[rule].keepMilli });
    const pot = state.jackpots?.[index];
    if (pot) ops.push({ kind: 'addChips', chips: pot });
    const chips = others + settle(applyOps(own, ops)).raw;
    const payout = settle({ ...START_TALLY, chips }, state.taxMilli).payout;
    if (applyRoundPayout(state.banked, payout, false) < state.target) return;
    if (state.columns && lightColumn(state.columns, index).length < HARD_CLOSING_COLUMNS) return;
    wins.push(index);
  });
  return wins;
}

/** Slowest playback at the mouth of the catchers. */
export const FINALE_SPEED = 0.36;
/** Real seconds of slow motion one drop can spend, so a rattling PLONK never drags. */
const BUDGET = 2.8;
const EASE = 0.3;

/** Playback speed through the finale: down quickly, held, then back up once the budget is spent. */
export function createFinaleClock() {
  let amount = 0;
  let spent = 0;
  return {
    reset() {
      amount = spent = 0;
    },
    /** Advance by real seconds and return the playback factor. */
    update(dt: number, near: boolean): number {
      const slow = near && spent < BUDGET;
      if (slow) spent += dt;
      amount = Math.min(1, Math.max(0, amount + (slow ? dt : -dt) / EASE));
      return 1 + (FINALE_SPEED - 1) * amount;
    },
  };
}
