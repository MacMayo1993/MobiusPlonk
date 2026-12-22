/**
 * The drop's music: a quiet bed that adds layers as the drop heats up. Notes are booked a
 * quarter second ahead from the frame loop, so a pause or a hidden tab lets it run out by
 * itself. Everything stays in the C major pentatonic the pegs are tuned to.
 */
export interface MusicNote {
  readonly voice: 'pad' | 'bass' | 'pluck' | 'tick' | 'heart';
  /** Pentatonic degree, as in sound.ts `note()`. */
  readonly degree: number;
  readonly gain: number;
  /** Steps it rings for. */
  readonly length: number;
}

/** Seconds per eighth note, 96 beats a minute. */
export const STEP = 60 / 96 / 2;
export const BAR = 8;
const LOOKAHEAD = 0.25;
/** Root degrees of a four-bar loop: C, A, D, G. */
const ROOTS = [0, 4, 1, 3] as const;
const FIGURE = [0, 2, 4, 2, 5, 4, 2, 4] as const;
/** Heat (0 to 1) at which each layer enters. */
export const LAYERS = { bass: 0.2, pluck: 0.4, tick: 0.68, high: 0.85 } as const;

/** How hot a live drop is: progress to the goal, lifted for a moment by a chain. */
export function dropHeat(score: number, target: number, chain: number): number {
  const progress = target > 0 ? Math.min(1, Math.max(0, score / target)) : 1;
  return Math.min(1, 0.12 + progress * 0.66 + Math.min(5, chain) * 0.07);
}

/** What sounds on one step. `tense` is the last PLONK's fall: a heartbeat under the pad. */
export function stepNotes(step: number, heat: number, tense: boolean): MusicNote[] {
  const beat = step % BAR;
  const root = ROOTS[Math.floor(step / BAR) % ROOTS.length]!;
  const notes: MusicNote[] = [];
  if (beat === 0) {
    notes.push({ voice: 'pad', degree: root, gain: 0.032, length: BAR + 1 });
    notes.push({ voice: 'pad', degree: root + 3, gain: 0.022, length: BAR + 1 });
  }
  if (tense) {
    if (beat % 4 === 0) notes.push({ voice: 'heart', degree: -10, gain: 0.2, length: 1 });
    if (beat % 4 === 1) notes.push({ voice: 'heart', degree: -10, gain: 0.12, length: 1 });
    return notes;
  }
  if (heat >= LAYERS.bass && (beat === 0 || beat === 3 || beat === 6))
    notes.push({ voice: 'bass', degree: root - 5, gain: 0.075, length: 2 });
  if (heat >= LAYERS.pluck && (heat >= LAYERS.tick || beat % 2 === 0))
    notes.push({
      voice: 'pluck',
      degree: root + FIGURE[beat]! + (heat >= LAYERS.high ? 5 : 0),
      gain: 0.026 + 0.018 * heat,
      length: 1.6,
    });
  if (heat >= LAYERS.tick && beat % 2 === 1)
    notes.push({ voice: 'tick', degree: 0, gain: 0.018, length: 0.2 });
  return notes;
}

export interface Music {
  start(): void;
  setHeat(heat: number): void;
  setTense(on: boolean): void;
  /** Fade out. Notes already ringing go with it. */
  stop(): void;
  /** Book the next notes; call every frame while a drop plays. */
  tick(): void;
}

/** `play` voices a note at an audio-clock time; `fade` moves the music bus. */
export function createMusic(
  now: () => number | null,
  play: (note: MusicNote, at: number) => void,
  fade: (level: number, seconds: number) => void,
): Music {
  let playing = false;
  let step = 0;
  let nextAt = 0;
  let heat = 0;
  let tense = false;
  return {
    start() {
      playing = true;
      step = 0;
      nextAt = 0;
      heat = 0;
      tense = false;
      fade(1, 0.4);
    },
    setHeat(next) {
      // Rise at once, cool slowly: a chain keeps its layer for a few steps.
      heat = next > heat ? next : heat;
    },
    setTense(on) {
      tense = on;
    },
    stop() {
      if (!playing) return;
      playing = false;
      fade(0, 0.5);
    },
    tick() {
      const time = now();
      if (!playing || time === null) return;
      // After a gap, pick up from here instead of catching up in one burst.
      if (nextAt < time) nextAt = time + 0.03;
      while (nextAt < time + LOOKAHEAD) {
        for (const note of stepNotes(step, heat, tense)) play(note, nextAt);
        heat *= 0.985;
        step++;
        nextAt += STEP;
      }
    },
  };
}
