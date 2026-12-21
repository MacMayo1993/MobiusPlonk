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
}

/** Each strike lights its own socket. The caption can group simultaneous pulses,
 * while tapping a row still gives that peg's exact, individual change. */
export function replayImpacts(stops: readonly Stop[]) {
  const strikes: (ReplayImpact | undefined)[] = [];
  const rewards: (ReplayImpact | undefined)[] = [];
  const specials: number[] = [];
  let reward: ReplayImpact | undefined;
  let best: ReplayImpact | undefined;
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
    const special = peg && !!(stop.part || stop.hazard || stop.stamp || saved);
    const impact: ReplayImpact = { index: i, stop, points, chips, mult, tone, sources, special };
    const paid = tone !== 'tap';
    // A gate flip can have its own row without firing the same peg twice.
    const duplicate =
      stop.tick === prior.tick &&
      stop.peg === prior.peg &&
      !special &&
      !paid &&
      stop.event === undefined;
    if (stop.bin || (peg && !duplicate)) strikes[i] = impact;
    if (special) specials.push(i);
    if (
      stop.pulseSource !== undefined &&
      reward &&
      reward.stop.tick === stop.tick &&
      reward.stop.peg === stop.pulseSource &&
      reward.stop.event !== undefined
    ) {
      reward = {
        ...reward,
        pulses: (reward.pulses ?? 0) + 1,
        stop: { ...reward.stop, chips: stop.chips, multMilli: stop.multMilli, points: stop.points },
        points: reward.points + points,
        chips: reward.chips + chips,
        mult: reward.mult + mult,
      };
    } else if (paid || strikes[i]) reward = impact;
    rewards[i] = reward;
    if (stop.event !== undefined && points > (best?.points ?? 0)) best = impact;
  }
  rewards[stops.length - 1] = reward;
  return { strikes, rewards, best, specials };
}

export type ReplayImpacts = ReturnType<typeof replayImpacts>;

/** Stretch one short interval per special, with a bounded budget on full boards.
 * Map through presentation time and back to keep seeks and rate changes exact. */
export function highlightPace(
  { best, rewards, specials }: ReplayImpacts,
  times: readonly number[],
) {
  const windows: { start: number; span: number; extra: number }[] = [];
  const emphasis = Math.min(220, 2400 / Math.max(1, specials.length));
  for (let i = 1; i < times.length - 1; i++) {
    const hit = rewards[i];
    if (!hit || hit.index !== i || (hit !== best && !hit.special)) continue;
    let next = i + 1;
    while (next < times.length - 1 && rewards[next]?.index === i) next++;
    const start = times[i]!;
    const span = Math.min(160, times[next]! - start);
    if (span > 0) windows.push({ start, span, extra: hit === best ? 410 : emphasis });
  }
  return (ms: number, dt: number) => {
    for (const { start, span, extra } of windows) {
      if (ms >= start + span) continue;
      if (ms + dt <= start) break;
      const at = Math.max(ms, start);
      const speed = span / (span + extra);
      const available = dt - (at - ms);
      const through = (start + span - at) / speed;
      if (available < through) return at + available * speed;
      dt = available - through;
      ms = start + span;
    }
    return ms + dt;
  };
}
