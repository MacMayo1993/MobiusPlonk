import { describe, expect, it, vi } from 'vitest';
import {
  bossFor,
  buildPegs,
  ECONOMY,
  encodeRun,
  meterFor,
  PARTS,
  type PartId,
  sealsForRound,
  socketsFor,
  START_TALLY,
  startContract,
  STARTER_CABINET,
  step,
  type BossId,
  type DropResult,
  type RunState,
} from '../core/index.ts';
import { scoreFactors } from '../ui/hud.ts';
import { SEAL_SHOP } from '../meta/mint.ts';
import { createMintController } from './mintController.ts';
import { createController } from './controller.ts';
import {
  candidateSockets,
  endModel,
  busiestOpen,
  darkEdgeNote,
  dropRecapModel,
  hintFor,
  runLesson,
  withHeat,
  landingSummary,
  hudModel,
  roundClearModel,
  roundIntroModel,
  ruleBadge,
  runUpgradeChoices,
  savedSummary,
  socketMarks,
  workshopModel,
} from './models.ts';

/** A run that has just cleared round one. */
function inWorkshop(): RunState {
  for (let seed = 1; seed < 200; seed++) {
    let s = startContract(seed);
    while (s.phase === 'aiming') s = step(s, { type: 'launch', at: 500 }).state;
    if (s.phase === 'workshop') return s;
  }
  throw new Error('No seed cleared round one');
}

describe('candidateSockets', () => {
  it.each(['stitchPair', 'wormholePair'] as const)(
    'marks both ends of a %s as replacements when only the partner is occupied',
    (part) => {
      const [left, right] = candidateSockets(STARTER_CABINET, 'stitchPair');
      const installed = new Map([[right!, 'mint' as const]]);
      const marks = socketMarks(STARTER_CABINET, part, installed);
      expect(marks.filter((mark) => mark.occupied).map((mark) => mark.pegId)).toEqual([
        left,
        right,
      ]);
      expect(socketMarks(STARTER_CABINET, 'mint', installed)[left!]!.occupied).toBe(false);
    },
  );

  it('offers every peg for a part and only the edge pegs for a Stitch Pair', () => {
    const pegs = buildPegs(STARTER_CABINET);
    expect(candidateSockets(STARTER_CABINET, 'mint')).toHaveLength(pegs.length);
    const stitch = candidateSockets(STARTER_CABINET, 'stitchPair');
    expect(stitch).toHaveLength(STARTER_CABINET.rows.length * 2);
    for (const id of stitch) {
      const peg = pegs[id]!;
      const row = pegs.filter((p) => p.row === peg.row);
      expect([row[0]!.id, row[row.length - 1]!.id]).toContain(id);
    }
  });
});

describe('roundIntroModel', () => {
  it('prints the adjusted Half Measure target and one short instruction', () => {
    const run = {
      ...startContract(seedWithBoss('auditor')),
      round: 5,
      extraSockets: 1,
      dropsLeft: 2,
    };
    expect(roundIntroModel(run)).toEqual({
      label: 'Level 5 · Boss',
      title: 'Half Measure',
      detail: 'Cross a rail for full pay.',
      round: 1,
      target: 3416,
      drops: 2,
      objective: null,
    });
  });

  it('uses the alternate rule when a full board changes the boss', () => {
    const run = { ...startContract(seedWithBoss('blank')), round: 5 };
    expect(roundIntroModel(run).detail).toBe('Plain pegs pay half');
    const placements = buildPegs(STARTER_CABINET).map((p) => ({
      pegId: p.id,
      part: 'mint' as const,
    }));
    expect(roundIntroModel({ ...run, placements }).detail).toBe('Half slot bonuses');
  });

  it('keeps ordinary and visitor pages brief and avoids repeating Endless', () => {
    const run = startContract(7);
    expect(roundIntroModel(run)).toMatchObject({
      label: 'Level 1',
      title: 'First Contact',
      detail: '',
    });
    expect(roundIntroModel({ ...run, round: 4 }).detail).toBe('');
    expect(roundIntroModel({ ...run, round: 11 })).toMatchObject({ label: '', title: 'Endless 1' });
    expect(roundIntroModel({ ...run, round: 3 }).detail).toContain('Fast meter');
  });

  it('keeps the extra objective for the actual Hard Closing and the exact remaining drops', () => {
    const run: RunState = { ...startContract(7), round: 10, hardClosing: true, dropsLeft: 1 };
    expect(roundIntroModel(run).objective).toBeNull();
    expect(roundIntroModel({ ...run, stage: 3 })).toMatchObject({
      objective: 'Light 5 columns, either end',
      drops: 1,
    });
  });
});

describe('landingSummary', () => {
  type Landing = Extract<DropResult['ledger'][number], { kind: 'bin' }>;
  const land = (fields: Partial<Landing>) =>
    ({ kind: 'bin', binOps: 1, ops: [], cash: 0, ...fields }) as unknown as Landing;
  const drop = (landings: Landing[], cashEarned = 0) =>
    ({ ledger: landings, cashEarned }) as unknown as DropResult;

  it('names each catcher as the board does and adds the cash the drop earned', () => {
    const centreCash = land({
      binOps: 2,
      cash: 3,
      ops: [
        { kind: 'addChips', chips: 20 },
        { kind: 'addMult', milli: 500 },
      ],
    });
    expect(landingSummary(drop([centreCash], 3))).toBe('Landed in $3 · +$3 cash');
    const pair = [
      land({ ops: [{ kind: 'mulMult', factorMilli: 2000 }] }),
      land({ ops: [{ kind: 'addChips', chips: 40 }] }),
    ];
    expect(landingSummary(drop(pair))).toBe('Landed in ×2.0 and +40');
    // Cash from a peg counts even when no catcher paid cash.
    expect(landingSummary(drop(pair, 4))).toBe('Landed in ×2.0 and +40 · +$4 cash');
  });

  it('reads a weakened or dark catcher by what it paid and shortens a crowd', () => {
    expect(
      landingSummary(
        drop([
          land({ ops: [{ kind: 'mulMult', factorMilli: 1250 }] }),
          land({ ops: [{ kind: 'mulMult', factorMilli: 500 }] }),
          land({ ops: [{ kind: 'addChips', chips: -40 }] }),
        ]),
      ),
    ).toBe('Landed in ×1.25, ×0.5 and −40');
    const six = [1500, 2000, 4000, 1500, 2000, 4000].map((factorMilli) =>
      land({ ops: [{ kind: 'mulMult', factorMilli }] }),
    );
    expect(landingSummary(drop(six))).toBe('Landed in ×1.5, ×2.0, ×4.0 and 3 more');
    expect(landingSummary(drop([], 0))).toBeNull();
    expect(landingSummary(drop([], -2))).toBe('−$2 cash');
  });

  it('matches the board labels on a real drop', () => {
    for (const at of [0, 250, 500, 750, 999]) {
      const result = step(startContract(3), { type: 'launch', at });
      const landings = result.drop!.ledger.filter((e) => e.kind === 'bin');
      expect(landings.length).toBeGreaterThan(0);
      const labels = landings.map((e) =>
        e.row === 'top'
          ? STARTER_CABINET.topBins!.bins[e.bin]!.label
          : STARTER_CABINET.bins[e.bin]!.label,
      );
      expect(landingSummary(result.drop!)).toMatch(
        new RegExp('^Landed in ' + labels[0]!.replace(/[$+]/g, '\\$&')),
      );
    }
  });
});

describe('busy sockets', () => {
  const marks = [1, 2, 3, 4, 5].map((pegId) => ({ pegId, occupied: pegId === 1 }));
  it('scales rings by last level and names the three busiest open sockets', () => {
    const hits = { 1: 20, 2: 5, 3: 10, 4: 1, 5: 10 };
    expect(withHeat(marks, hits).map((m) => m.heat)).toEqual([1, 0.25, 0.5, 0.05, 0.5]);
    expect(busiestOpen(marks, hits)).toEqual([3, 5, 2]);
  });
  it('leaves every ring at full strength before any hit is recorded', () => {
    expect(withHeat(marks, undefined)).toBe(marks);
    expect(withHeat(marks, {})).toBe(marks);
    expect(busiestOpen(marks, undefined)).toEqual([]);
  });
});

describe('runLesson', () => {
  const socket = (part: PartId, points: number, hits: number) => ({ part, points, hits, cash: 0 });
  it('names the best peg and the ones nothing touched', () => {
    expect(
      runLesson({
        total: 900,
        sockets: {
          3: socket('furnace', 700, 4),
          5: socket('furnace', 42, 1),
          7: socket('furnace', 0, 0),
          9: socket('mint', 0, 0),
        },
      }),
    ).toBe(
      `Your ${PARTS.furnace.name} earned the most: 742 points. ${PARTS.mint.name} was never hit.`,
    );
  });
  it('says nothing without installed pegs, and praises none that earned nothing', () => {
    expect(runLesson(undefined)).toBeNull();
    expect(runLesson({ total: 0, sockets: { 3: socket('furnace', -50, 2) } })).toBeNull();
  });
});

describe('darkEdgeNote', () => {
  const drop = { before: 500, quota: 1400, cashBefore: 0, cashAfterDrop: 0, dropCash: 0 };
  it('explains the loss, and the floor when it cut the loss short', () => {
    expect(darkEdgeNote({ ...drop, requested: -200, delta: -200, after: 300 })).toBe(
      'Dark edge: 200 points subtracted.',
    );
    expect(darkEdgeNote({ ...drop, requested: -742, delta: -500, after: 0 })).toBe(
      'Dark edge: 742 points subtracted, but a score stops at 0.',
    );
    expect(darkEdgeNote({ ...drop, requested: 0, delta: 0, after: 500 })).toMatch(/nothing/);
  });
});

describe('dropRecapModel', () => {
  const closing: RunState = { ...startContract(9), stage: 3, roundScore: 318, dropsLeft: 3 };
  const applied = {
    before: 150,
    requested: 168,
    delta: 168,
    after: 318,
    quota: 1400,
    cashBefore: 4,
    cashAfterDrop: 4,
    dropCash: 0,
  };
  it('reports the settled change, accumulated score, gap and actual remaining attempts', () => {
    expect(dropRecapModel(closing, applied)).toMatchObject({
      heading: 'Level 1 · Closing',
      points: 318,
      delta: 168,
      goal: '1,082 points to go',
      remaining: '3 drops left',
      objective: null,
    });
    expect(
      dropRecapModel({ ...closing, round: 11, dropsLeft: 5, relics: ['extraToken'] }, applied),
    ).toMatchObject({
      heading: 'Endless 1 · Closing',
      remaining: '5 drops left',
    });
  });
  it('shows the actual loss at the zero floor and warns on the last attempt', () => {
    const result = step({ ...closing, dropsLeft: 2, roundScore: 1 }, { type: 'launch', at: 0 });
    expect(result.outcome).toBe('continue');
    expect(result.applied!.requested).toBeLessThan(-1);
    expect(dropRecapModel(result.state, result.applied!)).toMatchObject({
      delta: -1,
      points: 0,
      goal: '1,400 points to go',
      remaining: '1 drop left',
      nextLabel: 'Aim last drop',
    });
  });
  it('shows the outstanding column objective even above quota', () => {
    const hard: RunState = {
      ...closing,
      round: 10,
      hardClosing: true,
      closingColumns: [1, 2, 3, 5],
    };
    expect(dropRecapModel(hard, { ...applied, quota: 319 })).toMatchObject({
      goal: '1 point to go',
      objective: 'Light 1 more column',
    });
    expect(dropRecapModel(hard, { ...applied, quota: 300 })).toMatchObject({
      goal: 'Light 1 more column',
      objective: null,
    });
    expect(
      dropRecapModel({ ...hard, closingColumns: [1, 2, 3, 4, 5] }, applied).objective,
    ).toBeNull();
  });
});

describe('roundClearModel', () => {
  it('pairs the exact settled Gala score with the next Closing target, including the opening load', () => {
    const gala: RunState = {
      ...startContract(7),
      round: 3,
      stage: 2,
      roundScore: 11172,
      extraSockets: 1,
    };
    const closing = { ...gala, stage: 3 as const, roundScore: 0, dropsLeft: 4 };
    expect(roundClearModel(gala, closing, '')).toEqual({
      heading: 'Level 3 · Gala cleared',
      stage: 2,
      points: 11172,
      nextLabel: 'Start Closing',
      detail: '3,468 in 4 drops',
      objective: null,
    });
  });

  it('retains Hard Closing and shows earned rewards only on a full clear', () => {
    const gala: RunState = { ...startContract(8), round: 10, stage: 2, hardClosing: true };
    const closing: RunState = { ...gala, stage: 3, dropsLeft: 1 };
    expect(roundClearModel(gala, closing, '').objective).toBe('Light 5 columns, either end');
    expect(
      roundClearModel(closing, { ...closing, phase: 'won', won: true }, '+6 seals'),
    ).toMatchObject({
      nextLabel: 'Run results',
      detail: '+6 seals',
      objective: null,
    });
    const shop = inWorkshop();
    expect(
      roundClearModel({ ...startContract(shop.seed), stage: 3 }, shop, '4 seals pending save'),
    ).toMatchObject({
      nextLabel: 'Open Workshop',
      detail: `+$${shop.workshop!.pay} · 4 seals pending save`,
    });
  });
});

describe('hudModel', () => {
  it('shows the column goal only during Hard Closing, including a loss above quota', () => {
    const run: RunState = {
      ...startContract(13),
      hardClosing: true,
      round: 10,
      stage: 3,
      closingColumns: [0, 2, 4],
      roundScore: 70000,
    };
    const inputs = { run, tally: null, audited: null, speed: 1, status: '' };
    expect(hudModel(inputs).closingColumns).toEqual([0, 2, 4]);
    expect(hudModel({ ...inputs, run: { ...run, stage: 2 } }).closingColumns).toBeUndefined();
    expect(hudModel({ ...inputs, run: startContract(13) }).closingColumns).toBeUndefined();
    const lost = endModel({ ...run, phase: 'lost' });
    expect(lost.detail).toContain('3 of 5 columns lit');
    expect(lost.detail).not.toContain('short of quota');
    expect(lost.hint).toContain('either end');
  });

  it('explains the active boss rule when a full board prevents the normal hazard', () => {
    const seed = seedWithBoss('customsHouse');
    const run: RunState = {
      ...startContract(seed),
      round: 5,
      placements: buildPegs(STARTER_CABINET).map((p) => ({ pegId: p.id, part: 'mint' })),
    };
    expect(ruleBadge(5, seed, null, 0, run)?.detail).toContain('halves Mult');
    expect(
      ruleBadge(5, seed, null, 0, {
        ...run,
        placements: [],
        hazards: [{ pegId: 0, hazard: 'toll' }],
      })?.detail,
    ).toContain('tolled rail');
  });

  it('explains the moving total using the bank and the actual credit or debit', () => {
    const run = { ...startContract(1), roundScore: 192 };
    const tally = { chips: 8, multMilli: 1000 };
    const factors = (chips: number, tax = 1000, nega = false, mirrorFactor?: number) => {
      const live = { ...tally, chips, ...(mirrorFactor ? { mirrorFactor } : {}) };
      const model = hudModel({
        run,
        tally: live,
        nega,
        liveTaxMilli: tax,
        audited: false,
        speed: 1,
        status: '',
      });
      return [model.roundScore, scoreFactors(model.bankedScore, model.roundScore, live).join('')];
    };
    expect(factors(8)).toEqual([200, '192+8×1.00']);
    expect(factors(8, 500)).toEqual([196, '192+4']);
    expect(factors(8, 1000, false, 1500)).toEqual([204, '192+12']);
    expect(factors(8, 1000, true)).toEqual([184, '192−8×1.00']);
    expect(factors(300, 1000, true)).toEqual([0, '192−192']);
    expect(scoreFactors(0, 930, { chips: 338, multMilli: 2750 }).join('')).toBe('338×2.75');
    expect(scoreFactors(0, 1234567000000, { chips: 1e9, multMilli: 1234567 }).join('')).toBe(
      '≈1.00B×1234.567',
    );
    expect(scoreFactors(1e10, 1e10 + 1234567, tally).join('')).toBe('+1.23M');
  });

  it('credits an over-goal drop while the Plonk is still in flight', () => {
    const run = { ...startContract(1), stage: 3 as const, extraSockets: 1 };
    const live = hudModel({
      run,
      tally: { chips: 676, multMilli: 2750 },
      audited: false,
      liveTaxMilli: 1000,
      speed: 1,
      status: '',
    });
    expect(live).toMatchObject({ roundScore: 1859, bankedScore: 0, quota: 1610, liveDrop: true });
    expect(run.roundScore).toBe(0);
  });

  it('shows the round while aiming and the next round in the workshop', () => {
    const aiming = hudModel({
      run: startContract(1),
      tally: START_TALLY,
      audited: null,
      speed: 1,
      status: '',
    });
    expect(aiming).toMatchObject({
      plate: 'L1.1',
      plateOf: 'of 10',
      plateLabel: 'Level 1 of 10, Preview, round 1 of 3',
      title: 'First Contact',
      dropsLeft: 2,
      dropsTotal: 2,
    });
    const workshop = hudModel({
      run: inWorkshop(),
      tally: null,
      audited: null,
      speed: 2,
      status: '',
    });
    expect(workshop).toMatchObject({
      title: 'First Fitting',
      dropsLeft: null,
      tally: null,
      speed: 2,
    });
  });

  it('moves the round total with the live ledger and keeps the banked score at landing', () => {
    const run = { ...startContract(1), roundScore: 47 };
    const base = { run, audited: false, speed: 1, status: '' };
    const tally = { chips: 20, multMilli: 2000, mirrorFactor: 1500 };
    expect(hudModel({ ...base, tally: START_TALLY, liveTaxMilli: 1000 }).roundScore).toBe(47);
    expect(hudModel({ ...base, tally, liveTaxMilli: 500 })).toMatchObject({
      roundScore: 77,
      bankedScore: 47,
    });
    expect(hudModel({ ...base, tally, audited: true, liveTaxMilli: 1000 }).roundScore).toBe(107);
    expect(hudModel({ ...base, tally, nega: true, liveTaxMilli: 1000 }).roundScore).toBe(0);
    const banked = hudModel({ ...base, run: { ...run, roundScore: 107 }, tally });
    expect(banked).toMatchObject({ roundScore: 107, liveDrop: false });
  });

  it('turns the Auditor badge green once a disc crosses', () => {
    const seed = seedWithBoss('auditor');
    expect(ruleBadge(5, seed, null)?.state).toBe('neutral');
    expect(ruleBadge(5, seed, false)?.state).toBe('warn');
    expect(ruleBadge(5, seed, true)).toMatchObject({ state: 'ok', label: 'Audit passed' });
    expect(ruleBadge(3, seed, null)?.label).toBe('2× seam Mult');
    expect(ruleBadge(1, seed, null)).toBeNull();
  });

  it('names the boss on its badge, and which way the Pendulum leans this drop', () => {
    const seed = seedWithBoss('pendulum');
    expect(ruleBadge(5, seed, null)).toMatchObject({ label: 'The board leans', state: 'warn' });
    expect(ruleBadge(5, seed, null, 0)?.label).toBe('← Leans left');
    expect(ruleBadge(5, seed, null, 1)?.label).toBe('Leans right →');
    expect(ruleBadge(5, seedWithBoss('seamstress'), null)?.detail).toContain('Dead Seam');
  });
});

describe('workshopModel', () => {
  it('marks what the wallet cannot cover and the taken draft', () => {
    const s: RunState = { ...inWorkshop(), cash: 0 };
    const model = workshopModel(STARTER_CABINET, s, new Map(), null);
    expect(model.draft.every((card) => card.available && card.price === 0)).toBe(true);
    expect(model.shop.filter((card) => card?.available)).toHaveLength(0);
    expect(model.shop[0]?.note).toMatch(/^Need \$\d+ more$/);
    expect(model.canReroll).toBe(false);
    expect(model.canUndo).toBe(false);

    const rich: RunState = { ...s, cash: 40 };
    const picked = step(rich, { type: 'pickDraft', index: 0 }).state;
    const placing = workshopModel(STARTER_CABINET, picked, new Map(), 3);
    expect(placing.placing?.selected).toBe(3);
    expect(placing.draft.every((card) => !card.available)).toBe(true);
    const done = step(picked, { type: 'place', pegId: 20 }).state;
    const after = workshopModel(STARTER_CABINET, done, new Map(), null);
    expect(after.draft.every((card) => card.note === 'Taken')).toBe(true);
    expect(after.canUndo).toBe(true);
  });

  it('shows six shared slots and enables a waiting card immediately after a sale', () => {
    const base = inWorkshop();
    const s: RunState = {
      ...base,
      cash: 100,
      relics: [
        'savantMiro',
        'extraToken',
        'steadyHand',
        'brassResonance',
        'savantEuclid',
        'savantGalton',
      ],
      workshop: {
        ...base.workshop!,
        shopOffers: [
          { kind: 'relic', relic: 'savantDali' },
          { kind: 'disc', disc: 'flywheel' },
        ],
      },
    };
    const model = (state: RunState) => workshopModel(STARTER_CABINET, state, new Map(), null);
    expect(model(s).ownedCards).toBe(6);
    expect(model(s).shop[0]).toMatchObject({ available: false, note: 'Gallery full' });
    expect(model(s).shop[1]?.available).toBe(true);
    const next = step(s, { type: 'sellRelic', relic: 'extraToken' }).state;
    expect(model(next).ownedCards).toBe(5);
    expect(model(next).shop[0]?.available).toBe(true);
  });

  it('labels sockets that would replace a part', () => {
    const base = inWorkshop();
    const s: RunState = {
      ...base,
      phase: 'placing',
      workshop: { ...base.workshop!, pending: { source: 'draft', part: 'chainBell', price: 0 } },
    };
    const map = new Map(s.placements.map((p) => [p.pegId, p.part]));
    const sockets = workshopModel(STARTER_CABINET, s, map, null).placing!.sockets;
    const replacing = sockets.filter((socket) => /replaces/.test(socket.label));
    expect(replacing).toHaveLength(map.size);
    expect(replacing[0]!.label).toContain(PARTS.mint.name);
  });

  it('exposes pre-stamped edition metadata on unified shop part cards and placing bar', () => {
    const base = inWorkshop();
    const s: RunState = {
      ...base,
      cash: 20,
      workshop: {
        ...base.workshop!,
        shopOffers: [
          { kind: 'part', part: 'mint', stamp: 'fractal' },
          { kind: 'disc', disc: 'flywheel' },
          { kind: 'relic', relic: 'extraToken' },
          { kind: 'stamp', stamp: 'euclidean' },
          null,
          { kind: 'part', part: 'chainBell' },
        ],
      },
    };
    const model = workshopModel(STARTER_CABINET, s, new Map(), null);
    expect(model.shop).toHaveLength(6);
    expect(model.shop[0]).toMatchObject({
      kind: 'part',
      id: 'mint',
      edition: 'fractal',
      editionName: 'Fractal',
      available: true,
    });
    expect(model.shop[0]?.summary).toContain('Fractal');
    expect(model.shop[4]).toBeNull();

    const afterPurchase = { ...s, cash: 100, workshop: { ...s.workshop!, purchases: 1 } };
    const marked = workshopModel(STARTER_CABINET, afterPurchase, new Map(), null);
    for (const i of [0, 1, 2, 3]) {
      const price = marked.shop[i]!.price;
      expect(price).toBe(model.shop[i]!.price + ECONOMY.shelfMarkupPerPurchase);
      const result = step(afterPurchase, { type: 'buyShopOffer', index: i });
      expect(result.rejected).toBeUndefined();
      if (result.state.phase === 'placing')
        expect(result.state.workshop!.pending?.price).toBe(price);
      else expect(afterPurchase.cash - result.state.cash).toBe(price);
      expect(
        step({ ...afterPurchase, cash: price - 1 }, { type: 'buyShopOffer', index: i }).rejected,
      ).toMatch(/cash/);
    }

    const placingRun = step(s, { type: 'buyShopOffer', index: 0 }).state;
    const placingModel = workshopModel(STARTER_CABINET, placingRun, new Map(), 5);
    expect(placingModel.placing?.name).toContain('Fractal');
    expect(placingModel.placing?.hint).toContain('Fractal');
  });
});

describe('end of a Contract', () => {
  it('offers Endless after a win and a tip after a loss', () => {
    const won = endModel({ ...startContract(1), phase: 'won', won: true });
    expect(won).toMatchObject({ won: true, canEndless: true, hint: null });
    const audited = seedWithBoss('auditor');
    const lost = endModel({ ...startContract(audited), phase: 'lost', round: 5 });
    expect(lost.won).toBe(false);
    expect(lost.hint).toMatch(/^Half Measure halves/);
    const leech = endModel({
      ...startContract(seedWithBoss('leechKing')),
      phase: 'lost',
      round: 5,
    });
    expect(leech.hint).toMatch(/Double Drain/);
  });

  it('points a run without crossings at the rails', () => {
    const s: RunState = {
      ...startContract(1),
      round: 2,
      stats: { ...startContract(1).stats, drops: 6 },
    };
    expect(hintFor(s)).toMatch(/Crossings/);
  });

  it('summarises a save for the Continue button', () => {
    expect(savedSummary(startContract(1))).toBe(
      `Level 1 · First Contact · Preview · $${ECONOMY.startingCash}`,
    );
    expect(savedSummary(inWorkshop())).toMatch(/^Workshop before Level 2/);
  });
});

describe('controller', () => {
  it('retries a failed ordinary drop without replay and protects a newer tab', () => {
    const data = new Map<string, string>();
    const key = 'mobius-plonk/run/v1';
    let blocked = false;
    const pending = vi.fn();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem(k: string, value: string) {
          if (blocked && k === key) throw Error('Full');
          data.set(k, value);
        },
      },
    });
    try {
      const mint = createMintController(() => 1);
      const controller = createController(mint, true, pending);
      const original = controller.start(27);
      blocked = true;
      const result = controller.dispatch({ type: 'launch', at: 120 });
      expect(result.state.roundScore).toBeGreaterThan(0);
      expect(result.rewardPendingSave).toBe(false);
      expect(pending).toHaveBeenLastCalledWith(true);
      expect(controller.retrySave()).toBe(false);
      expect(createController(mint).resume()).toEqual(original);
      blocked = false;
      expect(controller.retrySave()).toBe(true);
      expect(pending).toHaveBeenLastCalledWith(false);
      expect(controller.retrySave()).toBe(true);
      expect(createController(mint).resume()).toEqual(result.state);
      blocked = true;
      controller.abandon();
      expect(pending).toHaveBeenLastCalledWith(true);
      blocked = false;
      const other = createController(mint).start(99);
      controller.syncRewards();
      expect(controller.retrySave()).toBe(false);
      expect(createController(mint).resume()).toEqual(other);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('banks clear rewards once, recovers interrupted deposits, and spends them on a permanent disc stamp', () => {
    const data = new Map<string, string>();
    let interruptDeposit = false;
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem(key: string, value: string) {
          if (interruptDeposit && key === 'mobius-plonk/mint/v1')
            throw new Error('Interrupted deposit');
          data.set(key, value);
        },
      },
    });
    try {
      const mint = createMintController(() => 1);
      const first = createController(mint);
      first.start(1);
      const clear = (controller: ReturnType<typeof createController>): number => {
        while (controller.run()!.phase === 'aiming') {
          const crit = meterFor(controller.run()!).zones.find((zone) => zone.kind === 'crit')!;
          const result = controller.dispatch({ type: 'launch', at: crit.from });
          expect(result.rejected).toBeUndefined();
          if (result.outcome === 'cleared') return result.seals!;
          expect(result.seals).toBeUndefined();
        }
        throw new Error('Did not clear');
      };
      const starter = SEAL_SHOP.startingSeals;
      const r1 = sealsForRound(1);
      // Seed 1 finishes the second Closing with 4,187 against 1,944.
      const r2 = sealsForRound(2) + 1;
      interruptDeposit = true;
      expect(clear(first)).toBe(r1);
      interruptDeposit = false;
      const bank = createMintController(() => 2);
      expect(bank.state().brass).toBe(0);
      const next = createController(bank);
      expect(bank.state()).toMatchObject({
        seals: starter + r1,
        lifetime: 0,
        contractSeals: r1,
        brass: 0,
      });
      next.resume();
      next.dispatch({ type: 'leaveWorkshop' });
      expect(clear(next)).toBe(r2);
      next.abandon();
      next.start(1);
      expect(clear(next)).toBe(r1);
      next.dispatch({ type: 'leaveWorkshop' });
      expect(clear(next)).toBe(r2);
      const afterStamp = starter + r1 * 2 + r2 * 2 - SEAL_SHOP.stampPrices[0];
      expect(bank.dispatch({ type: 'buyStamp' }).state).toMatchObject({
        seals: afterStamp,
        lifetime: 0,
        stampLevel: 1,
      });
      next.abandon();
      const reopened = createMintController(() => 3);
      const fresh = createController(reopened);
      expect(fresh.resume()).toBeNull();
      expect(reopened.state()).toMatchObject({ seals: afterStamp, lifetime: 0, stampLevel: 1 });
      fresh.start(1);
      expect(clear(fresh)).toBe(r1);
      expect(reopened.state().seals).toBe(afterStamp + r1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(['reload', 'resume', 'next command', 'new Contract', 'abandon', 'legacy bank'] as const)(
    'holds seals when only the Contract write fails and recovers on %s',
    (recovery) => {
      const data = new Map<string, string>();
      let blockContract = false;
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (key: string) => data.get(key) ?? null,
          setItem(key: string, value: string) {
            if (blockContract && key === 'mobius-plonk/run/v1') throw new Error('Quota exceeded');
            data.set(key, value);
          },
        },
      });
      try {
        let mint = createMintController(() => 1);
        let controller = createController(mint);
        const clearPreview = () => {
          while (controller.run()!.phase === 'aiming') {
            const crit = meterFor(controller.run()!).zones.find((z) => z.kind === 'crit')!;
            const result = controller.dispatch({ type: 'launch', at: crit.from });
            expect(result.rejected).toBeUndefined();
            if (result.outcome === 'cleared') expect(result.rewardPendingSave).toBe(blockContract);
          }
          expect(controller.run()!.phase).toBe('workshop');
        };
        controller.start(1);
        const storedRun = data.get('mobius-plonk/run/v1');
        blockContract = true;
        clearPreview();
        expect(data.get('mobius-plonk/run/v1')).toBe(storedRun);
        expect(mint.state().contractSeals).toBe(0);
        expect(JSON.parse(data.get('mobius-plonk/mint/v1')!).mint.brass).toBe(0);
        expect(controller.resume()?.phase).toBe('workshop');
        const starterSeals = SEAL_SHOP.startingSeals;
        const r1Seals = sealsForRound(1);
        expect(mint.state().seals).toBe(starterSeals);
        if (recovery === 'legacy bank') {
          // Reproduce a pre-fix profile: the Mint has paid the clear, but the run save is stale.
          mint.dispatch({ type: 'depositContracts', earned: 0, seals: r1Seals });
        }
        blockContract = false;
        if (recovery === 'reload' || recovery === 'legacy bank') {
          mint = createMintController(() => 2);
          controller = createController(mint);
        } else if (recovery === 'resume') {
          expect(controller.resume()?.phase).toBe('workshop');
          expect(mint.state().seals).toBe(starterSeals + r1Seals);
        } else if (recovery === 'next command') {
          controller.dispatch({ type: 'leaveWorkshop' });
          expect(mint.state().seals).toBe(starterSeals + r1Seals);
        } else if (recovery === 'abandon') {
          controller.abandon();
          expect(mint.state().seals).toBe(starterSeals + r1Seals);
        }
        controller.start(1);
        clearPreview();
        const total = recovery === 'reload' ? r1Seals : r1Seals * 2;
        expect(mint.state()).toMatchObject({
          seals: starterSeals + total,
          contractSeals: total,
          lifetime: 0,
          brass: 0,
        });
        expect(JSON.parse(data.get('mobius-plonk/run/v1')!).sealsEarned).toBe(total);
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it('recovers unpaid legacy brass and refunds a seal purchase if the Mint write fails', () => {
    const data = new Map([['mobius-plonk/run/v1', encodeRun(null, 70, 5)]]);
    const expectedSeals = SEAL_SHOP.startingSeals + 5;
    let blocked = false;
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem(key: string, value: string) {
          if (blocked && key === 'mobius-plonk/mint/v1') throw new Error('Quota');
          data.set(key, value);
        },
      },
    });
    try {
      const mint = createMintController(() => 1);
      createController(mint);
      expect(mint.state()).toMatchObject({ brass: 70, lifetime: 70, seals: expectedSeals });
      blocked = true;
      for (const command of [
        { type: 'buyStamp' },
        { type: 'selectSkin', skin: 'aurora' },
        { type: 'buyDouble', now: 2000 },
      ] as const) {
        expect(mint.dispatch(command).rejected).toBeTruthy();
        expect(mint.state()).toMatchObject({
          seals: expectedSeals,
          stampLevel: 0,
          doubleUntil: 0,
          skin: null,
        });
      }
      blocked = false;
      expect(mint.dispatch({ type: 'buyStamp' }).state.seals).toBe(expectedSeals - 4);
      const reloaded = createMintController(() => 2);
      createController(reloaded);
      expect(reloaded.state()).toMatchObject({
        brass: 70,
        seals: expectedSeals - 4,
        stampLevel: 1,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('runs commands through step and refuses what step refuses', () => {
    // The game remains playable even when browser storage is unavailable.
    const controller = createController(createMintController(() => 1));
    expect(controller.dispatch({ type: 'launch', at: 0 }).rejected).toBe('No Contract');
    const run = controller.start(42);
    expect(run.round).toBe(1);
    const result = controller.dispatch({ type: 'launch', at: 0 });
    expect(result.drop).toBeDefined();
    expect(controller.run()).toBe(result.state);
    expect(controller.dispatch({ type: 'undo' }).rejected).toBeDefined();
    controller.abandon();
    expect(controller.run()).toBeNull();
  });
});

/** The first seed whose round-5 boss is oss. */
function seedWithBoss(boss: BossId): number {
  for (let seed = 1; ; seed++) if (bossFor(seed, 5) === boss) return seed;
}

it('lists installed parts by socket, linked pairs once, and only active rankable cards', () => {
  const cabinet = STARTER_CABINET;
  const pair = socketsFor(cabinet, 'stitchPair', 0)!;
  const state: RunState = {
    ...startContract(3),
    placements: [
      ...pair.map((pegId) => ({ part: 'stitchPair' as const, pegId, rank: 2 })),
      { part: 'mint', pegId: 1 },
      { part: 'mint', pegId: 2, rank: 3 },
    ],
    stamps: [
      { pegId: 1, stamp: 'euclidean' },
      { pegId: 3, stamp: 'fractal' },
    ],
    relics: ['steadyHand', 'savantMagritte'],
    relicRanks: { steadyHand: 1 },
    cardStamps: { steadyHand: 'surreal' },
    loadedDisc: 'deadeye',
    discRank: 2,
  };
  const choices = runUpgradeChoices(cabinet, state);
  expect(choices[0]?.location).toContain(' + ');
  expect(choices.map(({ ability, pegId, rank }) => [ability, pegId, rank])).toEqual([
    ['stitchPair', pair[0], 2],
    ['mint', 1, 0],
    ['mint', 2, 3],
    ['steadyHand', undefined, 1],
    ['deadeye', undefined, 2],
  ]);
  expect(
    runUpgradeChoices(cabinet, { ...state, placements: [], relics: [], loadedDisc: null }),
  ).toEqual([]);
});
