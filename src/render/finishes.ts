import { DISCS, type DiscId, type DiscTrack } from '../core/index.ts';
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
