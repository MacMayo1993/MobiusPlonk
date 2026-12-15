import { describe, expect, it } from 'vitest';
import {
  mulMilli,
  START_TALLY,
  buildPegs,
  chuteX,
  EMPTY_BOARD,
  PLONK_RANK,
  PROTOTYPE_CABINET,
  simulateDrop,
  STARTER_CABINET,
  type DropInput,
  type RelicId,
} from '../index.ts';

function runDrop(overrides: Partial<DropInput> = {}) {
  return simulateDrop({
    cabinet: STARTER_CABINET,
    placements: new Map(),
    x: chuteX(STARTER_CABINET, 2),
    seed: 17,
    ...overrides,
  });
}

describe('new relics', () => {
  it('keeps the early column lead and lets a busy row overtake it at the cap', () => {
    const pegs = buildPegs(STARTER_CABINET);
    for (const [prior, row, column] of [
      [0, 1, 2],
      [4, 2, 2],
      [29, 7, 6],
      [30, 7, 6],
    ] as const) {
      const memory = {
        ...EMPTY_BOARD,
        rowLedgerHits: Object.fromEntries(pegs.map((p) => [p.row, prior])),
        columnLedgerHits: Object.fromEntries(
          pegs.map((p) => [Math.round(p.x), Math.min(18, prior)]),
        ),
      };
      const hit = runDrop({ relics: ['rowLedger', 'columnLedger'], memory }).ledger.find(
        (e) => e.kind === 'contact',
      )!;
      expect(hit.ops.slice(-2)).toEqual([
        { kind: 'addChips', chips: row },
        { kind: 'addChips', chips: column },
      ]);
    }
  });
  it('builds and caps separate row and column bonuses across drops', () => {
    const pegs = buildPegs(STARTER_CABINET);
    const rowLedgerHits = Object.fromEntries(pegs.map((peg) => [peg.row, 9]));
    const columnLedgerHits = Object.fromEntries(pegs.map((peg) => [Math.round(peg.x), 17]));
    const initial = { ...EMPTY_BOARD, rowLedgerHits, columnLedgerHits };
    const first = runDrop({ relics: ['rowLedger', 'columnLedger'], memory: initial });
    const second = runDrop({ relics: ['rowLedger', 'columnLedger'], memory: first.memory });
    const baseline = runDrop();

    for (const [drop, memory] of [
      [first, initial],
      [second, first.memory],
    ] as const) {
      const rows: Record<number, number> = { ...memory.rowLedgerHits };
      const columns: Record<number, number> = { ...memory.columnLedgerHits };
      const contacts = drop.ledger.filter((event) => event.kind === 'contact');
      const baseContacts = baseline.ledger.filter((event) => event.kind === 'contact');
      expect(contacts.length).toBeGreaterThan(0);
      expect(contacts.map((event) => event.pegId)).toEqual(
        baseContacts.map((event) => event.pegId),
      );
      contacts.forEach((event, i) => {
        const peg = pegs[event.pegId]!;
        const column = Math.round(peg.x);
        rows[peg.row] = Math.min(30, rows[peg.row]! + 1);
        columns[column] = Math.min(18, columns[column]! + 1);
        expect(event.ops).toEqual([
          ...baseContacts[i]!.ops,
          { kind: 'addChips', chips: 1 + Math.floor(rows[peg.row]! / 5) },
          { kind: 'addChips', chips: 2 * (1 + Math.floor(columns[column]! / 9)) },
        ]);
      });
      expect(drop.memory.rowLedgerHits).toEqual(rows);
      expect(drop.memory.columnLedgerHits).toEqual(columns);
    }
    expect(Object.values(rowLedgerHits).every((hits) => hits === 9)).toBe(true);
    expect(Object.values(columnLedgerHits).every((hits) => hits === 17)).toBe(true);
  });

  it('Dalí splashes and max-rank Sympathetic echoes use their own repeat rewards', () => {
    let repeatSplashes = 0;
    let multiplierEchoes = 0;
    for (let seed = 0; seed < 6; seed++) {
      const { ledger } = runDrop({
        seed,
        discs: 6,
        relics: ['savantDali', 'savantGalton', 'sympatheticBins'],
        relicRanks: { sympatheticBins: 3 },
      });
      const splashed = new Set<string>();
      const slabs = new Set<string>();
      let across = false;
      let landing: Extract<(typeof ledger)[number], { kind: 'bin' }> | undefined;
      for (const e of ledger) {
        if (e.kind === 'bin') {
          landing = e;
          const key = e.row + e.bin;
          across = !slabs.has(key) && slabs.has((e.row === 'top' ? 'bottom' : 'top') + e.bin);
          slabs.add(key);
        }
        if (e.kind !== 'relic' || !landing) continue;
        const bins = landing.row === 'top' ? STARTER_CABINET.topBins!.bins : STARTER_CABINET.bins;
        if (
          e.relic === 'sympatheticBins' &&
          !e.landingBonus &&
          bins[landing.bin]!.effect.kind === 'mult'
        ) {
          expect(e.ops).toEqual([
            across ? { kind: 'addChips', chips: 35 } : { kind: 'addMult', milli: 500 },
            { kind: 'addMult', milli: 750 },
          ]);
          multiplierEchoes++;
        }
        if (e.relic !== 'savantDali') continue;
        const expected = [];
        for (const index of [landing.bin - 1, landing.bin + 1]) {
          const effect = bins[index]?.effect;
          if (effect?.kind === 'chips') expected.push({ kind: 'addChips', chips: effect.chips });
          if (effect?.kind !== 'mult') continue;
          const key = landing.row + index;
          if (landing.discId >= 6 || splashed.has(key)) {
            expected.push({ kind: 'addMult', milli: effect.factorMilli - 1000 });
            repeatSplashes++;
          } else {
            expected.push({ kind: 'mulMult', factorMilli: effect.factorMilli });
            splashed.add(key);
          }
        }
        expect(e.ops).toEqual(expected);
      }
    }
    expect(repeatSplashes).toBeGreaterThan(0);
    expect(multiplierEchoes).toBeGreaterThan(0);
  });

  it('Miró shares six links across the drop and only pays on linked contacts from the third link', () => {
    let revisits = 0;
    let outsiders = 0;
    for (const seed of [1, 2, 3, 4]) {
      const drop = runDrop({ relics: ['savantMiro'], seed, discs: 3 });
      const linked = new Set<number>();
      const expected = [];
      for (const e of drop.ledger) {
        if (e.kind !== 'contact' || e.passed) continue;
        const known = linked.has(e.pegId);
        const added = !known && linked.size < 6;
        expect(!!e.miroLink).toBe(added);
        if (added) linked.add(e.pegId);
        if (!linked.has(e.pegId)) outsiders++;
        else if (linked.size >= 3) {
          if (known) revisits++;
          const weight = known && linked.size === 6 ? 3 : linked.size;
          expected.push([
            e.tick,
            e.discId,
            e.pegId,
            [
              { kind: 'addChips', chips: 25 * weight },
              { kind: 'addMult', milli: 250 * weight },
            ],
          ]);
        }
      }
      const payouts = drop.ledger.flatMap((e) =>
        e.kind === 'relic' && e.relic === 'savantMiro' ? [[e.tick, e.discId, e.webPeg, e.ops]] : [],
      );
      expect(linked.size).toBe(6);
      expect(payouts).toEqual(expected);
    }
    expect(revisits).toBeGreaterThan(0);
    expect(outsiders).toBeGreaterThan(0);
  });

  it('Antipode Launcher starts a rising red disc from the bottom', () => {
    const res = runDrop({ relics: ['antipodeLauncher'] });
    const launch = res.ledger.find((e) => e.kind === 'launch');
    expect(launch?.kind === 'launch' && launch.face).toBe(1);
    expect(res.tracks[0]!.ys[0]!).toBeGreaterThan(STARTER_CABINET.height / 2);
  });

  it('Pendulum Drop alternates blue and red launches across consecutive drops', () => {
    const first = runDrop({ relics: ['pendulumDrop'], memory: EMPTY_BOARD });
    const second = runDrop({ relics: ['pendulumDrop'], memory: first.memory });
    const l1 = first.ledger.find((e) => e.kind === 'launch');
    const l2 = second.ledger.find((e) => e.kind === 'launch');
    expect(l1?.kind === 'launch' && l1.face).toBe(0);
    expect(l2?.kind === 'launch' && l2.face).toBe(1);
  });

  it('Solar Inversion launches a mirrored opposite-face disc from the opposite end', () => {
    const res = runDrop({ relics: ['solarInversion'], x: chuteX(STARTER_CABINET, 1) });
    const launches = res.ledger.filter((e) => e.kind === 'launch');
    expect(launches).toHaveLength(2);
    expect(launches.map((l) => l.face).sort()).toEqual([0, 1]);
  });

  it('Euclid’s Chord warps a disc hitting the portal peg to its diagonal partner and adds mult', () => {
    const pegs = buildPegs(STARTER_CABINET);
    const highRow = 1;
    const upperRight = pegs.find(
      (p) => p.row === highRow && p.col === STARTER_CABINET.rows[highRow]!.count - 2,
    )!;
    // Aim directly over the upper-right portal peg across several seeds until it strikes it.
    let warped = false;
    for (let seed = 1; seed <= 20; seed++) {
      const res = runDrop({ relics: ['euclidsChord'], x: upperRight.x, seed });
      if (
        res.ledger.some((e) => e.kind === 'warp') &&
        res.ledger.some((e) => e.kind === 'relic' && e.relic === 'euclidsChord')
      ) {
        warped = true;
        break;
      }
    }
    expect(warped).toBe(true);
  });

  it('Klein Loop links the 1st and 4th distinct pegs hit into a wormhole', () => {
    // Use multi-disc drop so later discs hit the linked 1st/4th pegs.
    let warped = false;
    for (let seed = 1; seed <= 30; seed++) {
      const res = runDrop({ relics: ['kleinLoop'], discs: 3, seed });
      if (res.ledger.some((e) => e.kind === 'relic' && e.relic === 'kleinLoop')) {
        warped = true;
        break;
      }
    }
    expect(warped).toBe(true);
  });

  it('Aperture Shift fires on rail crossing and awards +20 chips', () => {
    // Launch near the left rail so the disc crosses quickly.
    let shifted = false;
    for (let seed = 1; seed <= 20; seed++) {
      const res = runDrop({
        relics: ['apertureShift'],
        x: STARTER_CABINET.railLeft + STARTER_CABINET.discRadius * 2,
        seed,
      });
      if (res.ledger.some((e) => e.kind === 'relic' && e.relic === 'apertureShift')) {
        shifted = true;
        break;
      }
    }
    expect(shifted).toBe(true);
  });

  it('Gold-Notch Mitosis adds an extra disc only on critical drops', () => {
    const normal = runDrop({ relics: ['goldNotchMitosis'], crit: false });
    const crit = runDrop({ relics: ['goldNotchMitosis'], crit: true });
    expect(normal.stats.discs).toBe(1);
    expect(crit.stats.discs).toBe(3);
  });

  it('lets a red crit partner score and read the gallery before any physical crossing', () => {
    const { ledger, tracks } = runDrop({
      crit: true,
      x: 250,
      relics: ['brassResonance', 'sympatheticBins', 'dittoMark'],
    });
    expect(tracks[1]!.ys[1]).toBeLessThan(tracks[1]!.ys[0]!);
    const partner = ledger.filter((e) => 'discId' in e && e.discId === 1);
    expect(partner.some((e) => e.kind === 'cross')).toBe(false);
    expect(partner).toContainEqual(
      expect.objectContaining({ kind: 'relic', relic: 'brassResonance', read: -1 }),
    );
    expect(partner).toContainEqual(expect.objectContaining({ kind: 'bin', row: 'top', face: 1 }));
    expect(ledger.at(-1)).toMatchObject({
      physicalCrossings: ledger.filter((e) => e.kind === 'cross').length,
    });
  });

  it('keeps a red primary and its extras on their relic-selected side', () => {
    for (const relic of ['antipodeLauncher', 'pendulumDrop'] as const) {
      const { ledger } = runDrop({
        crit: true,
        x: 180,
        discs: 2,
        relics: [relic, 'goldNotchMitosis', 'solarInversion'],
        relicRanks: { goldNotchMitosis: PLONK_RANK },
        memory: { ...EMPTY_BOARD, dropParity: 1 },
      });
      const launches = ledger.filter((e) => e.kind === 'launch');
      expect(launches.map((e) => e.face)).toEqual([1, 0, 1, 1, 1, 0]);
      expect(launches.filter((e) => e.critPair).map((e) => e.x)).toEqual([180, 180]);
      expect(launches.at(-1)?.x).toBe(STARTER_CABINET.width - 180);
      expect(new Set(launches.filter((e) => e.face === 1).map((e) => e.x)).size).toBe(4);
    }
  });

  it('keeps the two-chip fan on a cabinet with only bottom catchers', () => {
    const { ledger } = runDrop({ crit: true, x: 270, cabinet: PROTOTYPE_CABINET });
    const starts = ledger.filter((e) => e.kind === 'launch');
    expect(starts.map((e) => e.face)).toEqual([0, 0]);
    expect(starts[0]!.x).toBeLessThan(starts[1]!.x);
    expect(starts.every((e) => !e.critPair)).toBe(true);
  });

  it('Prism Cascade spawns a copy on the 8th peg contact', () => {
    let cascaded = false;
    for (let seed = 1; seed <= 20; seed++) {
      const res = runDrop({ relics: ['prismCascade'], discs: 2, seed });
      if (res.ledger.some((e) => e.kind === 'relic' && e.relic === 'prismCascade')) {
        cascaded = true;
        break;
      }
    }
    expect(cascaded).toBe(true);
  });

  it('Bin Echo rebounds an opposite-face copy on the first bin landing', () => {
    const res = runDrop({ relics: ['binEcho'] });
    expect(res.ledger.some((e) => e.kind === 'relic' && e.relic === 'binEcho')).toBe(true);
    expect(res.stats.discs).toBeGreaterThanOrEqual(2);
  });

  it('Ghost Reel launches a phantom copy at the previous drop’s X coordinate', () => {
    const first = runDrop({ relics: ['ghostReel'], x: chuteX(STARTER_CABINET, 0) });
    const second = runDrop({
      relics: ['ghostReel'],
      x: chuteX(STARTER_CABINET, 4),
      memory: first.memory,
    });
    expect(first.stats.discs).toBe(1);
    expect(second.stats.discs).toBe(2);
    expect(second.ledger.some((e) => e.kind === 'relic' && e.relic === 'ghostReel')).toBe(true);
  });

  it('Billiard Resonance awards chips and mult when two discs collide mid-air', () => {
    const diameter = STARTER_CABINET.discRadius * 2;
    const res = runDrop({
      relics: ['billiardResonance'],
      x: 300,
      discs: 2,
      launchSpacing: diameter + 0.2,
      seed: 29,
    });
    expect(res.ledger.some((e) => e.kind === 'relic' && e.relic === 'billiardResonance')).toBe(
      true,
    );
  });

  it.each([
    { polish: false, boss: null, chips: 8, milli: 150 },
    { polish: true, boss: null, chips: 15, milli: 300 },
    { polish: false, boss: 'blank', chips: 4, milli: 75 },
    { polish: true, boss: 'blank', chips: 8, milli: 150 },
  ] as const)(
    'Violet Fusion pays both faces with polish=$polish and boss=$boss',
    ({ polish, boss, chips, milli }) => {
      const relics: RelicId[] = ['violetFusion', 'solarInversion'];
      if (polish) relics.push('polarityPolish');
      const { ledger, tracks } = runDrop({ x: 300, crit: true, discs: 2, seed: 9, relics, boss });
      const purple = tracks.find((track) => track.purpleAt !== undefined);
      expect(purple).toBeDefined();
      const hits = ledger
        .filter((event) => event.kind === 'contact')
        .filter((hit) => hit.discId === purple!.discId && hit.tick > purple!.purpleAt!);
      expect(new Set(hits.map((hit) => hit.face))).toEqual(new Set([0, 1]));
      const blue = { kind: 'addChips', chips };
      const red = { kind: 'addMult', milli };
      for (const hit of hits) expect(hit.ops).toEqual(hit.face === 0 ? [blue, red] : [red, blue]);
    },
  );

  it('Chorus Effect adds mult on peg contacts while 2+ discs are active', () => {
    const res = runDrop({ relics: ['chorusEffect'], discs: 2, seed: 11 });
    expect(res.ledger.some((e) => e.kind === 'relic' && e.relic === 'chorusEffect')).toBe(true);
  });

  it('Sympathetic Bins re-triggers a bin when two discs land in the same bin', () => {
    let fired = false;
    for (let seed = 1; seed <= 30; seed++) {
      const res = runDrop({ relics: ['sympatheticBins'], discs: 3, seed });
      if (
        res.ledger.some(
          (e) => e.kind === 'relic' && e.relic === 'sympatheticBins' && !e.landingBonus,
        )
      ) {
        fired = true;
        break;
      }
    }
    expect(fired).toBe(true);
  });

  it('shares each flip Savant’s cooldown across chips and reopens at exactly 240 ticks', () => {
    const edges = buildPegs(STARTER_CABINET).filter(
      (peg) => peg.col === 0 || peg.col === STARTER_CABINET.rows[peg.row]!.count - 1,
    );
    const relics: RelicId[] = ['savantMagritte', 'savantEuclid', 'savantMobius', 'apertureShift'];
    const drop = runDrop({
      seed: 60,
      discs: 3,
      x: 65,
      placements: new Map(edges.map((peg) => [peg.id, 'seamMagnet'])),
      ranks: edges.map((peg) => ({ pegId: peg.id, rank: PLONK_RANK })),
      relics,
      relicRanks: Object.fromEntries(relics.map((id) => [id, PLONK_RANK])),
    });
    const activations = (id: RelicId) =>
      drop.ledger.flatMap((e) =>
        e.kind === 'relic' && e.relic === id ? [[e.tick, e.discId]] : [],
      );
    expect(drop.stats.physicalCrossings).toBe(30);
    expect(activations('savantMagritte')).toEqual([
      [1, 0],
      [249, 2],
    ]);
    expect(activations('savantMobius')).toEqual([
      [1, 0],
      [249, 2],
    ]);
    // The empty first route doesn't spend Euclid's charge. Chip 2 uses it exactly 2s later.
    expect(activations('savantEuclid')).toEqual([
      [10, 0],
      [250, 2],
    ]);
    const route: number[] = [];
    for (const e of drop.ledger) {
      if (!('discId' in e) || e.discId !== 2) continue;
      if (e.kind === 'contact' && !e.passed) route.push(e.pegId);
      if (e.kind === 'cross' && e.tick < 250) route.length = 0;
      if (e.kind === 'relic' && e.relic === 'savantEuclid')
        expect(e.proofPegs).toEqual([...route].reverse());
    }
  });

  it('Euclid replays every peg struck since the last crossing in reverse order on the new face', () => {
    let proved = false;
    for (let seed = 1; seed <= 25; seed++) {
      const res = runDrop({
        relics: ['savantEuclid', 'savantMobius'],
        x: STARTER_CABINET.railLeft + STARTER_CABINET.discRadius * 2,
        seed,
      });
      const euclid = res.ledger.find((e) => e.kind === 'relic' && e.relic === 'savantEuclid');
      if (euclid && euclid.kind === 'relic' && euclid.proofPegs && euclid.proofPegs.length > 0) {
        // Verify Möbius fired before Euclid on the same crossing tick.
        const mobiusIdx = res.ledger.findIndex(
          (e) => e.kind === 'relic' && e.relic === 'savantMobius' && e.tick === euclid.tick,
        );
        const euclidIdx = res.ledger.indexOf(euclid);
        expect(mobiusIdx).toBeLessThan(euclidIdx);
        proved = true;
        break;
      }
    }
    expect(proved).toBe(true);
  });

  it('Möbius raises mult by 10% on eligible crossings, between +0.60 and +20', () => {
    let flips = 0;
    for (const seed of [1, 3, 7]) {
      const drop = runDrop({
        relics: ['savantMobius'],
        dive: true,
        discs: 2,
        seed,
        placements: new Map(buildPegs(STARTER_CABINET).map((p) => [p.id, 'glassPeg'])),
      });
      let before = START_TALLY;
      for (const event of drop.ledger) {
        if (event.kind === 'relic' && event.relic === 'savantMobius') {
          expect(event.ops).toEqual([
            {
              kind: 'addMult',
              milli: Math.min(20000, Math.max(600, mulMilli(before.multMilli, 100))),
            },
          ]);
          expect(event.after.chips).toBe(before.chips);
          flips++;
        }
        if ('after' in event) before = event.after;
      }
    }
    expect(flips).toBeGreaterThan(0);
  });

  it('shares two Galton forks across a multi-chip launch', () => {
    const drop = runDrop({ relics: ['savantGalton'], discs: 3 });
    expect(drop.ledger.filter((e) => e.kind === 'split')).toHaveLength(2);
  });

  it('lets Magritte answer an Inverter Gate without crediting a rail crossing', () => {
    const drop = runDrop({
      relics: ['savantMagritte'],
      placements: new Map(buildPegs(STARTER_CABINET).map((p) => [p.id, 'inverterGate'])),
    });
    const first = drop.ledger.find((e) => e.kind === 'split');
    expect(first).toBeDefined();
    expect(
      drop.ledger.some(
        (e) => e.kind === 'gateFlip' && e.tick === first!.tick && e.pegId === first!.pegId,
      ),
    ).toBe(true);
    expect(drop.stats.physicalCrossings).toBe(drop.ledger.filter((e) => e.kind === 'cross').length);
    const uses = drop.ledger.filter((e) => e.kind === 'relic' && e.relic === 'savantMagritte');
    expect(uses.every((e, i) => i === 0 || e.tick - uses[i - 1]!.tick >= 240)).toBe(true);
  });

  it('Galton forks and counts physical landings on both rows, then pays only on a closing drop', () => {
    const rows = new Set<string>();
    for (const seed of [1, 2, 3, 13]) {
      const input: Partial<DropInput> = {
        relics: ['savantGalton', 'binEcho'],
        seed,
        galtonRound: { centerChips: 3, pointsToClear: Number.MAX_SAFE_INTEGER },
      };
      const drop = runDrop(input);
      const landings = drop.ledger.filter((e) => e.kind === 'bin');
      expect(landings.length).toBe(drop.stats.discs);
      expect(landings.length).toBeGreaterThanOrEqual(4);
      const center = landings.filter((e) => e.bin === 2 || e.bin === 3);
      for (const e of center) rows.add(e.row);
      expect(drop.galtonCenterChips).toBe(3 + center.length);
      expect(drop.ledger.some((e) => e.kind === 'relic' && e.relic === 'savantGalton')).toBe(false);
      for (const closing of [
        { lastDrop: true },
        { galtonRound: { centerChips: 3, pointsToClear: 1 } },
      ]) {
        const final = runDrop({ ...input, ...closing });
        const awards = final.ledger.flatMap((e) =>
          e.kind === 'relic' && e.relic === 'savantGalton' ? [e.ops] : [],
        );
        expect(awards).toEqual([
          [{ kind: 'mulMult', factorMilli: Math.min(4, 3 + center.length) * 1000 }],
        ]);
      }
    }
    expect(rows.size).toBe(2);
  });

  it('keeps the split allowance across Escher returns and counts only chips that stay in a slot', () => {
    for (const seed of [1, 2, 3, 4]) {
      const d = runDrop({
        relics: ['savantGalton', 'savantEscher'],
        seed,
        galtonRound: { centerChips: 0, pointsToClear: 1 },
      });
      const warped = new Set(
        d.ledger.flatMap((e) =>
          e.kind === 'relic' && e.relic === 'savantEscher' ? [e.discId] : [],
        ),
      );
      expect(warped.size).toBeGreaterThan(0);
      expect(d.stats.discs).toBeLessThanOrEqual(8);
      const parked = d.ledger.filter(
        (e) => e.kind === 'bin' && !warped.has(e.discId) && (e.bin === 2 || e.bin === 3),
      );
      expect(d.galtonCenterChips).toBe(parked.length);
    }
  });

  it('stays deterministic when all 13 new relics are active together', () => {
    const allNew: RelicId[] = [
      'antipodeLauncher',
      'pendulumDrop',
      'solarInversion',
      'euclidsChord',
      'kleinLoop',
      'apertureShift',
      'goldNotchMitosis',
      'prismCascade',
      'binEcho',
      'ghostReel',
      'billiardResonance',
      'chorusEffect',
      'sympatheticBins',
    ];
    const a = runDrop({ relics: allNew, crit: true, seed: 99 });
    const b = runDrop({ relics: allNew, crit: true, seed: 99 });
    expect(a.settlement).toEqual(b.settlement);
    expect(a.stats).toEqual(b.stats);
  });
});

describe('shared legendary triggers', () => {
  it('keeps Magritte spent when Escher returns a twin long after the cooldown', () => {
    const drop = runDrop({ seed: 7, relics: ['savantMagritte', 'savantEscher'] });
    const activations = drop.ledger.filter((e) => e.kind === 'relic').map((e) => e.relic);
    expect(activations).toEqual(['savantMagritte', 'savantEscher']);
    expect(drop.ledger.some((e) => e.kind === 'cross' && e.discId === 2)).toBe(true);
  });
  it('shares one warp among all forks and counts both catcher rows by column', () => {
    const rows = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const drop = runDrop({
        seed,
        discs: 3,
        relics: ['savantGalton', 'savantEscher'],
        closingColumns: [2],
      });
      const bins = drop.ledger.filter((e) => e.kind === 'bin');
      for (const e of bins) rows.add(e.row);
      expect(drop.closingColumns).toEqual([...new Set([2, ...bins.map((e) => e.bin)])]);
      expect(
        drop.ledger.filter((e) => e.kind === 'relic' && e.relic === 'savantEscher'),
      ).toHaveLength(1);
    }
    expect(rows.size).toBe(2);
  });
  it('keeps Galton from paying the closing bonus on every drop after reaching the score goal', () => {
    const bonus = (closingColumns: number[]) =>
      runDrop({
        seed: 1,
        closingColumns,
        relics: ['savantGalton'],
        galtonRound: { centerChips: 3, pointsToClear: 0 },
      }).ledger.some((e) => e.kind === 'relic' && e.relic === 'savantGalton');
    expect(bonus([])).toBe(false);
    expect(bonus([0, 1, 2, 3, 4])).toBe(true);
  });
});
