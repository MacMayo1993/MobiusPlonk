import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cabinetById,
  encodeRun,
  lockedCards,
  startContract,
  TOP_RUNG,
  type RunState,
} from '../core/index.ts';
import { createController } from './controller.ts';
import { createMintController } from './mintController.ts';
import { RUN_SAVE_KEY } from './saveRecovery.ts';
import { endModel } from './models.ts';
import { afterDrop, EMPTY_RECORDS, loadRecords, saveRecords, type Records } from './records.ts';
import { cardNames, earnedBetween, nextCards, readyNext, rewardFor } from './unlocks.ts';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const run = (extra: Partial<RunState> = {}): RunState => ({
  ...startContract(1, cabinetById('klein')),
  locked: lockedCards(EMPTY_RECORDS),
  ...extra,
});

describe('earning cards', () => {
  it('earns a level card on the drop that clears it, not on reaching the next level', () => {
    const before = afterDrop(EMPTY_RECORDS, run({ round: 2, roundsCleared: 1 }), 0, false);
    expect(before.cleared).toBe(1);
    const after = afterDrop(before, run({ round: 2, roundsCleared: 2 }), 0, false);
    const cards = earnedBetween(before, after);
    expect(cards.toSorted()).toEqual(['polarityPolish', 'turnstile', 'washer']);
    expect(cardNames(cards)).toBe('Turnstile, Washer and Polarity Polish');
    expect(readyNext(run(), after).toSorted()).toEqual(cards.toSorted());
  });

  it('credits play from before cards were earned', () => {
    const old: Partial<Records> = { ...EMPTY_RECORDS, bestRound: 6 };
    delete (old as { cleared?: number }).cleared;
    store.set('mobius-plonk/records/v2', JSON.stringify(old));
    expect(loadRecords().cleared).toBe(5);
    store.set('mobius-plonk/records/v2', JSON.stringify({ ...old, bestRound: 10, wins: 2 }));
    expect(loadRecords()).toMatchObject({ cleared: 10, ladder: { starter: 1 } });
    expect(lockedCards(loadRecords())).not.toContain('wormholePair');
    expect(lockedCards(loadRecords())).toHaveLength(17);
    // The first finale was round 5; anything past it was Endless.
    store.clear();
    store.set('mobius-plonk/records/v1', JSON.stringify({ ...old, bestRound: 7, wins: 1 }));
    expect(loadRecords()).toMatchObject({ bestRound: 12, cleared: 11 });
    saveRecords({ ...EMPTY_RECORDS, cleared: 3 });
    expect(loadRecords().cleared).toBe(3);
  });

  it('points at the closest cards: levels, then this board, then another', () => {
    expect(nextCards({ cleared: 3, ladder: {} }, 'klein')).toEqual({
      how: 'Clear Level 4.',
      ids: ['vaneMagnet', 'antipodeLauncher'],
    });
    const past = { cleared: 10, ladder: { klein: 1 } };
    expect(nextCards(past, 'klein')).toEqual({ how: 'Win step 2 on Klein.', ids: ['binEcho'] });
    const kleinDone = { cleared: 10, ladder: { klein: TOP_RUNG } };
    expect(nextCards(kleinDone, 'klein')!.how).toBe('Win step 1 on Möbius.');
    const all = { starter: TOP_RUNG, cylinder: TOP_RUNG, klein: TOP_RUNG };
    expect(nextCards({ cleared: 10, ladder: all }, 'klein')).toBeNull();
    expect(rewardFor(past, 'klein', 1)).toBeNull();
    expect(rewardFor(past, 'klein', 6)).toBe('savantEscher');
  });

  it('shows new cards at the end of a run, or the next ones after a loss without any', () => {
    const lost = run({ phase: 'lost', round: 3, roundsCleared: 2 });
    expect(endModel(lost, null, '', { cleared: 2, ladder: {} }).cards).toMatchObject({
      label: 'New for your next run',
    });
    const early = run({ phase: 'lost' });
    expect(endModel(early, null, '', EMPTY_RECORDS).cards).toMatchObject({
      label: 'Next · Clear Level 2.',
    });
    const won = run({ phase: 'won', won: true, round: 10, roundsCleared: 10 });
    const model = endModel(won, null, '', { cleared: 10, ladder: { klein: 1 } });
    // The win's own card first, then the higher levels.
    expect(model.cards!.ids.slice(0, 2)).toEqual(['kleinLoop', 'blackHole']);
    expect(model.cards!.ids).toHaveLength(13);
    expect(model.ladder!.text).toContain('Earns Bin Echo.');
  });

  it('starts a run on what is earned, keeps that list, and opens the cards in the next run', () => {
    saveRecords({ ...EMPTY_RECORDS, cleared: 1 });
    const first = createController(createMintController(() => 17));
    const begun = first.start(13);
    expect(begun.locked).toEqual(lockedCards(EMPTY_RECORDS));

    // One drop from clearing level 2.
    const near = {
      ...begun,
      round: 2,
      roundsCleared: 1,
      stage: 3 as const,
      dropsLeft: 1,
      roundScore: 1e6,
    };
    store.set(`mobius-plonk/${RUN_SAVE_KEY}`, encodeRun(near));
    const game = createController(createMintController(() => 17));
    expect(game.resume()).toEqual(near);
    const result = game.dispatch({ type: 'launch', at: 460 });
    expect(result.state.phase).toBe('workshop');
    expect(result.newCards!.toSorted()).toEqual(['polarityPolish', 'turnstile', 'washer']);
    expect(result.state.locked).toEqual(begun.locked);

    // Retry passes the old list back; a new game reads the records again.
    expect(game.start(13, undefined, undefined, undefined, begun.locked).locked).toEqual(
      begun.locked,
    );
    expect(game.start(14).locked).toHaveLength(27);
    // Nothing locked leaves the field out, so the run deals as it always has.
    expect('locked' in game.start(15, undefined, undefined, undefined, [])).toBe(false);
  });
});
