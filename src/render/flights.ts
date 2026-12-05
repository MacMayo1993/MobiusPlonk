import {
  PHYSICS,
  RESOLUTION,
  type Cabinet,
  type DropResult,
  type LedgerEvent,
} from '../core/index.ts';
import { prepareTracks, sampleTracks } from './dropTracks.ts';
import type { DiscState, DiscsView } from './discsView.ts';

/**
 * Several drops playing back at once, for the Mint's hopper. Each drop flies in a lane; its
 * discs are drawn as `lane × LANE_STRIDE + disc id`, so lanes never share a disc, and a lane is
 * reused once its drop lands, which keeps the disc pool small. Like `playback.ts`, this only
 * replays results that already exist.
 */
export interface FlightHandlers {
  /** A ledger event, with disc ids already moved into the flight's lane. */
  onEvent(event: LedgerEvent, lane: number): void;
  onLand(result: DropResult, lane: number): void;
}

export interface Flights {
  /** Start a drop; returns its lane. */
  launch(result: DropResult, finish: number, handlers: FlightHandlers): number;
  /** Drops still in the air. */
  count(): number;
  /** Stop every flight without landing it (its result was banked when it launched). */
  clear(): void;
  update(dt: number, speed: number): void;
}

/** Disc ids per lane: more than any drop can launch. */
export const LANE_STRIDE = RESOLUTION.maxLiveDiscs + 2;

interface Flight {
  readonly lane: number;
  readonly result: DropResult;
  readonly tracks: ReturnType<typeof prepareTracks>;
  readonly handlers: FlightHandlers;
  playhead: number;
  nextEvent: number;
}

function inLane(event: LedgerEvent, lane: number): LedgerEvent {
  if (!('discId' in event)) return event;
  const base = lane * LANE_STRIDE;
  if (event.kind === 'split')
    return { ...event, discId: base + event.discId, twinId: base + event.twinId };
  return { ...event, discId: base + event.discId };
}

export function createFlights(discs: Pick<DiscsView, 'sync'>, cabinet: Cabinet): Flights {
  const flights: Flight[] = [];
  // Keep finished lanes on display until the next chip is released.
  const resting: DiscState[] = [];

  const emitUntil = (flight: Flight, tick: number): void => {
    const { ledger } = flight.result;
    while (flight.nextEvent < ledger.length && ledger[flight.nextEvent]!.tick <= tick) {
      flight.handlers.onEvent(inLane(ledger[flight.nextEvent]!, flight.lane), flight.lane);
      flight.nextEvent++;
    }
  };

  return {
    launch(result, finish, handlers) {
      let lane = 0;
      while (flights.some((flight) => flight.lane === lane)) lane++;
      resting.length = 0;
      const tracks = prepareTracks(cabinet, result, finish, lane * LANE_STRIDE);
      const flight: Flight = { lane, result, tracks, handlers, playhead: 0, nextEvent: 0 };
      flights.push(flight);

      emitUntil(flight, 0);
      return lane;
    },
    count: () => flights.length,
    clear() {
      flights.length = 0;
      resting.length = 0;
      discs.sync([]);
    },
    update(dt, speed) {
      if (!flights.length) return;
      const states: DiscState[] = [];
      const landed: Flight[] = [];
      for (const flight of flights) {
        flight.playhead += dt * PHYSICS.tickHz * speed;
        emitUntil(flight, Math.floor(flight.playhead));
        if (flight.playhead >= flight.result.ticks) {
          emitUntil(flight, Infinity);
          sampleTracks(flight.tracks, Infinity, resting);
          landed.push(flight);
        } else sampleTracks(flight.tracks, flight.playhead, states);
      }
      for (const flight of landed) flights.splice(flights.indexOf(flight), 1);
      discs.sync(states.concat(resting));
      for (const flight of landed) flight.handlers.onLand(flight.result, flight.lane);
    },
  };
}
