import { DISCS, type DiscId, type DiscTrack } from '../core/index.ts';
import { NEGA_FINISH } from './palette.ts';

export type ChipFinish = number | `${DiscId}/${number}`;

export function specialFinish(
  kind: DiscId,
  mark = kind === 'loadedDie' ? 1 : kind === 'flywheel' ? DISCS.flywheel.charges : 0,
): ChipFinish {
  return `${kind}/${mark}`;
}

export function trackFinish(track: DiscTrack, tick: number, base?: number): ChipFinish | undefined {
  if (
    track.negadiscFrom !== undefined &&
    tick >= track.negadiscFrom &&
    (track.groundedAt === undefined ||
      tick < track.groundedAt ||
      (track.recapturedAt !== undefined && tick >= track.recapturedAt))
  )
    return NEGA_FINISH;
  if (!track.special || base === NEGA_FINISH) return base;
  const mark = track.marks?.findLast((change) => change.tick <= tick)?.value;
  return specialFinish(track.special, mark);
}
