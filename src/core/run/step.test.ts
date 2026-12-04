import { describe, expect, it } from 'vitest';
import { buildPegs, edgeSockets, STARTER_CABINET } from '../cabinet.ts';
import { DRAFT, ECONOMY, ROUNDS } from '../content/contract.ts';
import { PARTS } from '../content/parts.ts';
import { RELICS } from '../content/relics.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { draftOffers, shopStock } from './offers.ts';
import { nextEndlessQuota, roundInfo, startContract, type RunState } from './state.ts';
import { step, type Command } from './step.ts';

const run = (state: RunState, ...commands: Command[]): RunState =>
  commands.reduce((s, command) => {
    const result = step(s, command);
    if (result.rejected) throw new Error(`${command.type}: ${result.rejected}`);
    return result.state;
  }, state);

/** Launch until the round ends one way or another. */
function playRound(state: RunState): RunState {
  let s = state;
  while (s.phase === 'aiming') s = run(s, { type: 'launch' });
  return s;
}

/** A Contract that has just cleared round one (searching seeds deterministically). */
function clearedRoundOne(): RunState {
  for (let seed = 1; seed < 200; seed++) {
    const s = playRound(startContract(seed, 0));
    if (s.phase === 'workshop') return s;
  }
  throw new Error('No seed cleared round one');
}

describe('startContract', () => {
  it('starts with the starter parts, five drops and four cash', () => {
    const s = startContract(9);
    expect(s.phase).toBe('aiming');
    expect(s.dropsLeft).toBe(ECONOMY.dropsPerRound);
    expect(s.cash).toBe(ECONOMY.startingCash);
    expect(s.placements.map((p) => p.part).sort()).toEqual(['furnace', 'mint']);
  });
});

describe('launch', () => {
  it('is deterministic for the same seed and commands', () => {
    const a = run(
      startContract(31),
      { type: 'launch' },
      { type: 'selectChute', chute: 5 },
      {
        type: 'launch',
      },
    );
    const b = run(
      startContract(31),
      { type: 'launch' },
      { type: 'selectChute', chute: 5 },
      {
        type: 'launch',
      },
    );
    expect(a).toEqual(b);
    expect(a.dropsLeft).toBe(ECONOMY.dropsPerRound - 2);
    expect(a.stats.drops).toBe(2);
  });

  it('adds the payout to the round score and the drop cash to the wallet', () => {
    // Round five: one drop cannot clear it, so no workshop pay lands in the wallet.
    const before: RunState = { ...startContract(5), round: 5 };
    const { state, drop } = step(before, { type: 'launch' });
    expect(state.roundScore).toBe(drop!.settlement.payout);
    expect(state.cash).toBe(before.cash + drop!.cashEarned);
  });

  it('opens the workshop on a clear and pays four plus one per unused drop', () => {
    const s = clearedRoundOne();
    const w = s.workshop!;
    expect(w.nextRound).toBe(2);
    expect(w.pay).toBe(ECONOMY.clearCash + s.dropsLeft * ECONOMY.cashPerUnusedDrop);
    expect(new Set(w.draft).size).toBe(ECONOMY.draftChoices);
    expect(w.shopRelics).toHaveLength(ECONOMY.shopRelics);
    expect(s.roundsCleared).toBe(1);
  });

  it('loses the Contract when the last drop misses the quota', () => {
    const s: RunState = { ...startContract(3), round: 5, dropsLeft: 1, placements: [] };
    const result = step(s, { type: 'launch' });
    expect(result.outcome).toBe('lost');
    expect(result.state.phase).toBe('lost');
  });

  it('wins on beating round five, then continues into Endless', () => {
    const s: RunState = { ...startContract(3), round: 5, roundScore: ROUNDS[4]!.quota - 1 };
    const won = step(s, { type: 'launch' });
    expect(won.outcome).toBe('won');
    expect(won.state.won).toBe(true);
    const endless = run(won.state, { type: 'continueEndless' }, { type: 'leaveWorkshop' });
    expect(endless.round).toBe(6);
    expect(roundInfo(6)).toMatchObject({ endless: true, quota: 16150, name: 'Endless 1' });
  });

  it('launches two discs on the last drop with the Twin Hopper', () => {
    const s: RunState = { ...startContract(8), relics: ['twinHopper'], dropsLeft: 1, round: 5 };
    expect(step(s, { type: 'launch' }).drop!.stats.discs).toBeGreaterThanOrEqual(2);
    expect(step({ ...s, dropsLeft: 2 }, { type: 'launch' }).drop!.stats.discs).toBe(1);
  });

  it('is rejected outside aiming', () => {
    const s = clearedRoundOne();
    expect(step(s, { type: 'launch' }).rejected).toBeDefined();
  });
});

describe('workshop', () => {
  it('places a drafted part for free and only once', () => {
    const s = clearedRoundOne();
    const picked = run(s, { type: 'pickDraft', index: 0 });
    expect(picked.phase).toBe('placing');
    const empty = buildPegs(STARTER_CABINET).find(
      (peg) => !s.placements.some((p) => p.pegId === peg.id) && peg.col > 0 && peg.col < 5,
    )!;
    const placed = run(picked, { type: 'place', pegId: empty.id });
    expect(placed.phase).toBe('workshop');
    expect(placed.cash).toBe(s.cash);
    expect(placed.workshop!.draftTaken).toBe(true);
    expect(step(placed, { type: 'pickDraft', index: 1 }).rejected).toBeDefined();
  });

  it('charges for a shop part only when it is placed, and cancelling costs nothing', () => {
    const s: RunState = { ...clearedRoundOne(), cash: 20 };
    const part = s.workshop!.shopPart!;
    const buying = run(s, { type: 'buyPart' });
    expect(run(buying, { type: 'cancelPlacement' })).toEqual(s);
    const target = part === 'stitchPair' ? edgeSockets(STARTER_CABINET, 3)![0].id : 30;
    const placed = run(buying, { type: 'place', pegId: target });
    expect(placed.cash).toBe(20 - PARTS[part].price);
    expect(placed.workshop!.shopPart).toBeNull();
  });

  it('sells relics once, rerolls for three cash, and never restocks an owned relic', () => {
    const s: RunState = { ...clearedRoundOne(), cash: 40 };
    const relic = s.workshop!.shopRelics[0]!;
    const bought = run(s, { type: 'buyRelic', index: 0 });
    expect(bought.relics).toEqual([relic]);
    expect(bought.cash).toBe(40 - RELICS[relic].price);
    const rerolled = run(bought, { type: 'reroll' });
    expect(rerolled.cash).toBe(bought.cash - ECONOMY.rerollCost);
    expect(rerolled.workshop!.shopRelics).not.toContain(relic);
    expect(rerolled.workshop!.draft).toEqual(s.workshop!.draft);
    expect(step({ ...rerolled, cash: 2 }, { type: 'reroll' }).rejected).toBeDefined();
  });

  it('undoes placements and purchases in order', () => {
    const s: RunState = { ...clearedRoundOne(), cash: 40 };
    const after = run(
      s,
      { type: 'pickDraft', index: 0 },
      { type: 'place', pegId: 20 },
      { type: 'buyRelic', index: 0 },
    );
    const once = run(after, { type: 'undo' });
    expect(once.relics).toEqual([]);
    expect(once.cash).toBe(40);
    const twice = run(once, { type: 'undo' });
    expect(twice.placements).toEqual(s.placements);
    expect(twice.workshop!.draftTaken).toBe(false);
    expect(step(twice, { type: 'undo' }).rejected).toBeDefined();
  });

  it('installs a Stitch Pair on both edge sockets of a row and removes it as a whole', () => {
    const base = clearedRoundOne();
    const s: RunState = {
      ...base,
      phase: 'placing',
      workshop: { ...base.workshop!, pending: { source: 'draft', part: 'stitchPair', price: 0 } },
    };
    const [left, right] = edgeSockets(STARTER_CABINET, 1)!;
    expect(step(s, { type: 'place', pegId: left.id + 1 }).rejected).toBeDefined();
    const stitched = run(s, { type: 'place', pegId: right.id });
    const parts = new Map(stitched.placements.map((p) => [p.pegId, p.part]));
    expect(parts.get(left.id)).toBe('stitchPair');
    expect(parts.get(right.id)).toBe('stitchPair');
    const replaced = run(
      {
        ...stitched,
        phase: 'placing',
        workshop: { ...stitched.workshop!, pending: { source: 'shop', part: 'mint', price: 0 } },
      },
      { type: 'place', pegId: left.id },
    );
    const after = new Map(replaced.placements.map((p) => [p.pegId, p.part]));
    expect(after.get(left.id)).toBe('mint');
    expect(after.has(right.id)).toBe(false);
  });

  it('starts the next round with the Extra Token drop', () => {
    const s: RunState = { ...clearedRoundOne(), relics: ['extraToken'] };
    const next = run(s, { type: 'leaveWorkshop' });
    expect(next).toMatchObject({ phase: 'aiming', round: 2, roundScore: 0, dropIndex: 0 });
    expect(next.dropsLeft).toBe(ECONOMY.dropsPerRound + 1);
  });
});

describe('offers', () => {
  it('always offers a routing part in the first standard workshop', () => {
    for (let seed = 0; seed < 300; seed++) {
      const draft = draftOffers(seed, DRAFT.routingRound, []);
      expect(new Set(draft).size).toBe(3);
      expect(draft.some((p) => (DRAFT.routing as readonly string[]).includes(p))).toBe(true);
    }
  });

  it('offers physical routing before the audit round when the board has none', () => {
    for (let seed = 0; seed < 300; seed++) {
      const draft = draftOffers(seed, DRAFT.physicalRoutingRound, []);
      expect(draft.some((p) => (DRAFT.physicalRouting as readonly string[]).includes(p))).toBe(
        true,
      );
    }
  });

  it('keeps the shop independent of the draft and stable for a seed', () => {
    expect(shopStock(4, 3, 1, [])).toEqual(shopStock(4, 3, 1, []));
    expect(shopStock(4, 3, 1, []).relics).toHaveLength(2);
  });
});

describe('Endless quotas', () => {
  it('grow by 2.15 and round to the nearest 50', () => {
    expect(nextEndlessQuota(7500)).toBe(16150);
    expect(nextEndlessQuota(16150)).toBe(34700);
  });
});

describe('saves', () => {
  it('round-trip a run in the workshop', () => {
    const s = run(clearedRoundOne(), { type: 'pickDraft', index: 1 });
    expect(decodeRun(encodeRun(s))).toEqual(s);
  });

  it('reject junk, other schemas and unknown content', () => {
    const good = JSON.parse(encodeRun(startContract(2)));
    expect(decodeRun('not json')).toBeNull();
    expect(decodeRun(JSON.stringify({ ...good, schema: 99 }))).toBeNull();
    expect(
      decodeRun(JSON.stringify({ ...good, run: { ...good.run, relics: ['goldenGoose'] } })),
    ).toBeNull();
    expect(
      decodeRun(
        JSON.stringify({
          ...good,
          run: { ...good.run, placements: [{ pegId: 999, part: 'mint' }] },
        }),
      ),
    ).toBeNull();
    expect(decodeRun(encodeRun(startContract(2)))).toEqual(startContract(2));
  });

  it('reject inherited names posing as content ids', () => {
    const good = JSON.parse(encodeRun(startContract(2)));
    const withRun = (patch: object): string =>
      JSON.stringify({ ...good, run: { ...good.run, ...patch } });
    expect(decodeRun(withRun({ relics: ['constructor'] }))).toBeNull();
    expect(decodeRun(withRun({ placements: [{ pegId: 3, part: 'toString' }] }))).toBeNull();
  });

  it('keep a real undo history and reject malformed snapshots', () => {
    const s = run(
      { ...clearedRoundOne(), cash: 40 },
      { type: 'pickDraft', index: 0 },
      { type: 'place', pegId: 20 },
      { type: 'buyRelic', index: 0 },
    );
    expect(s.workshop!.undo).toHaveLength(2);
    const restored = decodeRun(encodeRun(s));
    expect(restored).toEqual(s);
    expect(run(restored!, { type: 'undo' }, { type: 'undo' }).placements).toEqual(
      run(s, { type: 'undo' }, { type: 'undo' }).placements,
    );

    const good = JSON.parse(encodeRun(s));
    const [first] = good.run.workshop.undo;
    const withUndo = (undo: unknown[]): string =>
      JSON.stringify({ ...good, run: { ...good.run, workshop: { ...good.run.workshop, undo } } });
    expect(decodeRun(withUndo([{}]))).toBeNull();
    expect(decodeRun(withUndo([{ ...first, cash: -1 }]))).toBeNull();
    expect(decodeRun(withUndo([{ ...first, placements: undefined }]))).toBeNull();
    expect(decodeRun(withUndo([{ ...first, relics: ['goldenGoose'] }]))).toBeNull();
    expect(decodeRun(withUndo([{ ...first, shopPart: 'constructor' }]))).toBeNull();
    expect(
      decodeRun(withUndo([{ ...first, placements: [{ pegId: 999, part: 'mint' }] }])),
    ).toBeNull();
    expect(decodeRun(withUndo([first]))).not.toBeNull();
  });
});
