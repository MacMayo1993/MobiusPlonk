import * as THREE from 'three';
import { expect, it } from 'vitest';
import { HAZARDS, type HazardId, type LedgerEvent, DISC_START } from '../../core/index.ts';
import { hazardMotion, hazardStroke } from './hazardMotion.ts';
import { POWER_STEPS } from './plonkLight.ts';
import { scoreRims, mountScoreRim, setScoreRim } from './scoreRim.ts';

it('gives each hazard its own travel and seats every cap without an offset', () => {
  const kinds = Object.keys(HAZARDS) as HazardId[];
  const poses = new Set<string>();
  for (const kind of kinds) {
    poses.add(JSON.stringify(hazardMotion(kind, 0.22, 1)));
    for (let i = 0; i <= 60; i++) {
      const { turn, radius, height } = hazardMotion(kind, i / 60, 1);
      expect(radius).toBeGreaterThan(0.65);
      expect(radius).toBeLessThan(1.07);
      expect(height).toBeGreaterThan(0.5);
      if (!i || i === 60) {
        expect(Math.cos(turn)).toBeCloseTo(1);
        expect(radius).toBe(1);
        expect(height).toBe(1);
      }
    }
  }
  expect(poses.size).toBe(kinds.length);
});

it('responds to a drain or house action and leaves a protected cap alone', () => {
  const rust: LedgerEvent = {
    kind: 'contact',
    hazard: 'rustPeg',
    discId: 0,
    pegId: 7,
    part: null,
    passed: false,
    face: 0,
    tick: 4,
    ops: [{ kind: 'addChips', chips: -20 }],
    after: DISC_START,
    cash: 0,
  };
  expect(hazardStroke(rust)).toBe(1);
  expect(hazardStroke({ ...rust, ops: [] })).toBe(0);
  expect(hazardStroke({ ...rust, reversed: true })).toBe(0);
  expect(hazardStroke({ ...rust, guarded: true })).toBe(0);
  const toll: LedgerEvent = {
    kind: 'house',
    hazard: 'toll',
    discId: 0,
    pegId: 7,
    targetId: 7,
    tick: 4,
    action: 'block',
    value: 0,
  };
  expect(hazardStroke(toll)).toBe(1);
  expect(hazardStroke({ ...toll, action: 'load' })).toBeLessThan(1);
  expect(hazardStroke({ ...toll, action: 'release' })).toBe(0);
});

it('shares score dies without changing another chip and restores the plain rim after a loss', () => {
  const dies = scoreRims(1, 6);
  const metal = new THREE.MeshStandardMaterial();
  const coin = new THREE.Group(),
    other = new THREE.Group();
  const a = new THREE.Mesh(),
    b = new THREE.Mesh(a.geometry, a.material);
  const initial = a.material;
  mountScoreRim(coin, a, dies, metal);
  mountScoreRim(other, b, dies, metal);
  expect(dies).toHaveLength(POWER_STEPS.length);
  for (const [i, die] of dies.entries()) {
    setScoreRim(coin, i + 1);
    expect(a.geometry).toBe(die);
    expect(a.material).toBe(metal);
    expect(b.material).toBe(initial);
    die.computeBoundingBox();
    expect(die.boundingBox!.max.x).toBeLessThan(1.185);
    expect(die.boundingBox!.max.z).toBeCloseTo(-die.boundingBox!.min.z);
  }
  setScoreRim(coin, 0);
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(initial);
});

it('welds each score die so its light runs unbroken across the torus seam', () => {
  for (const die of scoreRims(1, 6)) {
    const position = die.getAttribute('position');
    const normal = die.getAttribute('normal');
    const seen = new Set<string>();
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)]
        .map((v) => v.toFixed(5))
        .join();
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 5);
    }
    expect(die.index).not.toBeNull();
    expect(die.getAttribute('color')).toBeDefined();
  }
});
