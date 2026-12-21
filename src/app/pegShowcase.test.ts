import { describe, expect, it } from 'vitest';
import {
  PARTS,
  PHYSICS,
  STARTER_CABINET as cab,
  buildPegs,
  encodeRun,
  previewPegLaunch,
  socketsFor,
  startContract,
  step,
  type PartId,
  type StampId,
  type RunState,
} from '../core/index.ts';
import {
  SHOWCASE,
  SHOWCASE_BEATS,
  motifFitting,
  showcaseTimeline,
  type ShowcaseExample,
  type ShowcaseHost,
  type ShowcaseSearch,
  type ShowcaseTimeline,
  abilityCue,
  atSockets,
  exampleLine,
  findShowcaseExample,
  showcaseDrop,
  slicePlayable,
} from './pegShowcase.ts';
import { createPlayback } from '../render/playback.ts';
import { DISC_IDS, RELICS, isSavant, type LedgerEvent, type RelicId } from '../core/index.ts';

const PART_IDS = Object.keys(PARTS) as PartId[];
const pegs = buildPegs(cab);

/** A Workshop after clearing round one, with `part` waiting to be placed. */
function placing(part: PartId): RunState {
  const cleared = step(
    { ...startContract(7), stage: 3, roundScore: 3e9 },
    { type: 'launch', at: 500 },
  ).state;
  expect(cleared.phase).toBe('workshop');
  return {
    ...cleared,
    phase: 'placing',
    workshop: { ...cleared.workshop!, pending: { source: 'draft', part, price: 0 } },
  };
}

/** The first socket in reading order, from the middle row out, that takes the part. */
function socketFor(part: PartId): number {
  const middle = Math.floor(Math.max(...pegs.map((p) => p.row)) / 2);
  const order = [...pegs].sort(
    (a, b) => Math.abs(a.row - middle) - Math.abs(b.row - middle) || a.id - b.id,
  );
  return order.find((p) => socketsFor(cab, part, p.id)?.[0] === p.id)!.id;
}

describe('placement showcase example', () => {
  it.each(PART_IDS)('finds a preview drop that shows a newly placed %s', (part) => {
    const pegId = socketFor(part);
    const placed = step(placing(part), { type: 'place', pegId });
    expect(placed.rejected).toBeUndefined();
    const sockets = socketsFor(cab, part, pegId)!;
    const example = findShowcaseExample(placed.state, cab, part, sockets);
    expect(example, `${part} on ${pegId}`).not.toBeNull();
    const { drop, cue, fromTick, untilTick, special } = example!;
    expect(atSockets(cue, sockets)).toBe(true);
    if (special) expect(abilityCue(part, cue)).toBe(true);
    expect(drop.ledger).toContain(cue);
    expect(fromTick).toBeLessThanOrEqual(cue.tick);
    expect(untilTick).toBeGreaterThanOrEqual(cue.tick);
    expect(untilTick - fromTick).toBeLessThanOrEqual(
      Math.round((SHOWCASE.lead + SHOWCASE.follow) * PHYSICS.tickHz),
    );
    expect(exampleLine(cue).length).toBeGreaterThan(0);
    // No ride round the band in the middle of an example.
    expect(
      drop.ledger.some((e) => e.kind === 'cross' && e.tick >= fromTick && e.tick <= untilTick),
    ).toBe(false);
    // Played as the showcase plays it, at 60 fps: the cue fires and the playhead stops in time.
    const player = createPlayback({ sync() {} }, cab);
    const seen: LedgerEvent[] = [];
    player.setSpeed(1);
    player.start(drop, { fromTick, onEvent: (e) => seen.push(e), onFinish() {} });
    let frames = 0;
    while (player.isPlaying() && player.tick() < untilTick && frames++ < 600)
      player.update(slicePlayable(1 / 60, player.tick(), untilTick));
    expect(player.tick()).toBeGreaterThanOrEqual(untilTick);
    expect(player.tick()).toBeLessThan(untilTick + 1);
    expect(
      seen.some(
        (e) =>
          e.kind === cue.kind &&
          e.tick === cue.tick &&
          ('pegId' in e ? e.pegId : -1) === ('pegId' in cue ? cue.pegId : -1),
      ),
    ).toBe(true);
    expect(seen.length).toBe(
      drop.ledger.filter((e) => e.tick >= fromTick && e.tick <= untilTick).length,
    );
  });

  it('draws on the preview stream and leaves the run untouched', () => {
    const part: PartId = 'furnace';
    const pegId = socketFor(part);
    const run = step(placing(part), { type: 'place', pegId }).state;
    const saved = encodeRun(run);
    const example = findShowcaseExample(run, cab, part, [pegId])!;
    expect(encodeRun(run)).toBe(saved);
    // The drop is exactly the preview launch it names.
    expect(example.sample).toBeGreaterThanOrEqual(SHOWCASE.firstSample);
    expect(example.sample).toBeLessThan(SHOWCASE.firstSample + SHOWCASE.samples);
    expect(showcaseDrop(run, cab, example.at, example.sample)).toEqual(example.drop);
    // With the chip's path, so the board can draw it.
    expect(example.drop.tracks.length).toBeGreaterThan(0);
    expect(example.drop.tracks[0]!.xs.length).toBeGreaterThan(example.untilTick - example.fromTick);
  });

  it('shows a plain PLONK among the pegs alone: no gallery cards, Savants or special chip', () => {
    const part: PartId = 'furnace';
    const run = step(placing(part), { type: 'place', pegId: 0 }).state;
    expect(run.placements.length).toBeGreaterThan(1);
    const kit: RelicId[] = [
      ...(Object.keys(RELICS) as RelicId[]).filter(isSavant),
      'twinHopper',
      'brassResonance',
      'polarityPolish',
      'sympatheticBins',
      'rowLedger',
      'columnLedger',
    ];
    const equipped: RunState = { ...run, relics: kit, loadedDisc: DISC_IDS[0]! };
    const plain = findShowcaseExample(run, cab, part, [0])!;
    const example = findShowcaseExample(equipped, cab, part, [0])!;
    expect(example).toEqual(plain);
    expect(example.drop.ledger.some((e) => e.kind === 'relic')).toBe(false);
    // The run's own launch with the same kit plays its cards: that is what the example leaves out.
    const live = step(equipped, { type: 'leaveWorkshop' }).state;
    expect(
      previewPegLaunch(live, example.at, example.sample)!.ledger.some((e) => e.kind === 'relic'),
    ).toBe(true);
  });

  it('plays the slice to its end at 60 fps and never reaches the crossing after it', () => {
    // Seed 7, a Furnace at socket 0: the slice ends the tick before the drop crosses the seam. A
    // 60 fps frame moves the playhead two ticks, so an unclamped frame can land on the crossing.
    const part: PartId = 'furnace';
    const run = step(placing(part), { type: 'place', pegId: 0 }).state;
    const example = findShowcaseExample(run, cab, part, [0])!;
    const crossing = example.drop.ledger.find(
      (e): e is Extract<LedgerEvent, { kind: 'cross' }> =>
        e.kind === 'cross' && e.tick > example.untilTick,
    );
    expect(crossing?.tick).toBe(example.untilTick + 1);
    const seen: LedgerEvent[] = [];
    let drawn: readonly { readonly face: 0 | 1 }[] = [];
    const player = createPlayback(
      {
        sync(states) {
          drawn = states;
        },
      },
      cab,
    );
    player.setSpeed(1);
    player.start(example.drop, {
      fromTick: example.fromTick,
      onEvent: (e) => seen.push(e),
      onFinish() {},
    });
    let frames = 0;
    while (player.isPlaying() && player.tick() < example.untilTick && frames++ < 600) {
      player.update(slicePlayable(1 / 60, player.tick(), example.untilTick));
    }
    expect(player.tick()).toBeGreaterThanOrEqual(example.untilTick);
    expect(player.tick()).toBeLessThan(example.untilTick + 1);
    expect(seen.some((e) => e.kind === 'cross')).toBe(false);
    // Still drawn on its own side of the seam, in its own colour: the crossing has not happened.
    expect(drawn.map((chip) => chip.face)).toEqual([crossing!.face === 0 ? 1 : 0]);
    expect(seen.some((e) => e.tick === example.cue.tick && e.kind === example.cue.kind)).toBe(true);
    expect(seen.filter((e) => e.tick === example.untilTick).length).toBe(
      example.drop.ledger.filter((e) => e.tick === example.untilTick).length,
    );
  });

  it('names what the cue paid', () => {
    expect(
      exampleLine({
        kind: 'contact',
        tick: 1,
        discId: 0,
        pegId: 3,
        part: 'furnace',
        face: 1,
        ops: [{ kind: 'addMult', milli: 600 }],
        cash: 2,
      } as never),
    ).toBe('Red hit · +0.60 mult · +$2');
  });
});

describe('previewing the installed motif', () => {
  it('restores both final sockets even on an early exit or a restart during removal', () => {
    const before = new Map<number, StampId>([
      [2, 'fractal'],
      [4, 'minimalist'],
    ]);
    const after = new Map(before).set(2, 'euclidean').set(3, 'euclidean');
    let visible: ReadonlyMap<number, StampId> = after;
    const progress = new Map<number, number>();
    const fitting = motifFitting(
      {
        setStamps(stamps) {
          visible = stamps;
        },
        fitMotif(id, value) {
          progress.set(id, value);
        },
      },
      [2, 3],
      before,
      after,
    );
    fitting.open();
    expect(visible).toBe(before);
    fitting.finish();
    expect(visible).toBe(after);
    fitting.open();
    fitting.fit(0.1);
    expect(progress.get(2)).toBeLessThan(1);
    expect(visible.get(2)).toBe('fractal');
    fitting.open();
    expect(progress.get(2)).toBe(1);
    fitting.fit(0.6);
    expect(visible).toBe(after);
    expect(progress.get(2)).toBeGreaterThan(0);
    expect(progress.get(2)).toBeLessThan(1);
    fitting.finish();
    expect([...progress]).toEqual([
      [2, 1],
      [3, 1],
    ]);
    expect([...before]).toEqual([
      [2, 'fractal'],
      [4, 'minimalist'],
    ]);
    expect([...after]).toEqual([
      [2, 'euclidean'],
      [4, 'minimalist'],
      [3, 'euclidean'],
    ]);
  });
});

describe('placement showcase timeline', () => {
  function host(playable = true) {
    const calls: string[] = [];
    let remaining = 0;
    const h: ShowcaseHost = {
      open: () => calls.push('open'),
      feature: () => calls.push('feature'),
      play: () => {
        calls.push('play');
        remaining = 1;
        return playable;
      },
      step: (dt) => (remaining -= dt) <= 0,
      reveal: () => calls.push('reveal'),
      close: (now) => calls.push(now ? 'close now' : 'close'),
    };
    return { h, calls };
  }
  const example = {} as ShowcaseExample;
  const found = (afterFrames: number): ShowcaseSearch => {
    let n = 0;
    return { advance: () => ++n >= afterFrames, result: () => example };
  };
  const run = (t: ShowcaseTimeline, seconds: number) => {
    for (let s = 0; s < seconds; s += 1 / 60) t.update(1 / 60);
  };

  it('plays the same slice at half speed and waits indefinitely for Next', () => {
    const { h, calls } = host();
    const t = showcaseTimeline(h, found(4), () => false);
    expect(calls).toEqual(['open']);
    run(t, SHOWCASE_BEATS.focus + 0.05);
    expect(t.phase()).toBe('feature');
    run(t, SHOWCASE_BEATS.feature);
    expect(t.phase()).toBe('example');
    run(t, 1.5);
    expect(t.phase()).toBe('example');
    run(t, 0.6);
    expect(t.phase()).toBe('hold');
    run(t, 60);
    expect(t.active()).toBe(true);
    t.next();
    expect(calls).toEqual(['open', 'feature', 'play', 'close']);
    expect(t.active()).toBe(false);
  });

  it('runs one search drop per frame and waits for the search before the example', () => {
    const { h, calls } = host();
    let frames = 0;
    const slow: ShowcaseSearch = { advance: () => ++frames >= 200, result: () => example };
    const t = showcaseTimeline(h, slow, () => false);
    run(t, SHOWCASE_BEATS.focus + SHOWCASE_BEATS.feature + 0.5);
    expect(t.phase()).toBe('feature');
    expect(frames).toBeLessThan(200);
    run(t, 2);
    expect(calls).toContain('play');
  });

  it('names the example instead of playing it under reduced motion', () => {
    const { h, calls } = host();
    const t = showcaseTimeline(h, found(1), () => true);
    run(t, SHOWCASE_BEATS.focus + SHOWCASE_BEATS.feature + 0.05);
    expect(calls).toEqual(['open', 'feature', 'reveal']);
    run(t, 60);
    expect(t.phase()).toBe('hold');
    t.next();
    expect(calls.at(-1)).toBe('close');
  });

  it('falls back to naming it when the board cannot play it, and holds the plate alone without one', () => {
    const blocked = host(false);
    const t = showcaseTimeline(blocked.h, found(1), () => false);
    run(t, SHOWCASE_BEATS.focus + SHOWCASE_BEATS.feature + 0.05);
    expect(blocked.calls).toEqual(['open', 'feature', 'play', 'reveal']);
    const none = host();
    const empty: ShowcaseSearch = { advance: () => true, result: () => null };
    const u = showcaseTimeline(none.h, empty, () => false);
    run(u, SHOWCASE_BEATS.focus + SHOWCASE_BEATS.feature + 60);
    expect(none.calls).toEqual(['open', 'feature']);
    expect(u.phase()).toBe('hold');
  });

  it('keeps one search and one answer through restarts before, during and after playback', () => {
    const { h, calls } = host();
    let advances = 0;
    let reads = 0;
    const search = {
      advance: () => ++advances === 5,
      result: () => {
        reads++;
        return example;
      },
    };
    const t = showcaseTimeline(h, search, () => false);
    t.update(0.1);
    t.replonk();
    run(t, 3);
    expect(t.phase()).toBe('example');
    t.replonk();
    run(t, 6);
    expect(t.phase()).toBe('hold');
    t.replonk();
    run(t, 6);
    expect([advances, reads]).toEqual([5, 1]);
    expect(calls.filter((c) => c === 'play')).toHaveLength(3);
    t.next();
    t.replonk();
    expect(t.phase()).toBe('done');
    expect(calls.at(-1)).toBe('close');
  });

  it('fits the new motif again on Replonk and shows only the finished pose under reduced motion', () => {
    const poses: number[] = [];
    let still = false;
    const t = showcaseTimeline({ ...host().h, fit: (p) => poses.push(p) }, null, () => still);
    t.update(SHOWCASE_BEATS.focus);
    t.update(SHOWCASE_BEATS.feature / 2);
    t.update(SHOWCASE_BEATS.feature / 2);
    expect(poses).toEqual([0, 0.5, 1]);
    t.replonk();
    t.update(SHOWCASE_BEATS.focus);
    expect(poses.at(-1)).toBe(0);
    still = true;
    t.replonk();
    run(t, 6);
    expect(poses).toEqual([0, 0.5, 1, 0, 1]);
    expect(t.phase()).toBe('hold');
  });

  it('advances early on Next and tears down at once on leaving, exactly once', () => {
    const a = host();
    const t = showcaseTimeline(a.h, found(1), () => false);
    run(t, 0.3);
    t.next();
    t.next();
    run(t, 3);
    expect(a.calls).toEqual(['open', 'close']);
    const b = host();
    const u = showcaseTimeline(b.h, null, () => false);
    u.cancel();
    u.next();
    expect(b.calls).toEqual(['open', 'close now']);
  });
});
