/**
 * Where a peg's field reaches, shared by the simulation and the placement preview so the two
 * always agree. A field acts within `radius` of its peg, strongest at the peg and fading to
 * nothing at the edge. With a cone (`coneMinDot`), a disc past `innerRadius` feels it only while
 * it lies ahead of the arrow: the cosine of the angle between the arrow and the peg-to-disc line
 * is at least `coneMinDot`.
 */

import type { Cabinet, Peg } from '../cabinet.ts';
import type { FieldSpec } from './parts.ts';

export interface Arrow {
  readonly x: number;
  readonly y: number;
}

/**
 * The field's strength (acceleration, cabinet units per second²) on a disc at (`dx`, `dy`) from
 * the peg, or 0 when it is out of reach. A push acts along the arrow; a pull toward the peg.
 */
export function fieldStrength(spec: FieldSpec, arrow: Arrow, dx: number, dy: number): number {
  const d2 = dx * dx + dy * dy;
  if (d2 >= spec.radius * spec.radius) return 0;
  const d = Math.sqrt(d2);
  if (spec.coneMinDot !== undefined && d > (spec.innerRadius ?? 0)) {
    if (d <= 1e-6) return 0;
    if ((dx * arrow.x + dy * arrow.y) / d < spec.coneMinDot) return 0;
  }
  return spec.accel * (1 - d / spec.radius);
}

/** A Seam Magnet's cone opens inward, toward the board's centre. */
export function seamMagnetArrow(cabinet: Cabinet, peg: Peg): Arrow {
  return { x: peg.x * 2 < cabinet.width ? 1 : -1, y: 0 };
}
