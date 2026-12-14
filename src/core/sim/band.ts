import { EXHIBIT_RULES as rules } from '../content/exhibits.ts';
import type { Peg } from '../cabinet.ts';

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
/** Sweep the center against a finite segment expanded by the chip radius.
 * Endcaps belong to the two solid pegs. Stay on the incoming side. */
export function bounceBand(d: Body, x: number, y: number, a: Peg, b: Peg, r: number): boolean {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (!length) return false;
  const nx = -dy / length,
    ny = dx / length;
  const start = (x - a.x) * nx + (y - a.y) * ny;
  const side = start < 0 ? -1 : 1;
  const speed = (d.vx * nx + d.vy * ny) * side;
  if (speed >= 0) return false;
  const end = ((d.x - a.x) * nx + (d.y - a.y) * ny) * side;
  if (end >= r) return false;
  const fraction = Math.max(0, (Math.abs(start) - r) / (Math.abs(start) - end));
  const cx = x + (d.x - x) * fraction,
    cy = y + (d.y - y) * fraction;
  const along = ((cx - a.x) * dx + (cy - a.y) * dy) / length;
  if (along <= 0 || along >= length) return false;
  const kick = Math.max(rules.bandKick, -speed * rules.bandRestitution) - speed;
  d.vx += side * kick * nx;
  d.vy += side * kick * ny;
  d.x += side * (r - end + 0.5) * nx;
  d.y += side * (r - end + 0.5) * ny;
  return true;
}
