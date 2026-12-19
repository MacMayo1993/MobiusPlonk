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
  readonly fps: number;
  readonly over33: number;
  readonly over50: number;
  /** Work immediately before the longest interval, if both frames are in the window. */
  readonly beforeHitch: WorstFrame | null;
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
  const continuous = new Uint8Array(size);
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

  const frame = (slot: number): WorstFrame => ({
    code: code[slot]!,
    update: update[slot]!,
    draw: draw[slot]!,
    labels: labels[slot]!,
    after: after[slot]!,
    shaders: compiles[slot]!,
  });
  const preceding = (slot: number) =>
    slot !== (count < size ? 0 : index) && continuous[slot]
      ? frame((slot + size - 1) % size)
      : null;

  return {
    /** `time` is the animation frame's timestamp; `now` is performance time. */
    start(time: number, paused: boolean, now: number, programs: number): void {
      // Paused redraws are throttled on purpose: time neither them nor the frame after.
      const previousTimed = timed;
      timed = !paused && last >= 0 && time > last;
      if (timed) continuous[index] = Number(previousTimed);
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
      if (!timed) {
        // A recompile on a warm-up frame must not leak into the first measured interval.
        if (programs > programs0) last = -1;
        return -1;
      }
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
    after(slot: number, ms: number, ended = endAt[slot]): void {
      // A delayed message may arrive after a reset or a full wrap of the window.
      if (slot < count && endAt[slot] === ended) after[slot] = ms;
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
    /** Only built on Copy. Exclude pauses and keep chronological order across wraparound. */
    slowFrames() {
      const rows = [];
      let elapsed = 0;
      for (let i = 0; i < count; i++) {
        const slot = (index + size - count + i) % size;
        const span = interval[slot]!;
        elapsed += span;
        if (span > 33) rows.push({ elapsed, span, prior: preceding(slot) });
      }
      return rows;
    },
    report(): FrameReport {
      let total = 0;
      let over33 = 0;
      let over50 = 0;
      let longest = -1;
      let shaders = 0;
      let since = Number.NaN;
      let at = -1;
      for (let i = 0; i < count; i++) {
        const span = interval[i]!;
        total += span;
        if (span > 33) over33++;
        if (span > 50) over50++;
        if (longest < 0 || span > interval[longest]!) longest = i;
        shaders += compiles[i]!;
        if (at < 0 || code[i]! > code[at]!) at = i;
        if (Number.isNaN(since) || startAt[i]! < since) since = startAt[i]!;
      }
      return {
        fps: total ? (1000 * count) / total : 0,
        over33,
        over50,
        beforeHitch: longest < 0 ? null : preceding(longest),
        interval: frameStats(interval, count, scratch),
        code: frameStats(code, count, scratch),
        update: frameStats(update, count, scratch),
        draw: frameStats(draw, count, scratch),
        labels: frameStats(labels, count, scratch),
        after: frameStats(after, count, scratch),
        worst: at >= 0 ? frame(at) : null,
        shaders,
        since,
      };
    },
  };
}
