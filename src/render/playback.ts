import { PHYSICS, type DropResult, type LedgerEvent } from '../core/index.ts';
import { NEGA_FINISH } from './palette.ts';
import type { DiscState, DiscsView } from './discsView.ts';

export interface PlaybackHandlers {
  onEvent(event: LedgerEvent): void;
  onFinish(result: DropResult): void;
}

export interface Playback {
  /** Play a drop; `finish` dresses every disc in it (a negadisc). */
  start(result: DropResult, handlers: PlaybackHandlers, finish?: number): void;
  /** Jump to the settled result: the outcome is already decided (GDD §3). */
  skip(): void;
  setSpeed(speed: number): void;
  isPlaying(): boolean;
  update(dt: number): void;
}

/** A jump this large between ticks is a seam crossing: draw it as a cut, not a sweep. */
const TELEPORT = 100;

/**
 * Plays a finished drop back. The playhead is in simulation ticks and advances with frame time
 * (slowed by the director during a band ride) × speed; this is the only place presentation
 * time meets simulation time.
 */
export function createPlayback(discs: DiscsView): Playback {
  let result: DropResult | null = null;
  let handlers: PlaybackHandlers | null = null;
  let playhead = 0;
  let nextEvent = 0;
  let speed = 1;
  let finish: number | undefined;

  const emitUntil = (tick: number): void => {
    while (result && nextEvent < result.ledger.length && result.ledger[nextEvent]!.tick <= tick) {
      handlers?.onEvent(result.ledger[nextEvent]!);
      nextEvent++;
    }
  };

  const end = (): void => {
    if (!result) return;
    emitUntil(Infinity);
    discs.sync([]);
    const done = result;
    const h = handlers;
    result = null;
    handlers = null;
    h?.onFinish(done);
  };

  const draw = (): void => {
    if (!result) return;
    const states: DiscState[] = [];
    for (const track of result.tracks) {
      const t = playhead - track.startTick;
      const last = track.xs.length - 1;
      if (t < 0 || t > last) continue;
      const i = Math.floor(t);
      const j = Math.min(last, i + 1);
      const f = t - i;
      const x0 = track.xs[i]!;
      const y0 = track.ys[i]!;
      const x1 = track.xs[j]!;
      const y1 = track.ys[j]!;
      const cut = Math.abs(x1 - x0) > TELEPORT;
      const currentFinish =
        track.negadiscFrom !== undefined && playhead >= track.negadiscFrom ? NEGA_FINISH : finish;
      states.push({
        id: track.discId,
        x: cut ? (f < 0.5 ? x0 : x1) : x0 + (x1 - x0) * f,
        y: cut ? (f < 0.5 ? y0 : y1) : y0 + (y1 - y0) * f,
        face: track.faces[f < 0.5 ? i : j] === 1 ? 1 : 0,
        ...(currentFinish === undefined ? {} : { finish: currentFinish }),
      });
    }
    discs.sync(states);
  };

  return {
    start(next, nextHandlers, nextFinish) {
      result = next;
      handlers = nextHandlers;
      finish = nextFinish;
      playhead = 0;
      nextEvent = 0;
      emitUntil(0);
      draw();
    },
    skip: end,
    setSpeed(next) {
      speed = next;
    },
    isPlaying: () => result !== null,
    update(dt) {
      if (!result) return;
      playhead += dt * PHYSICS.tickHz * speed;
      emitUntil(Math.floor(playhead));
      if (playhead >= result.ticks) end();
      else draw();
    },
  };
}
