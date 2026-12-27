import { expect, it, vi } from 'vitest';
import {
  ALL_RELIC_IDS,
  PART_IDS,
  buildPegs,
  cardStampBlock,
  startContract,
  step,
  simulateDrop,
  decodeRun,
  encodeRun,
  EMPTY_BOARD,
  STARTER_CABINET as cabinet,
  ScoreReplay,
  type DropInput,
  type PartId,
  type RunState,
  type StampId,
} from '../core/index.ts';
import { dropReceipt, sharesOf } from './receipt.ts';
import { roundContributions, resumeContributions } from './roundContributions.ts';
import { galleryGuide, launchPreview } from './cardGuide.ts';
import { pegGuide } from './pegGuide.ts';
import { cardActivity, exhibitResult } from './cardActivity.ts';
import { liveCards } from './liveCards.ts';
import { SCORE_INKS } from '../render/scoreTrace.ts';

const pegs = buildPegs(cabinet);
it('lights Galton only for retained center landings and clears covered cards', () => {
  const before: RunState = { ...startContract(24), relics: ['savantGalton', 'savantEscher'] };
  const drop = simulateDrop({
    cabinet,
    seed: 2,
    x: 270,
    crit: true,
    placements: new Map(),
    relics: before.relics,
    galtonRound: { centerChips: 0, pointsToClear: 1 },
  });
  const live = liveCards(
    () => {},
    () => {},
  );
  live.reset(before);
  const returned = drop.ledger.find((e) => e.kind === 'split' && e.sourceRelic === 'savantEscher');
  expect(returned).toMatchObject({ discId: 1 });
  for (const event of drop.ledger) {
    live.event(event, cabinet.bins.length, event.kind === 'bin' && event.discId === 1);
  }
  expect(live.galtonCharge()).toBe(1);
  expect(live.galtonCharge()).toBe(drop.galtonCenterChips);
  live.reset({ ...before, galtonCenterChips: 3 }, ['savantEscher']);
  for (const event of drop.ledger) live.event(event, cabinet.bins.length);
  expect(live.galtonCharge()).toBe(0);
});

const play = (extra: Partial<DropInput> = {}) =>
  simulateDrop({ cabinet, placements: new Map(), x: pegs[2]!.x + 4, seed: 375, ...extra });
const shop: RunState = {
  ...startContract(24),
  cash: 20,
  phase: 'workshop',
  relics: ['brassResonance', 'prismCascade'],
  placements: [{ part: 'monolith', pegId: 0 }],
  workshop: {
    nextRound: 2,
    pay: 0,
    shopRelics: [],
    shopPart: null,
    shopStamps: ['fractal'],
    draft: ['vaneMagnet', 'mint', 'relay'],
    draftTaken: false,
    rerolls: 0,
    pending: null,
    undo: [],
  },
};

it('previews next-level hazards in the Workshop without modifying the run', () => {
  const before = encodeRun(shop);
  expect(galleryGuide('groundingStrap', cabinet, shop)).toContain('No Rift next level');
  const late = { ...shop, workshop: { ...shop.workshop!, nextRound: 9 } };
  expect(galleryGuide('groundingStrap', cabinet, late)).toContain('Next Rift · R9 · 2');
  expect(
    galleryGuide('groundingStrap', cabinet, {
      ...late,
      placements: [{ pegId: 52, part: 'quotientPeg' }],
    }),
  ).toContain('Quotient Peg shields');
  expect(galleryGuide('polarityPolish', cabinet, late)).toContain('63 plain sockets');
  expect(encodeRun(shop)).toEqual(before);
});

it('explains how to activate a fresh pair or replay relic before buying it', () => {
  for (const id of ['binaryStar', 'hotPotato', 'tradingPlaces', 'quantumEntanglement'] as const)
    expect(galleryGuide(id, cabinet, shop)).toContain('gold notch');
  expect(galleryGuide('badPress', cabinet, shop)).toContain('Rust or Leech');
  expect(galleryGuide('stencil', cabinet, shop)).toContain('special peg');
});

it('has a concrete hint for every gallery and peg card with and without history', () => {
  const run = startContract(21);
  const last = play();
  expect(ALL_RELIC_IDS).toHaveLength(75);
  expect(PART_IDS).toHaveLength(66);
  for (const history of [undefined, last]) {
    const notes = [
      ...ALL_RELIC_IDS.map((id) => galleryGuide(id, cabinet, run, history)),
      ...PART_IDS.map((id) => pegGuide(id, run, history)),
    ];
    for (const text of notes) {
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/NaN|undefined|Infinity/);
    }
  }
});

it('previews the next Sidecar launch and reports actual motion effects and capacity', () => {
  const before: RunState = {
    ...startContract(939),
    relics: ['sidecar', 'ironHeart', 'velvetRim', 'moonDust'],
    relicRanks: { sidecar: 3, moonDust: 3 },
  };
  const drop = step(before, { type: 'launch', at: 400 }).drop!;
  const preview = launchPreview(before, cabinet);
  expect(preview.extra).toBe(2);
  expect(preview.riders).toBe(
    drop.ledger.filter((e) => e.kind === 'launch' && e.sourceRelic === 'sidecar').length,
  );
  expect(launchPreview({ ...before, dropsLeft: 1 }, cabinet).extra).toBe(0);
  const lines = dropReceipt(drop, () => undefined).lines;
  const notes = cardActivity(before, cabinet, 400, drop, lines).join(' ');
  expect(notes).toContain('2 extra launched');
  expect(notes).toContain('5/5 stacks');
  expect(notes).toContain('hard hits');
  expect(notes).toContain('50% less gravity');
  expect(galleryGuide('springRim', cabinet, before)).toContain('56%');
});

it('records Looking Glass separately and repeats its factor exactly once', () => {
  const landing = play().memory.lastSlab!;
  const memory = { ...EMPTY_BOARD, lastSlab: 2 * cabinet.bins.length - 1 - landing };
  const mirror = (stamp?: StampId) =>
    play({ memory, relics: ['lookingGlass'], cardStamps: stamp ? { lookingGlass: stamp } : {} });
  const plain = mirror();
  const fractal = mirror('fractal');
  const minimalist = mirror('minimalist');
  expect(plain.finalTally.mirrorFactor).toBe(1500);
  expect(fractal.finalTally.mirrorFactor).toBe(2250);
  expect(minimalist.settlement).toEqual(plain.settlement);
  expect(minimalist.ledger.some((e) => e.kind === 'relic' && e.cardStamp === 'minimalist')).toBe(
    false,
  );
  const lines = dropReceipt(fractal, () => undefined).lines;
  const before = startContract(8);
  const summary = roundContributions(
    resumeContributions(null, before),
    before,
    fractal,
    new Map(),
    false,
  );
  expect(summary.rows.reduce((sum, row) => sum + row.points, 0)).toBe(summary.score);
  expect(summary.rows.find((row) => row.id === 'cardStamp:lookingGlass:fractal')?.points).toBe(
    fractal.settlement.payout - plain.settlement.payout,
  );
  for (const id of ['relic:lookingGlass', 'cardStamp:lookingGlass:fractal']) {
    const line = lines.find((l) => l.source.id === id)!;
    expect(line.payoutFactor).toBe(1500);
    expect(line.worth).toBe(fractal.settlement.payout - plain.settlement.payout);
  }
  const idle = play({ relics: ['lookingGlass'], cardStamps: { lookingGlass: 'minimalist' } });
  expect(idle.ledger.some((e) => e.kind === 'relic' && e.cardStamp === 'minimalist')).toBe(true);
});

it('can reconstruct every intermediate score with the named shares, even after echoes, pulses and Dark hits', () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 16; seed++) {
    const placements = new Map<number, PartId>([
      [1, 'echoChamber'],
      [2, 'chainBell'],
      [4, 'bankShot'],
    ] as const);
    const drop = play({
      seed,
      discs: 2,
      placements,
      hazards: new Map([[9, 'rift']]),
      relics: ['rowLedger', 'polarityPolish', 'twistedRibbon', 'dittoMark'],
      stamps: new Map([[3, 'fractal']]),
      cardStamps: { rowLedger: 'fractal' },
      boss: seed % 2 ? 'blank' : null,
    });
    const replay = new ScoreReplay();
    for (const e of drop.ledger) {
      let tally = replay.begin(e);
      if (!('ops' in e)) continue;
      const shares = sharesOf(e, (id) => placements.get(id));
      expect(shares.reduce((v, s) => v + s.cash, 0)).toBe(e.cash);
      for (const s of shares) {
        tally = replay.apply(s.ops);
        seen.add(s.source.id);
      }
      expect(tally.chips).toBe(e.after.chips);
      expect(tally.multMilli).toBe(e.after.multMilli);
    }
  }
  for (const source of [
    'relic:rowLedger',
    'relic:twistedRibbon',
    'relic:polarityPolish',
    'cardStamp:rowLedger:fractal',
    'relic:dittoMark',
  ])
    expect(seen.has(source), source).toBe(true);
});

it('refuses dead Fractal placements without charging, and grows Monolith only from peg work', () => {
  expect(ALL_RELIC_IDS.filter((id) => cardStampBlock([id], {}, id, 'fractal'))).toHaveLength(27);
  expect(ALL_RELIC_IDS.filter((id) => cardStampBlock([id], {}, id, 'fractal', 3))).toHaveLength(25);
  for (const id of ['solarInversion', 'ghostReel'] as const) {
    expect(cardStampBlock([id], {}, id, 'fractal', 2)).toBeTruthy();
    expect(cardStampBlock([id], {}, id, 'fractal', 3)).toBeUndefined();
  }
  const take = step(shop, { type: 'buyStamp', index: 0 }).state;
  const fail = step(take, { type: 'stampCard', relic: 'prismCascade' });
  expect(fail.rejected).toBeTruthy();
  expect(fail.state).toEqual(take);
  const success = step(take, { type: 'stampCard', relic: 'brassResonance' });
  expect(success.rejected).toBeUndefined();
  expect(success.state.cash).toBeLessThan(shop.cash);
  expect(success.state.boardMemory?.pegs[0] ?? 0).toBe(0);
  expect(step(take, { type: 'place', pegId: 0 }).state.boardMemory?.pegs[0]).toBe(1);
});

it('checks the selected portals, persists the launch end, and matches the next face preview', () => {
  const plain = startContract(47);
  expect(step(plain, { type: 'launchEnd', top: true }).rejected).toBeTruthy();
  const owned: RunState = {
    ...plain,
    relics: ['antipodeLauncher', 'pendulumDrop', 'euclidsChord'],
  };
  const top = step(owned, { type: 'launchEnd', top: true }).state;
  const chosen = step(top, { type: 'setChord', pair: [2, 28] }).state;
  expect(decodeRun(encodeRun(chosen))).toMatchObject({ launchTop: true, chord: [2, 28] });
  for (const pair of [
    [1, 1],
    [-1, 3],
    [1, 999],
  ] as const) {
    expect(step(chosen, { type: 'setChord', pair }).rejected).toBeTruthy();
    expect(decodeRun(encodeRun({ ...chosen, chord: pair }))).toBeNull();
  }
  for (const run of [
    owned,
    chosen,
    { ...chosen, boardMemory: { ...EMPTY_BOARD, dropParity: 1 as const } },
  ]) {
    const drop = step(run, { type: 'launch', at: 400 }).drop!;
    const red = launchPreview(run, cabinet).red;
    expect(drop.ledger[0]).toMatchObject({ kind: 'launch', face: Number(red) });
    expect(drop.ledger.some((e) => e.kind === 'relic' && e.relic === 'antipodeLauncher')).toBe(red);
  }
  const drop = play({ chord: [2, 28], relics: ['euclidsChord'] });
  expect(drop.ledger.find((e) => e.kind === 'warp')).toMatchObject({ pegId: 2, toPegId: 28 });
});

it('installs the previewed Vane direction in one undoable transaction', () => {
  const pending = step(shop, { type: 'pickDraft', index: 0 }).state;
  const placed = step(pending, { type: 'place', pegId: 17, facing: 7 }).state;
  expect(placed.placements.find((p) => p.pegId === 17)?.facing).toBe(7);
  expect(step(placed, { type: 'undo' }).state.placements).toEqual(shop.placements);
});

it('counts only the original launch group toward Prism copies and respects the cap', () => {
  let total = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const drop = play({ seed, discs: 2, relics: ['prismCascade'] });
    let contacts = 0,
      copies = 0;
    for (const e of drop.ledger) {
      if (e.kind === 'contact' && !e.passed && e.discId < 2) contacts++;
      if (e.kind === 'split' && e.sourceRelic === 'prismCascade') {
        expect(e.discId).toBeLessThan(2);
        expect(contacts % 12).toBe(0);
        copies++;
      }
    }
    expect(copies).toBeLessThanOrEqual(3);
    total += copies;
  }
  expect(total).toBeGreaterThan(0);
});

it('shows the return destination, collision history and Savant cooldown in simulation time', () => {
  const before: RunState = {
    ...startContract(42),
    relics: ['savantEscher', 'savantMobius', 'chorusEffect'],
  };
  const drop = play({ relics: before.relics, discs: 2, dive: true });
  const details = cardActivity(
    before,
    cabinet,
    250,
    drop,
    dropReceipt(drop, () => undefined).lines,
  );
  expect(details.join(' ')).toMatch(/Escher.*landed/);
  expect(drop.stats.sharedContacts).toBeGreaterThan(0);
  const text = new Map<string, string>();
  const live = liveCards(
    (id, value) => text.set(id, value),
    () => {},
  );
  live.reset(before);
  const flip = drop.ledger.find((e) => e.kind === 'relic' && e.relic === 'savantMobius')!;
  live.event(flip, cabinet.bins.length);
  live.tick(flip.tick + 1);
  expect(text.get('savantMobius')).toBe('2s');
  live.tick(flip.tick + 239);
  expect(text.get('savantMobius')).toBe('1s');
  live.tick(flip.tick + 240);
  expect(text.get('savantMobius')).toBe('');
});

it('shows earned bonuses instead of setup events and clears frame labels between drops', () => {
  const text = new Map<string, string>();
  const live = liveCards(
    (id, value) => text.set(id, value),
    () => {},
  );
  const run: RunState = {
    ...startContract(1),
    relics: ['trapdoor', 'vanishingPoint', 'hotPotato'],
  };
  live.reset(run);
  expect(text.get('trapdoor')).toBe('Auto');
  expect(text.get('vanishingPoint')).toBe('Auto');
  const pair = play({ relics: ['hotPotato'], discs: 2 });
  for (const event of pair.ledger) live.event(event, cabinet.bins.length);
  expect(text.get('hotPotato')).toBe('×1.5');
  expect(exhibitResult('hotPotato', pair)).toMatch(/P[12] · ×1.50/);
  live.reset(run, []);
  expect([...text.values()].every((t) => !t)).toBe(true);
  const glass = play({ relics: ['glassCannon'], seed: 1 });
  expect(exhibitResult('glassCannon', glass)).toContain('+0.50 mult');
});

it('lights each credited engraving in its own ink and throttles repeated pulses', () => {
  const pulse = vi.fn();
  const live = liveCards(() => {}, pulse);
  const event = {
    kind: 'pulse',
    pulseRelic: 'supernova',
    tick: 10,
    discId: 0,
    sourcePegId: 1,
    pegId: 2,
    part: null,
    strengthMilli: 1000,
    after: { chips: 20, multMilli: 2000 },
    cash: 0,
    ops: [{ kind: 'mulMult', factorMilli: 2000 }],
    credits: [
      { index: 0, relic: 'frontispiece', slot: 0, read: -1, op: { kind: 'addChips', chips: 5 } },
    ],
  } as const;
  live.event(event, 6);
  live.event({ ...event, tick: 11 }, 6);
  expect(pulse.mock.calls).toEqual([
    ['supernova', undefined, SCORE_INKS.factor, '×2'],
    ['frontispiece', -1, SCORE_INKS.chips, '+5'],
  ]);
  live.clear();
  live.event(event, 6);
  expect(pulse).toHaveBeenCalledTimes(4);
});

it('shows Magritte pairs, copied scores and paid landings without restarting a cooldown', () => {
  const before: RunState = { ...startContract(2), relics: ['savantMagritte'] };
  const drop = play({ relics: before.relics, discs: 2 });
  const text = new Map<string, string>();
  const live = liveCards(
    (id, value) => text.set(id, value),
    () => {},
  );
  live.reset(before);
  const counts = new Set([text.get('savantMagritte')]);
  for (const e of drop.ledger) {
    live.event(e, cabinet.bins.length);
    live.tick(e.tick);
    counts.add(text.get('savantMagritte'));
  }
  expect([...counts]).toEqual(['0/2', '1/2', '2/2']);
  const details = cardActivity(
    before,
    cabinet,
    250,
    drop,
    dropReceipt(drop, () => undefined).lines,
  );
  expect(details[0]).toMatch(/Magritte.*P\d → P\d.*base ×.*4 landings at ×2/);
  live.reset(before, []);
  expect(text.get('savantMagritte')).toBe('');
});
