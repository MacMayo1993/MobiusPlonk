import { describe, expect, it, vi } from 'vitest';
import { createController } from '../app/controller.ts';
import { createMintController } from '../app/mintController.ts';
import {
  PHYSICS,
  STARTER_CABINET as cabinet,
  playWidth,
  simulateDrop,
  type LedgerEvent,
} from '../core/index.ts';
import { drawnDiscRadius } from './coords.ts';
import type { DiscState } from './discsView.ts';
import {
  SETTLE_TICKS,
  leadInOffset,
  prepareTracks,
  sampleLanding,
  sampleTracks,
  offsetDiscIds,
} from './dropTracks.ts';
import { createFlights, LANE_STRIDE } from './flights.ts';
import { createPlayback } from './playback.ts';
import { chipTrailColour, FUSION_LIGHT, NEGA_FINISH, PURPLE_FINISH } from './palette.ts';
import { crossingFinish, trackFinish } from './finishes.ts';

const drop = simulateDrop({ cabinet, placements: new Map(), x: 90, discs: 2, seed: 16 });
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
  it('slides both crit chips through their top and bottom launch slits', () => {
    const result = simulateDrop({ cabinet, seed: 17, placements: new Map(), x: 270, crit: true });
    const view = scene();
    const playback = createPlayback(view, cabinet);
    playback.start(result, { onEvent: vi.fn(), onFinish: vi.fn() });
    const firstFrame = view.shown();
    expect(firstFrame).toHaveLength(2);
    expect(firstFrame[0]).toMatchObject({ x: 270, face: 0 });
    expect(firstFrame[1]).toMatchObject({ x: 270, face: 1 });
    // Top blue chip starts above launchY (inside the top slit); bottom red crit starts below its mouth.
    expect(firstFrame[0]!.y).toBeLessThan(cabinet.launchY);
    expect(firstFrame[1]!.y).toBeGreaterThan(result.tracks[1]!.ys[0]!);
    playback.update(20 / PHYSICS.tickHz);
    expect(view.shown()[0]!.y).toBeGreaterThan(cabinet.launchY);
    expect(view.shown()[1]!.y).toBeLessThan(result.tracks[1]!.ys[0]!);
  });

  it('reports how much of the drop each frame played', () => {
    const playback = createPlayback(scene(), cabinet);
    playback.start(drop, { onEvent: vi.fn(), onFinish: vi.fn() });
    playback.update(0.01);
    expect(playback.played()).toBeCloseTo(0.01);
    playback.holdImpact(0.03);
    playback.update(0.02);
    expect(playback.played()).toBe(0);
    playback.update(0.02);
    expect(playback.played()).toBeCloseTo(0.01);
    playback.setSpeed(4);
    playback.update(0.01);
    expect(playback.played()).toBeCloseTo(0.04);
  });

  it('reports only what the playhead moved when a hold or a ride cuts a frame short', () => {
    for (const speed of [1, 2, 4]) {
      let riding = 0;
      let cut = 0;
      const playback = createPlayback(scene(), cabinet, () => riding > 0);
      playback.start(drop, {
        onEvent: (event) => {
          if (event.kind === 'cross') riding = 5;
          else if (event.kind === 'contact') playback.holdImpact(0.05);
        },
        onFinish: vi.fn(),
      });
      playback.setSpeed(speed);
      const dt = 1 / 60;
      for (let i = 0; i < 2000 && playback.isPlaying(); i++) {
        const from = playback.tick();
        const waiting = riding > 0;
        playback.update(dt);
        expect(playback.played() * PHYSICS.tickHz).toBeCloseTo(playback.tick() - from, 8);
        if (waiting) expect(playback.played()).toBe(0);
        else if (playback.played() < dt * speed - 1e-9) cut++;
        if (waiting) riding--;
      }
      expect(playback.isPlaying()).toBe(false);
      expect(cut).toBeGreaterThan(0);
    }
  });

  it('moves earlier chips in their pockets by the same time as the rest of a cut frame', () => {
    const view = scene();
    let riding = false;
    const playback = createPlayback(view, cabinet, () => riding);
    playback.start(drop, { onEvent: vi.fn(), onFinish: vi.fn() });
    while (playback.isPlaying()) playback.update(1 / 60);
    const earlier = prepareTracks(cabinet, drop).flatMap(({ landing }) =>
      landing && landing.tick + landing.xs.length - 1 > drop.ticks ? [landing] : [],
    );
    expect(earlier.length).toBeGreaterThan(0);
    const spot = () => view.shown().filter((chip) => chip.resting && chip.id < 10);
    playback.start(drop, {
      onEvent: () => {
        riding = true;
      },
      onFinish: vi.fn(),
    });
    const before = spot();
    // The launch event stops the drop on its first tick, and the ride keeps it there.
    playback.update(1 / 60);
    playback.update(1 / 60);
    expect(playback.played()).toBe(0);
    expect(spot()).toEqual(before);
  });

  it('gives each Mint lane its own time when one stops for a crossing', () => {
    const flights = createFlights(scene(), cabinet);
    const crossing = drop.ledger.find((event) => event.kind === 'cross')!;
    let rode = false;
    const lanes = [true, false].map((rides) =>
      flights.launch(drop, 0, {
        onEvent: (event) => {
          if (!rides || rode || event.kind !== 'cross') return;
          rode = true;
          return 0.1;
        },
        onLand: vi.fn(),
      }),
    );
    const dt = 1 / 60;
    const played = [0, 0];
    let cut = 0;
    for (let i = 0; i < 2000 && flights.count() === 2; i++) {
      flights.update(dt, 1.25);
      lanes.forEach((lane, j) => (played[j]! += flights.played(lane * LANE_STRIDE)));
      const [stopped, free] = lanes.map((lane) => flights.played(lane * LANE_STRIDE));
      expect(free).toBeCloseTo(dt * 1.25);
      if (stopped! < free! - 1e-9) cut++;
      if (rode && cut === 1) expect(played[0]! * PHYSICS.tickHz).toBeCloseTo(crossing.tick, 6);
    }
    // Six frames of ride, and the cut ones at either end.
    expect(cut).toBeGreaterThanOrEqual(6);
  });

  it('holds a fast replay at the re-entry coordinates until the band ride finishes', () => {
    const view = scene();
    const crossing = drop.ledger.find((event) => event.kind === 'cross')!;
    let riding = false;
    const playback = createPlayback(view, cabinet, () => riding);
    const onFinish = vi.fn();
    playback.start(drop, {
      onEvent(event) {
        if (event === crossing) riding = true;
      },
      onFinish,
    });
    playback.setSpeed(4);
    playback.update(drop.ticks / PHYSICS.tickHz);
    const chip = view.shown().find((state) => state.id === crossing.discId);
    expect(chip?.x).toBeCloseTo(
      crossing.from === 'left'
        ? cabinet.railRight - PHYSICS.seamInset
        : cabinet.railLeft + PHYSICS.seamInset,
    );
    expect(chip?.y).toBeCloseTo(crossing.y);
    playback.update(1);
    expect(onFinish).not.toHaveBeenCalled();
    riding = false;
    playback.update(drop.ticks / PHYSICS.tickHz);
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it('finishes practice only after both chips reach the ends of their pocket bounces', () => {
    const landings = prepareTracks(cabinet, drop).flatMap(({ landing }) =>
      landing ? [landing] : [],
    );
    expect(landings).toHaveLength(2);
    const lastTick = Math.max(...landings.map(({ tick, xs }) => tick + xs.length - 1));
    const view = scene();
    const playback = createPlayback(view, cabinet);
    const onFinish = vi.fn();
    playback.start(drop, { waitForLanding: true, onEvent: vi.fn(), onFinish });
    playback.update((lastTick - 1) / PHYSICS.tickHz);
    expect(onFinish).not.toHaveBeenCalled();
    playback.update(1.01 / PHYSICS.tickHz);
    expect(onFinish).toHaveBeenCalledOnce();
    expect(view.shown()).toEqual(landings.map(({ state }) => state));
  });

  it('hands off once at the chute and takes the finished chip back into the Mint hopper', () => {
    const view = scene();
    const flights = createFlights(view, cabinet);
    const events = vi.fn();
    const land = vi.fn();
    flights.launch(drop, 0, { onEvent: events, onLand: land, returnsToHopper: true }, 0.42);
    flights.update(0.3, 1);
    expect(view.shown()).toEqual([]);
    expect(events).not.toHaveBeenCalled();
    flights.update(0.13, 1);
    expect(view.shown().length).toBeGreaterThan(0);
    flights.update(drop.ticks / PHYSICS.tickHz + 1, 1);
    expect(land).toHaveBeenCalledOnce();
    expect(view.shown()).toEqual([]);
    expect(flights.count()).toBe(0);
  });

  it('hides the ribbon rider and defers its landing while another Mint drop finishes', () => {
    const view = scene();
    const flights = createFlights(view, cabinet);
    const crossing = drop.ledger.find((event) => event.kind === 'cross')!;
    let riding = false;
    const firstLanded = vi.fn();
    const secondLanded = vi.fn();
    flights.launch(drop, 0, {
      onEvent(event) {
        if (!riding && event.kind === 'cross') {
          riding = true;
          return 0.7;
        }
      },
      onLand: firstLanded,
    });
    flights.launch(drop, 0, { onEvent: () => {}, onLand: secondLanded });
    flights.update(drop.ticks / PHYSICS.tickHz + 1, 1);
    expect(secondLanded).toHaveBeenCalledOnce();
    expect(firstLanded).not.toHaveBeenCalled();
    expect(view.shown().some((disc) => disc.id === crossing.discId)).toBe(false);
    flights.update(0.5, 1);
    expect(view.shown().some((disc) => disc.id === crossing.discId)).toBe(false);
    flights.update(drop.ticks / PHYSICS.tickHz + 1, 1);
    expect(firstLanded).toHaveBeenCalledOnce();
    expect(view.shown().some((disc) => disc.id === crossing.discId && disc.resting)).toBe(true);
  });

  it('parks each chip as it lands and keeps the round’s chips until the board is swept', () => {
    const view = scene();
    const playback = createPlayback(view, cabinet);
    const handlers = { onFinish: vi.fn(), onEvent: vi.fn() };
    playback.start(drop, handlers, NEGA_FINISH);
    playback.update((bins[0]!.tick + 0.5) / PHYSICS.tickHz);
    const early = view.shown().find((d) => d.resting)!;
    expect(early.id).toBe(bins[0]!.discId);
    expect(view.shown().filter((d) => !d.resting)).toHaveLength(1);
    playback.update((drop.ticks + SETTLE_TICKS) / PHYSICS.tickHz);
    expect(new Set(bins.map((b) => b.row))).toEqual(new Set(['top', 'bottom']));
    const binWidth = playWidth(cabinet) / cabinet.bins.length;
    for (const bin of bins) {
      const disc = view.shown().find((d) => d.id === bin.discId)!;
      expect(disc).toMatchObject({ face: bin.face, resting: true, finish: NEGA_FINISH });
      const left = cabinet.railLeft + bin.bin * binWidth;
      expect(disc.x).toBeGreaterThanOrEqual(left + drawnDiscRadius(cabinet));
      expect(disc.x).toBeLessThanOrEqual(left + binWidth - drawnDiscRadius(cabinet));
      expect(disc.y).toBeCloseTo(
        bin.row === 'top'
          ? cabinet.topBins!.top + drawnDiscRadius(cabinet)
          : cabinet.binBottom - drawnDiscRadius(cabinet),
        4,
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

  it('bounces chips inside the slot before settling at the bottom (or top for red top-row chips)', () => {
    const tracks = prepareTracks(cabinet, drop);
    for (const bin of bins) {
      const landing = tracks.find((t) => t.id === bin.discId)!.landing!;
      const floorY =
        bin.row === 'top'
          ? cabinet.topBins!.top + drawnDiscRadius(cabinet)
          : cabinet.binBottom - drawnDiscRadius(cabinet);
      const ys = Array.from(
        { length: SETTLE_TICKS + 1 },
        (_, age) => sampleLanding(landing, age).y,
      );
      const firstHit = ys.findIndex((y) => Math.abs(y - floorY) < 0.01);
      expect(firstHit).toBeGreaterThan(0);
      expect(firstHit).toBeLessThan(SETTLE_TICKS);
      // Rebounds away from the floor/ceiling after impact before settling flush on it.
      const rebound = ys.slice(firstHit + 1, SETTLE_TICKS);
      expect(Math.max(...rebound.map((y) => Math.abs(y - floorY)))).toBeGreaterThan(5);
      expect(ys.at(-1)).toBeCloseTo(floorY, 4);
    }
  });
});

describe('Contract settlement survives playback interruptions', () => {
  it('saves an accepted drop once before playback, across Skip and reload', () => {
    const saveKey = 'mobius-plonk/run/v1';
    const saves = new Map<string, string>();
    const write = vi.fn((key: string, text: string) => saves.set(key, text));
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => saves.get(key) ?? null, setItem: write },
    });
    try {
      const controller = createController(createMintController(() => 1));
      const before = controller.start(5);
      write.mockClear();
      const played = controller.dispatch({ type: 'launch', at: 669 });
      expect(played.state.dropIndex).toBe(before.dropIndex + 1);
      expect(played.state.cash).toBe(before.cash + played.drop!.cashEarned);
      const persisted = saves.get(saveKey);

      const playback = createPlayback(scene(), cabinet);
      const finish = vi.fn();
      playback.start(played.drop!, { onEvent: vi.fn(), onFinish: finish });
      playback.update(0.01);
      // While the presentation is paused a new app instance can read the committed save.
      const reopened = createController(createMintController(() => 1));
      expect(reopened.resume()).toEqual(played.state);
      expect(finish).not.toHaveBeenCalled();
      playback.update(0.01);
      playback.skip();
      playback.skip();
      expect(finish).toHaveBeenCalledOnce();
      expect(saves.get(saveKey)).toBe(persisted);
      expect(write.mock.calls.filter(([key]) => key === saveKey)).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it('offsets both fusion parents and braids only the survivor through its first three bounces', () => {
  const result = simulateDrop({
    cabinet,
    seed: 9,
    placements: new Map(),
    x: 300,
    crit: true,
    discs: 2,
    relics: ['violetFusion', 'solarInversion'],
    relicRanks: { violetFusion: 3 },
  });
  const events = result.ledger.filter((e) => e.kind === 'relic');
  const birth = events.find((e) => e.fusion)!;
  expect(birth.fusion).toBeDefined();
  expect(events.filter((e) => e.relic === 'violetFusion' && e.fusion)).toHaveLength(1);
  const shifted = offsetDiscIds(birth, 50);
  expect(shifted).toMatchObject({
    discId: 50 + birth.discId,
    fusion: { otherId: 50 + birth.fusion!.otherId },
  });
  const tracks = prepareTracks(cabinet, result, undefined, 50);
  const survivor = tracks.find((t) => t.id === 50 + birth.discId)!;
  expect(trackFinish(survivor.track, birth.tick - 1)).not.toBe(PURPLE_FINISH);
  expect(survivor.landing?.state.finish).toBe(PURPLE_FINISH);
  const crossing = result.ledger
    .filter((e) => e.kind === 'cross')
    .find((e) => e.discId === birth.discId && e.tick > birth.tick)!;
  expect(crossingFinish(crossing, survivor.track)).toBe(PURPLE_FINISH);
  expect(crossingFinish({ ...crossing, negadisc: true }, survivor.track)).toBe(NEGA_FINISH);
  expect(chipTrailColour(0, PURPLE_FINISH)).toBe(FUSION_LIGHT);
  expect(chipTrailColour(1, PURPLE_FINISH)).toBe(FUSION_LIGHT);
  const states: DiscState[] = [];
  sampleTracks(tracks, birth.tick, states);
  expect(states.find((s) => s.braided)).toMatchObject({ id: survivor.id, finish: PURPLE_FINISH });
  const third = result.ledger.filter(
    (e) => e.kind === 'contact' && !e.passed && e.discId === birth.discId && e.tick > birth.tick,
  )[2]!;
  states.length = 0;
  sampleTracks(tracks, third.tick, states);
  expect(states.some((s) => s.braided)).toBe(false);
  expect(states.find((s) => s.id === survivor.id)?.finish).toBe(PURPLE_FINISH);
});

describe('lead-in fall', () => {
  const lead = { units: 230, ticks: 70 };
  it('starts the full distance above the entry point and arrives on it', () => {
    expect(leadInOffset(lead, 70, -38)).toBeCloseTo(-230);
    expect(leadInOffset(lead, 0, -38)).toBeCloseTo(0);
  });
  it('only ever moves down', () => {
    let last = -Infinity;
    for (let before = 70; before >= 0; before--) {
      const y = leadInOffset(lead, before, -38);
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
  });
});

describe('lead-in pre-roll', () => {
  const crit = simulateDrop({ cabinet, seed: 17, placements: new Map(), x: 270, crit: true });
  it('falls a top launch in from the drop track before its launch event', () => {
    const view = scene();
    const onEvent = vi.fn();
    const playback = createPlayback(view, cabinet);
    playback.start(crit, { onEvent, onFinish: vi.fn() }, undefined, 230);
    expect(onEvent).not.toHaveBeenCalled();
    expect(view.shown()).toHaveLength(1);
    expect(view.shown()[0]!.y).toBeLessThan(0);
  });
  it('dresses a loaded disc as it launches, and keeps the negadisc override', () => {
    for (const special of ['washer', 'loadedDie'] as const) {
      const loaded = simulateDrop({ cabinet, seed: 5, placements: new Map(), x: 200, special });
      const view = scene();
      const playback = createPlayback(view, cabinet);
      playback.start(loaded, { onEvent: vi.fn(), onFinish: vi.fn() }, undefined, 230);
      const falling = view.shown()[0]!;
      const track = loaded.tracks.find((t) => t.discId === 0)!;
      expect(falling.finish).toBeDefined();
      expect(falling.finish).toEqual(trackFinish(track, track.startTick));
      const nega = scene();
      const negaPlayback = createPlayback(nega, cabinet);
      negaPlayback.start(loaded, { onEvent: vi.fn(), onFinish: vi.fn() }, NEGA_FINISH, 230);
      expect(nega.shown()[0]!.finish).toBe(NEGA_FINISH);
    }
  });
  it('starts a drop with only bottom launches at once', () => {
    const bottom = crit.tracks.find((t) => t.faces[0] === 1)!;
    const onlyBottom = {
      ...crit,
      tracks: [bottom],
      ledger: crit.ledger.filter((e) => !('discId' in e) || e.discId === bottom.discId),
    };
    const view = scene();
    const onEvent = vi.fn();
    const playback = createPlayback(view, cabinet);
    playback.start(onlyBottom, { onEvent, onFinish: vi.fn() }, undefined, 230);
    expect(onEvent.mock.calls.some(([e]) => e.kind === 'launch')).toBe(true);
    expect(view.shown()).toHaveLength(1);
  });
});

describe('Euclid playback', () => {
  it('starts an excerpt on the real flight without emitting previous effects', () => {
    const view = scene();
    const excerpt = createPlayback(view, cabinet);
    const fromTick = drop.ledger.find((e) => e.kind === 'cross')!.tick;
    const events: LedgerEvent[] = [];
    const onFinish = vi.fn();
    excerpt.start(drop, { fromTick, onEvent: (e) => events.push(e), onFinish });
    expect(excerpt.tick()).toBe(fromTick);
    expect(events[0]?.tick).toBe(fromTick);
    expect(view.shown().length).toBeGreaterThan(0);
    excerpt.skip();
    expect(events).toEqual(drop.ledger.filter((e) => e.tick >= fromTick));
    expect(onFinish).toHaveBeenCalledOnce();
  });
  it('holds at the first teaching event even when a slow frame spans multiple hits', () => {
    const view = scene();
    const player = createPlayback(view, cabinet);
    const hits: number[] = [];
    const onFinish = vi.fn();
    player.start(drop, {
      onEvent(e) {
        if (e.kind !== 'contact') return;
        hits.push(e.tick);
        player.setSpeed(0);
      },
      onFinish,
    });
    player.update(10);
    player.update(10);
    expect(hits).toEqual([drop.ledger.find((e) => e.kind === 'contact')!.tick]);
    expect(player.tick()).toBe(hits[0]);
    const stopped = view.shown();
    const guide = createPlayback(view, cabinet);
    guide.start(drop, { onEvent: vi.fn(), onFinish: vi.fn() });
    player.redraw();
    expect(view.shown()).toEqual(stopped);
    expect(onFinish).not.toHaveBeenCalled();
    player.skip();
    expect(onFinish).toHaveBeenCalledOnce();
  });
});

it('offsets both ends of a Savant copy when previous drops still occupy the payout row', () => {
  const d = simulateDrop({
    cabinet,
    placements: new Map(),
    x: 270,
    seed: 2,
    relics: ['savantMagritte', 'savantEscher'],
  });
  const copies = d.ledger.filter((e) => e.kind === 'relic' && e.partnerId !== undefined);
  expect(copies).toHaveLength(2);
  for (const e of copies) {
    if (e.kind !== 'relic') throw Error('Missing Savant copy');
    expect(offsetDiscIds(e, 9)).toMatchObject({
      discId: e.discId + 9,
      partnerId: e.partnerId! + 9,
    });
  }
});
