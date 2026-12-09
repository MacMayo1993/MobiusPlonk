import type { DiscTrack, LedgerEvent, Scored } from '../core/index.ts';

// The same blue, vermilion and green as the three score-popup inks.
export const SCORE_INKS = { chips: 0xb8dcff, mult: 0xffc8b0, cash: 0xc8f09c } as const;

export function scoreInk(event: Pick<Scored, 'cash' | 'ops'>): number | undefined {
  if (event.cash) return SCORE_INKS.cash;
  if (event.ops.some((op) => op.kind !== 'addChips')) return SCORE_INKS.mult;
  if (event.ops.length) return SCORE_INKS.chips;
}

/** One sequence per physical chip. Ordinary hits and neighbour pulses never add a link. */
export function createScoreTrace() {
  const chains = new Map<number, { pegs: Set<number>; tick: number }>();
  return {
    clear: () => chains.clear(),
    read(event: LedgerEvent) {
      if (event.kind === 'relic' && event.fusion) {
        chains.delete(event.fusion.otherId);
        chains.delete(event.discId);
      }
      if (event.kind === 'bin') chains.delete(event.discId);
      if (event.kind === 'settle') chains.clear();
      if (event.kind === 'cross' || event.kind === 'warp') {
        const chain = chains.get(event.discId);
        if (chain) chain.tick = event.tick;
      }
      if (event.kind !== 'contact' || !event.part) return;
      const chain = chains.get(event.discId) ?? { pegs: new Set<number>(), tick: event.tick };
      const from = chain.tick;
      chain.tick = event.tick;
      if (chain.pegs.has(event.pegId)) return;
      chain.pegs.add(event.pegId);
      chains.set(event.discId, chain);
      return { from, depth: chain.pegs.size };
    },
  };
}

/** Bounded samples from the committed path, in cabinet coordinates. */
export function sampleTrace(
  track: DiscTrack,
  from: number,
  to: number,
  draw: (x: number, y: number) => void,
) {
  let first = Math.max(0, from - track.startTick);
  const last = Math.min(track.xs.length - 1, to - track.startTick);
  if (last < first) return;
  // The rails, Wormhole Pair and relocation relics cut between samples. A line across
  // that gap would describe a route the chip never took.
  for (let i = last; i > first; i--) {
    if (
      Math.abs(track.xs[i]! - track.xs[i - 1]!) > 100 ||
      Math.abs(track.ys[i]! - track.ys[i - 1]!) > 100
    ) {
      first = i;
      break;
    }
  }
  const step = Math.max(1, Math.ceil((last - first) / 32));
  for (let i = first; i < last; i += step) draw(track.xs[i]!, track.ys[i]!);
  draw(track.xs[last]!, track.ys[last]!);
}
