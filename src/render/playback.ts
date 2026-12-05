import {
  PHYSICS,
  RESOLUTION,
  type Cabinet,
  type DropResult,
  type LedgerEvent,
} from '../core/index.ts';
import { offsetDiscIds, prepareTracks, sampleTracks } from './dropTracks.ts';
import type { DiscState, DiscsView } from './discsView.ts';

/**
 * Each drop's discs are drawn as `drop × DROP_STRIDE + disc id`, so a round's drops never share
 * a disc id and the chips they land can rest on the board together. The counter restarts with
 * each round, which keeps the pool of chip objects bounded.
 */
const DROP_STRIDE = RESOLUTION.maxLiveDiscs + 2;

export interface PlaybackHandlers {
  /** A ledger event, with disc ids already moved onto the ids this drop's discs are drawn as. */
  onEvent(event: LedgerEvent): void;
  onFinish(result: DropResult): void;
}

export interface Playback {
  /** Play a drop; `finish` dresses every disc in it (a negadisc). */
  start(result: DropResult, handlers: PlaybackHandlers, finish?: number): void;
  /** Jump to the settled result: the outcome is already decided (GDD §3). */
  skip(): void;
  /** Sweep the chips this round's earlier drops left resting, and restart the id counter. */
  clearResting(): void;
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
  /** Chips landed by this round's earlier drops; they stay on the board until it is swept. */
  const resting: DiscState[] = [];
  let drop = 0;
  /** The current drop's `drop × DROP_STRIDE`: its tracks and its events both use it. */
  let base = 0;

  const emitUntil = (tick: number): void => {
    while (result && nextEvent < result.ledger.length && result.ledger[nextEvent]!.tick <= tick) {
      handlers?.onEvent(offsetDiscIds(result.ledger[nextEvent]!, base));
      nextEvent++;
    }
  };

  const end = (): void => {
    if (!result) return;
    emitUntil(Infinity);
    // Hand this drop's landed chips to the resting set before the tracks go, so they keep their
    // place in the bins while the next drop plays.
    sampleTracks(tracks, Infinity, resting);
    tracks = [];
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
    discs.sync(resting.length ? states.concat(resting) : states);
  };

  return {
    start(next, nextHandlers, nextFinish) {
      result = next;
      handlers = nextHandlers;
      base = drop * DROP_STRIDE;
      tracks = prepareTracks(cabinet, next, nextFinish, base);
      drop++;
      playhead = 0;
      nextEvent = 0;
      emitUntil(0);
      draw();
    },
    skip: end,
    clearResting() {
      resting.length = 0;
      drop = 0;
      discs.sync([]);
    },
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
