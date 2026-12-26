import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DISC_START, STARTER_CABINET as cabinet, type LedgerEvent } from '../../core/index.ts';
import { cabinetFrame } from '../coords.ts';
import { createEvolution, promotions } from './evolution.ts';
import { createLandingSeal } from './landingSeal.ts';
import { liveRelay } from './relicRelay.ts';
import { contactReader } from '../contactLinks.ts';
const preferences = () => ({ popups: true, flashes: true, reducedMotion: false });
const at = new THREE.Vector3(0.1, 0.8, 0.1);
const hit: Extract<LedgerEvent, { kind: 'contact' }> = {
  kind: 'contact',
  part: 'mobiusKnot',
  pegId: 3,
  tick: 8,
  discId: 1,
  face: 0,
  cash: 0,
  passed: false,
  ops: [{ kind: 'addChips', chips: 5 }],
  credits: [
    { index: 0, slot: 1, read: 1, relic: 'columnLedger', op: { kind: 'addChips', chips: 5 } },
  ],
  after: { chips: DISC_START.chips + 5, multMilli: 1000 },
};
const card: LedgerEvent = {
  kind: 'relic',
  tick: 8,
  discId: 1,
  relic: 'savantChirico',
  cash: 0,
  ops: [{ kind: 'addMult', milli: 1000 }],
  after: { chips: DISC_START.chips + 5, multMilli: 2000 },
};
const launch: LedgerEvent = { kind: 'launch', discId: 1, tick: 0, face: 0, x: 299 };
it('separates same-tick credits by PLONK, ignores drop adjustments and stops at another tick', () => {
  const reader = contactReader();
  reader.read(launch);
  const a = reader.read(hit)!;
  reader.read({ ...hit, discId: 2 });
  reader.read({ ...card, global: true });
  expect(reader.read(card)).toBe(a);
  expect(a.cards).toEqual(['columnLedger', 'savantChirico']);
  expect(a.gain).toBe(18);
  expect(reader.read({ ...card, tick: 9 })).toBeUndefined();
  reader.clear();
  expect(reader.read(card)).toBeUndefined();
});

it('visits the actual frames in order, returns to the moving chip and cancels on reduced motion', () => {
  const prefs = preferences(),
    pulse = vi.fn(),
    pay = vi.fn();
  const gallery = { root: new THREE.Group(), framePosition: () => at.clone(), pulse };
  const relay = liveRelay(
    prefs,
    gallery,
    () => at,
    () => new THREE.Vector3(0, 0.5, 0.1),
    pay,
  );
  const play = () => {
    relay.hit(launch);
    relay.hit(hit);
    relay.hit(card);
  };
  play();
  relay.update(0.25);
  expect(relay.mesh.visible).toBe(true);
  expect(pulse.mock.calls[0]?.[0]).toBe('columnLedger');
  relay.update(0.26);
  expect(pulse.mock.calls[1]?.[0]).toBe('savantChirico');
  relay.update(0.25);
  expect(pay).toHaveBeenCalledExactlyOnceWith(expect.any(THREE.Vector3), 18);
  expect(relay.mesh.visible).toBe(false);
  play();
  prefs.reducedMotion = true;
  relay.update(0.3);
  expect(relay.mesh.visible).toBe(false);
  expect(pay).toHaveBeenCalledTimes(1);
});

it('deterministically reassembles the same chip after a rewind and retracts on demotion', () => {
  expect(promotions([8, 1000, 1100, 1e6, 1e4, 1e4, 1e9].map((points) => ({ points })))).toEqual([
    -1, 1, 1, 3, -1, -1, 6,
  ]);
  const prefs = preferences(),
    ring = createEvolution(prefs);
  const batch = ring.root.children[0] as THREE.InstancedMesh;
  function draw(t: number) {
    ring.begin();
    ring.add(at, 0.24, 4, t);
    ring.flush();
    return Array.from(batch.instanceMatrix.array.slice(0, batch.count * 16));
  }
  const phase = draw(0.22);
  // Three hoops of twelve, and the twelve slivers thrown off once the casing locks.
  expect(phase.length).toBe(48 * 16);
  expect(draw(0.1)).toHaveLength(36 * 16);
  expect(draw(0.36)).not.toEqual(phase);
  expect(draw(0.22)).toEqual(phase);
  expect(draw(0.75)).toHaveLength(0);
  prefs.flashes = false;
  expect(draw(0.25)).toHaveLength(0);
});

it('holds the gold impression only for a record and clears it when flashes are disabled', () => {
  const prefs = preferences(),
    seal = createLandingSeal(cabinet, cabinetFrame(cabinet), { binPosition: () => at }, prefs);
  seal.show('bottom', 2, false, 1.1);
  expect(seal.mesh.visible).toBe(false);
  seal.show('top', 2, true, 1.1);
  expect(seal.mesh.visible).toBe(true);
  expect(seal.mesh.position.y).toBe(at.y);
  seal.update(1);
  expect(seal.mesh.visible).toBe(false);
  seal.show('top', 2, true, 0);
  prefs.flashes = false;
  seal.update(0);
  expect(seal.mesh.visible).toBe(false);
});
