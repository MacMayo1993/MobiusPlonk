import { expect, it } from 'vitest';
import { frameStats } from './perfOverlay.ts';

it('reads percentiles from the filled part of the window without touching the samples', () => {
  const samples = new Float32Array(8);
  samples.set([16, 17, 33, 16, 18, 16]);
  const scratch = new Float32Array(8);
  expect(frameStats(samples, 6, scratch)).toEqual({ frames: 6, p50: 17, p95: 33, worst: 33 });
  expect(Array.from(samples.subarray(0, 6))).toEqual([16, 17, 33, 16, 18, 16]);
  expect(frameStats(samples, 0, scratch)).toEqual({ frames: 0, p50: 0, p95: 0, worst: 0 });
});

it('takes the 95th percentile from the slow tail of a full window', () => {
  const samples = new Float32Array(100).fill(16);
  for (let i = 0; i < 5; i++) samples[i * 20] = 40 + i;
  const stats = frameStats(samples, 100, new Float32Array(100));
  expect(stats.p50).toBe(16);
  expect(stats.p95).toBe(40);
  expect(stats.worst).toBe(44);
});
