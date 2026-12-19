import { expect, it } from 'vitest';
import { Vector3, Matrix4 } from 'three';
import {
  STARTER_CABINET as cabinet,
  EMPTY_BOARD,
  simulateDrop,
  pegPairs,
  type PartId,
  type PegPair,
  type DropInput,
  type Synergy,
} from '../../core/index.ts';
import { createPairTransfers, pairSignals } from './pairTransfers.ts';

function fire(parts: [number, PartId][], input: Partial<DropInput> = {}) {
  const placements = new Map(parts);
  const pairs = new Map<number, PegPair>();
  for (const link of pegPairs(cabinet, placements)) {
    pairs.set(link.a, link);
    pairs.set(link.b, link);
  }
  const { ledger } = simulateDrop({ cabinet, x: 302, seed: 1, placements, ...input });
  const signals: [number, number, Synergy, boolean][] = [];
  for (const event of ledger) pairSignals(event, pairs, (...signal) => signals.push(signal));
  return { signals, ledger };
}

it('lights the actual source and destination of all six synergies, including remote charges', () => {
  const nova: [number, PartId][] = [
    [5, 'supernovaPeg'],
    [4, 'blackHole'],
  ];
  expect(fire(nova).signals).toContainEqual([4, 5, 'quasar', true]);
  expect(fire(nova, { memory: { ...EMPTY_BOARD, pegs: { 5: 399 } } }).signals).toContainEqual([
    4,
    5,
    'quasar',
    false,
  ]);
  const band = fire([
    [3, 'springCup'],
    [9, 'rubberBandPeg'],
    [10, 'rubberBandPeg'],
  ]);
  expect(band.signals).toContainEqual([3, 9, 'slingshot', false]);
  expect(band.signals).toContainEqual([9, 3, 'slingshot', false]);
  const print: [number, PartId][] = [
    [3, 'mint'],
    [4, 'stencilPeg'],
    [5, 'wetPaintPeg'],
  ];
  expect(fire(print, { discs: 3, memory: { ...EMPTY_BOARD, coats: { 3: 100 } } }).signals).toEqual([
    [5, 4, 'screenPrint', false],
  ]);
  expect(fire(print).signals).toEqual([]);
  const blood = fire(
    [
      [3, 'vampirePeg'],
      [4, 'inheritancePeg'],
    ],
    { seed: 3, discs: 3, relics: ['savantMagritte'], special: 'seamTwin' },
  );
  expect(blood.signals).toContainEqual([3, 4, 'bloodline', false]);
  expect(
    fire([
      [3, 'tracingPeg'],
      [2, 'mirrorPeg'],
      [4, 'escrowPeg'],
    ]).signals,
  ).toContainEqual([3, 2, 'hall', false]);
  const glass: [number, PartId][] = [
    [3, 'glassPeg'],
    [4, 'furnace'],
  ];
  expect(fire(glass, { seed: 2 }).signals).toEqual([[4, 3, 'molten', false]]);
  expect(fire(glass, { seed: 2, ranks: [{ pegId: 3, rank: 3 }] }).signals).toEqual([]);
});
it('places one beam exactly between the sockets, supports steady light and clears on reset', () => {
  const { ledger } = fire([
    [3, 'tracingPeg'],
    [2, 'mirrorPeg'],
    [4, 'escrowPeg'],
  ]);
  const strike = ledger.find((e) => e.kind === 'contact' && e.synergy === 'hall')!;
  const prefs = { reducedMotion: false, flashes: true, popups: true };
  const fx = createPairTransfers(
    [new Vector3(), new Vector3(), new Vector3(-2, 2), new Vector3(1, 3)],
    prefs,
  );
  fx.set([{ a: 2, b: 3, effect: 'hall' }]);
  for (let i = 0; i < 100; i++) fx.read(strike);
  fx.update(0.07);
  expect(fx.mesh.count).toBe(1);
  const m = new Matrix4();
  fx.mesh.getMatrixAt(0, m);
  const pt = (x: number) => new Vector3(x, 0, 0).applyMatrix4(m).toArray().slice(0, 2);
  expect(pt(-0.5)).toEqual([1, 3]);
  expect(pt(0.5)).toEqual([-2, 2]);
  const travel = fx.mesh.geometry.getAttribute('travel');
  const head = travel.getX(0);
  fx.update(0.06);
  expect(travel.getX(0)).toBeGreaterThan(head);
  prefs.reducedMotion = true;
  prefs.flashes = false;
  fx.update(0.4);
  expect(travel.getZ(0)).toBe(0);
  expect(travel.getY(0)).toBeLessThan(0.7);
  fx.update(0);
  expect(fx.mesh.visible).toBe(false);
  fx.read(strike);
  fx.update(0.01);
  fx.set([]);
  fx.read(strike);
  fx.update(0.01);
  expect(fx.mesh.count).toBe(0);
});
