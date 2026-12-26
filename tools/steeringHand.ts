// A stand-in for a person steering: it plays a live drop through the same force input the game uses.
//
// It sees only what is on screen: where the PLONKS are now and which face shows. It picks one PLONK,
// leans for a catcher or a rail, and does it late and with a wobble. It never looks ahead in the drop's
// stream.
//
// What the hand aims for matters more than how good it is. On the starter board, over 500 opening
// drops, a flawless lean toward the best reachable catcher moved the median from 722 to 874. Leaning
// for the nearest rail moved it to 1,172, because every crossing adds multiplier.
import {
  beginTiltLaunch,
  MAX_TILT,
  type BinSpec,
  type Cabinet,
  type DiscTrack,
  type RunState,
  type StepResult,
} from '../src/core/index.ts';

export interface Hand {
  /** Ticks (1/120 s) between seeing the board and the thumb acting on it. */
  readonly delay: number;
  /** Ticks between decisions. */
  readonly every: number;
  /** Chance that a decision is skipped and the thumb stays where it was. */
  readonly lapse: number;
  /** How far off the thumb lands, as a share of full lean either way. */
  readonly wobble: number;
  /** Share of drops the player bothers to steer. */
  readonly effort: number;
  /** Always the catchers, or the nearest rail until the PLONK is low and then the catchers. */
  readonly aim: 'catcher' | 'rails';
}

export const HANDS = {
  casual: { delay: 48, every: 36, lapse: 0.35, wobble: 0.5, effort: 0.7, aim: 'catcher' },
  practiced: { delay: 24, every: 18, lapse: 0.1, wobble: 0.2, effort: 1, aim: 'catcher' },
  /** The practiced hand once the player has learned that crossings pay. */
  rails: { delay: 24, every: 18, lapse: 0.1, wobble: 0.2, effort: 1, aim: 'rails' },
  /** Not a person: an upper bound with no delay or error. */
  perfect: { delay: 0, every: 6, lapse: 0, wobble: 0, effort: 1, aim: 'rails' },
} as const satisfies Record<string, Hand>;
export type HandName = keyof typeof HANDS;

/** Playback samples the thumb about once a frame. */
const FRAME = 6;
/** The game eases the lean in over 60 ms (src/app/tilt.ts). */
const EASE = 1 - Math.exp(-(FRAME / 120) / 0.06);

/** Height left, in board units, at which a rail rider turns to the catchers. */
const TURN = 240;

interface Seen {
  readonly x: number;
  readonly y: number;
  readonly up: boolean;
}

/** The PLONKS in the air at `tick`, as drawn. */
export function inFlight(cabinet: Cabinet, tracks: readonly DiscTrack[], tick: number): Seen[] {
  const seen: Seen[] = [];
  for (const t of tracks) {
    const i = tick - t.startTick;
    // A PLONK that landed has stopped recording.
    if (i < 0 || i >= t.xs.length) continue;
    seen.push({
      x: t.xs[i]!,
      y: t.ys[i]!,
      up: cabinet.gravityFollowsFace && t.faces[i] === 1,
    });
  }
  return seen;
}

const worth = (bin: BinSpec): number =>
  bin.effect.kind === 'mult' ? bin.effect.factorMilli / 1000 : 1;

/** Lean wanted for the PLONK nearest its catchers, from -1 (left) to 1 (right). */
export function wantedLean(
  cabinet: Cabinet,
  seen: readonly Seen[],
  aim: Hand['aim'] = 'catcher',
): number {
  const room = (d: Seen): number =>
    d.up ? d.y - (cabinet.topBins?.bottom ?? 0) : cabinet.binTop - d.y;
  const [disc] = [...seen].sort((a, b) => room(a) - room(b));
  if (!disc) return 0;
  if (aim === 'rails' && room(disc) > TURN)
    return disc.x < (cabinet.railLeft + cabinet.railRight) / 2 ? -1 : 1;
  const bins = disc.up && cabinet.topBins ? cabinet.topBins.bins : cabinet.bins;
  const width = (cabinet.railRight - cabinet.railLeft) / bins.length;
  // A full lean carries a PLONK sideways by very roughly half the height it has left.
  const reach = width / 2 + Math.max(0, room(disc)) / 2;
  let best = { value: -1, dx: 0 };
  bins.forEach((bin, i) => {
    const dx = cabinet.railLeft + (i + 0.5) * width - disc.x;
    const value = worth(bin) / (1 + Math.max(0, Math.abs(dx) - width / 2) / reach);
    if (value > best.value) best = { value, dx };
  });
  return Math.max(-1, Math.min(1, best.dx / (width / 2)));
}

/** Launch at `at` and steer the drop to its end. `random` gives the hand its errors. */
export function steeredLaunch(
  state: RunState,
  cabinet: Cabinet,
  at: number,
  hand: Hand,
  random: () => number,
): StepResult {
  const live = beginTiltLaunch(state, at);
  const steers = random() < hand.effort;
  const waiting: { from: number; lean: number }[] = [];
  let thumb = 0;
  let pull = 0;
  let decide = 0;
  for (;;) {
    const tick = live.frame.ticks;
    if (steers && tick >= decide) {
      decide = tick + hand.every;
      if (random() >= hand.lapse) {
        const lean =
          wantedLean(cabinet, inFlight(cabinet, live.frame.tracks, tick), hand.aim) +
          (random() * 2 - 1) * hand.wobble;
        waiting.push({ from: tick + hand.delay, lean: Math.max(-1, Math.min(1, lean)) });
      }
    }
    while (waiting.length && waiting[0]!.from <= tick) thumb = waiting.shift()!.lean;
    pull += (thumb * MAX_TILT - pull) * EASE;
    const result = live.advance(tick + FRAME, pull);
    if (result) return result;
  }
}
