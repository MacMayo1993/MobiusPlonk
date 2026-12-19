import { expect, it } from 'vitest';
import { createFrameRecorder, frameStats } from './perfRecorder.ts';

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

it('splits a frame into update, draw and labels, and names the worst frame', () => {
  const rec = createFrameRecorder(8);
  // Frame 0 only sets the clock: its interval is unknown, so it is not recorded.
  rec.start(0, false, 0, 10);
  expect(rec.end(5, 10)).toBe(-1);
  // 16 ms later: 3 ms update, 2 ms draw, 1 ms labels.
  rec.start(16, false, 16, 10);
  rec.beforeDraw(19);
  rec.afterDraw(21);
  expect(rec.end(22, 10)).toBe(0);
  rec.after(0, 1.5);
  // A hitch: 600 ms in update, then a draw that compiles two shaders.
  rec.start(33, false, 33, 10);
  rec.beforeDraw(633);
  rec.afterDraw(673);
  expect(rec.end(674, 12)).toBe(1);
  const report = rec.report();
  expect(report.interval).toEqual({ frames: 2, p50: 17, p95: 17, worst: 17 });
  expect(report.update.worst).toBe(600);
  expect(report.worst).toEqual({
    code: 641,
    update: 600,
    draw: 40,
    labels: 1,
    after: 0,
    shaders: 2,
  });
  expect(report.shaders).toBe(2);
  expect(report.since).toBe(16);
  expect(report.after.worst).toBe(1.5);
});

it('never times paused redraws, the frame after them, or a return from another tab', () => {
  const rec = createFrameRecorder(8);
  rec.start(0, false, 0, 0);
  rec.end(1, 0);
  rec.start(100, true, 100, 0);
  expect(rec.end(101, 0)).toBe(-1);
  rec.start(117, false, 117, 0);
  expect(rec.end(118, 0)).toBe(-1);
  rec.start(134, false, 134, 0);
  expect(rec.end(135, 0)).toBe(0);
  rec.gap();
  rec.start(5000, false, 5000, 0);
  expect(rec.end(5001, 0)).toBe(-1);
  expect(rec.report().interval.worst).toBe(17);
  rec.reset();
  expect(rec.report().interval.frames).toBe(0);
});

it('tells a long task inside a recorded frame from one outside every frame', () => {
  const rec = createFrameRecorder(8);
  rec.start(0, false, 0, 0);
  rec.end(1, 0);
  rec.start(16, false, 16, 0);
  rec.end(30, 0);
  expect(rec.overlapsFrame(10, 60)).toBe(true);
  expect(rec.overlapsFrame(40, 80)).toBe(false);
});

it('times the actual elapsed window and associates a hitch with preceding work', () => {
  const rec = createFrameRecorder(4);
  const sample = (time: number, update = 1, newPrograms = 0) => {
    rec.start(time, false, time, 0);
    rec.beforeDraw(time + update);
    rec.afterDraw(time + update + 1);
    rec.end(time + update + 2, newPrograms);
  };
  sample(0, 1, 3);
  sample(200);
  sample(216);
  sample(232, 51, 1);
  sample(292);
  sample(342);
  expect(rec.report()).toMatchObject({
    fps: 4000 / 142,
    over33: 2,
    over50: 1,
    beforeHitch: { update: 51, shaders: 1 },
  });
  sample(358);
  sample(374);
  expect(rec.report().beforeHitch).toBeNull();
  expect(rec.slowFrames()).toMatchObject([
    { elapsed: 60, span: 60, prior: null },
    { elapsed: 110, span: 50, prior: { update: 1 } },
  ]);
  rec.after(0, 120, 218);
  expect(rec.report().after.worst).toBe(0);
  rec.gap();
  sample(1000);
  sample(1090);
  expect(rec.report().beforeHitch).toBeNull();
});
