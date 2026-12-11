import { type Cabinet, type Peg } from '../cabinet.ts';
import { DRAWING, MOTION, type PlanId } from '../content/expansion.ts';
import { PHYSICS } from '../content/physics.ts';
import type { Drawing, Encounter } from '../run/visitors.ts';

type Point = { x: number; y: number };
type Body = Point & { id: number; vx: number; vy: number };
const dist2 = (a: Point, b: Point) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
// A rational quarter-circle, reflected through four quadrants. Same curve in playback and simulation.
function circle(turn: number) {
  const q = 4 * (turn - Math.floor(turn)),
    u = q % 1,
    x = (1 - u * u) / (1 + u * u),
    y = (2 * u) / (1 + u * u);
  return q < 1 ? { x, y } : q < 2 ? { x: -y, y: x } : q < 3 ? { x: -x, y: -y } : { x: y, y: -x };
}
export function drawPoint(kind: PlanId, a: Point, b: Point, t: number): Point {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const arc = 4 * t * (1 - t);
  const base = { x: a.x + t * dx, y: a.y + t * dy };
  if (kind === 'parabola') base.y -= Math.min(86, Math.min(a.y, b.y) - 88) * arc;
  if (kind === 'spiral' && t < 0.7) {
    const p = circle((t / 0.7) * 2);
    const r = 100 * (t / 0.7) * (1 - t / 0.7);
    return { x: a.x + r * p.x, y: a.y + r * p.y };
  }
  if (kind === 'spiral')
    return { x: a.x + (dx * (t - 0.7)) / 0.3, y: a.y + (dy * (t - 0.7)) / 0.3 };
  if (kind === 'strip') {
    const s = arc * (1 - 2 * t) * 0.36;
    base.x -= dy * s;
    base.y += dx * s;
  }
  return base;
}
export function machinePoint(plan: Encounter, pegs: readonly Peg[], tick: number) {
  const p = pegs[plan.center]!,
    v = circle((tick + plan.phase) / MOTION.period);
  const pos = { x: p.x, y: p.y, r: MOTION.well, dx: v.x, dy: v.y };
  switch (plan.machine) {
    case 'pendulum':
      return { ...pos, x: 300 + v.x * MOTION.sweep, y: p.y - 80 * v.x * v.x, r: MOTION.bob };
    case 'guillotine':
      return { ...pos, x: 300 + v.x * 181, r: MOTION.blade };
    case 'eclipse':
      return { ...pos, x: 300 + v.x * 162, y: p.y + v.y * 96, r: MOTION.shadow };
    case 'compass':
      return { ...pos, r: MOTION.needle };
    case 'entropy':
      return { ...pos, r: Math.min(MOTION.spreadMax, 36 + tick / MOTION.spreadTicks) };
    default:
      return { ...pos, r: MOTION.well + v.y * 56 };
  }
}
type Ride = {
  kind: PlanId;
  a: Peg;
  b: Peg;
  start: number;
  duration: number;
  origin: Point;
  side: number;
};
export function createGeometry(
  cab: Cabinet,
  pegs: readonly Peg[],
  drawings: readonly Drawing[],
  plan: Encounter | undefined,
) {
  const rides = new Map<number, Ride>();
  const used = drawings.map(() => new Set<number>());
  const exposure = drawings.map(() => new Map<number, number>());
  const bounced = new Map<number, number>();
  const device = plan?.machine;
  let pose = plan && device ? machinePoint(plan, pegs, 0) : null;
  let cleared = false;
  const force = (d: Body, c: Point, reach: number) => {
    const dist = Math.sqrt(dist2(d, c));
    if (dist < 1 || dist > reach) return;
    const amount = (MOTION.pressure * (1 - dist / reach)) / dist / PHYSICS.tickHz;
    d.vx += (c.x - d.x) * amount;
    d.vy += (c.y - d.y) * amount;
  };
  function advance(d: Body, tick: number, invert: (exit: number) => void): boolean {
    const ride = rides.get(d.id);
    if (ride) {
      const { a, b, kind, start, duration, side } = ride;
      const t = Math.min(1, (tick - start) / duration);
      const point = drawPoint(kind, a, b, t);
      const blend = Math.max(0, 1 - (tick - start) / 9);
      point.x += (ride.origin.x - a.x) * blend;
      point.y += (ride.origin.y - a.y) * blend;
      d.x = Math.min(cab.railRight, Math.max(cab.railLeft, point.x));
      d.y = Math.min(cab.binTop - 1, Math.max((cab.topBins?.bottom ?? 0) + 1, point.y));
      if (t >= 1) {
        rides.delete(d.id);
        const prev = drawPoint(kind, a, b, 0.97);
        const length = Math.sqrt(dist2(b, prev)) || 1;
        const speed = kind === 'spiral' ? 570 : 390;
        d.vx = (speed * (b.x - prev.x)) / length;
        d.vy = (speed * (b.y - prev.y)) / length;
        if (kind === 'bisector' || kind === 'tangent') {
          d.vx = kind === 'bisector' ? side * 355 : b.x < cab.width / 2 ? -550 : 550;
          d.vy *= 0.35;
        }
        if (kind === 'strip') invert(b.id);
        const n = Math.sqrt(d.vx * d.vx + d.vy * d.vy) || 1;
        const clearance = (cab.pegRadius + cab.discRadius + 1) / n;
        d.x = Math.min(cab.railRight, Math.max(cab.railLeft, d.x + d.vx * clearance));
        d.y += d.vy * clearance;
      }
      return true;
    }
    for (const [i, drawing] of drawings.entries()) {
      let a = pegs[drawing.from]!,
        b = pegs[drawing.to]!;
      const kind = drawing.kind;
      if (kind === 'vesica') {
        // Count all time inside either circle, including re-entry after a bounce.
        const ticks = exposure[i]!.get(d.id) ?? 0;
        if (ticks >= DRAWING.lensSeconds * PHYSICS.tickHz) continue;
        const radius = Math.sqrt(dist2(a, b)) * DRAWING.lensRatio;
        if (dist2(d, a) <= radius * radius || dist2(d, b) <= radius * radius) {
          exposure[i]!.set(d.id, ticks + 1);
          force(d, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, radius * 2);
        }
        continue;
      }
      const seen = used[i]!;
      if (seen.has(d.id)) continue;
      if (kind === 'parallel' && dist2(d, b) < dist2(d, a)) [a, b] = [b, a];
      const entry = Math.max(DRAWING.entry, cab.discRadius + cab.pegRadius + 2);
      if (dist2(d, a) > entry * entry) continue;
      seen.add(d.id);
      const duration = Math.ceil(Math.sqrt(dist2(a, b)) * 0.28) + (kind === 'spiral' ? 67 : 0);
      rides.set(d.id, {
        kind,
        a,
        b,
        start: tick,
        duration,
        origin: { x: d.x, y: d.y },
        side: seen.size % 2 ? -1 : 1,
      });
      return true;
    }
    if (pose && !cleared) {
      const { x, y, dx, dy, r } = pose;
      if (device === 'horizon') force(d, pose, r);
      if (device === 'compass' && dist2(d, pose) < r * r) {
        d.vx += (dx * MOTION.pressure) / PHYSICS.tickHz;
        d.vy += (dy * MOTION.pressure) / PHYSICS.tickHz;
      }
      if ((bounced.get(d.id) ?? 0) <= tick) {
        if (device === 'pendulum' && dist2(d, pose) < (r + cab.discRadius) * (r + cab.discRadius)) {
          d.vx = (d.x < x ? -1 : 1) * MOTION.rebound;
          d.vy *= 0.5;
          bounced.set(d.id, tick + 24);
        }
        if (
          device === 'guillotine' &&
          Math.abs(d.x - x) < r &&
          Math.abs(d.y - y) < cab.discRadius + 4 &&
          (d.y - y) * d.vy < 0
        ) {
          d.vy *= -0.85;
          d.vx += dx * 150;
          bounced.set(d.id, tick + 36);
        }
      }
    }
    return false;
  }
  return {
    advance,
    riding: (id: number) => rides.has(id),
    update(tick: number) {
      if (plan && device) pose = machinePoint(plan, pegs, tick);
    },
    eclipsed: (id: number) =>
      device === 'eclipse' && !!pose && dist2(pegs[id]!, pose) <= pose.r * pose.r,
    corroded(id: number) {
      if (device !== 'entropy' || !pose || cleared) return false;
      if (id === plan!.center) {
        cleared = true;
        return false;
      }
      return dist2(pegs[id]!, pose) <= pose.r * pose.r;
    },
  };
}
