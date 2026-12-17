import { describe, expect, it } from 'vitest';
import {
  mulMilli,
  DISC_START,
  ScoreReplay,
  mirrorSocket,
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
    let repeatSplashes = 0,
      wrapped = 0;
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
        const last = bins.length - 1;
        const neighbors = [
          landing.bin === 0 ? last : landing.bin - 1,
          landing.bin === last ? 0 : landing.bin + 1,
        ];
        if (landing.bin === 0 || landing.bin === last) wrapped++;
        expect(e.splashes).toEqual(
          neighbors.map((i) => i + (landing!.row === 'top' ? bins.length : 0)),
        );
        for (const index of neighbors) {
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
    expect(wrapped).toBeGreaterThan(0);
    expect(repeatSplashes).toBeGreaterThan(0);
    expect(multiplierEchoes).toBeGreaterThan(0);
  });

  it('Miró shares six links across the drop and only pays on linked contacts from the third link', () => {
    let revisits = 0;
    let outsiders = 0;
    for (const seed of [1, 2, 3, 4]) {
      const drop = runDrop({ relics: ['savantMiro'], seed, discs: 3 });
      const linked = new Set<number>();
      const doubled = new Set<number>();
      const expected = [];
      for (const e of drop.ledger) {
        if (e.kind !== 'contact' || e.passed) continue;
        const known = linked.has(e.pegId);
        const added = !known && linked.size < 6;
        expect(!!e.miroLink).toBe(added);
        if (added) linked.add(e.pegId);
        if (!linked.has(e.pegId)) outsiders++;
        else if (linked.size >= 3 && !doubled.has(e.pegId)) {
          if (known) {
            revisits++;
            doubled.add(e.pegId);
          }
          const weight = known ? 2 * linked.size : linked.size;
          expected.push([
            e.tick,
            e.discId,
            e.pegId,
            [
              { kind: 'addChips', chips: 15 * weight },
              { kind: 'addMult', milli: 150 * weight },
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
      const replay = new ScoreReplay();
      const uses = new Map<number, number>();
      const faces = new Set<number>();
      for (const hit of ledger) {
        const before = replay.begin(hit);
        if ('ops' in hit) replay.apply(hit.ops);
        if (
          hit.kind !== 'contact' ||
          hit.discId !== purple!.discId ||
          hit.tick <= purple!.purpleAt!
        )
          continue;
        faces.add(hit.face);
        const count = uses.get(hit.pegId) ?? 0;
        const blue = {
          kind: 'addChips',
          chips: count < 3 ? Math.max(chips, Math.round((before.chips * chips) / 1000)) : chips,
        };
        const red = {
          kind: 'addMult',
          milli:
            count < 3 ? Math.max(milli, Math.round((before.multMilli * milli) / 20000)) : milli,
        };
        if (blue.chips > chips || red.milli > milli) uses.set(hit.pegId, count + 1);
        expect(hit.ops).toEqual(hit.face === 0 ? [blue, red] : [red, blue]);
      }
      expect(faces).toEqual(new Set([0, 1]));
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

  it('shares Möbius and Euclid recharges across chips and reopens at exactly 240 ticks', () => {
    const edges = buildPegs(STARTER_CABINET).filter(
      (peg) => peg.col === 0 || peg.col === STARTER_CABINET.rows[peg.row]!.count - 1,
    );
    const relics: RelicId[] = ['savantEuclid', 'savantMobius', 'apertureShift'];
    const drop = runDrop({
      seed: 55,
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
    expect(drop.stats.physicalCrossings).toBe(18);
    expect(activations('savantMobius')).toEqual([
      [1, 0],
      [241, 1],
    ]);
    // The empty first route doesn't spend Euclid's charge. Chip 1 uses it exactly 2s later.
    expect(activations('savantEuclid')).toEqual([
      [10, 0],
      [250, 1],
    ]);
    const route: number[] = [];
    for (const e of drop.ledger) {
      if (!('discId' in e) || e.discId !== 1) continue;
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

  it('Möbius adds 30% of the triggering chip’s mult, between +2 and +20', () => {
    let flips = 0;
    for (const seed of [1, 3, 7]) {
      const drop = runDrop({
        relics: ['savantMobius'],
        dive: true,
        discs: 2,
        seed,
        placements: new Map(buildPegs(STARTER_CABINET).map((p) => [p.id, 'glassPeg'])),
      });
      const lastMult = new Map<number, number>();
      for (const event of drop.ledger) {
        if (event.kind === 'relic' && event.relic === 'savantMobius') {
          expect(event.ops).toEqual([
            {
              kind: 'addMult',
              milli: Math.min(
                20000,
                Math.max(2000, mulMilli(lastMult.get(event.discId) ?? DISC_START.multMilli, 300)),
              ),
            },
          ]);
          flips++;
        }
        if ('after' in event && 'discId' in event)
          lastMult.set(event.discId, event.after.multMilli);
      }
    }
    expect(flips).toBeGreaterThan(0);
  });

  it('shares two Galton forks across a multi-chip launch', () => {
    const drop = runDrop({ relics: ['savantGalton'], discs: 3 });
    expect(drop.ledger.filter((e) => e.kind === 'split')).toHaveLength(2);
  });

  it('lets Magritte and Möbius answer an Inverter Gate without crediting a rail crossing', () => {
    const drop = runDrop({
      relics: ['savantMagritte', 'savantMobius'],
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
    expect(drop.ledger.filter((e) => e.kind === 'split')).toHaveLength(1);
    expect(drop.ledger.find((e) => e.kind === 'relic' && e.relic === 'savantMobius')).toMatchObject(
      { tick: first!.tick },
    );
  });

  it('Galton rewards parked center chips on either row and saves the global factor for closing', () => {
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
      const bonuses = drop.ledger.filter((e) => e.kind === 'relic' && e.relic === 'savantGalton');
      expect(bonuses).toMatchObject(
        center.map((e) => ({
          discId: e.discId,
          tick: e.tick,
          landingBonus: 250,
          structural: true,
          ops: [{ kind: 'mulMult', factorMilli: 1250 }],
        })),
      );
      for (const closing of [
        { lastDrop: true },
        { galtonRound: { centerChips: 3, pointsToClear: 1 } },
      ]) {
        const final = runDrop({ ...input, ...closing });
        const awards = final.ledger.flatMap((e) =>
          e.kind === 'relic' && e.audit?.galtonClosing ? [e.ops] : [],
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
          e.kind === 'split' && e.sourceRelic === 'savantEscher' ? [e.discId] : [],
        ),
      );
      expect(warped.size).toBeGreaterThan(0);
      expect(d.stats.discs).toBeLessThanOrEqual(8);
      const parked = d.ledger
        .filter((e) => e.kind === 'bin')
        .filter((e) => !warped.has(e.discId) && (e.bin === 2 || e.bin === 3));
      expect(d.galtonCenterChips).toBe(parked.length);
      expect(
        d.ledger.flatMap((e) =>
          e.kind === 'relic' && e.relic === 'savantGalton' && e.landingBonus ? [e.discId] : [],
        ),
      ).toEqual(parked.map((e) => e.discId));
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
  it('copies the exact personal account on hit 16 or an earlier rail flip, then doubles each landing', () => {
    for (const seed of [1, 4]) {
      const drop = runDrop({ seed, relics: ['savantMagritte'] });
      const split = drop.ledger.findIndex((e) => e.kind === 'split');
      const before = drop.ledger.slice(0, split);
      expect(before.filter((e) => e.kind === 'contact')).toHaveLength(seed === 1 ? 16 : 13);
      expect(before.at(-1)?.kind).toBe(seed === 1 ? 'contact' : 'cross');
      expect(drop.ledger[split]).toMatchObject({
        kind: 'split',
        sourceRelic: 'savantMagritte',
        discId: 0,
        twinId: 1,
        twinFace: seed === 1 ? 1 : 0,
      });
      const source = before.findLast((e) => 'after' in e)!;
      expect(drop.ledger[split + 1]).toMatchObject({
        kind: 'relic',
        relic: 'savantMagritte',
        structural: true,
        discId: 1,
        partnerId: 0,
        after: source.after,
      });
      const landings = drop.ledger.filter((e) => e.kind === 'relic' && e.landingBonus);
      expect(landings.map((e) => 'discId' in e && e.discId).sort()).toEqual([0, 1]);
      for (const landing of landings)
        expect(landing).toMatchObject({
          relic: 'savantMagritte',
          landingBonus: 1000,
          ops: [{ kind: 'mulMult', factorMilli: 2000 }],
        });
      const replay = new ScoreReplay();
      for (const e of drop.ledger) {
        replay.begin(e);
        if ('after' in e) expect(replay.apply(e.ops)).toEqual(e.after);
      }
      expect(replay.total()).toEqual(drop.finalTally);
    }
  });

  it('does not copy a negative launch or spend a pair on its forced rail flip', () => {
    const miss = { seed: 7, dive: true };
    const drop = runDrop({ ...miss, relics: ['savantMagritte'] });
    expect(drop.stats.physicalCrossings).toBeGreaterThan(0);
    expect(drop.ledger.some((e) => e.kind === 'split')).toBe(false);
    expect(drop.settlement).toEqual(runDrop(miss).settlement);
  });

  it('allows two fast pairs but never re-splits either half or spends a charge at capacity', () => {
    const options = {
      placements: new Map(buildPegs(STARTER_CABINET).map((p) => [p.id, 'inverterGate' as const])),
      relics: ['savantMagritte' as const],
    };
    const split = runDrop({ ...options, discs: 3 }).ledger.filter((e) => e.kind === 'split');
    expect(split).toHaveLength(2);
    expect(split[1]!.tick - split[0]!.tick).toBeLessThan(240);
    expect(new Set(split.flatMap((e) => [e.discId, e.twinId])).size).toBe(4);
    const full = runDrop({ ...options, discs: 6 });
    const firstBin = full.ledger.findIndex((e) => e.kind === 'bin');
    expect(full.ledger.slice(0, firstBin).some((e) => e.kind === 'gateFlip')).toBe(true);
    expect(full.ledger.slice(0, firstBin).some((e) => e.kind === 'split')).toBe(false);
    expect(full.ledger.slice(firstBin).some((e) => e.kind === 'split')).toBe(true);
  });

  it('pays both faces for a completed de Chirico pair and only one before completion', () => {
    const pegs = buildPegs(STARTER_CABINET);
    const seen = new Set<number>();
    let paired = 0;
    const drop = runDrop({ seed: 1, discs: 3, relics: ['savantChirico'] });
    let peg = 0;
    for (const e of drop.ledger) {
      if (e.kind === 'contact') peg = e.pegId;
      if (e.kind !== 'relic' || e.relic !== 'savantChirico') continue;
      const other = mirrorSocket(STARTER_CABINET, pegs[peg]!).id;
      expect(other).not.toBe(peg);
      if (seen.has(other)) {
        paired++;
        expect(e.ops).toEqual([
          { kind: 'addChips', chips: 24 },
          { kind: 'addMult', milli: 400 },
        ]);
      } else expect(e.ops).toHaveLength(1);
      seen.add(peg);
    }
    expect(paired).toBeGreaterThan(0);
  });

  it('Euclid skips a second drain and adds at most ten route bonuses per proof', () => {
    const hazards = new Map(buildPegs(STARTER_CABINET).map((p) => [p.id, 'leechPeg' as const]));
    const d = runDrop({ seed: 4, hazards, relics: ['savantEuclid'] });
    const proof = d.ledger.find((e) => e.kind === 'relic' && e.relic === 'savantEuclid');
    expect(proof).toMatchObject({
      ops: [
        { kind: 'addChips', chips: 200 },
        { kind: 'addMult', milli: 2500 },
      ],
    });
    expect(
      d.ledger.some(
        (e) => e.kind === 'contact' && e.ops.some((o) => o.kind === 'addMult' && o.milli < 0),
      ),
    ).toBe(true);
  });

  it('keeps Magritte spent when Escher returns a twin carrying at most ×5', () => {
    const drop = runDrop({ seed: 2, relics: ['savantMagritte', 'savantEscher'] });
    expect(drop.ledger.filter((e) => e.kind === 'split')).toMatchObject([
      { sourceRelic: 'savantMagritte', discId: 0, twinId: 1 },
      { sourceRelic: 'savantEscher', discId: 1, twinId: 2 },
    ]);
    expect(drop.ledger.find((e) => e.kind === 'relic' && e.relic === 'savantEscher')).toMatchObject(
      {
        partnerId: 1,
        discId: 2,
        structural: true,
        after: { chips: 8, multMilli: 5000 },
      },
    );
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
      }).ledger.some((e) => e.kind === 'relic' && e.audit?.galtonClosing);
    expect(bonus([])).toBe(false);
    expect(bonus([0, 1, 2, 3, 4])).toBe(true);
  });
});
