/**
 * A staged moment (a level clear, a boss entrance) as a list of cues. The frame loop drives it,
 * so a pause or a hidden tab holds the show instead of letting timers run behind it.
 */
export interface Cue {
  /** Seconds from the start. */
  readonly at: number;
  run(): void;
}

export function createShowtime() {
  let cues: readonly Cue[] = [];
  let next = 0;
  let clock = 0;
  let length = 0;
  let done: (() => void) | null = null;

  function finish(): void {
    const end = done;
    done = null;
    cues = [];
    end?.();
  }
  return {
    playing: () => done !== null,
    /** Start a show. One already running ends first. `end` runs exactly once, also when cut short. */
    play(list: readonly Cue[], seconds: number, end: () => void): void {
      finish();
      cues = [...list].sort((a, b) => a.at - b.at);
      next = 0;
      clock = 0;
      length = seconds;
      done = end;
    },
    /** Cut to the end. The remaining cues do not run: `end` must leave the finished state. */
    finish,
    update(dt: number): void {
      if (!done) return;
      clock += dt;
      while (next < cues.length && cues[next]!.at <= clock) cues[next++]!.run();
      if (clock >= length) finish();
    },
  };
}
