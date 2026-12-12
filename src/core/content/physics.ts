import { motionValue, type MotionRelic, type RelicId } from './relics.ts';

/**
 * Physics constants, ported from the prototype and expressed per 1/120 s tick.
 * Lengths are cabinet units. Speeds are units per second.
 */
export const PHYSICS = {
  tickHz: 120,
  gravity: 720,
  /** Horizontal speed kept per tick: the prototype's 0.996 per 1/60 s. sqrt is exact everywhere. */
  dampingPerTick: Math.sqrt(0.996),
  restitution: 0.62,
  discRestitution: 0.82,
  /** Extra separation after resolving an overlap. */
  separationSlop: 0.5,
  /** Random sideways speed added on each bounce, so discs never balance on a peg. */
  scatterSpeed: 44,
  launchSpeed: 30,
  launchJitter: 48,
  /** Discs launched together start `2 × hopperOffset` apart, centred on the launch point. */
  hopperOffset: 12,
  hopperSpeedPerOffset: 1.4,
  rehitCooldownTicks: 10,
  /** A disc slower than this for `stallTicks` gets nudged. */
  stallSpeed: 35,
  stallTicks: 96,
  stallKickX: 140,
  stallKickUp: 80,
  /** How far inside the opposite rail a crossing disc re-enters. */
  seamInset: 3,
  /** Minimum speed off a rail once a chip has exhausted its flips. */
  reboundSpeed: 190,
  /** How far past a bin row's edge a disc must travel to land. */
  landingDepth: 12,
  twin: { offsetX: 16, offsetY: 8, reflect: 0.85, jitter: 60, speed: 130 },
  /**
   * A negadisc's dive: from the launch point straight to the nearer rail, between the two
   * middle rows of pegs, touching nothing on the way; then through the twist and back in from
   * the far rail at `exitSpeed`.
   */
  dive: { speed: 900, exitSpeed: 400 },
} as const;

/** Resolve exposed cards once per drop. Both rims shift the same normal rebound
 * coefficient from its baseline, so their order in the gallery doesn't matter. */
export function discPhysics(relics: readonly RelicId[], ranks?: Partial<Record<RelicId, number>>) {
  const value = (id: MotionRelic, fallback = 0) =>
    relics.includes(id) ? motionValue(id, ranks?.[id]) : fallback;
  const base = PHYSICS.restitution * 100;
  return {
    modifiedBounce: relics.some(
      (id) => id === 'moonDust' || id === 'ironHeart' || id === 'springRim' || id === 'velvetRim',
    ),
    launchSpeed: PHYSICS.launchSpeed * value('kickStart', 1),
    gravity: (PHYSICS.gravity * (100 - value('moonDust'))) / 100,
    redGravity: value('redshift'),
    jetCharges: value('railJet'),
    skips: value('skippingStone'),
    ironStep: value('ironHeart'),
    lightRebound: value('springRim', base) / 100,
    rebound: (value('springRim', base) + value('velvetRim', base) - base) / 100,
  };
}
