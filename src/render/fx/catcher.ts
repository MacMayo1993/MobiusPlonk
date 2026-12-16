import { PHYSICS, type DiscTrack } from '../../core/index.ts';

/** Incoming speed in the last two airborne samples. Exclude the snap into the bin. */
export function catchImpulse(track: DiscTrack | undefined, tick: number): number {
  if (!track) return 1;
  const i = Math.min(tick - track.startTick - 1, track.ys.length - 1);
  if (i < 1) return 1;
  const speed = Math.abs(track.ys[i]! - track.ys[i - 1]!) * PHYSICS.tickHz;
  return 0.55 + Math.min(0.85, speed / 680);
}

/** Damped spring in local coordinates, positive toward the backstop.
 * Integrate analytically so two chips in one frame add weight without a frame-rate dependency. */
export class CatchSpring {
  depth = 0;
  speed = 0;
  impact(weight: number) {
    this.speed = Math.min(8, Math.max(0, this.speed) + 5 * weight);
  }
  advance(dt: number, still: boolean) {
    const decay = Math.exp(-13 * dt),
      c = Math.cos(29 * dt),
      s = Math.sin(29 * dt);
    const a = this.depth,
      b = (this.speed + 13 * a) / 29;
    this.depth = Math.min(0.15, decay * (a * c + b * s));
    this.speed = decay * 29 * (b * c - a * s) - 13 * this.depth;
    if (still || (Math.abs(this.depth) < 0.0005 && Math.abs(this.speed) < 0.015))
      this.depth = this.speed = 0;
    return this.depth;
  }
}

/** Squeeze the mouth toward the stationary backstop. Preserve a small
 * rebound and prevent repeated high-speed drops from flattening the arch. */
export function catchCompression(depth: number, height: number) {
  return Math.max(-0.055, Math.min(0.24, depth / height));
}
