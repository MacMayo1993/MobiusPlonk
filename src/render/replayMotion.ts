import { PHYSICS } from '../core/index.ts';
import { sampleTracks, type DisplayTrack } from './dropTracks.ts';
import type { DiscState } from './discsView.ts';

/** Only the camera is filtered. A symmetric window makes the framing independent
 * of frame rate, scrubbing direction and the speed selected in the player. */
export function replayMotion(selected: DisplayTrack, cuts: ReadonlySet<number>, radius: number) {
  const { track, landing } = selected;
  const start = track.startTick;
  const end = landing ? landing.tick + landing.xs.length - 1 : start + track.xs.length - 1;
  const samples: DiscState[] = [];
  const spin = [0];
  const single = [selected];
  // Sample the same entry slide and pocket bounce as live play, including a
  // split's late start. Keep the roll continuous across cuts without spinning
  // through the missing width of the board.
  for (let tick = start; tick <= end; tick++) {
    sampleTracks(single, tick, samples);
    const i = tick - start;
    if (!i) continue;
    const a = samples[i - 1]!,
      b = samples[i]!;
    const dx = cuts.has(tick) ? 0 : b.x - a.x;
    spin.push(spin[i - 1]! - (a.face ? -dx : dx) / radius);
  }
  const reach = Math.round(PHYSICS.tickHz * 0.28);
  function centre(i: number) {
    const here = samples[i]!;
    let x = here.x * reach,
      y = here.y * reach,
      weight = reach;
    for (const direction of [-1, 1]) {
      for (let k = 1; k < reach; k++) {
        const at = i + direction * k;
        const next = samples[at];
        if (!next || cuts.has(start + Math.max(at, at - direction))) break;
        const w = reach - k;
        x += w * next.x;
        y += w * next.y;
        weight += w;
      }
    }
    const bound = (delta: number) => Math.max(-radius * 1.6, Math.min(radius * 1.6, delta));
    return { x: here.x + bound(x / weight - here.x), y: here.y + bound(y / weight - here.y) };
  }
  return {
    end,
    at(time: number) {
      const t = Math.min(end, Math.max(start, time));
      const i = Math.floor(t) - start;
      const j = Math.min(i + 1, samples.length - 1);
      // Keep the outgoing frame until the actual event, even for nearby portals.
      const f = cuts.has(start + j) ? 0 : t - start - i;
      const a = centre(i),
        b = centre(j);
      return {
        tick: start + i + f,
        x: a.x + f * (b.x - a.x),
        y: a.y + f * (b.y - a.y),
        spin: spin[i]! + f * (spin[j]! - spin[i]!),
      };
    },
  };
}

/** All light ages are in recorded time. A backward seek or a jump restores only
 * the visible tail. Seeking between two rows on one tick respects the row order. */
export function replayLightClock<T extends { stop: { tick: number } }>(
  strikes: readonly (T | undefined)[],
  lights: { clear(through: number): void; advance(seconds: number): void; strike(hit: T): void },
) {
  let last = -Infinity;
  let cursor = -1;
  let latest: T | undefined;
  // The longest light is Euclid's 1.15-second proof. A seek must also
  // restore spent motifs from before this window without replaying their flashes.
  const lifetime = PHYSICS.tickHz * 1.15;
  return (tick: number, index: number) => {
    if (tick < last || index < cursor || tick - last > lifetime) {
      latest = undefined;
      const cutoff = tick - lifetime;
      last = tick;
      cursor = index;
      while (cursor >= 0) {
        const hit = strikes[cursor];
        if (hit && hit.stop.tick < cutoff) break;
        if (hit) last = hit.stop.tick;
        cursor--;
      }
      lights.clear(cursor);
    }
    while (cursor < index) {
      const hit = strikes[++cursor];
      if (!hit) continue;
      if (hit.stop.tick > last) lights.advance((hit.stop.tick - last) / PHYSICS.tickHz);
      last = hit.stop.tick;
      lights.strike(hit);
      latest = hit;
    }
    if (tick > last) lights.advance((tick - last) / PHYSICS.tickHz);
    last = tick;
    return latest && tick - latest.stop.tick <= lifetime ? latest : undefined;
  };
}

/** A short piece of the actual parent flight runs up to the recorded split.
 * Hold that frame during the handoff, then start the child's own clock at zero. */
export function replayOrigin(parent: DisplayTrack, child: DisplayTrack) {
  const birth = child.track.startTick;
  const approach = Math.min(78, birth - parent.track.startTick);
  if (approach <= 0) return;
  const reveal = birth - PHYSICS.tickHz * 0.68;
  const start = reveal - PHYSICS.tickHz * 0.98;
  return {
    duration: ((birth - start) * 1000) / PHYSICS.tickHz,
    reveal,
    at(tick: number) {
      const t = Math.max(0, Math.min(1, (tick - reveal) / (birth - reveal)));
      const pan = t * t * (3 - 2 * t);
      const sample =
        birth - approach * Math.max(0, Math.min(1, (reveal - tick) / (reveal - start)));
      return { sample, pan, before: tick < reveal };
    },
  };
}
