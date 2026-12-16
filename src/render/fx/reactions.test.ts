import * as THREE from 'three';
import { expect, it } from 'vitest';
import { simulateDrop, STARTER_CABINET } from '../../core/index.ts';
import { SCORE_INKS } from '../scoreTrace.ts';
import { createReactions, multiplierInk } from './reactions.ts';

it('uses the hit that changed a multiplier, ignoring carried totals, losses and neutral operations', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const hit = drop.ledger.find((e) => e.kind === 'contact')!;
  expect(
    multiplierInk({ ...hit, after: { chips: 1000, multMilli: 900000 }, ops: [] }),
  ).toBeUndefined();
  expect(
    multiplierInk({
      ...hit,
      ops: [
        { kind: 'mulMult', factorMilli: 1000 },
        { kind: 'addMult', milli: -200 },
      ],
    }),
  ).toBeUndefined();
  expect(multiplierInk({ ...hit, ops: [{ kind: 'addMult', milli: 200 }] })).toBe(SCORE_INKS.mult);
  expect(multiplierInk({ ...hit, ops: [{ kind: 'mulMult', factorMilli: 2000 }] })).toBe(
    SCORE_INKS.factor,
  );
  expect(multiplierInk({ ...hit, ops: [], payoutFactor: 1200 })).toBe(SCORE_INKS.factor);
});

it('traces both moving fork tips independently and cuts branches at the seam or on landing', () => {
  const tips = [new THREE.Vector3(-0.25, 0, 0), new THREE.Vector3(0.25, 0, 0)];
  const fx = createReactions(
    { reducedMotion: false, flashes: true, popups: false },
    (id) => tips[id] ?? null,
  );
  const at = new THREE.Vector3();
  for (const id of [0, 1]) fx.send('fork', at, SCORE_INKS.chips, at, id);
  fx.update(0.01);
  expect(fx.mesh.count).toBe(2);
  const matrix = new THREE.Matrix4();
  const tipX = (id: number) => {
    fx.mesh.getMatrixAt(id, matrix);
    return new THREE.Vector3(0.5, 0, 0).applyMatrix4(matrix).x;
  };
  expect(tipX(0)).toBeCloseTo(-0.25);
  expect(tipX(1)).toBeCloseTo(0.25);
  tips[0]!.x = -0.6;
  tips[1]!.x = 4;
  fx.update(0.02);
  expect(fx.mesh.count).toBe(1);
  expect(tipX(0)).toBeCloseTo(-0.6);
  tips.length = 0;
  fx.update(0.01);
  expect(fx.mesh.visible).toBe(false);
});

it('coalesces duplicate activations, bounds the batch and respects both effects settings', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: true };
  const fx = createReactions(prefs, () => null);
  const at = new THREE.Vector3();
  const to = new THREE.Vector3(1, 0, 0);
  for (const kind of ['link', 'repair', 'reverse', 'reverse', 'multiply'] as const)
    fx.send(kind, at, SCORE_INKS.growth, to);
  fx.update(0.05);
  expect(fx.mesh.count).toBe(4);
  fx.update(0.5);
  expect(fx.mesh.count).toBe(0);
  for (let i = 0; i < 100; i++) fx.send('multiply', at.setX(i), SCORE_INKS.factor);
  fx.update(0.01);
  expect(fx.mesh.count).toBe(fx.mesh.instanceMatrix.count);
  prefs.flashes = false;
  fx.update(0.01);
  expect(fx.mesh.visible).toBe(false);
  fx.send('repair', at, SCORE_INKS.growth);
  prefs.flashes = true;
  prefs.reducedMotion = true;
  fx.send('repair', at, SCORE_INKS.growth);
  prefs.reducedMotion = false;
  fx.update(0.01);
  expect(fx.mesh.count).toBe(0);
});
