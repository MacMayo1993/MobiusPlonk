import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { DISC_START, type LedgerEvent } from '../../core/index.ts';
import { createScoreMeter, scoreTier } from '../impacts.ts';
import { createCabinetImpact, IMPACT_LIFE } from './cabinetImpact.ts';
import { ACTIVE_PEG_LIMIT, MECHANISM_INK, type Mechanism } from './pegMechanisms.ts';

const hit: Extract<LedgerEvent, { kind: 'contact' }> = {
  kind: 'contact',
  discId: 0,
  pegId: 3,
  tick: 10,
  face: 0,
  part: 'furnace',
  passed: false,
  cash: 0,
  ops: [],
  after: DISC_START,
};

it('uses earned points and reserves large bursts for significant gains', () => {
  expect([-12, 999, 1e3, 1e4, 1e5, 1e6, 1e9, 1e12].map((gain) => scoreTier(gain, gain))).toEqual([
    0, 0, 1, 2, 3, 4, 5, 6,
  ]);
  expect(scoreTier(1e9, 6e9)).toBe(3);
  expect(scoreTier(1e9, 15e9)).toBe(2);
  expect(scoreTier(1e9, 200e9)).toBe(1);
});

it('tracks each PLONK through splits, intervening bonuses, losses and burst cooldowns', () => {
  const meter = createScoreMeter();
  const balance = (chips: number, discId = 0) => ({
    ...hit,
    discId,
    after: { chips, multMilli: 1500 },
  });
  // An excerpt has no opening balance. Its first event only establishes the account.
  expect(meter.read(balance(10001))).toBeUndefined();
  meter.read({ kind: 'split', discId: 0, tick: 10, pegId: 3, twinId: 1, twinFace: 1 });
  expect(meter.read({ ...balance(1000, 1), dropAfter: { chips: 2e5, multMilli: 1000 } })).toEqual({
    tier: 1,
    gain: 1500 - DISC_START.chips,
  });
  expect(meter.read(balance(12000))).toBeUndefined();
  expect(meter.read(balance(22001))).toEqual({ tier: 2, gain: 15002 });
  meter.advance(1);
  expect(meter.read({ ...balance(23000), global: true })).toBeUndefined();
  expect(meter.read(balance(24000))).toEqual({ tier: 1, gain: 2998 });
  expect(meter.read(balance(0))).toBeUndefined();
  meter.clear();
  meter.read({ kind: 'launch', discId: 0, tick: 0, x: 100, face: 0 });
  expect(meter.read(balance(1000))).toEqual({ tier: 1, gain: 1500 - DISC_START.chips });
});

function cabinet() {
  const prefs = { reducedMotion: false, flashes: true, popups: true };
  const accent = vi.fn();
  const pegPosition = (id: number) => new THREE.Vector3(id, 2, 0);
  const impact = createCabinetImpact(
    { pegPosition, binPosition: (_, i) => new THREE.Vector3(i, 0, 0) },
    0.115,
    prefs,
    { accent },
  );
  const lamp = impact.root.children.find(
    (o): o is THREE.PointLight => o instanceof THREE.PointLight,
  )!;
  const batches: THREE.InstancedMesh[] = [];
  impact.root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) batches.push(o);
  });
  const pose = () =>
    batches
      .filter((m) => m.visible)
      .flatMap((m) => Array.from(m.instanceMatrix.array.slice(0, m.count * 16)));
  return { prefs, accent, impact, lamp, pose, batches };
}

function action(kind: Mechanism): LedgerEvent {
  if (kind === 'inverterGate') return { kind: 'gateFlip', discId: 0, face: 1, tick: 10, pegId: 3 };
  if (kind === 'quotientPeg')
    return {
      ...hit,
      part: null,
      hazard: 'leechPeg',
      quotientLinks: [{ source: 4, target: 3, hazard: 'leechPeg' }],
    };
  if (kind === 'supernovaPeg')
    return { ...hit, part: kind, novaBursts: [{ pegId: 3, bonusMilli: 750 }] };
  return { ...hit, part: kind };
}

it('reconstructs all moving assemblies at the same phase on a backwards seek', () => {
  const { impact, pose, lamp } = cabinet();
  const poses = new Set<string>();
  for (const kind of Object.keys(MECHANISM_INK) as Mechanism[]) {
    impact.clear();
    const e = action(kind);
    impact.hit(e, 0);
    impact.update(0.23);
    const live = pose();
    expect(live.length).toBeGreaterThan(0);
    expect(live.every(Number.isFinite)).toBe(true);
    expect(lamp.color.getHex()).toBe(MECHANISM_INK[kind]);
    poses.add(JSON.stringify(live));
    impact.update(0.15);
    expect(pose()).not.toEqual(live);
    impact.clear();
    impact.hit(e, 0, 0.23);
    impact.update(0);
    expect(pose()).toEqual(live);
  }
  expect(poses.size).toBe(Object.keys(MECHANISM_INK).length);
});

it('waits for real flips, distant detonations and repairs and never animates a charge', () => {
  const { impact, lamp, pose } = cabinet();
  for (const part of ['inverterGate', 'supernovaPeg', 'quotientPeg'] as const)
    impact.hit({ ...hit, part }, 0);
  impact.update(0);
  expect(pose()).toHaveLength(0);
  impact.hit({ ...hit, part: null, novaBursts: [{ pegId: 19, bonusMilli: 750 }] }, 0);
  impact.update(0.15);
  expect(lamp.position.x).toBe(19);
  impact.clear();
  impact.hit(action('quotientPeg'), 0);
  impact.update(0.15);
  expect(lamp.position.x).toBe(3);
  expect(lamp.color.getHex()).toBe(MECHANISM_INK.quotientPeg);
});

it('caps the assemblies, clears the lens on expiry and observes preferences immediately', () => {
  const { impact, lamp, batches, pose, prefs, accent } = cabinet();
  for (let i = 0; i < 40; i++) impact.hit({ ...hit, pegId: i }, 0);
  impact.hit({ ...hit, pegId: 99, part: 'blackHole' }, 4);
  impact.update(0.14);
  expect(lamp.position.x).toBe(99);
  expect(accent.mock.lastCall?.[2]).toBeGreaterThan(0);
  expect(batches[0]!.count).toBe((ACTIVE_PEG_LIMIT - 1) * 8 + 12);
  impact.update(IMPACT_LIFE);
  expect(lamp.intensity).toBe(0);
  expect(accent).toHaveBeenLastCalledWith(null);
  impact.landing({ row: 'bottom', index: 5 }, 6, 0.14);
  impact.update(0);
  expect(lamp.position.x).toBe(5);
  expect(accent.mock.lastCall?.[2]).toBeLessThan(-1);
  prefs.reducedMotion = true;
  impact.update(0);
  expect(lamp.intensity).toBe(0);
  prefs.reducedMotion = false;
  prefs.flashes = false;
  impact.hit(hit, 5);
  impact.update(0.14);
  expect(pose()).toHaveLength(0);
  expect(accent).toHaveBeenLastCalledWith(null);
});
