import { describe, expect, it } from 'vitest';
import {
  DISC_IDS,
  PHYSICS,
  RELICS,
  STARTER_CABINET as cab,
  buildPegs,
  encodeRun,
  isSavant,
  startContract,
  step,
  type LedgerEvent,
  type PartId,
  type RelicId,
  type RunState,
} from '../core/index.ts';
import { escherReturned, liveCards } from './liveCards.ts';
import { createPlayback, type Playback } from '../render/playback.ts';
import { SHOWCASE, slicePlayable, type ShowcaseExample } from './pegShowcase.ts';
import {
  findRelicExample,
  nextDropState,
  relicCue,
  relicLine,
  relicShowcaseDrop,
  relicStage,
  showsInMotion,
} from './relicShowcase.ts';

const RELIC_IDS = Object.keys(RELICS) as RelicId[];
const pegs = buildPegs(cab);
const pegAt = (row: number, col: number) => pegs.find((p) => p.row === row && p.col === col)!.id;

/** The Workshop after clearing round one, on a board with four parts. */
function workshop(): RunState {
  const cleared = step(
    { ...startContract(7), stage: 3, roundScore: 3e9 },
    { type: 'launch', at: 500 },
  ).state;
  expect(cleared.phase).toBe('workshop');
  const parts: [number, PartId][] = [
    [pegAt(2, 2), 'furnace'],
    [pegAt(3, 1), 'chainBell'],
    [pegAt(1, 3), 'mint'],
    [pegAt(4, 3), 'glassPeg'],
  ];
  return { ...cleared, placements: parts.map(([pegId, part]) => ({ pegId, part })) };
}
const took = (id: RelicId, run = workshop()): RunState => ({ ...run, relics: [...run.relics, id] });

/** Cards that work in the Workshop or on the meter: nothing in a drop to show. */
const WORKSHOP_CARDS: readonly RelicId[] = [
  'extraToken',
  'steadyHand',
  'gildedNotch',
  'layaway',
  'pawnShop',
];

describe('new card showcase example', () => {
  const examples = new Map(RELIC_IDS.map((id) => [id, findRelicExample(took(id), cab, id)]));

  it('finds the card at work for most cards', () => {
    const shown = RELIC_IDS.filter((id) => examples.get(id)?.special);
    expect(shown.length).toBeGreaterThanOrEqual(60);
    for (const id of shown) {
      const { drop, cue, fromTick, untilTick } = examples.get(id)!;
      expect(relicCue(id, cue), id).toBe(true);
      expect(drop.ledger).toContain(cue);
      expect(fromTick).toBeLessThanOrEqual(cue.tick);
      expect(untilTick).toBeGreaterThanOrEqual(cue.tick);
      expect(untilTick - fromTick).toBeLessThanOrEqual(
        Math.round((SHOWCASE.lead + SHOWCASE.follow) * PHYSICS.tickHz),
      );
    }
  });

  it('shows a card that moves chips even when it never answers an event', () => {
    for (const id of RELIC_IDS.filter(showsInMotion)) expect(examples.get(id), id).not.toBeNull();
  });

  it('has no example for a card that works in the Workshop or on the meter', () => {
    for (const id of WORKSHOP_CARDS) expect(examples.get(id), id).toBeNull();
  });

  it('replays the example exactly from its launch and sample', () => {
    const id: RelicId = 'brassResonance';
    const run = took(id);
    const example = examples.get(id)!;
    expect(relicShowcaseDrop(nextDropState(run), cab, id, example.at, example.sample)).toEqual(
      example.drop,
    );
    expect(example.drop.tracks.length).toBeGreaterThan(0);
  });

  /** The gallery readouts as the showcase drives them: reset, catch up, then play the slice. */
  function readouts(id: RelicId, upTo: number, catchUp: boolean) {
    const example = examples.get(id)!;
    const next = nextDropState(took(id));
    const shown = new Map<RelicId, string>();
    const lit: RelicId[] = [];
    const cards = liveCards(
      (relic, text) => shown.set(relic, text),
      (relic) => lit.push(relic),
    );
    const { ledger } = example.drop;
    cards.reset(next, relicStage(id).gallery ? next.relics : [id]);
    const from = catchUp ? example.fromTick : 0;
    if (catchUp) cards.catchUp(ledger, from, cab.bins.length);
    const litBefore = lit.length;
    for (const e of ledger)
      if (e.tick >= from && e.tick <= upTo)
        cards.event(e, cab.bins.length, escherReturned(ledger, e));
    return { shown, litBefore, lit };
  }

  it('counts the drop before the slice into the card readouts, without lighting a frame', () => {
    const id: RelicId = 'brassResonance';
    const { cue, fromTick, drop } = examples.get(id)!;
    const before = drop.ledger.filter((e) => e.kind === 'contact' && e.tick < fromTick).length;
    expect(before).toBeGreaterThan(0);
    const played = readouts(id, cue.tick, true);
    // The six-hit bonus fires on the sixth hit: the frame must read it, not the slice's share.
    expect(played.shown.get(id)).toBe('6/6');
    expect(played.litBefore).toBe(0);
    expect(played.lit).toContain(id);
  });

  /**
   * Play `example` as the card showcase does: reset and catch up the readouts, start at the slice,
   * then 60 fps frames held to the slice's end. What the frames read, lit and heard on the way.
   */
  function playExample(id: RelicId, example: ShowcaseExample, player: Playback) {
    const next = nextDropState(took(id));
    const { drop, cue, fromTick, untilTick } = example;
    const shown = new Map<RelicId, string>();
    const lit: RelicId[] = [];
    const cards = liveCards(
      (relic, text) => shown.set(relic, text),
      (relic) => lit.push(relic),
      player.ledgerId,
    );
    cards.reset(next, relicStage(id).gallery ? next.relics : [id]);
    cards.catchUp(drop.ledger, fromTick, cab.bins.length);
    const litBefore = lit.length;
    const seen: LedgerEvent[] = [];
    let revealed = false;
    let closed = false;
    player.setSpeed(1);
    player.start(drop, {
      fromTick,
      onEvent(e) {
        if (closed) return;
        seen.push(e);
        cards.event(e, cab.bins.length, escherReturned(drop.ledger, e, player.displayedId));
        if (
          e.kind === cue.kind &&
          e.tick === cue.tick &&
          (example.special
            ? relicCue(id, e)
            : ('pegId' in e ? e.pegId : -1) === ('pegId' in cue ? cue.pegId : -1))
        )
          revealed = true;
      },
      onFinish() {},
    });
    let frames = 0;
    while (player.isPlaying() && player.tick() < untilTick && frames++ < 600) {
      player.update(slicePlayable(1 / 60, player.tick(), untilTick));
      cards.tick(player.tick());
    }
    const tick = player.tick();
    closed = true;
    player.skip();
    return { shown: new Map(shown), litBefore, lit, seen, revealed, tick };
  }

  it('plays every example to its end at 60 fps, its cue answered and its readouts whole', () => {
    // One player for both rounds: the second plays with the shifted ids of a later drop.
    const player = createPlayback({ sync() {} }, cab);
    let played = 0;
    for (const id of RELIC_IDS) {
      const example = examples.get(id);
      if (!example) continue;
      const { drop, cue, fromTick, untilTick } = example;
      const first = playExample(id, example, player);
      const again = playExample(id, example, player);
      expect(player.displayedId(0)).toBeGreaterThan(0);
      for (const run of [first, again]) {
        expect(run.revealed, id).toBe(true);
        expect(run.tick, id).toBeGreaterThanOrEqual(untilTick);
        expect(run.tick, id).toBeLessThan(untilTick + 1);
        expect(run.seen.length, id).toBe(
          drop.ledger.filter((e) => e.tick >= fromTick && e.tick <= untilTick).length,
        );
        // A crossing only on the cue's own tick, where the card answers it.
        expect(
          run.seen.filter((e) => e.kind === 'cross' && e.tick !== cue.tick),
          id,
        ).toEqual([]);
        expect(run.litBefore, id).toBe(0);
        if (example.special) expect(run.lit, id).toContain(id);
      }
      expect(again.shown, id).toEqual(first.shown);
      // The frames read as the whole drop would at that point.
      const whole = new Map<RelicId, string>();
      const cards = liveCards(
        (relic, text) => whole.set(relic, text),
        () => {},
      );
      const next = nextDropState(took(id));
      cards.reset(next, relicStage(id).gallery ? next.relics : [id]);
      for (const e of drop.ledger)
        if (e.tick <= untilTick) cards.event(e, cab.bins.length, escherReturned(drop.ledger, e));
      cards.tick(first.tick);
      expect(first.shown, id).toEqual(whole);
      played++;
    }
    expect(played).toBeGreaterThanOrEqual(66);
  });

  it("numbers Hot Potato's holder by the drop's own chips on a level's later drops", () => {
    const id: RelicId = 'hotPotato';
    const { drop } = examples.get(id)!;
    const holders = drop.ledger
      .filter((e) => e.kind === 'relic' && e.relic === id && e.structural)
      .map((e) => 'P' + (('discId' in e ? e.discId : -1) + 1));
    expect(holders.length).toBeGreaterThan(0);
    const player = createPlayback({ sync() {} }, cab);
    const shown: string[] = [];
    const cards = liveCards(
      (relic, text) => {
        if (relic === id && text.startsWith('P')) shown.push(text);
      },
      () => {},
      player.ledgerId,
    );
    // Two drops in one level: the second's chips are drawn, and its events carry, shifted ids.
    for (let i = 0; i < 2; i++) {
      shown.length = 0;
      cards.reset(nextDropState(took(id)), [id]);
      player.start(drop, { onEvent: (e) => cards.event(e, cab.bins.length), onFinish() {} });
      player.skip();
      expect(shown, 'drop ' + i).toEqual(holders);
    }
    expect(player.displayedId(0)).toBeGreaterThan(0);
  });

  it('leaves the run untouched', () => {
    const run = took('twistedRibbon');
    const before = encodeRun(run);
    findRelicExample(run, cab, 'twistedRibbon');
    expect(encodeRun(run)).toBe(before);
  });

  it('plays the card alone: no other card, Savant or special chip answers', () => {
    const id: RelicId = 'brassResonance';
    const savants = RELIC_IDS.filter(isSavant);
    const kit: RunState = {
      ...workshop(),
      relics: [...savants, 'twinHopper', 'polarityPolish', 'sympatheticBins', 'rowLedger'],
      loadedDisc: DISC_IDS[0]!,
    };
    const loaded = findRelicExample(took(id, kit), cab, id)!;
    expect(loaded.drop).toEqual(examples.get(id)!.drop);
    const others = loaded.drop.ledger.filter(
      (e) =>
        (e.kind === 'relic' && e.relic !== id) ||
        ('credits' in e && e.credits?.some((c) => c.relic !== id)),
    );
    expect(others).toEqual([]);
  });

  it('hangs the whole gallery for a card that answers its neighbours', () => {
    const run = took('hinge', { ...workshop(), relics: ['frontispiece', 'polarityPolish'] });
    const example = findRelicExample(run, cab, 'hinge');
    expect(example?.special).toBe(true);
    expect(relicCue('hinge', example!.cue)).toBe(true);
  });

  it('stages what a card needs, and says so', () => {
    expect(relicStage('twinHopper')).toMatchObject({ discs: 2, lastDrop: true });
    expect(relicStage('hotPotato')).toMatchObject({ discs: 2, note: 'Two PLONKS in flight' });
    expect(relicStage('goldNotchMitosis')).toMatchObject({ crit: true });
    expect(relicStage('turnabout')).toMatchObject({ hazards: true });
    expect(relicStage('brassResonance')).toMatchObject({ discs: 1, note: null });
  });

  it('names what the card did', () => {
    const fired = {
      kind: 'relic',
      relic: 'brassResonance',
      ops: [{ kind: 'addMult', milli: 800 }],
      cash: 0,
      tick: 40,
      discId: 0,
    } as unknown as LedgerEvent;
    expect(relicLine('brassResonance', fired)).toBe('+0.80 mult');
    const landing = {
      kind: 'bin',
      ops: [],
      cash: 0,
      credits: [
        { index: 0, relic: 'polarityPolish', op: { kind: 'mulMult', factorMilli: 1250 } },
        { index: 1, relic: 'rowLedger', op: { kind: 'addChips', chips: 4 } },
      ],
    } as unknown as LedgerEvent;
    expect(relicLine('polarityPolish', landing)).toBe('On a landing · ×1.25 mult');
  });
});
