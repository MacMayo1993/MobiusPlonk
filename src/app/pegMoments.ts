import type { Journey } from './plonkHistory.ts';
export type MapMode = 'hits' | 'value' | 'synergy' | 'losses';
interface Moment {
  journey: Journey;
  index: number;
  last: number;
  weight: number;
  list: Journey[];
}

/** Retain the winning recordings for this level through stage sweeps.
 * The replay data stays in memory only, never in a save. */
export function pegMoments() {
  const best = new Map<string, Moment>();
  let level = '';
  function clear() {
    best.clear();
    level = '';
  }
  function add(key: string, journeys: ReadonlyMap<number, Journey>, negative: boolean) {
    if (key !== level) {
      clear();
      level = key;
    }
    const list = [...journeys.values()];
    for (const journey of list) {
      const stops = journey.stops;
      for (let index = 1; index < stops.length - 1; index++) {
        const stop = stops[index]!;
        const link = stop.link;
        let last = index;
        const remember = (mode: MapMode, peg: number, weight: number) => {
          const id = mode + '/' + peg;
          if ((best.get(id)?.weight ?? -Infinity) < weight)
            best.set(id, { journey, index, last, weight, list });
        };
        // Deferred bonuses can be worth more than the initial collision.
        // Use the recorded allocation of each Supernova, never the whole batch.
        if (!link) {
          if (
            stop.answerOf !== undefined ||
            stop.pulseSource !== undefined ||
            stop.peg === undefined
          )
            continue;
          const delta = stop.points - stops[index - 1]!.points;
          if (!delta) continue;
          const awards = stop.allocations ?? [{ pegId: stop.peg, points: delta }];
          for (const { pegId, points } of awards) {
            if (!points) continue;
            remember('value', pegId, Math.abs(points));
            if (negative ? points > 0 : points < 0) remember('losses', pegId, Math.abs(points));
          }
          continue;
        }
        while (last + 1 < stops.length - 1) {
          const next = stops[last + 1]!;
          if (
            next.tick !== stop.tick ||
            (next.pulseSource ?? next.answerOf ?? next.mirrorSource) !== link.peg
          )
            break;
          last++;
        }
        const gain = Math.abs(link.gain);
        const loss = negative ? link.lost + link.gain : link.lost;
        remember('hits', link.peg, gain);
        remember('value', link.peg, gain);
        if (link.linked) remember('synergy', link.peg, gain);
        if (loss > 0) remember('losses', link.peg, loss);
      }
    }
  }
  return { add, clear, find: (mode: MapMode, peg: number) => best.get(mode + '/' + peg) };
}
