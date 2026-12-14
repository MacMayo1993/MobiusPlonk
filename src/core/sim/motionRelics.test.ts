import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  discPhysics,
  encounter,
  fractalBlock,
  meterX,
  placementMap,
  playWidth,
  PHYSICS,
  RELICS,
  RESOLUTION,
  runUpgradeCost,
  simulateDrop,
  STARTER_CABINET as cabinet,
  startContract,
  step,
  traceDrop,
  upgradeText,
  type DropInput,
  type RelicId,
  type RunState,
} from '../index.ts';

const all = [
  'kickStart',
  'moonDust',
  'ironHeart',
  'springRim',
  'velvetRim',
  'sidecar',
  'railJet',
  'skippingStone',
  'wishbone',
  'redshift',
] as const;
const x = buildPegs(cabinet)[2]!.x + 2;
const play = (relics: readonly RelicId[], input: Partial<DropInput> = {}) =>
  simulateDrop({ cabinet, placements: new Map(), x, seed: 13, relics, ...input });

describe('motion relics', () => {
  it('changes launch speed and gravity in both directions, leaving dive entry alone', () => {
    const pair = play(['kickStart', 'moonDust'], { crit: true });
    for (const [i, sign] of [1, -1].entries()) {
      const { ys } = pair.tracks[i]!;
      // Semi-implicit Euler starts at 240 units/s and gains 468/120 each tick.
      expect(sign * (ys[1]! - ys[0]!)).toBeCloseTo((240 + 468 / 120) / 120, 4);
      expect(sign * (ys[2]! - 2 * ys[1]! + ys[0]!)).toBeCloseTo(468 / 14400, 3);
    }
    const dive = (relics: RelicId[]) => play(relics, { dive: true }).tracks[0]!.ys.slice(0, 8);
    expect(dive(['kickStart'])).toEqual(dive([]));
  });

  it('changes normal bounces, preserves light taps and composes both rims in either order', () => {
    const launch = (relics: RelicId[]) => play(['kickStart', ...relics]).tracks[0]!.ys[4]!;
    expect(launch(['springRim'])).toBeLessThan(launch([]));
    expect(launch(['velvetRim'])).toBeGreaterThan(launch([]));
    const both: RelicId[] = ['springRim', 'velvetRim'];
    expect(launch(['velvetRim', 'springRim'])).toBe(launch(both));
    expect(discPhysics(both)).toMatchObject({ lightRebound: 0.8, rebound: 0.56 });
    const taps = play(['velvetRim']).tracks[0]!.ys.slice(0, 20);
    expect(taps).toEqual(play([]).tracks[0]!.ys.slice(0, 20));
    const hard = play(['velvetRim', 'kickStart']);
    const first = hard.ledger.find((e) => e.kind === 'contact')!;
    expect(hard.ledger.find((e) => e.kind === 'relic')).toMatchObject({
      tick: first.tick,
      discId: first.discId,
      relic: 'velvetRim',
      ops: [{ kind: 'addChips', chips: 8 }],
    });
  });

  it('charges Iron Heart once per chip and skips pass-throughs', () => {
    const result = play(['ironHeart', 'sidecar'], { special: 'washer', discRank: 3 });
    const hits = new Map<number, number>();
    const paid: number[] = [];
    for (const event of result.ledger) {
      if (event.kind === 'contact' && !event.passed)
        hits.set(event.discId, (hits.get(event.discId) ?? 0) + 1);
      if (event.kind === 'relic' && event.relic === 'ironHeart') {
        expect(hits.get(event.discId)).toBe(RELICS.ironHeart.params.maxHits);
        expect(event.ops).toEqual([{ kind: 'addChips', chips: 20 }]);
        paid.push(event.discId);
      }
    }
    expect(result.ledger.some((e) => e.kind === 'contact' && e.passed)).toBe(true);
    expect(paid.sort()).toEqual([0, 1]);
    expect(result.discScores).toHaveLength(2);
    expect(traceDrop(result).settlement).toMatchObject(result.settlement);
  });

  it('rearms Sidecar on new stages even with Extra Token and an existing launch history', () => {
    const base = startContract(939);
    const initial: RunState = { ...base, relics: ['sidecar', 'extraToken'], dropsLeft: 3 };
    const launch = (s: RunState) => step(s, { type: 'launch', at: 400 });
    const first = launch(initial);
    expect(first.outcome).toBe('stage');
    for (const r of [first, launch(first.state)]) {
      const crew = r.drop!.ledger.filter((e) => e.kind === 'launch');
      expect(crew.find((e) => e.sourceRelic === 'sidecar')?.x).toBeCloseTo(
        crew[0]!.x + playWidth(cabinet) / cabinet.chutes,
      );
    }
    const later = launch({ ...initial, dropsLeft: 2, dropIndex: 1, roundScore: 0 });
    expect(later.drop!.ledger.some((e) => e.kind === 'launch' && e.sourceRelic === 'sidecar')).toBe(
      false,
    );
  });

  it('honours face, gallery order and open slots when Sidecar meets a critical release', () => {
    const crew = play(['antipodeLauncher', 'sidecar', 'solarInversion', 'goldNotchMitosis'], {
      crit: true,
      relicRanks: { sidecar: 3, goldNotchMitosis: 3 },
    });
    const group = crew.ledger.filter((e) => e.kind === 'launch');
    expect(group).toHaveLength(RESOLUTION.maxLiveDiscs);
    expect(group.slice(-2).map((e) => e.sourceRelic)).toEqual(['solarInversion', 'sidecar']);
    expect(group.at(-1)).toMatchObject({ face: 1 });
    expect(
      crew.ledger.flatMap((e) =>
        e.kind === 'upgrade' && e.ability === 'sidecar' ? [e.discId] : [],
      ),
    ).toEqual([group.at(-1)!.discId]);
    const maxed = play(['sidecar'], { relicRanks: { sidecar: 3 } });
    expect(maxed.discScores).toHaveLength(3);
    expect(maxed.ledger.filter((e) => e.kind === 'upgrade')).toHaveLength(2);
  });

  it('changes only red gravity and stacks multiplicatively with Moon Dust', () => {
    for (const rank of [0, 3]) {
      const drop = play(['moonDust', 'redshift'], { crit: true, relicRanks: { redshift: rank } });
      const normal = play(['moonDust'], { crit: true });
      expect(drop.tracks[0]!.ys.slice(0, 5)).toEqual(normal.tracks[0]!.ys.slice(0, 5));
      const red = drop.tracks[1]!.ys;
      const gravity = PHYSICS.gravity * 0.65 * (rank === 0 ? 1.4 : 1.8);
      expect(red[0]! - red[1]!).toBeCloseTo((30 + gravity / PHYSICS.tickHz) / PHYSICS.tickHz, 4);
    }
    const blue = play(['redshift'], { seed: 2 });
    const flip = blue.ledger.find((e) => e.kind === 'cross')?.tick ?? blue.ticks;
    expect(blue.tracks[0]!.ys.slice(0, flip)).toEqual(
      play([], { seed: 2 }).tracks[0]!.ys.slice(0, flip),
    );
  });

  it('fires the jet inward on slow rail exits and leaves fast dive returns alone', () => {
    const result = play(['railJet']);
    const tick = result.ledger.find((e) => e.kind === 'relic' && e.relic === 'railJet')!.tick;
    expect(result.ledger.find((e) => e.kind === 'cross')).toMatchObject({ tick, from: 'left' });
    const { xs } = result.tracks[0]!;
    expect(xs[tick]! - xs[tick + 1]!).toBeCloseTo(
      (RELICS.railJet.params.speed * PHYSICS.dampingPerTick) / PHYSICS.tickHz,
      4,
    );
    const dive = play(['railJet'], { dive: true });
    const first = dive.ledger.find((e) => e.kind === 'cross')!;
    expect(
      dive.ledger.some((e) => e.kind === 'relic' && e.relic === 'railJet' && e.tick === first.tick),
    ).toBe(false);
    for (const rank of [0, 3]) {
      let peak = 0;
      for (let seed = 0; seed < 24; seed++) {
        const sample = play(['railJet'], {
          seed,
          x: cabinet.railLeft + 8,
          relicRanks: { railJet: rank },
        });
        const uses = sample.ledger.flatMap((e) =>
          e.kind === 'relic' && e.relic === 'railJet' ? [e.ops] : [],
        );
        uses.forEach((ops, i) =>
          expect(ops).toEqual([{ kind: 'addChips', chips: Math.min(60, (i + 1) * 20) }]),
        );
        peak = Math.max(peak, uses.length);
      }
      expect(peak).toBe(rank === 0 ? 2 : 5);
    }
  });

  it('spends skips on light scoring taps, never on a pass, a hard hit or a part', () => {
    const skip = play(['skippingStone']);
    const uses = skip.ledger.filter((e) => e.kind === 'relic' && e.relic === 'skippingStone');
    expect(uses).toHaveLength(3);
    const tick = uses[0]!.tick;
    expect(skip.tracks[0]!.ys[tick + 1]!).toBeLessThan(play([]).tracks[0]!.ys[tick + 1]!);
    for (const result of [
      play(['skippingStone'], { special: 'washer' }),
      play(['skippingStone', 'kickStart']),
      play(['skippingStone'], { placements: new Map([[2, 'mint']]) }),
    ]) {
      const first = result.ledger.find((e) => e.kind === 'contact')!;
      expect(
        result.ledger.some(
          (e) => e.kind === 'relic' && e.relic === 'skippingStone' && e.tick === first.tick,
        ),
      ).toBe(false);
    }
    const pair = play(['skippingStone', 'wishbone']);
    for (const discId of [0, 1])
      expect(
        pair.ledger.filter(
          (e) => e.kind === 'relic' && e.relic === 'skippingStone' && e.discId === discId,
        ),
      ).toHaveLength(3);
  });

  it('splits launch chips on the middle row and assigns fresh accounts to the opposite face', () => {
    for (const rank of [0, 3]) {
      const opts = { relicRanks: { wishbone: rank } };
      const result = play(['wishbone'], opts);
      const splits = result.ledger.filter((e) => e.kind === 'split');
      expect(splits).toHaveLength(rank === 0 ? 1 : 2);
      for (const split of splits) {
        expect(split).toMatchObject({ discId: 0, sourceRelic: 'wishbone' });
        expect(buildPegs(cabinet)[split.pegId]!.row).toBe(5);
        const hit = result.ledger.find(
          (e) => e.kind === 'contact' && e.discId === split.discId && e.tick === split.tick,
        );
        expect(hit).toMatchObject({ passed: false, face: 1 - split.twinFace });
        expect(result.tracks[split.twinId]!.faces[0]).toBe(split.twinFace);
        if (rank === 3)
          expect(
            result.ledger.find((e) => e.kind === 'upgrade' && e.discId === split.twinId),
          ).toMatchObject({
            ability: 'wishbone',
            tick: split.tick,
            after: { chips: 48, multMilli: 1000 },
          });
      }
      expect(traceDrop(result).settlement).toMatchObject(result.settlement);
      expect(play(['wishbone'], { ...opts, recordTracks: false })).toEqual({
        ...result,
        tracks: [],
      });
    }
  });

  it('sends the Wishbone twin against the new face after a middle-row Inverter Gate', () => {
    const result = play(['wishbone'], { placements: new Map([[33, 'inverterGate']]) });
    const gate = result.ledger.find((e) => e.kind === 'gateFlip')!;
    expect(gate).toMatchObject({ pegId: 33, face: 1 });
    expect(result.ledger.find((e) => e.kind === 'split')).toMatchObject({
      tick: gate.tick,
      sourceRelic: 'wishbone',
      twinFace: 0,
    });
  });

  it('holds Wishbone while six are active and never lets a twin spend the second charge', () => {
    const result = play(['wishbone', 'skippingStone', 'redshift', 'railJet'], {
      discs: 6,
      relicRanks: { wishbone: 3 },
    });
    let live = 0;
    let blocked = false;
    const pegs = buildPegs(cabinet);
    for (const e of result.ledger) {
      if (e.kind === 'launch') live++;
      if (e.kind === 'contact' && !e.passed && pegs[e.pegId]!.row === 5 && live === 6)
        blocked = true;
      if (e.kind === 'split') {
        expect(e.discId).toBeLessThan(6);
        expect(live).toBeLessThan(RESOLUTION.maxLiveDiscs);
        live++;
      }
      if (e.kind === 'bin') live--;
    }
    expect(blocked).toBe(true);
    expect(live).toBe(0);
    expect(result.ledger.some((e) => e.kind === 'cap')).toBe(false);
  });

  it('pays Velvet Rim pairs independently for each PLONK and caps the multiplier', () => {
    const result = play(['kickStart', 'velvetRim'], { crit: true });
    for (const discId of [0, 1]) {
      const uses = result.ledger.flatMap((e) =>
        e.kind === 'relic' && e.relic === 'velvetRim' && e.discId === discId ? [e.ops] : [],
      );
      expect(uses.length).toBeGreaterThan(6);
      uses.forEach((ops, i) =>
        expect(ops).toEqual([
          { kind: 'addChips', chips: 8 },
          ...([1, 3, 5].includes(i) ? [{ kind: 'addMult', milli: 600 }] : []),
        ]),
      );
    }
  });
  it('pays Redshift only on the first solid red hit per row and PLONK, excluding hazards', () => {
    const pegs = buildPegs(cabinet);
    for (let seed = 0; seed < 12; seed++) {
      const result = play(['redshift', 'solarInversion'], {
        crit: true,
        seed,
        special: 'washer',
        hazards: new Map([[2, 'rustPeg']]),
      });
      const seen = new Set<string>();
      const expected = result.ledger.flatMap((e) => {
        if (e.kind !== 'contact' || e.face !== 1 || e.passed || e.hazard) return [];
        const key = e.discId + '-' + pegs[e.pegId]!.row;
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ discId: e.discId, tick: e.tick, ops: [{ kind: 'addChips', chips: 6 }] }];
      });
      expect(expected.length).toBeGreaterThan(0);
      expect(
        result.ledger.flatMap((e) =>
          e.kind === 'relic' && e.relic === 'redshift'
            ? [{ discId: e.discId, tick: e.tick, ops: e.ops }]
            : [],
        ),
      ).toEqual(expected);
    }
  });
  it('only permits Fractal to repeat score payments, never the hardware', () => {
    for (const id of all) {
      const pays = ['ironHeart', 'velvetRim', 'railJet', 'redshift'].includes(id);
      expect(!fractalBlock(id, 3)).toBe(pays);
      if (!pays) continue;
      const result = play(['kickStart', id], { crit: true, cardStamps: { [id]: 'fractal' } });
      const first = result.ledger.find((e) => e.kind === 'relic' && e.relic === id);
      expect(first?.kind === 'relic' && first.ops.length).toBe(1);
      const copies = result.ledger.filter(
        (e) => e.kind === 'relic' && e.relic === id && e.cardStamp === 'fractal',
      );
      expect(copies).toHaveLength(1);
      expect(copies[0]).toMatchObject({ ops: first?.kind === 'relic' ? first.ops : [] });
      expect(result.tracks).toEqual(play(['kickStart', id], { crit: true }).tracks);
    }
  });

  it('disables the whole effect when covered, including upgrades', () => {
    const plan = encounter(startContract(939), cabinet);
    const relicRanks = Object.fromEntries(all.map((id) => [id, 3]));
    expect(
      play(all, { relicRanks, encounter: { ...plan, covered: all.map((_, slot) => slot) } }),
    ).toEqual(play([]));
    for (const id of all) {
      expect([0, 1, 2, 3].map((rank) => runUpgradeCost(id, rank))).toEqual([2, 4, 9, undefined]);
      expect(upgradeText(id, 0)[0]).toBeTruthy();
      expect(upgradeText(id, 2)[1]).toBeTruthy();
    }
  });

  it('escapes locked rail pockets and produces identical results without playback tracks', () => {
    const placements = placementMap(startContract(614).placements);
    for (const j of [6, 46, 160, 219]) {
      const relics: RelicId[] =
        j === 6
          ? ['velvetRim', 'ironHeart']
          : ['kickStart', 'moonDust', 'springRim', 'heavyCoin', 'sidecar', 'solarInversion'];
      const input = {
        placements,
        seed: 39000 + j,
        x: meterX(cabinet, (j * 331) % 1000),
        relicRanks: Object.fromEntries(relics.map((id) => [id, j === 46 ? 0 : 3])),
      };
      const full = play(relics, input);
      expect(full.ledger.some((e) => e.kind === 'cap')).toBe(false);
      expect(play(relics, { ...input, recordTracks: false })).toEqual({ ...full, tracks: [] });
    }
  });
});
