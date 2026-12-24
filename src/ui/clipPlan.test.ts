import { afterEach, expect, it, vi } from 'vitest';
import { clipFormat, clipPlan } from './clipPlan.ts';

afterEach(() => vi.unstubAllGlobals());

const samples = (plan: ReturnType<typeof clipPlan>) =>
  Array.from({ length: Math.ceil(plan.length / 16) + 1 }, (_, i) => plan.at(i * 16));

it('plays a short journey as it was, then holds the result', () => {
  const plan = clipPlan(4000, { start: 2000, end: 2300 });
  expect(plan.landed).toBe(4000);
  expect(plan.length).toBe(6400);
  for (const ms of [0, 900, 2100, 3999]) expect(plan.at(ms)).toBeCloseTo(ms);
  expect(plan.at(5000)).toBe(4000);
});

it('fits a long journey, keeping the best hit at full length', () => {
  const plan = clipPlan(24_000, { start: 15_000, end: 15_800 });
  expect(plan.length).toBeLessThanOrEqual(9200);
  const path = samples(plan);
  expect(path[0]).toBe(0);
  expect(path.at(-1)).toBe(24_000);
  path.forEach((at, i) => i && expect(at).toBeGreaterThanOrEqual(path[i - 1]!));
  // Sixteen milliseconds of clip cover sixteen of the replay round the hit.
  const inside = path.findIndex((at) => at > 15_000);
  expect(path[inside + 10]! - path[inside]!).toBeCloseTo(160, 0);
});

it.each([
  [30_000, undefined],
  [30_000, { start: 0, end: 200 }],
  [30_000, { start: 29_900, end: 30_000 }],
  [30_000, { start: 4000, end: 26_000 }],
  [0, undefined],
])('stays short and lands for a %i ms journey with a best hit at %o', (duration, moment) => {
  const plan = clipPlan(duration, moment);
  expect(plan.length).toBeLessThanOrEqual(9201);
  for (const at of samples(plan)) expect(at >= 0 && at <= duration).toBe(true);
  expect(plan.at(plan.landed)).toBe(duration);
});

it('prefers MP4, falls back to WebM and says when a browser cannot record', () => {
  vi.stubGlobal('MediaRecorder', undefined);
  expect(clipFormat()).toBeNull();
  vi.stubGlobal(
    'HTMLCanvasElement',
    class {
      captureStream() {}
    },
  );
  const supports = (ok: (type: string) => boolean) =>
    vi.stubGlobal('MediaRecorder', { isTypeSupported: ok });
  supports(() => true);
  expect(clipFormat()).toMatch(/^video\/mp4;codecs=avc1/);
  supports((type) => type.startsWith('video/webm'));
  expect(clipFormat()).toBe('video/webm;codecs=vp9,opus');
  supports(() => false);
  expect(clipFormat()).toBeNull();
});
