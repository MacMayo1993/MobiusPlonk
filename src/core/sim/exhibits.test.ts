import { describe, it, expect } from 'vitest';
import {
  EXHIBITS,
  buildPegs,
  bandAnchors,
  imprintFor,
  STARTER_CABINET as cabinet,
  traceDrop,
  rememberPath,
  rotatedBins,
  refundFor,
  encounter,
  startContract,
  simulateDrop,
  ScoreReplay,
  type Exhibit,
  type RelicId,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type PartId,
} from '../index.ts';
import { createHouse, houseLayout } from './house.ts';
import { bounceBand } from './band.ts';
const pegs = buildPegs(cabinet);
const heavy = new Map<number, PartId>(pegs.map((p) => [p.id, p.row % 2 ? 'furnace' : 'ballast']));
const base: DropInput = { seed: 1, discs: 2, x: pegs[2]!.x + 2, cabinet, placements: new Map() };
const run = (id: Exhibit, opts: Partial<DropInput> = {}) =>
  simulateDrop({ ...base, relics: [id], ...opts });
// Keep the original activation checks separate from the additional landing payment.
const events = (d: DropResult, id: RelicId) =>
  d.ledger.filter(
    (e): e is Extract<LedgerEvent, { kind: 'relic' }> =>
      e.kind === 'relic' && e.relic === id && !e.landingBonus,
  );
describe('gallery exhibits', () => {
  it('replays every payment, transfer and stake identically at every rank with tracks on and off', () => {
    const previous = simulateDrop({ ...base, placements: heavy });
    const trace = rememberPath(previous);
    for (const id of Object.keys(EXHIBITS) as Exhibit[]) {
      for (let rank = 0; rank < 4; rank++) {
        const spec: Partial<DropInput> = {
          wallet: 10,
          seed: rank + 1,
          relicRanks: { [id]: rank },
          placements: rank % 2 ? heavy : new Map(),
          exhibits: {
            trace,
            choices: { rubberBand: [2, 3], allIn: [8], vanishingPoint: [2], carousel: [1] },
          },
        };
        const d = run(id, spec);
        const replay = new ScoreReplay();
        for (const event of d.ledger) {
          replay.begin(event);
          if ('ops' in event) {
            const actual = replay.apply(event.ops);
            if (actual.chips !== event.after.chips || actual.multMilli !== event.after.multMilli)
              throw Error(id + ' mismatched ledger at ' + event.tick);
          }
        }
        expect(traceDrop(d).cash).toBe(d.cashEarned);
        const fast = run(id, { ...spec, recordTracks: false });
        expect(fast.ledger, id).toEqual(d.ledger);
        expect(fast.settlement).toEqual(d.settlement);
      }
    }
  }, 30000);
  it('leaves the physical column and centre intact when rotating awards and skips the first catcher entirely', () => {
    const bins = cabinet.bins;
    const rotated = rotatedBins(bins, 1);
    expect(rotated[1]!.effect).toEqual(bins[0]!.effect);
    expect(rotated.map((b) => b.centre)).toEqual(bins.map((b) => b.centre));
    expect(rotatedBins(rotated, -1)).toEqual(bins);
    const d = run('trapdoor', { seed: 3 });
    const ret = events(d, 'trapdoor');
    expect(ret).toHaveLength(1);
    expect(ret[0]!.ops).toEqual([{ kind: 'addChips', chips: 24 }]);
    expect(
      d.ledger.some(
        (e) => e.kind === 'bin' && e.tick === ret[0]!.tick && e.discId === ret[0]!.discId,
      ),
    ).toBe(false);
    expect(d.ledger.filter((e) => e.kind === 'bin')).toHaveLength(2);
    const landed = d.ledger.find((e) => e.kind === 'bin')!;
    const called = run('calledShot', {
      relics: ['trapdoor', 'calledShot'],
      seed: 3,
      exhibits: { choices: { calledShot: [landed.bin] } },
    });
    expect(events(called, 'calledShot').map((e) => e.ops)).toEqual([
      [{ kind: 'addChips', chips: 60 }],
    ]);
  });
  it('debits only the opening Glass Cannon bonus on each chip and gives no bonus to a split child', () => {
    const d = run('glassCannon');
    for (const id of [0, 1]) {
      const bonuses = events(d, 'glassCannon').filter((e) => e.discId === id);
      expect(bonuses).toHaveLength(7);
      expect(bonuses.flatMap((e) => e.ops.map((op) => op.kind === 'addMult' && op.milli))).toEqual([
        2000,
        ...Array<number>(6).fill(-250),
      ]);
    }
    const cut = run('mobiusScissors', { relics: ['glassCannon', 'mobiusScissors'], discs: 1 });
    expect(events(cut, 'glassCannon').every((e) => !e.discId)).toBe(true);
    const moves = traceDrop(cut).events.filter(
      ({ event: e }) => e.kind === 'relic' && e.relic === 'mobiusScissors',
    );
    expect(moves).toHaveLength(1);
    const original = cut.ledger
      .slice(0, cut.ledger.indexOf(moves[0]!.event))
      .findLast((e) => 'after' in e && e.discId === 0)!;
    if (!('after' in original)) throw Error('Missing original chip');
    expect(moves[0]!.event).toMatchObject({ discId: 1, partnerId: 0 });
    expect(moves[0]!.after.chips).toBe(Math.floor(original.after.chips / 2) + 16);
    expect(moves[0]!.after.multMilli).toBe(1000);
    const rich = run('mobiusScissors', {
      placements: heavy,
      discs: 1,
      exhibits: { choices: { mobiusScissors: [8] } },
    });
    expect(events(rich, 'mobiusScissors')[0]?.after.chips).toBe(136);
  });
  it('rewards both partners once, swaps only to improve the current total and respects Off', () => {
    const d = run('tradingPlaces', { placements: heavy, seed: 6 });
    const swaps = traceDrop(d).events.filter(
      ({ event: e }) => e.kind === 'relic' && e.relic === 'tradingPlaces' && !e.landingBonus,
    );
    expect(swaps).toHaveLength(2);
    expect(swaps[0]!.before.multMilli).not.toBe(swaps[1]!.before.multMilli);
    swaps.forEach((a, i) => {
      expect(a.after.chips).toBe(a.before.chips + 16);
      expect(a.after.multMilli).toBe(swaps[1 - i]!.before.multMilli);
    });
    const kept = events(run('tradingPlaces', { placements: heavy, seed: 4 }), 'tradingPlaces');
    expect(kept.map((e) => e.note)).toEqual(['Kept', 'Kept']);
    expect(kept.every((e) => e.ops.length === 1 && e.ops[0]?.kind === 'addChips')).toBe(true);
    const off = run('tradingPlaces', {
      placements: heavy,
      seed: 4,
      exhibits: { choices: { tradingPlaces: [0] } },
    });
    expect(events(off, 'tradingPlaces')).toHaveLength(0);
  });
  it('limits sharing on both recipients, passes only one token and pulls only once', () => {
    const shared = events(run('quantumEntanglement'), 'quantumEntanglement');
    expect(shared.length).toBeGreaterThan(1);
    for (const id of [0, 1]) {
      const credits = shared.filter((e) => e.discId === id);
      expect(credits.every((e) => e.partnerId === 1 - id)).toBe(true);
      expect(
        credits
          .flatMap((e) => e.ops)
          .reduce((s, o) => s + (o.kind === 'addChips' ? o.chips : 0), 0),
      ).toBeLessThanOrEqual(60);
    }
    const potato = events(run('hotPotato', { seed: 2 }), 'hotPotato');
    expect(potato.filter((e) => e.ops.length)).toHaveLength(1);
    expect(potato[0]!.note).toBe('Token');
    const pair = events(run('binaryStar', { seed: 7 }), 'binaryStar');
    expect(pair.map((e) => [e.discId, e.note])).toEqual([
      [0, 'Pull'],
      [1, 'Pull'],
      [0, 'Met'],
      [1, 'Met'],
    ]);
    expect(pair[0]!.ops).toEqual([
      { kind: 'addChips', chips: 24 },
      { kind: 'mulMult', factorMilli: 1250 },
    ]);
    expect(pair[2]!.ops).toEqual([{ kind: 'addMult', milli: 500 }]);
  });
  it('never issues another token after the first holder has cashed out', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const d = run('hotPotato', { seed, discs: 5 });
      expect(events(d, 'hotPotato').filter((e) => e.ops.length).length).toBeLessThanOrEqual(1);
    }
  });
  it('limits pulse relics to two real specials without adding a physical chip', () => {
    for (const id of ['antipodalTwins', 'supernova'] as const) {
      const d = run(id, { placements: heavy });
      const pulses = d.ledger.filter((e) => e.kind === 'pulse' && e.pulseRelic === id);
      expect(pulses).toHaveLength(2);
      expect(d.tracks).toHaveLength(2);
      expect(rememberPath(d).prints.every((h) => d.ledger[h.event]!.kind === 'contact')).toBe(true);
    }
  });
  it('only counts real wraps, gives each chip at most one reflection and ignores Dead Seam', () => {
    const d = run('windingNumber', { seed: 2 });
    expect(events(d, 'windingNumber')[0]!.ops).toEqual([{ kind: 'addMult', milli: 300 }]);
    expect(
      events(run('windingNumber', { seed: 2, boss: 'seamstress' }), 'windingNumber'),
    ).toHaveLength(0);
    const reflected = events(run('kleinBottle'), 'kleinBottle');
    expect(reflected.length).toBeGreaterThan(0);
    expect(new Set(reflected.map((e) => e.discId)).size).toBe(reflected.length);
  });
  it('keeps trace rewards separate from the new route and consumes a marked peg only once', () => {
    const trace = rememberPath(run('wetPaint', { discs: 1 }));
    const hit = trace.paint[0]!;
    const marked = {
      ...hit,
      base: 999,
      loss: 999,
      drain: 5000,
      face: hit.face === 0 ? (1 as const) : (0 as const),
    };
    expect(refundFor(marked)).toEqual({ base: 60, mult: 600 });
    const d = run('wetPaint', {
      discs: 1,
      relics: ['wetPaint', 'stencil', 'badPress', 'afterimage'],
      exhibits: {
        trace: { ...trace, paint: [marked], prints: [marked], refunds: [marked] },
        choices: { stencil: [hit.event, hit.peg], badPress: [hit.event, hit.peg] },
      },
    });
    expect(events(d, 'wetPaint')).toHaveLength(1);
    expect(events(d, 'badPress')).toHaveLength(1);
    expect(events(d, 'stencil').map((e) => e.ops)).toEqual([[{ kind: 'addChips', chips: 52 }]]);
    const tiers = events(d, 'afterimage');
    expect(tiers).toHaveLength(3);
    expect(new Set(tiers.map((e) => pegs[e.targetPeg!]!.row)).size).toBe(3);
    expect(rememberPath(d).trail.length).toBeLessThanOrEqual(12);
    expect(
      events(
        run('bookmark', { dive: true, exhibits: { trace, choices: { bookmark: [hit.event] } } }),
        'bookmark',
      ),
    ).toHaveLength(0);
  });
  it('keeps protection ahead of Fruit, gives no refund on a reversal and suppresses covered cards', () => {
    const hazards = new Map([[2, 'rustPeg' as const]]);
    const opts = { hazards, discs: 1, exhibits: { choices: { forbiddenFruit: [2] } } };
    const d = run('forbiddenFruit', opts);
    expect(events(d, 'forbiddenFruit')).toHaveLength(1);
    const first = d.ledger.findIndex((e) => e.kind === 'contact' && e.pegId === 2);
    expect(rememberPath(d).refunds.some((h) => h.event === first)).toBe(false);
    const protectedDrop = run('forbiddenFruit', {
      ...opts,
      placements: new Map([[3, 'quotientPeg']]),
    });
    expect(events(protectedDrop, 'forbiddenFruit')).toHaveLength(0);
    const covered = run('glassCannon', {
      encounter: { ...encounter(startContract(1), cabinet), covered: [0] },
    });
    expect(covered.ledger).toEqual(simulateDrop(base).ledger);
  });

  it('pays exact and adjacent landings independently and honors a manual Trapdoor over Auto', () => {
    const called = events(run('calledShot', { seed: 3 }), 'calledShot');
    expect(called.map((e) => e.ops)).toEqual([
      [{ kind: 'addChips', chips: 60 }],
      [{ kind: 'addChips', chips: 15 }],
    ]);
    const manual = run('trapdoor', { seed: 3, exhibits: { choices: { trapdoor: [0] } } });
    expect(events(manual, 'trapdoor')).toHaveLength(0);
    for (const shift of [0, 1, 2]) {
      const d = run('carousel', { exhibits: { choices: { carousel: [shift] } } });
      expect(events(d, 'carousel').map((e) => e.ops)).toEqual([
        [{ kind: 'addChips', chips: shift ? 48 : 16 }],
      ]);
    }
  });

  it('gives a flying pair one token without requiring a collision, but never gives one to a solo chip', () => {
    const d = run('hotPotato');
    expect(d.stats.collisions).toBe(0);
    expect(events(d, 'hotPotato').map((e) => [e.discId, e.ops])).toEqual([
      [1, []],
      [1, [{ kind: 'mulMult', factorMilli: 1500 }]],
    ]);
    expect(events(run('hotPotato', { discs: 1 }), 'hotPotato')).toHaveLength(0);
  });

  it('inspects pulse candidates without spending Wet Ink on unselected pegs', () => {
    const layout = houseLayout(cabinet, pegs, new Map([[2, 'wetInk']]));
    const house = createHouse(layout, undefined, () => {});
    for (const id of layout.ink.keys()) {
      expect(house.spentInk(id)).toBe(false);
      expect(house.wet(id, 0)).toBe(false);
      expect(house.spentInk(id)).toBe(true);
      expect(house.wet(id, 1)).toBe(true);
    }
  });

  it('pays a same-tick Supernova to the surviving purple chip without reopening the fused account', () => {
    const d = run('supernova', {
      seed: 65,
      x: 300,
      crit: true,
      placements: new Map([
        [21, 'mint'],
        [24, 'furnace'],
      ]),
      relics: ['binaryStar', 'tradingPlaces', 'supernova', 'violetFusion', 'hotPotato'],
    });
    const fusion = events(d, 'violetFusion').find((e) => e.fusion)!;
    expect(fusion.fusion?.otherId).toBe(2);
    expect(events(d, 'supernova')).toMatchObject([{ discId: fusion.discId, tick: fusion.tick }]);
    expect(
      d.ledger.filter((e) => e.kind === 'pulse' && e.pulseRelic === 'supernova'),
    ).toMatchObject([{ discId: fusion.discId }, { discId: fusion.discId }]);
    expect(d.discScores.map((e) => e.discId)).toEqual([0, 1]);
    expect(traceDrop(d).settlement).toMatchObject(d.settlement);
  });

  it('fires Nova at distant specials and skips empty boards', () => {
    const d = run('supernova', {
      placements: new Map([
        [0, 'furnace'],
        [1, 'mint'],
      ]),
    });
    const pulses = d.ledger.filter(
      (e): e is Extract<LedgerEvent, { kind: 'pulse' }> =>
        e.kind === 'pulse' && e.pulseRelic === 'supernova',
    );
    expect(pulses.map((e) => e.pegId).sort()).toEqual([0, 1]);
    expect(pulses.every((e) => e.ops.length)).toBe(true);
    expect(events(run('supernova'), 'supernova')).toHaveLength(0);
  });

  it('banks a minimum wrap even when opposite crossings cancel and pays each phased socket once', () => {
    expect(events(run('windingNumber'), 'windingNumber')[0]).toMatchObject({
      note: 'Net wraps 0',
      ops: [{ kind: 'addMult', milli: 300 }],
    });
    const pass = events(
      run('vanishingPoint', { exhibits: { choices: { vanishingPoint: [2, 9] } } }),
      'vanishingPoint',
    );
    expect(pass.map((e) => e.targetPeg)).toEqual([2, 9]);
    expect(
      pass.every((e) => e.ops.some((o) => o.kind === 'mulMult' && o.factorMilli === 1200)),
    ).toBe(true);
    const band = events(
      run('rubberBand', { exhibits: { choices: { rubberBand: [2, 3] } } }),
      'rubberBand',
    );
    expect(band.filter((e) => e.note !== 'Anchor').map((e) => e.ops)).toEqual(
      Array(3).fill([
        { kind: 'addChips', chips: 16 },
        { kind: 'addMult', milli: 200 },
      ]),
    );
    expect(band.filter((e) => e.note === 'Anchor')).toHaveLength(1);
    expect(band.at(-1)!.note).toBe('Band snapped');
  });

  it('automatically copies the best print and last loss once and keeps the manual bonus tied to its socket', () => {
    const trace = rememberPath(run('stencil', { discs: 1 }));
    const first = trace.paint[0]!;
    trace.prints = [
      { ...first, base: 33 },
      { ...first, event: first.event + 1, base: 7 },
    ];
    trace.refunds = [
      { ...first, loss: 20 },
      { ...first, event: first.event + 1, drain: 300 },
    ];
    const opts = {
      discs: 1,
      exhibits: { trace },
      relics: ['stencil', 'badPress', 'wetPaint'] as const,
    };
    const d = run('stencil', opts);
    expect(events(d, 'stencil').map((e) => e.ops)).toEqual([[{ kind: 'addChips', chips: 33 }]]);
    expect(events(d, 'badPress').map((e) => e.ops)).toEqual([[{ kind: 'addMult', milli: 300 }]]);
    expect(events(d, 'wetPaint')[0]).toMatchObject({
      targetPeg: first.peg,
      ops: [{ kind: 'addChips', chips: 8 }],
    });
    const aimed = run('stencil', {
      ...opts,
      exhibits: {
        trace,
        choices: { stencil: [first.event + 1, first.peg], badPress: [first.event, first.peg] },
      },
    });
    expect(events(aimed, 'stencil').map((e) => e.ops)).toEqual([[{ kind: 'addChips', chips: 19 }]]);
    expect(events(aimed, 'badPress').map((e) => e.ops)).toEqual([
      [{ kind: 'addChips', chips: 32 }],
    ]);
  });

  it('keeps the original gold pair and adds a separately scored Bookmark launch within the live limit', () => {
    const trace = rememberPath(run('bookmark'));
    const hit = trace.stops[0]!;
    const opts = { crit: true, discs: 1, exhibits: { trace, choices: { bookmark: [hit.event] } } };
    const launches = run('bookmark', opts).ledger.filter((e) => e.kind === 'launch');
    expect(launches).toHaveLength(3);
    expect(launches.slice(0, 2).map((e) => [e.x, e.face])).toEqual([
      [base.x, 0],
      [base.x, 1],
    ]);
    expect(launches[2]).toMatchObject({
      sourceRelic: 'bookmark',
      x: pegs[hit.peg]!.x,
      face: 1 - hit.face,
    });
    expect(events(run('bookmark', { ...opts, discs: 6 }), 'bookmark')).toHaveLength(0);
  });

  it('halves exactly one plain hit after Fruit and blocks the first pinned drain without creating a refund', () => {
    const opts = { hazards: new Map([[2, 'rustPeg' as const]]), discs: 1 };
    const fruit = run('forbiddenFruit', opts);
    const plain = fruit.ledger.filter(
      (e): e is Extract<LedgerEvent, { kind: 'contact' }> =>
        e.kind === 'contact' && !e.hazard && !e.passed,
    );
    expect(plain.slice(0, 2).map((e) => e.ops)).toEqual([
      [{ kind: 'addChips', chips: 4 }],
      [{ kind: 'addChips', chips: 8 }],
    ]);
    const choices = { safetyPin: [10, 2] };
    const pin = run('safetyPin', { ...opts, exhibits: { choices } });
    const hit = pin.ledger.find((e) => e.kind === 'contact')!;
    expect(hit.ops).toEqual([]);
    expect(events(pin, 'safetyPin').map((e) => e.ops)).toEqual([[{ kind: 'addChips', chips: 24 }]]);
    expect(rememberPath(pin).refunds.some((h) => h.event === pin.ledger.indexOf(hit))).toBe(false);
    const covered = run('safetyPin', {
      ...opts,
      exhibits: { choices },
      encounter: { ...encounter(startContract(1), cabinet), covered: [0] },
    });
    expect(covered.ledger.find((e) => e.kind === 'contact')!.ops).toEqual([
      { kind: 'addChips', chips: -20 },
    ]);
  });
  it('pays half once at landing without a bump and leaves solo, dark and disabled drops alone', () => {
    const pair = run('tradingPlaces');
    expect(pair.stats.collisions).toBe(0);
    const trade = events(pair, 'tradingPlaces');
    expect(trade.map((e) => e.discId).sort()).toEqual([0, 1]);
    expect(
      trade.every(
        (e) =>
          e.tick === pair.ledger.find((hit) => hit.kind === 'bin')?.tick && e.note === 'No bump',
      ),
    ).toBe(true);
    expect(trade.map((e) => e.ops)).toEqual(Array(2).fill([{ kind: 'addChips', chips: 8 }]));
    for (const opts of [
      { discs: 1 },
      { dive: true },
      { exhibits: { choices: { tradingPlaces: [0] } } },
    ])
      expect(events(run('tradingPlaces', opts), 'tradingPlaces')).toHaveLength(0);
  });

  it('keeps Auto lanes solid and credits the first half pulse to its chip, with full pulses on aimed passages', () => {
    const d = run('vanishingPoint');
    expect(d.tracks).toEqual(simulateDrop(base).tracks);
    expect(events(d, 'vanishingPoint')).toMatchObject([
      { targetPeg: 2, ops: [{ kind: 'addChips', chips: 16 }] },
    ]);
    const pulses = d.ledger.filter((e) => e.kind === 'pulse' && e.pulseRelic === 'vanishingPoint');
    expect(pulses).toHaveLength(4);
    expect(
      pulses.every(
        (e) =>
          e.kind === 'pulse' && e.strengthMilli === 500 && e.sourcePegId === 2 && e.discId === 0,
      ),
    ).toBe(true);
    const aimed = run('vanishingPoint', { exhibits: { choices: { vanishingPoint: [2] } } });
    expect(aimed.ledger.some((e) => e.kind === 'contact' && e.pegId === 2)).toBe(false);
    expect(
      aimed.ledger.filter(
        (e) => e.kind === 'pulse' && e.strengthMilli === 1000 && e.pulseRelic === 'vanishingPoint',
      ),
    ).toHaveLength(4);
  });

  it('shows and plays the same default band, avoiding phased anchors and respecting covers', () => {
    expect(bandAnchors(cabinet, pegs, new Set())).toEqual([9, 10]);
    expect(bandAnchors(cabinet, pegs, new Set([9]))).toEqual([22, 23]);
    expect(bandAnchors(cabinet, pegs, new Set([9]), [2, 3])).toEqual([2, 3]);
    const d = run('rubberBand', { x: 300, discs: 1 });
    expect(events(d, 'rubberBand')).toMatchObject([{ note: 'Anchor', targetPeg: 10 }]);
    for (const id of [
      'rubberBand',
      'vanishingPoint',
      'tradingPlaces',
      'forbiddenFruit',
      'safetyPin',
    ] as const) {
      const opts = { hazards: new Map([[2, 'rustPeg' as const]]) };
      const covered = run(id, {
        ...opts,
        encounter: { ...encounter(startContract(1), cabinet), covered: [0] },
      });
      expect(covered.ledger).toEqual(simulateDrop({ ...base, ...opts }).ledger);
    }
  });

  it('ignores a covered Vanishing Point selection when placing the automatic Rubber Band', () => {
    const plan = encounter(startContract(1), cabinet);
    const input: DropInput = {
      ...base,
      discs: 1,
      relics: ['rubberBand', 'vanishingPoint'],
      encounter: { ...plan, covered: [1] },
    };
    const exhibits = { choices: { vanishingPoint: [9] } };
    // At 300 only the anchor payout changes. At 301 the chip bounces three times.
    for (const [x, payout] of [
      [300, 2353],
      [301, 1053],
    ] as const) {
      const baseline = simulateDrop({ ...input, x });
      const covered = simulateDrop({ ...input, x, exhibits });
      expect(covered.settlement.payout).toBe(payout);
      expect(covered.tracks).toEqual(baseline.tracks);
      expect(covered.ledger).toEqual(baseline.ledger);
    }
    const exposed = simulateDrop({ ...input, x: 300, exhibits, encounter: plan });
    expect(exposed.settlement.payout).toBe(2145);
  });

  it('guards a second drain after Auto Fruit and never consumes Auto Pin for a Quotient conversion', () => {
    const hazards = new Map(pegs.map((p) => [p.id, 'rustPeg' as const]));
    const d = run('safetyPin', { discs: 1, hazards, relics: ['safetyPin', 'forbiddenFruit'] });
    const fruit = events(d, 'forbiddenFruit');
    const pin = events(d, 'safetyPin');
    expect(fruit).toMatchObject([{ targetPeg: 2, ops: [{ kind: 'addChips', chips: 20 }] }]);
    expect(pin).toMatchObject([{ ops: [{ kind: 'addChips', chips: 12 }] }]);
    expect(pin[0]!.tick).toBeGreaterThan(fruit[0]!.tick);
    const guarded = run('safetyPin', {
      hazards: new Map([[2, 'rustPeg']]),
      placements: new Map([[3, 'quotientPeg']]),
    });
    expect(events(guarded, 'safetyPin')).toHaveLength(0);
    expect(
      events(run('safetyPin', { hazards, exhibits: { used: { safetyPin: true } } }), 'safetyPin'),
    ).toHaveLength(0);
  });

  it('rewards aiming at a drain, scales small prints and conversions, and caps large ones', () => {
    const hazards = new Map([[2, 'rustPeg' as const]]);
    const d = run('forbiddenFruit', {
      discs: 1,
      hazards,
      relicRanks: { forbiddenFruit: 3 },
      exhibits: { choices: { forbiddenFruit: [2] } },
    });
    expect(events(d, 'forbiddenFruit')).toMatchObject([{ ops: [{ kind: 'addChips', chips: 40 }] }]);
    const next = d.ledger.find((e) => e.kind === 'contact' && !e.hazard && !e.passed);
    expect(next).toMatchObject({ ops: [{ kind: 'addChips', chips: 8 }] });
    const trace = rememberPath(d);
    trace.prints = [{ ...trace.paint[0]!, base: 8 }];
    expect([0, 1, 2, 3].map((rank) => imprintFor('stencil', trace, rank)?.base)).toEqual([
      8, 11, 14, 18,
    ]);
    trace.prints[0]!.base = 999;
    expect(imprintFor('stencil', trace, 3)?.base).toBe(90);
  });

  it('sweeps a fast chip against the finite band and leaves a departing chip alone', () => {
    const a = pegs[2]!,
      b = pegs[3]!;
    const x = (a.x + b.x) / 2;
    const body = { x, y: a.y + 30, vx: 0, vy: 4000 };
    expect(bounceBand(body, x, a.y - 20, a, b, 10)).toBe(true);
    expect(body.vy).toBeLessThan(0);
    expect(bounceBand(body, x, body.y, a, b, 10)).toBe(false);
    expect(
      bounceBand({ ...body, x: b.x + 10, vy: 2000, y: a.y + 30 }, b.x + 10, a.y - 20, a, b, 10),
    ).toBe(false);
  });
});
