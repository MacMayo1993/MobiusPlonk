import type { DropResult, LedgerEvent } from '../core/index.ts';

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
