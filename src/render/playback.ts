import { PHYSICS, type Cabinet, type DropResult, type LedgerEvent } from '../core/index.ts';
import { prepareTracks, sampleTracks } from './dropTracks.ts';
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

/**
 * Plays a finished drop back. The playhead is in simulation ticks and advances with frame time
 * (slowed by the director during a band ride) × speed; this is the only place presentation
 * time meets simulation time.
 */
export function createPlayback(discs: Pick<DiscsView, 'sync'>, cabinet: Cabinet): Playback {
  let result: DropResult | null = null;
  let handlers: PlaybackHandlers | null = null;
  let playhead = 0;
  let nextEvent = 0;
  let speed = 1;
  let tracks: ReturnType<typeof prepareTracks> = [];

  const emitUntil = (tick: number): void => {
    while (result && nextEvent < result.ledger.length && result.ledger[nextEvent]!.tick <= tick) {
      handlers?.onEvent(result.ledger[nextEvent]!);
      nextEvent++;
    }
  };

  const end = (): void => {
    if (!result) return;
    emitUntil(Infinity);
    draw(Infinity);
    const done = result;
    const h = handlers;
    result = null;
    handlers = null;
    h?.onFinish(done);
  };

  const draw = (tick = playhead): void => {
    const states: DiscState[] = [];
    sampleTracks(tracks, tick, states);
    discs.sync(states);
  };

  return {
    start(next, nextHandlers, nextFinish) {
      result = next;
      handlers = nextHandlers;
      tracks = prepareTracks(cabinet, next, nextFinish);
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
