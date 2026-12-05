import {
  playWidth,
  type Cabinet,
  type DiscTrack,
  type DropResult,
  type LedgerEvent,
} from '../core/index.ts';
import type { DiscState } from './discsView.ts';
import { trackFinish } from './finishes.ts';

interface DisplayTrack {
  readonly track: DiscTrack;
  readonly id: number;
  readonly finish: number | undefined;
  readonly landing: { tick: number; state: DiscState } | undefined;
}

export function prepareTracks(
  cabinet: Cabinet,
  result: DropResult,
  finish?: number,
  base = 0,
): DisplayTrack[] {
  const bins = new Map(
    result.ledger.filter((event) => event.kind === 'bin').map((event) => [event.discId, event]),
  );
  const width = playWidth(cabinet) / cabinet.bins.length;
  const inset = cabinet.discRadius;
  return result.tracks.map((track) => {
    const id = base + track.discId;
    const bin = bins.get(track.discId);
    if (!bin) return { track, id, finish, landing: undefined };
    const left = cabinet.railLeft + bin.bin * width;
    const top = bin.row === 'top' ? cabinet.topBins!.top : cabinet.binTop;
    const bottom = bin.row === 'top' ? cabinet.topBins!.bottom : cabinet.binBottom;
    // A safety-cap landing can end mid-board. The bin event owns the result; use
    // the track's final coordinates wherever the disc fits on that slab.
    const x = Math.max(left + inset, Math.min(left + width - inset, track.xs.at(-1)!));
    const y = Math.max(top + inset, Math.min(bottom - inset, track.ys.at(-1)!));
    const skin = trackFinish(track, bin.tick, finish);
    const state: DiscState = {
      id,
      x,
      y,
      face: bin.face,
      resting: true,
      ...(skin !== undefined ? { finish: skin } : {}),
    };
    return { track, id, finish, landing: { tick: bin.tick, state } };
  });
}

/**
 * A ledger event with its disc ids moved by the same `base` its tracks were prepared with, so
 * an effect that looks a disc up by id (its position, hiding it for a band ride) finds the chip
 * this drop is drawing, not one an earlier drop left resting under the raw id.
 */
export function offsetDiscIds(event: LedgerEvent, base: number): LedgerEvent {
  if (base === 0 || !('discId' in event)) return event;
  if (event.kind === 'split')
    return { ...event, discId: base + event.discId, twinId: base + event.twinId };
  return { ...event, discId: base + event.discId };
}

/** Sample both live paths and the chips already resting in this drop's payout row. */
export function sampleTracks(
  tracks: readonly DisplayTrack[],
  tick: number,
  out: DiscState[],
): void {
  for (const { track, id, finish, landing } of tracks) {
    if (landing && tick >= landing.tick) {
      out.push(landing.state);
      continue;
    }
    const t = tick - track.startTick;
    const last = track.xs.length - 1;
    if (t < 0 || t > last) continue;
    const i = Math.floor(t);
    const j = Math.min(last, i + 1);
    const f = t - i;
    const x0 = track.xs[i]!,
      x1 = track.xs[j]!;
    const y0 = track.ys[i]!,
      y1 = track.ys[j]!;
    // A seam crossing is a cut, never a sweep through the middle of the board.
    const cut = Math.abs(x1 - x0) > 100;
    const skin = trackFinish(track, tick, finish);
    out.push({
      id,
      x: cut ? (f < 0.5 ? x0 : x1) : x0 + (x1 - x0) * f,
      y: cut ? (f < 0.5 ? y0 : y1) : y0 + (y1 - y0) * f,
      ...(track.bankChanges?.findLast((change) => change.tick <= tick)?.active
        ? { banked: true }
        : {}),
      face: track.faces[f < 0.5 ? i : j] === 1 ? 1 : 0,
      ...(skin !== undefined ? { finish: skin } : {}),
    });
  }
}
