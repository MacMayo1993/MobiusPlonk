import { DISCS, type DiscId, type DiscTrack, type LedgerEvent } from '../core/index.ts';
import { NEGA_FINISH, PURPLE_FINISH } from './palette.ts';

export type ChipFinish = number | `${DiscId}/${number}`;

export function specialFinish(
  kind: DiscId,
  mark = kind === 'loadedDie' ? 1 : kind === 'flywheel' ? DISCS.flywheel.charges : 0,
): ChipFinish {
  return `${kind}/${mark}`;
}

export function trackFinish(track: DiscTrack, tick: number, base?: number): ChipFinish | undefined {
  if (track.negadisc?.some((spell) => tick >= spell.from && tick < spell.until)) return NEGA_FINISH;
  if (track.purpleAt !== undefined && tick >= track.purpleAt) return PURPLE_FINISH;
  if (!track.special || base === NEGA_FINISH) return base;
  const mark = track.marks?.findLast((change) => change.tick <= tick)?.value;
  return specialFinish(track.special, mark);
}

/** A crossing records the original disc and its mark. Fusion lives on the track instead. */
export function crossingFinish(
  event: LedgerEvent & { kind: 'cross' },
  track?: DiscTrack,
): ChipFinish | undefined {
  if (event.negadisc) return NEGA_FINISH;
  if (track?.purpleAt !== undefined && event.tick >= track.purpleAt)
    return trackFinish(track, event.tick);
  return event.special ? specialFinish(event.special, event.mark) : undefined;
}
