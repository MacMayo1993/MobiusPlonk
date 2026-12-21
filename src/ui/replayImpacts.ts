import type { Stop } from '../app/plonkHistory.ts';

export interface ReplayImpact {
  readonly index: number;
  readonly stop: Stop;
  readonly points: number;
  readonly chips: number;
  readonly mult: number;
  readonly tone: 'loss' | 'save' | 'cash' | 'factor' | 'mult' | 'chips' | 'tap';
  readonly sources: readonly number[];
  readonly special: boolean;
  readonly pulses?: number;
  readonly mirrorPoints?: number;
}

/** Each strike lights its own socket. The caption can group simultaneous pulses,
 * while tapping a row still gives that peg's exact, individual change. */
export function replayImpacts(stops: readonly Stop[]) {
  const strikes: (ReplayImpact | undefined)[] = [];
  const rewards: (ReplayImpact | undefined)[] = [];
  const specials: number[] = [];
  let reward: ReplayImpact | undefined;
  let featured: { index: number; last: number; points: number } | undefined;
  for (let i = 1; i < stops.length - 1; i++) {
    const stop = stops[i]!;
    const prior = stops[i - 1]!;
    const points = stop.points - prior.points;
    const chips = stop.chips - prior.chips;
    const mult = stop.multMilli - prior.multMilli;
    const sources = stop.guard
      ? [stop.guard.source]
      : (stop.quotientLinks?.map((l) => l.source) ?? []);
    const saved = !!sources.length || stop.reversed;
    let tone: ReplayImpact['tone'] = 'tap';
    if (points < 0 || (!points && (chips < 0 || mult < 0 || (stop.cash ?? 0) < 0))) tone = 'loss';
    else if (saved) tone = 'save';
    else if (stop.cash && !points) tone = 'cash';
    else if (mult) tone = stop.factorMilli ? 'factor' : 'mult';
    else if (chips || points) tone = 'chips';
    const peg = stop.peg !== undefined;
    const special =
      peg &&
      !!(
        stop.spawn ||
        stop.part ||
        stop.hazard ||
        stop.stamp ||
        (stop.effect?.kind === 'contact' && stop.effect.novaBursts) ||
        saved
      );
    const impact: ReplayImpact = { index: i, stop, points, chips, mult, tone, sources, special };
    const paid = tone !== 'tap';
    // A gate flip can have its own row without firing the same peg twice.
    const duplicate =
      stop.tick === prior.tick &&
      stop.peg === prior.peg &&
      !special &&
      !paid &&
      stop.event === undefined;
    if (
      stop.bin ||
      stop.effect?.kind === 'cross' ||
      (peg && !duplicate) ||
      stop.mirrorSource !== undefined ||
      (stop.effect?.kind === 'relic' && stop.effect.proofPegs?.length)
    )
      strikes[i] = impact;
    if (special) specials.push(i);
    const parent = stop.pulseSource ?? stop.mirrorSource ?? stop.answerOf;
    if (
      parent !== undefined &&
      reward &&
      reward.stop.tick === stop.tick &&
      reward.stop.peg === parent &&
      reward.stop.event !== undefined
    ) {
      reward = {
        ...reward,
        ...(stop.mirrorSource !== undefined
          ? { mirrorPoints: (reward.mirrorPoints ?? 0) + points }
          : stop.pulseSource !== undefined && { pulses: (reward.pulses ?? 0) + 1 }),
        stop: { ...reward.stop, chips: stop.chips, multMilli: stop.multMilli, points: stop.points },
        points: reward.points + points,
        chips: reward.chips + chips,
        mult: reward.mult + mult,
      };
    } else if (paid || strikes[i]) reward = impact;
    rewards[i] = reward;
    // Compare completed groups. Keep the underlying strike for light and row identity.
    const prev = rewards[i - 1];
    if (prev && (reward?.index !== prev.index || stop.tick !== prev.stop.tick))
      consider(prev, i - 1);
  }
  if (reward && reward.stop.tick === stops.at(-2)?.tick) consider(reward, stops.length - 2);
  function consider(group: ReplayImpact, last: number) {
    if (
      group.stop.event !== undefined &&
      stops[last]!.tick === group.stop.tick &&
      group.points > (featured?.points ?? 0)
    )
      featured = { index: group.index, last, points: group.points };
  }
  rewards[stops.length - 1] = reward;
  const best = featured && strikes[featured.index];
  return { strikes, rewards, best, specials, featured };
}

export type ReplayImpacts = ReturnType<typeof replayImpacts>;

interface SpeedChange {
  at: number;
  speed: number;
}

/** Spend each frame's time up to the next speed change before moving on.
 * The cursor follows the recorded playhead, including seeks and mode switches. */
type Pause = { at: number; start: number; duration: number };

function playbackPace(base: readonly SpeedChange[], scenes: readonly Pause[] = []) {
  // A crossing or chain runs at its own pace, including in a 3× gap.
  const changes: SpeedChange[] = [];
  let i = 0,
    shift = 0,
    resume = 1;
  for (const scene of scenes) {
    while (i < base.length && base[i]!.at < scene.at) {
      const change = base[i++]!;
      resume = change.speed;
      changes.push({ at: change.at + shift, speed: resume });
    }
    changes.push(
      { at: scene.start, speed: 1 },
      { at: scene.start + scene.duration, speed: resume },
    );
    shift += scene.duration;
  }
  for (; i < base.length; i++) changes.push({ at: base[i]!.at + shift, speed: base[i]!.speed });
  let next = 0;
  return (ms: number, dt: number) => {
    while (next > 0 && changes[next - 1]!.at > ms) next--;
    while (next < changes.length && changes[next]!.at <= ms) next++;
    while (next < changes.length) {
      const speed = changes[next - 1]?.speed ?? 1;
      const boundary = changes[next]!.at;
      const until = (boundary - ms) / speed;
      if (dt < until) return ms + dt * speed;
      dt -= until;
      ms = boundary;
      next++;
    }
    return ms + dt * (changes[next - 1]?.speed ?? 1);
  };
}

/** Normal playback adds a little time per special, with a bounded budget on full boards. */
export function highlightPace(
  { best, rewards, specials }: ReplayImpacts,
  times: readonly number[],
  scenes: readonly Pause[] = [],
) {
  const changes: SpeedChange[] = [];
  const emphasis = Math.min(220, 2400 / Math.max(1, specials.length));
  for (let i = 1; i < times.length - 1; i++) {
    const hit = rewards[i];
    if (!hit || hit.index !== i || (hit !== best && !hit.special)) continue;
    let next = i + 1;
    while (next < times.length - 1 && rewards[next]?.index === i) next++;
    const start = times[i]!;
    const span = Math.min(160, times[next]! - start);
    if (span <= 0) continue;
    const extra = hit === best ? 410 : emphasis;
    changes.push({ at: start, speed: span / (span + extra) }, { at: start + span, speed: 1 });
  }
  return playbackPace(changes, scenes);
}

/** Specials plays the original approach to a split, rushes the gaps and
 * slows down just before contact. A simultaneous chain gets one slow pass. */
export function specialsPace(
  { strikes, specials }: ReplayImpacts,
  times: readonly number[],
  scenes: readonly Pause[] = [],
) {
  if (!specials.length) return playbackPace([]);
  const fast = 3;
  const changes: SpeedChange[] = [{ at: 0, speed: fast }];
  let lastEnd = 0;
  let cruise = fast;
  for (let i = 1; i < times.length - 1;) {
    const at = times[i]!;
    const previous = times[i - 1]!;
    let special = false;
    do {
      const hit = strikes[i++];
      if (hit?.special) special = true;
      if (hit?.stop.bin) {
        cruise = 1;
        changes.push({ at, speed: cruise });
        lastEnd = at;
      }
    } while (i < times.length - 1 && times[i] === at);
    if (!special) continue;
    const end = Math.min(at + 180, times[i]!);
    if (end <= at) continue;
    // Leave the previous peg visible at its own speed. Even a one-tick
    // interaction gets 280 ms to read before another score takes over.
    const approach = Math.max(lastEnd, at - 80, (previous + at) / 2);
    if (approach < at) changes.push({ at: approach, speed: 0.8 });
    changes.push({ at, speed: Math.min(0.4, (end - at) / 280) }, { at: end, speed: cruise });
    lastEnd = end;
  }
  return playbackPace(changes, scenes);
}
