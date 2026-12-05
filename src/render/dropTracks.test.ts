import { describe, expect, it, vi } from 'vitest';
import {
  PHYSICS,
  STARTER_CABINET as cabinet,
  simulateDrop,
  type LedgerEvent,
} from '../core/index.ts';
import type { DiscState } from './discsView.ts';
import { createFlights, LANE_STRIDE } from './flights.ts';
import { createPlayback } from './playback.ts';
import { NEGA_FINISH } from './palette.ts';

const drop = simulateDrop({ cabinet, placements: new Map(), x: 90, discs: 2, seed: 0 });
const bins = drop.ledger.filter((e) => e.kind === 'bin');
function scene() {
  let shown: readonly DiscState[] = [];
  return {
    sync(states: readonly DiscState[]) {
      shown = states;
    },
    shown: () => shown,
  };
}

describe('payout slab landings', () => {
  it('parks each chip as it lands and keeps the round’s chips until the board is swept', () => {
    const view = scene();
    const playback = createPlayback(view, cabinet);
    const handlers = { onFinish: vi.fn(), onEvent: vi.fn() };
    playback.start(drop, handlers, NEGA_FINISH);
    playback.update((bins[0]!.tick + 0.5) / PHYSICS.tickHz);
    const early = view.shown().find((d) => d.resting)!;
    expect(early.id).toBe(bins[0]!.discId);
    expect(view.shown().filter((d) => !d.resting)).toHaveLength(1);
    playback.update(drop.ticks / PHYSICS.tickHz);
    expect(view.shown()).toContainEqual(early);
    expect(new Set(bins.map((b) => b.row))).toEqual(new Set(['top', 'bottom']));
    for (const bin of bins) {
      const disc = view.shown().find((d) => d.id === bin.discId)!;
      expect(disc).toMatchObject({ face: bin.face, resting: true, finish: NEGA_FINISH });
      const track = drop.tracks.find((t) => t.discId === bin.discId)!;
      expect(Math.abs(disc.x - track.xs.at(-1)!)).toBeLessThanOrEqual(cabinet.discRadius);
      expect(bin.row === 'top' ? disc.y < cabinet.topBins!.bottom : disc.y > cabinet.binTop).toBe(
        true,
      );
    }
    // A later drop in the same round leaves the earlier chips where they landed, under disc ids
    // of its own, so a round's payouts pile up in the bins.
    const rested = [...view.shown()];
    playback.start(drop, handlers, NEGA_FINISH);
    expect(view.shown()).toEqual(expect.arrayContaining(rested));
    playback.skip();
    const parked = view.shown().filter((d) => d.resting);
    expect(parked).toHaveLength(rested.length * 2);
    expect(new Set(parked.map((d) => d.id)).size).toBe(parked.length);
    expect(handlers.onFinish).toHaveBeenCalledTimes(2);
    // Sweeping the board for the workshop takes them all, and restarts the id counter.
    playback.clearResting();
    expect(view.shown()).toEqual([]);
    playback.start(drop, handlers, NEGA_FINISH);
    const byId = (ids: readonly number[]): number[] => [...ids].sort((a, b) => a - b);
    expect(byId(view.shown().map((d) => d.id))).toEqual(byId(rested.map((d) => d.id)));
  });

  it('hands a later drop’s events the ids its own discs are drawn as, twins included', () => {
    // Splits and crosses the seam: the twin's id and the band ride's hidden disc both matter.
    const split = simulateDrop({
      cabinet,
      placements: new Map([[0, 'splitterPrism']]),
      x: 90,
      discs: 2,
      seed: 0,
    });
    expect(split.ledger.some((e) => e.kind === 'split')).toBe(true);
    expect(split.ledger.some((e) => e.kind === 'cross')).toBe(true);
    const view = scene();
    const playback = createPlayback(view, cabinet);
    playback.start(drop, { onFinish: vi.fn(), onEvent: vi.fn() });
    playback.skip();
    const earlier = new Set(view.shown().map((d) => d.id));

    const events: LedgerEvent[] = [];
    playback.start(split, {
      onFinish: vi.fn(),
      onEvent(event) {
        events.push(event);
        // The director hides the crossing disc and reads its position by id: it must be the
        // chip in flight, never one the earlier drop left resting.
        if (event.kind === 'cross') {
          expect(earlier.has(event.discId)).toBe(false);
          expect(view.shown().find((d) => d.id === event.discId)).toBeDefined();
        }
      },
    });
    while (playback.isPlaying()) playback.update(1 / PHYSICS.tickHz);

    const drawn = new Set(
      view
        .shown()
        .map((d) => d.id)
        .filter((id) => !earlier.has(id)),
    );
    const named = events.flatMap((e) =>
      e.kind === 'split' ? [e.discId, e.twinId] : 'discId' in e ? [e.discId] : [],
    );
    expect(drawn.size).toBe(split.tracks.length);
    expect(new Set(named)).toEqual(drawn);
  });

  it('keeps concurrent Mint finishes visible, credits each lane once, and clears on exit', () => {
    const view = scene();
    const flights = createFlights(view, cabinet);
    const callbacks = { onLand: vi.fn(), onEvent: vi.fn() };
    flights.launch(drop, 2, callbacks);
    flights.update(1, 1);
    flights.launch(drop, 4, callbacks);
    flights.update(drop.ticks / PHYSICS.tickHz - 0.75, 1);
    expect(flights.count()).toBe(1);
    expect(view.shown().filter((d) => d.finish === 2 && d.resting)).toHaveLength(2);
    flights.update(2, 1);
    flights.update(2, 1);
    expect(callbacks.onLand).toHaveBeenCalledTimes(2);
    expect(view.shown().filter((d) => d.resting)).toHaveLength(4);
    expect(view.shown().find((d) => d.id === LANE_STRIDE)?.finish).toBe(4);
    flights.launch(drop, 1, callbacks);
    flights.update(0, 1);
    expect(view.shown().map((d) => d.finish)).toEqual([1, 1]);
    flights.clear();
    expect(view.shown()).toEqual([]);
  });
});
