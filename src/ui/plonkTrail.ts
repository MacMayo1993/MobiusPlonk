import type { Journey, PathPoint } from '../app/plonkHistory.ts';

interface Stroke {
  first: number;
  last: number;
  ink: number;
  d: string;
}

type Point = [x: number, y: number];
const spacing = 22; // Roughly one chip radius in cabinet units.
const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const coords = (x: number, y: number) => Math.round(x * 10) / 10 + ' ' + Math.round(y * 10) / 10;

/**
 * Sample by distance, not by tick. A cluster of hits at a stalled peg should have
 * no more pull on the curve than a fast pass. Pin both ends of each stroke.
 */
function curve(route: readonly PathPoint[], first: number, last: number, offsets: number[]) {
  const start = route[first]!,
    end = route[last]!;
  let d = 'M' + start[0] + ' ' + start[1];
  if (first === last) return d;
  const base = offsets[first]!;
  let length = 0;
  for (let i = first + 1; i <= last; i++) {
    const a = route[i - 1]!,
      b = route[i]!;
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
    offsets[i] = base + length;
  }
  if (first + 1 === last || length <= spacing) return d + 'L' + end[0] + ' ' + end[1];

  // Bound the work even on an old saved print.
  const count = Math.min(Math.ceil(length / spacing), 2 * (last - first));
  const knots: Point[] = [[start[0], start[1]]];
  let next = first + 1;
  for (let i = 1; i < count; i++) {
    const at = base + (length * i) / count;
    while (next < last && offsets[next]! < at) next++;
    const a = route[next - 1]!,
      b = route[next]!;
    const t = (at - offsets[next - 1]!) / (offsets[next]! - offsets[next - 1]! || 1);
    knots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  knots.push([end[0], end[1]]);

  // Average out short reversals, then join the midpoints with tangent-continuous arcs.
  function soften(points: Point[]) {
    return points.map(([x, y], i): Point => {
      const a = points[i - 1],
        b = points[i + 1];
      if (!a || !b) return [x, y];
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4];
    });
  }
  const smooth = soften(soften(knots));
  const lengths = [0];
  for (let i = 1; i <= count; i++) {
    const a = smooth[i - 1]!,
      b = smooth[i]!;
    lengths.push(lengths[i - 1]! + distance(a, b));
    if (i === 1) continue;
    d +=
      'Q' +
      coords(...a) +
      ' ' +
      (i === count ? coords(...b) : coords((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
  }

  // Remap the original event indices to travelled distance on the softened route.
  // Otherwise a big loop that shrinks would make later hits light up too early.
  for (let i = first + 1; i < last; i++) {
    const k = ((offsets[i]! - base) * count) / length;
    const j = Math.min(count - 1, Math.floor(k));
    offsets[i] = base + lengths[j]! + (k - j) * (lengths[j + 1]! - lengths[j]!);
  }
  offsets[last] = base + lengths[count]!;
  return d;
}

/** One geometry for the glass, the printed page and the replay. Never modify the ledger. */
export function plonkTrail(route: readonly PathPoint[]) {
  const strokes: Stroke[] = [];
  const offsets: number[] = [];
  let first = 0;
  while (first < route.length) {
    const ink = route[first]![2];
    let next = first + 1;
    while (next < route.length && !route[next]![3] && route[next]![2] === ink) next++;
    // A local colour change shares a point. A rail or portal lifts the pen instead.
    const last = next < route.length && !route[next]![3] ? next : next - 1;
    if (first === 0) offsets[first] = 0;
    else if (route[first]![3]) offsets[first] = offsets[first - 1]! + 12;
    strokes.push({ first, last, ink, d: curve(route, first, last, offsets) });
    first = next;
  }
  return { strokes, offsets, length: offsets.at(-1) ?? 0 };
}

/** Play at a steady pace along the visible line, with a bounded recap for long drops.
 * Keep event lookup independent of frame rate and allow seeking in both directions. */
export function journeyTimeline(journey: Journey) {
  const { strokes, offsets, length } = plonkTrail(journey.route);
  const duration = Math.round(Math.max(1800, Math.min(14000, length * 4)));
  const time = (i: number) => (length ? (offsets[i]! / length) * duration : 0);
  const stopTimes = journey.stops.map(({ point }) => time(point));
  const times = strokes.map(({ first, last }) => ({
    from: time(first),
    to: time(last),
  }));
  let stroke = 0,
    stop = 0;
  function at(ms: number) {
    while (stroke > 0 && times[stroke]!.from > ms) stroke--;
    while (stroke + 1 < times.length && times[stroke + 1]!.from <= ms) stroke++;
    while (stop > 0 && stopTimes[stop]! > ms) stop--;
    while (stop + 1 < stopTimes.length && stopTimes[stop + 1]! <= ms) stop++;
    const { from, to } = times[stroke]!;
    const fraction = ms >= to ? 1 : (ms - from) / (to - from);
    return { stroke, stop, fraction };
  }
  return { strokes, duration, stopTimes, at };
}
