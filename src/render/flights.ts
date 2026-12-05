import { PHYSICS, RESOLUTION, type DropResult, type LedgerEvent } from '../core/index.ts';
import { NEGA_FINISH } from './palette.ts';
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

/** A jump this large between ticks is a seam crossing: draw it as a cut, not a sweep. */
const TELEPORT = 100;

interface Flight {
  readonly lane: number;
  readonly result: DropResult;
  readonly finish: number;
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

export function createFlights(discs: DiscsView): Flights {
  const flights: Flight[] = [];
  /** True while discs.sync is ours to call: from the first launch until the last landing. */
  let drawing = false;

  const emitUntil = (flight: Flight, tick: number): void => {
    const { ledger } = flight.result;
    while (flight.nextEvent < ledger.length && ledger[flight.nextEvent]!.tick <= tick) {
      flight.handlers.onEvent(inLane(ledger[flight.nextEvent]!, flight.lane), flight.lane);
      flight.nextEvent++;
    }
  };

  const discStates = (flight: Flight, out: DiscState[]): void => {
    const base = flight.lane * LANE_STRIDE;
    for (const track of flight.result.tracks) {
      const t = flight.playhead - track.startTick;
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
      out.push({
        id: base + track.discId,
        x: cut ? (f < 0.5 ? x0 : x1) : x0 + (x1 - x0) * f,
        y: cut ? (f < 0.5 ? y0 : y1) : y0 + (y1 - y0) * f,
        face: track.faces[f < 0.5 ? i : j] === 1 ? 1 : 0,
        finish:
          track.negadiscFrom !== undefined && flight.playhead >= track.negadiscFrom
            ? NEGA_FINISH
            : flight.finish,
      });
    }
  };

  return {
    launch(result, finish, handlers) {
      let lane = 0;
      while (flights.some((flight) => flight.lane === lane)) lane++;
      const flight: Flight = { lane, result, finish, handlers, playhead: 0, nextEvent: 0 };
      flights.push(flight);
      drawing = true;
      emitUntil(flight, 0);
      return lane;
    },
    count: () => flights.length,
    clear() {
      flights.length = 0;
      if (drawing) discs.sync([]);
      drawing = false;
    },
    update(dt, speed) {
      if (!drawing) return;
      const states: DiscState[] = [];
      const landed: Flight[] = [];
      for (const flight of flights) {
        flight.playhead += dt * PHYSICS.tickHz * speed;
        emitUntil(flight, Math.floor(flight.playhead));
        if (flight.playhead >= flight.result.ticks) {
          emitUntil(flight, Infinity);
          landed.push(flight);
        } else discStates(flight, states);
      }
      for (const flight of landed) flights.splice(flights.indexOf(flight), 1);
      discs.sync(states);
      if (flights.length === 0) drawing = false;
      for (const flight of landed) flight.handlers.onLand(flight.result, flight.lane);
    },
  };
}
