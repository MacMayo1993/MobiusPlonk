import {
  PHYSICS,
  RESOLUTION,
  type Cabinet,
  type DropResult,
  type LedgerEvent,
} from '../core/index.ts';
import {
  offsetDiscIds,
  prepareTracks,
  sampleLanding,
  sampleTracks,
  type SettlingChip,
} from './dropTracks.ts';
import type { DiscState, DiscsView } from './discsView.ts';

/**
 * Several drops playing back at once, for the Mint's hopper. Each drop flies in a lane; its
 * discs are drawn as `lane × LANE_STRIDE + disc id`, so lanes never share a disc, and a lane is
 * reused once its drop lands, which keeps the disc pool small. Like `playback.ts`, this only
 * replays results that already exist.
 */
export interface FlightHandlers {
  /** The hopper takes the landed coin back into its tray. */
  readonly returnsToHopper?: boolean;
  /** A ledger event, with disc ids already moved into the flight's lane. */
  onEvent(event: LedgerEvent, lane: number): number | void;
  onLand(result: DropResult, lane: number): void;
}

export interface Flights {
  trackOf(id: number): DropResult['tracks'][number] | undefined;
  /** Start a drop; returns its lane. */
  launch(
    result: DropResult,
    finish: number,
    handlers: FlightHandlers,
    feedSeconds?: number,
  ): number;
  /** Drops still in the air. */
  count(): number;
  /** Stop every flight without landing it (its result was banked when it launched). */
  clear(): void;
  update(dt: number, speed: number): void;
  /**
   * Seconds of its drop the last update played for a disc. Each lane stops for its own crossings, so
   * unlike `Playback.played` there is no one answer for the board.
   */
  played(id: number): number;
}

/** Disc ids per lane: more than any drop can launch. */
export const LANE_STRIDE = RESOLUTION.maxLiveDiscs + 2;

interface Flight {
  readonly lane: number;
  readonly result: DropResult;
  readonly tracks: ReturnType<typeof prepareTracks>;
  readonly handlers: FlightHandlers;
  feedRemaining: number;
  playhead: number;
  nextEvent: number;
  ride: { id: number; remaining: number } | null;
}

export function createFlights(discs: Pick<DiscsView, 'sync'>, cabinet: Cabinet): Flights {
  const flights: Flight[] = [];
  // Keep finished lanes on display until the next chip is released.
  const resting: SettlingChip[] = [];
  /** What the last update played, by lane. */
  const played: number[] = [];

  const emitUntil = (flight: Flight, tick: number): number | undefined => {
    const { ledger } = flight.result;
    while (flight.nextEvent < ledger.length && ledger[flight.nextEvent]!.tick <= tick) {
      const event = offsetDiscIds(ledger[flight.nextEvent++]!, flight.lane * LANE_STRIDE);
      const duration = flight.handlers.onEvent(event, flight.lane);
      if (event.kind === 'cross' && duration && duration > 0) {
        flight.playhead = event.tick;
        flight.ride = { id: event.discId, remaining: duration };
        return event.discId;
      }
    }
    return undefined;
  };

  return {
    trackOf(id) {
      const flight = flights.find((f) => f.lane === Math.floor(id / LANE_STRIDE));
      return flight?.tracks.find((t) => t.id === id)?.track;
    },
    launch(result, finish, handlers, feedSeconds = 0) {
      let lane = 0;
      while (flights.some((flight) => flight.lane === lane)) lane++;
      resting.length = 0;
      const tracks = prepareTracks(cabinet, result, finish, lane * LANE_STRIDE);
      const flight: Flight = {
        lane,
        result,
        tracks,
        handlers,
        feedRemaining: feedSeconds,
        playhead: 0,
        nextEvent: 0,
        ride: null,
      };
      flights.push(flight);

      if (!feedSeconds) emitUntil(flight, 0);
      return lane;
    },
    count: () => flights.length,
    played: (id) => played[Math.floor(id / LANE_STRIDE)] ?? 0,
    clear() {
      flights.length = 0;
      resting.length = 0;
      discs.sync([]);
    },
    update(dt, speed) {
      const step = dt * PHYSICS.tickHz * speed;
      // A lane whose drop has landed settles through the whole frame.
      played.fill(dt * speed);
      let settling = false;
      for (const chip of resting) {
        if (chip.age < chip.landing.xs.length - 1) {
          chip.age += step;
          settling = true;
        }
      }
      if (!flights.length && !settling) return;
      const states: DiscState[] = [];
      const landed: Flight[] = [];
      for (const flight of flights) {
        let elapsed = dt;
        played[flight.lane] = 0;
        if (flight.feedRemaining > 0) {
          const used = Math.min(elapsed, flight.feedRemaining);
          flight.feedRemaining -= used;
          elapsed -= used;
          if (flight.feedRemaining > 0) continue;
        }
        if (flight.ride) {
          flight.ride.remaining -= dt;
          if (flight.ride.remaining > 0) {
            sampleTracks(flight.tracks, flight.playhead, states, flight.ride.id);
            continue;
          }
          elapsed = -flight.ride.remaining;
          flight.ride = null;
        }
        const from = flight.playhead;
        flight.playhead += elapsed * PHYSICS.tickHz * speed;
        const finished = flight.playhead >= flight.result.ticks;
        const ridingId = emitUntil(flight, finished ? Infinity : Math.floor(flight.playhead));
        played[flight.lane] = Math.max(0, flight.playhead - from) / PHYSICS.tickHz;
        if (finished && ridingId === undefined) {
          for (const { landing } of flight.tracks) {
            if (landing && !flight.handlers.returnsToHopper) {
              resting.push({ landing, age: Math.max(0, flight.playhead - landing.tick) });
            }
          }
          landed.push(flight);
        } else sampleTracks(flight.tracks, flight.playhead, states, ridingId);
      }
      for (const flight of landed) flights.splice(flights.indexOf(flight), 1);
      for (const chip of resting) states.push(sampleLanding(chip.landing, chip.age));
      discs.sync(states);
      for (const flight of landed) flight.handlers.onLand(flight.result, flight.lane);
    },
  };
}
