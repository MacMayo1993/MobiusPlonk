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
import { SHOWCASE } from './pegShowcase.ts';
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

  it('reads every example exactly as the whole drop would', () => {
    for (const id of RELIC_IDS) {
      const example = examples.get(id);
      if (!example) continue;
      const whole = readouts(id, example.untilTick, false).shown;
      const sliced = readouts(id, example.untilTick, true);
      expect(sliced.shown, id).toEqual(whole);
      expect(sliced.litBefore, id).toBe(0);
    }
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
