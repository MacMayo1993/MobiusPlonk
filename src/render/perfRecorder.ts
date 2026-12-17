/**
 * The bookkeeping behind `?perf`, kept free of the DOM and three so it can be tested with
 * synthetic clocks. Each gameplay frame records its interval from the previous frame and the
 * time its own code took, split into update (simulation, effects, camera), draw (three.js,
 * shader compiles included) and labels (DOM labels and glass overlays). "After" is how long
 * the main thread stays busy once the frame's code returns: the browser's style, layout and
 * paint, and any wait for the GPU to catch up (the GPU's own time shows up nowhere else). It
 * arrives later and is written into the frame's slot. All storage is preallocated.
 */

export interface PerfStats {
  readonly frames: number;
  readonly p50: number;
  readonly p95: number;
  readonly worst: number;
}

/** Percentiles of the first `count` samples; `scratch` is sorted in place (no allocation). */
export function frameStats(samples: Float32Array, count: number, scratch: Float32Array): PerfStats {
  const n = Math.min(count, samples.length);
  if (!n) return { frames: 0, p50: 0, p95: 0, worst: 0 };
  const view = scratch.subarray(0, n);
  view.set(samples.subarray(0, n));
  view.sort();
  const at = (q: number) => view[Math.min(n - 1, Math.floor(q * n))]!;
  return { frames: n, p50: at(0.5), p95: at(0.95), worst: view[n - 1]! };
}

export interface WorstFrame {
  readonly code: number;
  readonly update: number;
  readonly draw: number;
  readonly labels: number;
  readonly after: number;
  readonly shaders: number;
}

export interface FrameReport {
  readonly interval: PerfStats;
  readonly code: PerfStats;
  readonly update: PerfStats;
  readonly draw: PerfStats;
  readonly labels: PerfStats;
  readonly after: PerfStats;
  /** The frame whose own code took longest, with its parts. */
  readonly worst: WorstFrame | null;
  /** Shader programs compiled during the window's frames. */
  readonly shaders: number;
  /** When the window's oldest frame started (performance time), or NaN with no frames. */
  readonly since: number;
}

export function createFrameRecorder(size: number) {
  const interval = new Float32Array(size);
  const code = new Float32Array(size);
  const update = new Float32Array(size);
  const draw = new Float32Array(size);
  const labels = new Float32Array(size);
  const after = new Float32Array(size);
  const compiles = new Uint16Array(size);
  const startAt = new Float64Array(size);
  const endAt = new Float64Array(size);
  const scratch = new Float32Array(size);
  let count = 0;
  let index = 0;
  let last = -1;
  let timed = false;
  let t0 = 0;
  let tDraw = 0;
  let tLabels = 0;
  let programs0 = 0;

  return {
    /** `time` is the animation frame's timestamp; `now` is performance time. */
    start(time: number, paused: boolean, now: number, programs: number): void {
      // Paused redraws are throttled on purpose: time neither them nor the frame after.
      timed = !paused && last >= 0;
      if (timed) interval[index] = time - last;
      last = paused ? -1 : time;
      t0 = tDraw = tLabels = now;
      programs0 = programs;
    },
    beforeDraw(now: number): void {
      tDraw = now;
    },
    afterDraw(now: number): void {
      tLabels = now;
    },
    /** Close the frame. Returns the slot it was written to, or -1 for an untimed frame. */
    end(now: number, programs: number): number {
      if (!timed) return -1;
      const slot = index;
      code[slot] = now - t0;
      update[slot] = tDraw - t0;
      draw[slot] = tLabels - tDraw;
      labels[slot] = now - tLabels;
      after[slot] = 0;
      compiles[slot] = Math.max(0, programs - programs0);
      startAt[slot] = t0;
      endAt[slot] = now;
      index = (index + 1) % size;
      count = Math.min(count + 1, size);
      return slot;
    },
    /** Main-thread time after the frame in `slot`, measured when the next task gets to run. */
    after(slot: number, ms: number): void {
      after[slot] = ms;
    },
    /** A new setting, or a return from another tab: start a fresh window. */
    reset(): void {
      count = index = 0;
      last = -1;
    },
    /** Forget the previous timestamp only, so a gap is not read as a slow frame. */
    gap(): void {
      last = -1;
    },
    /** Whether a task from `start` lasting `duration` ms overlaps a recorded frame's code. */
    overlapsFrame(start: number, duration: number): boolean {
      for (let i = 0; i < count; i++) {
        if (start <= endAt[i]! && start + duration >= startAt[i]!) return true;
      }
      return false;
    },
    report(): FrameReport {
      let worst: WorstFrame | null = null;
      let shaders = 0;
      let since = Number.NaN;
      let at = -1;
      for (let i = 0; i < count; i++) {
        shaders += compiles[i]!;
        if (at < 0 || code[i]! > code[at]!) at = i;
        if (Number.isNaN(since) || startAt[i]! < since) since = startAt[i]!;
      }
      if (at >= 0) {
        worst = {
          code: code[at]!,
          update: update[at]!,
          draw: draw[at]!,
          labels: labels[at]!,
          after: after[at]!,
          shaders: compiles[at]!,
        };
      }
      return {
        interval: frameStats(interval, count, scratch),
        code: frameStats(code, count, scratch),
        update: frameStats(update, count, scratch),
        draw: frameStats(draw, count, scratch),
        labels: frameStats(labels, count, scratch),
        after: frameStats(after, count, scratch),
        worst,
        shaders,
        since,
      };
    },
  };
}
