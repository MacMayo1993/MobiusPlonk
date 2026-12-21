import type { Journey } from '../app/plonkHistory.ts';
import { replayImpacts, type ReplayImpacts } from './replayImpacts.ts';

interface Scene {
  index: number;
  last: number;
  start: number;
  duration: number;
  at: number;
  crossing: boolean;
  targets: { peg: number; arrival: number }[];
}

export interface ReplayCue {
  index: number;
  progress: number;
  targets: readonly { peg: number; arrival: number }[];
}

/** Insert time only in the presentation. While the chip is on the band, retain
 * the departing score. During a fan-out, reveal only rows actually reached. */
export function replayScenes(impacts: ReplayImpacts, times: readonly number[], reduced: boolean) {
  const scenes: Scene[] = [];
  const display = [...times];
  const { strikes, rewards } = impacts;
  let offset = 0;
  let lastCrossing = -Infinity;
  let lastRelay = -Infinity;
  for (let i = 1; !reduced && i < times.length - 1; i++) {
    const hit = strikes[i];
    const at = times[i]!;
    const start = at + offset;
    display[i] = start;
    if (!hit) continue;
    if (hit.stop.effect?.kind === 'cross') {
      // Keep rapid bounces moving after the first full turn.
      const duration = at - lastCrossing < 700 ? 560 : 1150;
      lastCrossing = at;
      scenes.push({ index: i, last: i, start, duration, at, crossing: true, targets: [] });
      offset += duration;
      display[i] = at + offset;
      continue;
    }
    if (hit.stop.event === undefined || hit.stop.peg === undefined) continue;
    let last = i;
    const targets: Scene['targets'] = [];
    while (
      last + 1 < times.length - 1 &&
      rewards[last + 1]?.index === i &&
      times[last + 1] === at
    ) {
      const next = strikes[++last]?.stop;
      if (next?.pulseSource === hit.stop.peg && next.peg !== undefined)
        targets.push({ peg: next.peg, arrival: 0 });
    }
    const relay =
      (hit.stop.link?.cards.length ?? 0) >= 2 && (hit === impacts.best || at - lastRelay > 1800);
    if (relay) lastRelay = at;
    if (!targets.length && !relay) continue;
    const duration = Math.max(relay ? 820 : 0, 560 + Math.min(6, targets.length) * 65);
    targets.forEach((target, k) => {
      target.arrival = pulseTime(k, targets.length);
    });
    let n = 0;
    for (let k = i + 1; k <= last; k++) {
      const next = strikes[k]?.stop;
      if (next?.pulseSource === hit.stop.peg) n++;
      const phase =
        next?.mirrorSource !== undefined && n === targets.length
          ? 0.8
          : n
            ? targets[n - 1]!.arrival
            : 0;
      display[k] = Math.max(display[k - 1]!, start + duration * phase);
    }
    scenes.push({ index: i, last, start, duration, at, crossing: false, targets });
    offset += duration;
    i = last;
  }
  const total = times.at(-1)! + offset;
  display[display.length - 1] = total;
  let cursor = 0;
  function sample(ms: number): { time: number; row?: number; cue?: ReplayCue } {
    while (cursor && scenes[cursor - 1]!.start + scenes[cursor - 1]!.duration > ms) cursor--;
    while (cursor < scenes.length && scenes[cursor]!.start + scenes[cursor]!.duration <= ms)
      cursor++;
    const scene = scenes[cursor];
    if (!scene || ms < scene.start) {
      const shift = scene ? scene.start - scene.at : offset;
      return { time: ms === total ? times.at(-1)! : ms - shift };
    }
    const { index, last, start, duration, at, crossing, targets } = scene;
    let row = crossing ? index - 1 : index;
    if (!crossing) while (row < last && display[row + 1]! <= ms) row++;
    return {
      time: crossing ? Math.max(0, at - 0.01) : at,
      row,
      cue: { index, progress: (ms - start) / duration, targets },
    };
  }
  return { scenes, display, duration: total, sample };
}

/** The fan takes a quarter beat to reach the first socket. The last third
 * stays free for the light to return to the chip. */
function pulseTime(order: number, count: number) {
  return 0.25 + (0.4 * order) / Math.max(1, count - 1);
}

/** Rank the full, realized hit including its own pulses and mirror bonus.
 * Different drops can share the picker. Never steal a highlight from another drop. */
export function dropMoment(list: readonly Journey[], selected: Journey) {
  let best: { journey: Journey; index: number; last: number; points: number } | undefined;
  for (const journey of list) {
    if (journey.number !== selected.number) continue;
    const { featured } = replayImpacts(journey.stops);
    if (featured && featured.points > (best?.points ?? 0)) best = { journey, ...featured };
  }
  return best;
}

/** A four-second cut with approach, contact, and a held result. End before
 * the next independent score, even when it lands one physics tick later. */
export function momentClip(
  story: ReturnType<typeof replayScenes>,
  index: number,
  last: number,
  intro: number,
) {
  const contact = story.display[index]!;
  const start = Math.max(-intro, contact - 1250);
  const scene = story.scenes.find((s) => !s.crossing && s.index === index);
  const next = story.display[last + 1]!;
  const release = scene ? scene.start + scene.duration : contact;
  const end = Math.max(release, Math.min(release + (scene ? 90 : 280), next - 0.01));
  return (ms: number) => {
    if (ms < 1250) return { time: start + ((contact - start) * ms) / 1250 };
    const time = contact + (end - contact) * Math.min(1, (ms - 1250) / 1850);
    return time >= end ? { time: end, row: last } : { time };
  };
}
