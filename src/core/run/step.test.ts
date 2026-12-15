import { describe, expect, it } from 'vitest';
import { buildPegs, edgeSockets, STARTER_CABINET } from '../cabinet.ts';
import { DRAFT, ECONOMY, ROUNDS, STAGES, stageQuota, sealsForRound } from '../content/contract.ts';
import { PARTS } from '../content/parts.ts';
import { RELICS } from '../content/relics.ts';
import { STAMPS } from '../content/stamps.ts';
import { AIM } from '../content/aim.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { meterFor, meterPosition, meterX, zoneAt, type MeterZoneKind } from './aim.ts';
import { draftOffers, shopOffers, shopPartPrice, shopStock } from './offers.ts';
import { bossFor, nextEndlessQuota, roundInfo, startContract, type RunState } from './state.ts';
import { step, type Command } from './step.ts';

const run = (state: RunState, ...commands: Command[]): RunState =>
  commands.reduce((s, command) => {
    const result = step(s, command);
    if (result.rejected) throw new Error(`${command.type}: ${result.rejected}`);
    return result.state;
  }, state);

/** A stop on the next drop's meter in a zone of this kind (null: outside every zone). */
function stopIn(state: RunState, kind: MeterZoneKind | null): number {
  const meter = meterFor(state);
  if (kind) return meter.zones.find((z) => z.kind === kind)!.from;
  for (let at = 0; at <= AIM.span; at++) if (zoneAt(meter, at) === null) return at;
  throw new Error('The meter is all zones');
}

const plain = (state: RunState): Command => ({ type: 'launch', at: stopIn(state, null) });

/** Launch outside the meter's zones until the round ends one way or another. */
function playRound(state: RunState): RunState {
  let s = state;
  while (s.phase === 'aiming') s = run(s, plain(s));
  return s;
}

/** A Contract that has just cleared round one (searching seeds deterministically). */
function clearedRoundOne(): RunState {
  for (let seed = 1; seed < 200; seed++) {
    const s = playRound(startContract(seed));
    if (s.phase === 'workshop') return s;
  }
  throw new Error('No seed cleared round one');
}

it('saves Galton center landings between launches and resets the count at the next quota', () => {
  const state: RunState = {
    ...startContract(13),
    round: 10,
    relics: ['savantGalton'],
    placements: [],
    galtonCenterChips: 2,
  };
  const first = step(state, plain(state));
  expect(first.outcome).toBe('continue');
  const count = first.drop!.ledger.filter(
    (e) => e.kind === 'bin' && (e.bin === 2 || e.bin === 3),
  ).length;
  const resumed = decodeRun(encodeRun(first.state))!;
  expect(resumed.galtonCenterChips).toBe(2 + count);
  const closing = {
    ...resumed,
    roundScore: stageQuota(roundInfo(10, 13).quota, 10, 1, state.extraSockets) - 1,
  };
  const second = step(closing, plain(closing));
  expect(second.outcome).toBe('stage');
  expect(second.state.galtonCenterChips).toBe(0);
  expect(
    second.drop!.ledger.filter((e) => e.kind === 'relic' && e.relic === 'savantGalton'),
  ).toHaveLength(1);
});

describe('the six gallery slots', () => {
  const cards = [
    'savantMiro',
    'brassResonance',
    'extraToken',
    'savantDali',
    'steadyHand',
    'savantEuclid',
  ] as const;
  function full(): RunState {
    const base = clearedRoundOne();
    return {
      ...base,
      cash: 90,
      relics: cards,
      relicRanks: { brassResonance: 2 },
      workshop: {
        ...base.workshop!,
        purchases: 0,
        shopOffers: [{ kind: 'relic', relic: 'savantGalton' }],
        shopRelics: ['savantGalton'],
      },
    };
  }
  it.each(['buyShopOffer', 'buyRelic'] as const)(
    'requires a free slot through %s and undoes sale and replacement separately',
    (type) => {
      const state = full();
      const buy = { type, index: 0 };
      expect(step(state, buy)).toMatchObject({ state, rejected: 'Gallery full' });
      const sold = run(state, { type: 'sellRelic', relic: 'brassResonance' });
      expect(sold.cash).toBe(93);
      expect(sold.relicRanks?.brassResonance).toBeUndefined();
      expect(sold.workshop?.purchases).toBe(0);
      expect(step(sold, { type: 'sellRelic', relic: 'brassResonance' }).state).toBe(sold);
      const next = run(sold, buy);
      expect(next.relics).toEqual([
        ...cards.filter((id) => id !== 'brassResonance'),
        'savantGalton',
      ]);
      const restored = run(decodeRun(encodeRun(next))!, { type: 'undo' }, { type: 'undo' });
      expect(restored.relics).toEqual(cards);
      expect(restored.cash).toBe(state.cash);
      expect(restored.relicRanks).toEqual(state.relicRanks);
    },
  );
  it('credits a Savant sale only in the shop, even after both picks are used', () => {
    const state = full();
    const sell = { type: 'sellRelic', relic: 'savantEuclid' } as const;
    const complete = { ...state, workshop: { ...state.workshop!, purchases: 2 } };
    const sold = run(complete, sell);
    expect(sold.cash).toBe(complete.cash + Math.floor(RELICS.savantEuclid.price / 2));
    expect(sold.workshop?.purchases).toBe(2);
    const aiming = run(state, { type: 'leaveWorkshop' });
    expect(step(aiming, sell).state).toBe(aiming);
  });
  it('credits previously hidden cards once, including when an older shop action is undone', () => {
    const state = full();
    const oversized: RunState = {
      ...state,
      relics: [...cards, 'savantGalton'],
      relicRanks: { ...state.relicRanks, savantGalton: 3 },
    };
    const saved = run(oversized, { type: 'sellRelic', relic: 'steadyHand' });
    const restored = run(decodeRun(encodeRun(saved))!, { type: 'undo' });
    const refund = Math.floor(RELICS.savantGalton.price / 2);
    expect(restored.relics).toEqual(cards);
    expect(restored.cash).toBe(90 + refund);
    expect(restored.relicRanks).toEqual(state.relicRanks);
    const aiming: RunState = { ...oversized, phase: 'aiming', workshop: null };
    const loaded = decodeRun(encodeRun(aiming))!;
    expect(loaded.relics).toEqual(cards);
    expect(decodeRun(encodeRun(loaded))?.cash).toBe(90 + refund);
  });
});

describe('editing installed pegs', () => {
  it('moves charge and rank with a part, leaves the stamp on the socket, and supports undo', () => {
    const base = clearedRoundOne();
    const state: RunState = {
      ...base,
      placements: [{ pegId: 0, part: 'tallyPeg', rank: 1 }],
      stamps: [{ pegId: 0, stamp: 'euclidean' }],
      hazards: [{ pegId: 1, hazard: 'rustPeg' }],
      boardMemory: { ...base.boardMemory!, pegs: { 0: 25 } },
    };
    const edit = { type: 'editPeg', pegId: 0, part: 'tallyPeg', rank: 1 } as const;
    expect(step(state, { ...edit, to: 1 }).state).toBe(state);
    const moved = run(state, { ...edit, to: 2 });
    expect(moved.placements).toEqual([{ pegId: 2, part: 'tallyPeg', rank: 1 }]);
    expect(moved.boardMemory?.pegs).toEqual({ 2: 25 });
    expect(moved.stamps).toEqual(state.stamps);
    const removed = run(moved, { ...edit, pegId: 2 });
    expect(removed.placements).toEqual([]);
    expect(removed.boardMemory?.pegs).toEqual({});
    const restored = run(removed, { type: 'undo' }, { type: 'undo' });
    expect(restored.placements).toEqual(state.placements);
    expect(restored.boardMemory).toEqual(state.boardMemory);
  });
  it('charges one price for a paired upgrade between drops', () => {
    const state: RunState = {
      ...startContract(5),
      cash: 10,
      placements: [
        { pegId: 0, part: 'wormholePair' },
        { pegId: 6, part: 'wormholePair' },
      ],
    };
    const next = run(state, { type: 'upgradePart', pegId: 6 });
    expect(next.cash).toBe(6);
    expect(next.placements.map((p) => p.rank)).toEqual([1, 1]);
    expect(next.dropsLeft).toBe(state.dropsLeft);
  });
});

describe('startContract', () => {
  it('starts with the starter parts, two Preview drops and four cash', () => {
    const s = startContract(9);
    expect(s.phase).toBe('aiming');
    expect(s.dropsLeft).toBe(STAGES[1].drops);
    expect(s.cash).toBe(ECONOMY.startingCash);
    expect(s.placements.map((p) => p.part).sort()).toEqual(['furnace', 'mint']);
  });
});

describe('workshop card upgrades', () => {
  it('migrates the live cards and undo history from the six-purchase ladder', () => {
    const before: RunState = {
      ...clearedRoundOne(),
      cash: 30,
      placements: [{ pegId: 0, part: 'mint', rank: 5 }],
      stamps: [{ pegId: 0, stamp: 'euclidean', rank: 4 }],
      relics: ['steadyHand'],
      relicRanks: { steadyHand: 3 },
      loadedDisc: 'deadeye',
      discRank: 1,
    };
    const after = run(before, { type: 'upgradeCard', ability: 'deadeye', rank: 1 });
    const file = JSON.parse(encodeRun(after));
    file.rulesVersion = '0.25.0';
    file.run.discRank = 6;
    delete file.run.discRanks; // Legacy saves only stored the equipped rank.
    const saved = decodeRun(JSON.stringify(file))!;
    expect(saved.discRank).toBe(3);
    const undone = run(saved, { type: 'undo' });
    expect([
      undone.placements[0]?.rank,
      undone.stamps?.[0]?.rank,
      undone.relicRanks?.steadyHand,
      undone.discRank,
    ]).toEqual([2, 2, 2, 1]);
    expect(decodeRun(encodeRun(saved))).toEqual(saved);
  });
  it('levels only the chosen copy, survives reload, and resets on same-socket replacement', () => {
    const base = clearedRoundOne();
    const state: RunState = {
      ...base,
      cash: 50,
      placements: [
        { pegId: 0, part: 'mint', rank: 2 },
        { pegId: 1, part: 'mint' },
      ],
      workshop: { ...base.workshop!, draft: ['mint'], draftTaken: false },
    };
    const powered = run(state, { type: 'upgradePart', pegId: 0 });
    expect(powered.placements.map((p) => p.rank ?? 0)).toEqual([3, 0]);
    expect(powered.cash).toBe(39);
    expect(
      step(powered, { type: 'upgradeCard', ability: 'mint', pegId: 0, rank: 3 }).rejected,
    ).toBeTruthy();
    const placed = run(
      decodeRun(encodeRun(powered))!,
      { type: 'pickDraft', index: 0 },
      { type: 'place', pegId: 0 },
    );
    expect(placed.placements.every((p) => !p.rank)).toBe(true);
    const undone = run(placed, { type: 'undo' }, { type: 'undo' });
    expect(undone.cash).toBe(50);
    expect(undone.placements).toEqual(state.placements);
  });
  it('upgrades the installed peg, gallery card and loaded disc while preserving their motifs', () => {
    const base: RunState = {
      ...clearedRoundOne(),
      cash: 30,
      loadedDisc: 'deadeye',
      placements: [{ part: 'mint', pegId: 0 }],
      stamps: [{ pegId: 0, stamp: 'euclidean', rank: 1 }],
      relics: ['steadyHand'],
      cardStamps: { steadyHand: 'surreal' },
    };
    for (const cmd of [
      { type: 'upgradeCard', ability: 'euclidean', pegId: 0, rank: 1 },
      { type: 'upgradeCard', ability: 'surreal', rank: 0 },
      { type: 'upgradeCard', ability: 'flywheel', rank: 0 },
    ] as const) {
      const result = step(base, cmd);
      expect(result.rejected).toBeTruthy();
      expect(result.state).toBe(base);
    }
    const bought = run(
      base,
      { type: 'upgradeCard', ability: 'mint', pegId: 0, rank: 0 },
      { type: 'upgradeCard', ability: 'steadyHand', rank: 0 },
      { type: 'upgradeCard', ability: 'deadeye', rank: 0 },
    );
    const saved = decodeRun(encodeRun(bought))!;
    expect(saved.cash).toBe(22);
    expect(saved.placements[0]!.rank).toBe(1);
    expect(saved.stamps).toEqual(base.stamps);
    expect(saved.cardStamps).toEqual(base.cardStamps);
    expect(saved.relicRanks?.steadyHand).toBe(1);
    expect(saved.discRank).toBe(1);
    expect(run(saved, { type: 'leaveWorkshop' }, { type: 'launch', at: 500 }).discRank).toBe(0);
  });
});
describe('launch', () => {
  it('is deterministic for the same seed and commands', () => {
    const commands: Command[] = [
      { type: 'launch', at: 120 },
      { type: 'launch', at: 870 },
    ];
    const a = run(startContract(27), ...commands);
    const b = run(startContract(27), ...commands);
    expect(a).toEqual(b);
    expect(a.stage).toBe(2);
    expect(a.dropsLeft).toBe(STAGES[2].drops);
    expect(a.stats.drops).toBe(2);
  });

  it('drops where the meter stopped', () => {
    const s = startContract(4);
    const x = (at: number): number => {
      const first = step(s, { type: 'launch', at }).drop!.ledger[0]!;
      return first.kind === 'launch' ? first.x : NaN;
    };
    const left = STARTER_CABINET.railLeft + AIM.inset;
    expect(x(0)).toBeCloseTo(left);
    expect(x(AIM.span)).toBeCloseTo(STARTER_CABINET.railRight - AIM.inset);
    // Off the line clamps to it; fractions truncate.
    expect(x(-50)).toBe(x(0));
    expect(x(4000)).toBe(x(AIM.span));
    expect(step(s, { type: 'launch', at: 300.9 }).aim!.at).toBe(300);
    expect(step(s, { type: 'launch', at: NaN }).rejected).toBeDefined();
  });

  it('adds the payout to the round score and the drop cash to the wallet', () => {
    // Round five: one drop cannot clear it, so no workshop pay lands in the wallet.
    const before: RunState = { ...startContract(5), round: 5 };
    const { state, drop, aim } = step(before, plain(before));
    expect(aim!.zone).toBeNull();
    expect(state.roundScore).toBe(drop!.settlement.payout);
    expect(state.cash).toBe(before.cash + drop!.cashEarned);
  });

  it('adds a disc on a crit', () => {
    const s: RunState = { ...startContract(6), round: 7 };
    const crit = step(s, { type: 'launch', at: stopIn(s, 'crit') });
    expect(crit.aim!.zone).toBe('crit');
    const launched = crit.drop!.ledger.filter((e) => e.kind === 'launch');
    expect(launched).toHaveLength(2);
    const x = meterX(STARTER_CABINET, crit.aim!.at);
    expect(launched).toMatchObject([
      { tick: 0, x, face: 0, critPair: true },
      { tick: 0, x, face: 1, critPair: true },
    ]);
    expect(launched.every((e) => !e.dive)).toBe(true);
    expect(crit.state.roundScore).toBe(crit.drop!.settlement.payout);
  });

  it('has the rail-edge Non-Orientable Zones and crit notch on every round, Endless included', () => {
    const s = startContract(6);
    for (let round = 1; round <= ROUNDS.length + 2; round++) {
      for (const dropIndex of [0, 3]) {
        const zones = meterFor({ ...s, round, dropIndex }).zones;
        expect(zones.map((z) => z.kind)).toEqual(['void', 'crit', 'void']);
      }
    }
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
    const result = step(s, plain(s));
    expect(result.outcome).toBe('lost');
    expect(result.state.phase).toBe('lost');
    expect(result.seals).toBeUndefined();
  });

  it('opens nine workshops, wins on round ten, then opens Endless 1', () => {
    let s = startContract(3);
    expect(ROUNDS).toHaveLength(10);
    for (let round = 1; round <= 10; round++) {
      expect(s.round).toBe(round);
      for (const stage of [1, 2] as const) {
        expect(s.stage).toBe(stage);
        const target = stageQuota(roundInfo(round, s.seed).quota, round, stage);
        const advanced = step({ ...s, roundScore: target }, plain(s));
        expect(advanced.outcome).toBe('stage');
        expect(advanced.seals).toBeUndefined();
        s = advanced.state;
        expect(s.roundScore).toBe(0);
        expect(decodeRun(encodeRun(s))).toEqual(s);
      }
      s = { ...s, roundScore: stageQuota(roundInfo(round, s.seed).quota, round, 3) };
      const cleared = step(s, plain(s));
      expect(cleared.outcome).toBe(round === 10 ? 'won' : 'cleared');
      expect(cleared.state.roundsCleared).toBe(round);
      expect(cleared.seals).toBe(sealsForRound(round));
      if (round === 10) {
        s = run(cleared.state, { type: 'continueEndless' });
      } else {
        expect(step(cleared.state, { type: 'continueEndless' }).rejected).toBeDefined();
        s = cleared.state;
      }
      s = run(s, { type: 'leaveWorkshop' });
    }
    expect(s.round).toBe(11);
    const endless = step(
      { ...s, stage: 3, roundScore: stageQuota(roundInfo(11, s.seed).quota, 11, 3) },
      plain(s),
    );
    expect(endless.seals).toBe(sealsForRound(11));
    expect(roundInfo(11, s.seed)).toMatchObject({ endless: true, quota: 79550, name: 'Endless 1' });
  });

  it('launches two discs on the last drop with the Twin Hopper, three on a crit', () => {
    const s: RunState = { ...startContract(8), relics: ['twinHopper'], dropsLeft: 1, round: 5 };
    expect(step(s, plain(s)).drop!.stats.discs).toBeGreaterThanOrEqual(2);
    const early = { ...s, dropsLeft: 2 };
    expect(step(early, plain(early)).drop!.stats.discs).toBe(1);
    const crit = step(s, { type: 'launch', at: stopIn(s, 'crit') }).drop!;
    expect(crit.ledger.filter((e) => e.kind === 'launch')).toHaveLength(3);
  });

  it('is rejected outside aiming', () => {
    const s = clearedRoundOne();
    expect(step(s, { type: 'launch', at: 500 }).rejected).toBeDefined();
  });
});

describe('Contract stages', () => {
  it('keeps the three budgets and raises each target across all ten levels', () => {
    const stages = [1, 2, 3] as const;
    expect(stages.map((s) => STAGES[s].drops)).toEqual([2, 3, 4]);
    const targets = ROUNDS.map(({ quota }, i) =>
      stages.map((stage) => stageQuota(quota, i + 1, stage)),
    );
    expect(targets[0]).toEqual([420, 840, 1400]);
    expect(targets[4]).toEqual([2970, 5940, 9900]);
    expect(targets[9]).toEqual([19092, 38184, 63640]);
    for (const [i, row] of targets.entries()) {
      expect(row[0]).toBeLessThan(row[1]!);
      expect(row[1]).toBeLessThan(row[2]!);
      if (i)
        for (const [j, value] of row.entries()) expect(value).toBeGreaterThan(targets[i - 1]![j]!);
    }
  });

  it('keeps the old Endless goal until an unstaged round ends', () => {
    const base = roundInfo(11, 13).quota;
    expect(stageQuota(base, 11)).toBe(53750);
    expect(stageQuota(base, 11, 3)).toBe(136826);
  });

  it('locks Mint pressure to the starting sockets and caps it at four times the starter target', () => {
    const board = buildPegs(STARTER_CABINET)
      .slice(0, 12)
      .map((peg) => ({ pegId: peg.id, part: 'mint' as const }));
    const s = startContract(7, STARTER_CABINET, board);
    expect(s.extraSockets).toBe(10);
    expect(stageQuota(500, 1, 3, s.extraSockets)).toBe(1250);
    expect(stageQuota(500, 1, 3, 54)).toBe(2000);
    const raised = step({ ...s, roundScore: 10_000 }, plain(s)).state;
    expect(raised).toMatchObject({
      stage: 2,
      extraSockets: 10,
      roundScore: 0,
      roundsCleared: 0,
      dropIndex: 1,
      workshop: null,
    });
    expect(raised.stats.drops).toBe(1);
  });

  it('limits only the extra Mint cost when a packed starting board reaches the final boss', () => {
    const goals = (extraSockets: number) =>
      ([1, 2, 3] as const).map((stage) => stageQuota(ROUNDS[9]!.quota, 10, stage, extraSockets));
    expect(goals(1)).toEqual([21956, 43912, 73186]);
    expect(goals(2)).toEqual([24820, 49639, 82732]);
    // Socket 12 hits the ceiling. The 24-peg audit board has 22 extra sockets.
    expect(goals(11)).toEqual([50594, 101188, 168646]);
    expect(goals(12)).toEqual([52392, 104784, 174640]);
    expect(goals(22)).toEqual(goals(12));
  });

  it('finishes an in-progress legacy round on its saved quota before entering staged play', () => {
    const legacy = JSON.parse(encodeRun(startContract(7)));
    delete legacy.run.stage;
    delete legacy.run.extraSockets;
    legacy.run.roundScore = 500;
    const saved = decodeRun(JSON.stringify(legacy))!;
    const cleared = step(saved, plain(saved));
    expect(cleared.outcome).toBe('cleared');
    const next = run(cleared.state, { type: 'leaveWorkshop' });
    expect(next).toMatchObject({ round: 2, stage: 1, roundScore: 0, dropsLeft: 2 });
  });

  it('counts purchases across rerolls and reloads, uncapped, and charges for installation only on placement', () => {
    const base = clearedRoundOne();
    const rich = { ...base, cash: 1000 };
    const before = run(rich, { type: 'buyPart' }, { type: 'cancelPlacement' });
    expect(before.workshop!.purchases).toBe(0);
    const once = run(before, { type: 'buyPart' }, { type: 'place', pegId: 0 }, { type: 'reroll' });
    expect(once.workshop!.purchases).toBe(1);
    const restored = decodeRun(encodeRun(once))!;
    const spent = run(restored, { type: 'buyRelic', index: 0 });
    expect(step(spent, { type: 'buyStamp', index: 0 }).rejected).toBeUndefined();
    expect(run(spent, { type: 'pickDraft', index: 0 }).phase).toBe('placing');
    expect(run(spent, { type: 'undo' }).workshop!.purchases).toBe(1);
  });
});

describe('drop meter', () => {
  it('lays out each drop from its own stream', () => {
    const s = startContract(12);
    expect(meterFor(s)).toEqual(meterFor(startContract(12)));
    const zones = meterFor(s).zones;
    expect(zones.filter((z) => z.kind === 'crit')).toHaveLength(1);
    expect(zones.filter((z) => z.kind === 'red')).toHaveLength(AIM.redZones[0]);
    expect(meterFor({ ...s, dropIndex: 1 }).zones).not.toEqual(zones);
    // Rerolling the shop or taking cash never moves the zones.
    expect(meterFor({ ...s, cash: 99 }).zones).toEqual(zones);
  });

  it('keeps zones apart and on the line', () => {
    for (let seed = 0; seed < 300; seed++) {
      const zones = meterFor({ ...startContract(seed), round: ROUNDS.length + 1 }).zones;
      expect(zones.filter((z) => z.kind === 'red')).toHaveLength(AIM.endlessRedZones);
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i]!;
        expect(z.from).toBeGreaterThanOrEqual(0);
        expect(z.to).toBeLessThanOrEqual(AIM.span);
        const next = zones[i + 1];
        if (next) expect(next.from - z.to).toBeGreaterThanOrEqual(AIM.gap);
      }
    }
  });

  it('is changed by relics and High Tension', () => {
    const s = startContract(12);
    const width = (state: RunState): number => {
      const crit = meterFor(state).zones.find((z) => z.kind === 'crit')!;
      return crit.to - crit.from;
    };
    expect(width(s)).toBe(AIM.critWidth);
    expect(width({ ...s, relics: ['gildedNotch'] })).toBe(2 * AIM.critWidth);
    expect(meterFor(s).sweepMs).toBe(AIM.sweepMs);
    expect(meterFor({ ...s, relics: ['steadyHand'] }).sweepMs).toBeGreaterThan(AIM.sweepMs);
    expect(meterFor({ ...s, round: 3 }).sweepMs).toBeLessThan(AIM.sweepMs);
  });

  it('sweeps from the left rail to the right and back', () => {
    expect(meterPosition(0, 1000)).toBe(0);
    expect(meterPosition(500, 1000)).toBe(AIM.span / 2);
    expect(meterPosition(1000, 1000)).toBe(AIM.span);
    expect(meterPosition(1500, 1000)).toBe(AIM.span / 2);
    expect(meterPosition(2000, 1000)).toBe(0);
    expect(meterPosition(5250, 1000)).toBe(meterPosition(1250, 1000));
  });
});

describe('workshop', () => {
  it('keeps a claimed free peg pack spent across rerolls and a reload', () => {
    const s = { ...clearedRoundOne(), cash: 40 };
    const picked = run(s, { type: 'pickDraft', index: 0 });
    expect(picked.phase).toBe('placing');
    const empty = buildPegs(STARTER_CABINET).find(
      (peg) => !s.placements.some((p) => p.pegId === peg.id) && peg.col > 0 && peg.col < 5,
    )!;
    const placed = run(picked, { type: 'place', pegId: empty.id });
    expect(placed.phase).toBe('workshop');
    expect(placed.cash).toBe(s.cash);
    expect(placed.workshop!.draftTaken).toBe(true);
    const rerolled = run(placed, { type: 'reroll' }, { type: 'reroll' });
    const resumed = decodeRun(encodeRun(rerolled))!;
    expect(resumed.workshop!.draftTaken).toBe(true);
    expect(step(resumed, { type: 'pickDraft', index: 1 }).rejected).toBeDefined();
    expect(resumed.placements).toEqual(placed.placements);
    expect(step(resumed, { type: 'undo' }).rejected).toBeDefined();
    const nextRound = run(resumed, { type: 'leaveWorkshop' });
    const nextShop = run({ ...nextRound, stage: 3, roundScore: 1_000_000 }, plain(nextRound));
    expect(nextShop.phase).toBe('workshop');
    expect(run(nextShop, { type: 'pickDraft', index: 0 }).phase).toBe('placing');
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
    // An unclaimed pack can still be rerolled before picking.
    expect(rerolled.workshop!.draft).not.toEqual(s.workshop!.draft);
    expect(rerolled.workshop!.draftTaken).toBe(false);
    expect(run(rerolled, { type: 'pickDraft', index: 0 }).phase).toBe('placing');
    const rerolledAgain = run(rerolled, { type: 'reroll' });
    expect(rerolledAgain.cash).toBe(rerolled.cash - (ECONOMY.rerollCost + 1));
    expect(step({ ...rerolled, cash: 3 }, { type: 'reroll' }).rejected).toBeDefined();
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
    expect(next.dropsLeft).toBe(STAGES[1].drops + 1);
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

  it.each([5, 10])('offers physical routing before an Auditor round %i', (round) => {
    for (let seed = 0; seed < 300; seed++) {
      if (bossFor(seed, round) !== 'auditor') continue;
      const draft = draftOffers(seed, round, []);
      expect(draft.some((p) => (DRAFT.physicalRouting as readonly string[]).includes(p))).toBe(
        true,
      );
    }
  });

  it('keeps the shop independent of the draft and stable for a seed', () => {
    expect(shopStock(4, 3, 1, [])).toEqual(shopStock(4, 3, 1, []));
    expect(shopStock(4, 3, 1, []).relics).toHaveLength(2);
  });

  it('offers the Strap only for an exposed Rift and Lodestone only with parts on either shelf', () => {
    for (const legacy of [true, false]) {
      const offers = (level: number, placements: RunState['placements'] = []) =>
        Array.from({ length: 640 }, (_, seed) => {
          const board = { ...startContract(seed), placements };
          return legacy
            ? shopStock(seed, level, 0, ['bookends'], board).relics
            : shopOffers(seed, level, 0, ['bookends'], board).flatMap((o) =>
                o.kind === 'relic' ? [o.relic] : [],
              );
        }).flat();
      expect(offers(8)).not.toContain('groundingStrap');
      expect(offers(9)).toContain('groundingStrap');
      expect(offers(9, [{ pegId: 52, part: 'quotientPeg' }])).not.toContain('groundingStrap');
      expect(offers(2)).not.toContain('lodestone');
      expect(offers(2, [{ pegId: 2, part: 'mint' }])).toContain('lodestone');
      expect(offers(2)).not.toContain('bookends');
    }
  });

  it('unifies parts, relics and stamps with stamps rarest and attaches editions to some parts', () => {
    const counts = { part: 0, disc: 0, relic: 0, stamp: 0, stampedParts: 0 };
    for (let seed = 0; seed < 400; seed++) {
      const shelf = shopOffers(seed, 2, 0, ['bookends']);
      expect(shelf).toHaveLength(ECONOMY.shopSlots);
      const discs = shelf.filter((offer) => offer.kind === 'disc');
      expect(discs).toHaveLength(ECONOMY.shopDiscSlots);
      expect(new Set(discs.map((offer) => offer.disc)).size).toBe(discs.length);
      for (const offer of shelf) {
        counts[offer.kind]++;
        if (offer.kind === 'relic') expect(offer.relic).not.toBe('bookends');
        if (offer.kind === 'part' && offer.stamp) counts.stampedParts++;
      }
    }
    expect(counts.stamp).toBeGreaterThan(0);
    expect(counts.stamp).toBeLessThan(counts.relic);
    expect(counts.relic).toBeLessThan(counts.part);
    expect(counts.disc).toBe(0); // PLONKS come in PLONK Packs now.
    expect(counts.stampedParts).toBeGreaterThan(0);
    expect(counts.stampedParts).toBeLessThan(counts.part);
  });
});

describe('unified shop purchases', () => {
  it('installs a pre-stamped shop part with its attached seal, saves cleanly, and undoes both', () => {
    const base = clearedRoundOne();
    const s: RunState = {
      ...base,
      cash: 40,
      workshop: {
        ...base.workshop!,
        shopOffers: [
          { kind: 'part', part: 'mint', stamp: 'fractal' },
          { kind: 'relic', relic: 'extraToken' },
          { kind: 'disc', disc: 'flywheel' },
          { kind: 'stamp', stamp: 'euclidean' },
          { kind: 'part', part: 'chainBell' },
          { kind: 'disc', disc: 'washer' },
        ],
      },
    };
    const expectedPrice = shopPartPrice('mint', 'fractal');
    expect(expectedPrice).toBe(PARTS.mint.price + Math.ceil(STAMPS.fractal.price / 2));

    const bought = run(s, { type: 'buyShopOffer', index: 0 });
    expect(bought.phase).toBe('placing');
    expect(decodeRun(encodeRun(bought))).toEqual(bought);

    const placed = run(bought, { type: 'place', pegId: 20 });
    expect(placed.phase).toBe('workshop');
    expect(placed.cash).toBe(40 - expectedPrice);
    expect(placed.workshop!.shopOffers![0]).toBeNull();
    expect(placed.placements.some((p) => p.pegId === 20 && p.part === 'mint')).toBe(true);
    expect((placed.stamps ?? []).some((st) => st.pegId === 20 && st.stamp === 'fractal')).toBe(
      true,
    );
    expect(decodeRun(encodeRun(placed))).toEqual(placed);

    const undone = run(placed, { type: 'undo' });
    expect(undone.cash).toBe(40);
    expect(undone.placements).toEqual(s.placements);
    expect(undone.stamps ?? []).toEqual(s.stamps ?? []);
    expect(undone.workshop!.shopOffers![0]).toEqual({
      kind: 'part',
      part: 'mint',
      stamp: 'fractal',
    });

    // Buy relic, disc, and standalone stamp through buyShopOffer.
    const withRelicAndDisc = run(
      undone,
      { type: 'buyShopOffer', index: 1 },
      { type: 'buyShopOffer', index: 2 },
    );
    expect(withRelicAndDisc.relics).toContain('extraToken');
    expect(withRelicAndDisc.discRack).toEqual(['flywheel']);
    expect(withRelicAndDisc.workshop!.shopOffers![1]).toBeNull();
    expect(withRelicAndDisc.workshop!.shopOffers![2]).toBeNull();
    const second = run(withRelicAndDisc, { type: 'buyShopOffer', index: 5 });
    expect(second.discRack).toEqual(['flywheel', 'washer']);

    // Purchases are uncapped: a third pick and a reroll are both allowed.
    expect(step(withRelicAndDisc, { type: 'reroll' }).rejected).toBeUndefined();
    expect(step(withRelicAndDisc, { type: 'buyShopOffer', index: 3 }).rejected).toBeUndefined();
    const stamped = run(
      run(withRelicAndDisc, { type: 'undo' }),
      { type: 'buyShopOffer', index: 3 },
      { type: 'place', pegId: 21 },
    );
    expect((stamped.stamps ?? []).some((st) => st.pegId === 21 && st.stamp === 'euclidean')).toBe(
      true,
    );
    expect(stamped.workshop!.shopOffers![3]).toBeNull();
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

  it('keeps unfinished legacy runs in the Contract and preserves completed runs and Endless depth', () => {
    const oldSave = (run: RunState) => JSON.stringify({ schema: 1, rulesVersion: '0.5.0', run });
    const unfinished = { ...startContract(12), round: 5, roundsCleared: 4 };
    expect(decodeRun(oldSave(unfinished))).toEqual(unfinished);
    const won = { ...unfinished, phase: 'won', won: true, roundsCleared: 5 } as const;
    const restored = decodeRun(oldSave(won))!;
    expect(restored).toEqual({ ...won, round: 10 });
    const first = run(restored, { type: 'continueEndless' }, { type: 'leaveWorkshop' });
    expect(roundInfo(first.round, first.seed).name).toBe('Endless 1');
    const workshop = run(won, { type: 'continueEndless' }, { type: 'pickDraft', index: 0 });
    const placing = decodeRun(oldSave(workshop))!;
    expect(placing.workshop).toEqual({ ...workshop.workshop, nextRound: 11 });
    expect(decodeRun(encodeRun(placing))).toEqual(placing);
    const playing = { ...unfinished, round: 8, won: true, roundsCleared: 7, roundScore: 3000 };
    expect(decodeRun(oldSave(playing))).toEqual({ ...playing, round: 13 });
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

  it('load a save from before the drop meter, dropping its chute', () => {
    const good = JSON.parse(encodeRun(startContract(2)));
    const old = JSON.stringify({ ...good, rulesVersion: '0.3.0', run: { ...good.run, chute: 4 } });
    expect(decodeRun(old)).toEqual(startContract(2));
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

describe('rearranging the gallery', () => {
  const hung = (state: RunState): RunState => ({
    ...state,
    relics: ['pocketMagnet', 'hinge', 'dittoMark', 'colophon'],
  });

  it('moves a card between drops and in the workshop, for free and without an undo step', () => {
    const aiming = hung(startContract(5));
    const moved = step(aiming, { type: 'reorderGallery', from: 3, to: 0 });
    expect(moved.rejected).toBeUndefined();
    expect(moved.state.relics).toEqual(['colophon', 'pocketMagnet', 'hinge', 'dittoMark']);
    expect(moved.state.cash).toBe(aiming.cash);

    const shop = hung(clearedRoundOne());
    const shuffled = run(shop, { type: 'reorderGallery', from: 0, to: 2 });
    expect(shuffled.relics).toEqual(['hinge', 'dittoMark', 'pocketMagnet', 'colophon']);
    expect(shuffled.workshop!.undo).toHaveLength(shop.workshop!.undo.length);
    expect(shuffled.workshop!.purchases).toBe(shop.workshop!.purchases);
  });

  it('refuses an empty frame and a finished Contract', () => {
    const aiming = hung(startContract(5));
    expect(step(aiming, { type: 'reorderGallery', from: 0, to: 4 }).rejected).toBeDefined();
    expect(step(aiming, { type: 'reorderGallery', from: 4, to: 0 }).rejected).toBeDefined();
    const lost: RunState = { ...aiming, phase: 'lost' };
    expect(step(lost, { type: 'reorderGallery', from: 0, to: 1 }).rejected).toBeDefined();
  });

  it('undoing a sale keeps the arrangement made after it', () => {
    const shop = hung(clearedRoundOne());
    const sold = run(shop, { type: 'sellRelic', relic: 'hinge' });
    expect(sold.relics).toEqual(['pocketMagnet', 'dittoMark', 'colophon']);
    const rearranged = run(sold, { type: 'reorderGallery', from: 2, to: 0 });
    expect(rearranged.relics).toEqual(['colophon', 'pocketMagnet', 'dittoMark']);
    const undone = run(rearranged, { type: 'undo' });
    expect(undone.relics).toEqual(['colophon', 'hinge', 'pocketMagnet', 'dittoMark']);
    expect(undone.cash).toBe(shop.cash);
  });

  it('a launch reads the gallery in the order it hangs', () => {
    const base = hung(startContract(5));
    const at = stopIn(base, null);
    const flipped = run(base, { type: 'reorderGallery', from: 3, to: 0 });
    for (const state of [base, flipped]) {
      const drop = step(state, { type: 'launch', at }).drop!;
      const tagged = drop.ledger.filter((e) => e.kind === 'relic' && e.slot !== undefined);
      expect(tagged.length).toBeGreaterThan(0);
      for (const e of tagged) if (e.kind === 'relic') expect(state.relics[e.slot!]).toBe(e.relic);
    }
  });
});

describe('Hard Closing', () => {
  const final: RunState = {
    ...startContract(13),
    hardClosing: true,
    round: 10,
    roundsCleared: 9,
    stage: 3,
    dropsLeft: 3,
    dropIndex: 2,
    roundScore: 100000,
  };

  it('keeps a banked score in play until the fifth column and saves progress between drops', () => {
    const first = step(final, plain(final));
    expect(first.outcome).toBe('continue');
    expect(first.state.closingColumns).toEqual([5]);
    expect(decodeRun(encodeRun(first.state))).toEqual(first.state);
    const repeat = { ...final, closingColumns: [5], dropsLeft: 1 };
    const loss = step(repeat, plain(repeat));
    expect(loss.state.closingColumns).toEqual([5]);
    expect(loss.outcome).toBe('lost');
    expect(loss.seals).toBeUndefined();
    const last = { ...final, closingColumns: [0, 1, 2, 3], dropsLeft: 1 };
    const win = step(last, plain(last));
    expect(win.outcome).toBe('won');
    expect(win.seals).toBe(sealsForRound(10));
    expect(win.state.closingColumns).toEqual([0, 1, 2, 3, 5]);
    const next = run(win.state, { type: 'continueEndless' }, { type: 'leaveWorkshop' });
    expect(next.round).toBe(11);
    expect(next.closingColumns).toBeUndefined();
    expect(decodeRun(encodeRun(next))).toEqual(next);
  });

  it('requires points too, and leaves Standard, earlier stages and Endless score-only', () => {
    const short = { ...final, roundScore: 0, closingColumns: [0, 1, 2, 3, 4], dropsLeft: 1 };
    expect(step(short, plain(short)).outcome).toBe('lost');
    const standard = { ...final };
    delete standard.hardClosing;
    expect(step(standard, plain(standard)).outcome).toBe('won');
    const gala = { ...final, stage: 2 as const };
    const next = step(gala, plain(gala)).state;
    expect(next.stage).toBe(3);
    expect(next.closingColumns).toBeUndefined();
    for (const round of [5, 11]) {
      const other = {
        ...final,
        round,
        roundsCleared: round - 1,
        won: round > 10,
        roundScore: 999999,
      };
      expect(step(other, plain(other)).outcome).toBe('cleared');
    }
  });

  it('rejects duplicate, off-board and out-of-stage columns in saves', () => {
    for (const closingColumns of [[1, 1], [-1], [6], [0.5]]) {
      expect(decodeRun(encodeRun({ ...final, closingColumns }))).toBeNull();
    }
    expect(decodeRun(encodeRun({ ...final, stage: 2, closingColumns: [1] }))).toBeNull();
  });
});
