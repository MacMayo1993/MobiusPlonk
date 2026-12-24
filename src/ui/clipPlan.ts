/** The clip's canvas: a full-height phone frame. */
export const CLIP_SIZE = { width: 720, height: 1280 } as const;
/** Longest run-up to the landing, and how long the result stays on screen after it. */
const RUN_MS = 6800;
const HOLD_MS = 2400;
/** Real-time stretch kept round the best hit, before and after it. */
const LEAD_MS = 420;
const TAIL_MS = 380;
/** The best hit's scene never takes more than this share of the run-up. */
const MOMENT_SHARE = 0.55;

export interface ClipPlan {
  /** The whole clip. */
  readonly length: number;
  /** When the PLONK lands, in clip time. */
  readonly landed: number;
  /** The replay time to draw at a clip time. Never runs backwards. */
  at(ms: number): number;
}

/**
 * Fit a whole journey into a short clip: the best hit plays at the replay's own speed and the
 * rest runs faster by one shared factor. A short journey plays as it was.
 */
export function clipPlan(
  duration: number,
  moment?: { readonly start: number; readonly end: number },
): ClipPlan {
  const from = moment ? Math.max(0, moment.start - LEAD_MS) : 0;
  const to = moment ? Math.min(duration, moment.end + TAIL_MS) : 0;
  const slow = Math.max(0, to - from);
  const rest = duration - slow;
  const fits = duration <= RUN_MS;
  const slowMs = fits ? slow : Math.min(slow, RUN_MS * MOMENT_SHARE);
  const restMs = fits ? rest : Math.min(rest, RUN_MS - slowMs);
  // Clip time and replay time at each change of speed.
  const before = rest ? (restMs * from) / rest : 0;
  const landed = slowMs + restMs;
  const knots = [
    [0, 0],
    [before, from],
    [before + slowMs, to],
    [landed, duration],
  ] as const;
  return {
    length: landed + HOLD_MS,
    landed,
    at(ms) {
      if (ms >= landed) return duration;
      for (let i = 1; i < knots.length; i++) {
        const [a, x] = knots[i - 1]!;
        const [b, y] = knots[i]!;
        if (ms < b) return x + ((y - x) * (Math.max(ms, a) - a)) / (b - a);
      }
      return duration;
    },
  };
}

/** Phones share MP4 most widely, so ask for H.264 first and fall back to WebM. */
const FORMATS = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,opus',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];

/** The best format this browser records, or null where it cannot record a canvas. */
export function clipFormat(): string | null {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement === 'undefined' ||
    !('captureStream' in HTMLCanvasElement.prototype)
  )
    return null;
  return FORMATS.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}
