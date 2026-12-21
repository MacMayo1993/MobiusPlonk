import { DISC_START, settle, type DropResult, type LedgerEvent } from '../core/index.ts';

/** Stop the presentation clock at an exceptional impact, never the simulation. */
export function impactSeconds(event: LedgerEvent, depth: number) {
  if (event.kind === 'relic' && event.fusion) return 0.055;
  if (event.kind === 'bin' && event.jackpotCollected) return 0.05;
  if (event.kind !== 'contact' || event.passed || event.hazard) return 0;
  if (event.ops.some((op) => op.kind === 'mulMult' && op.factorMilli >= 2000)) return 0.045;
  return depth === 3 || depth === 6 ? 0.038 : 0;
}

export interface Landing {
  row: 'top' | 'bottom';
  bin: number;
  points: number;
}

/** Catcher relics can still change a personal account after the bin event.
 * Fly the final figure once, only when that last personal operation plays. */
export function landingCues(drop: DropResult) {
  const last = new Map<number, LedgerEvent>();
  const bins = new Map<number, Extract<LedgerEvent, { kind: 'bin' }>>();
  for (const e of drop.ledger) {
    if (e.kind === 'bin') bins.set(e.discId, e);
    if ('after' in e && !e.global && bins.has(e.discId)) last.set(e.discId, e);
  }
  const cues = new Map<LedgerEvent, Landing>();
  for (const score of drop.discScores) {
    const bin = bins.get(score.discId);
    const event = last.get(score.discId);
    if (bin && event && score.points !== 0)
      cues.set(event, { row: bin.row, bin: bin.bin, points: score.points });
  }
  return cues;
}

const IMPACT_STEPS = [1e3, 1e4, 1e5, 1e6, 1e9, 1e12];

/** Compare the earned delta with the account it changed. A routine 1% hit
 * on an Endless chip still shows its value without taking over the cabinet. */
export function scoreTier(gain: number, after: number) {
  let tier = 0;
  while (tier < IMPACT_STEPS.length && gain >= IMPACT_STEPS[tier]!) tier++;
  if (!tier) return 0;
  const before = after - gain;
  if (before > gain * 50) return 1;
  if (before > gain * 10) return Math.min(tier, 2);
  if (before > gain * 4) return Math.min(tier, 3);
  return tier;
}

export interface ScoreStrike {
  tier: number;
  gain: number;
}

/** Read the actual settled accounts, including caps, rounded factors and
 * intervening card effects. A split starts a separate account. */
export function createScoreMeter() {
  const scores = new Map<number, number>();
  const start = settle(DISC_START).raw;
  let cooldown = 0,
    lastTier = 0;
  return {
    read(event: LedgerEvent): ScoreStrike | undefined {
      if (event.kind === 'launch') scores.set(event.discId, start);
      if ('twinId' in event && event.twinId !== undefined) scores.set(event.twinId, start);
      if (!('after' in event) || event.global) return;
      const before = scores.get(event.discId);
      const after = settle(event.after).raw;
      scores.set(event.discId, after);
      // An excerpt can begin mid-flight, without any preceding balance.
      if (before === undefined) return;
      if (event.kind !== 'bin' && (event.kind !== 'contact' || event.passed)) return;
      const gain = after - before;
      const tier = scoreTier(gain, after);
      if (!tier || (cooldown > 0 && tier <= lastTier)) return;
      lastTier = tier;
      cooldown = tier >= 3 ? 0.68 : 0.3;
      return { tier, gain };
    },
    advance(dt: number) {
      cooldown = Math.max(0, cooldown - dt);
    },
    clear() {
      scores.clear();
      cooldown = lastTier = 0;
    },
  };
}
