import { InstancedMesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createPegFlares, pegSignal } from './pegFlares.ts';

it('uses the recorded payout for plain hits, copies, trades and empty contacts', () => {
  expect(pegSignal({ ops: [], cash: 0 })).toBe('tap');
  expect(pegSignal({ ops: [{ kind: 'addChips', chips: 8 }], cash: 0 })).toBe('chips');
  expect(pegSignal({ ops: [{ kind: 'addMult', milli: 150 }], cash: 0 })).toBe('mult');
  expect(pegSignal({ ops: [{ kind: 'mulMult', factorMilli: 2000 }], cash: 0 })).toBe('mult');
  expect(pegSignal({ ops: [{ kind: 'addChips', chips: -20 }], cash: 3 })).toBe('cash');
});

it('distinguishes real drains from protection and a dark chip reversing a reward', () => {
  expect(pegSignal({ hazard: 'rustPeg', ops: [{ kind: 'addChips', chips: -670 }], cash: 0 })).toBe(
    'drain',
  );
  expect(pegSignal({ hazard: 'rustPeg', ops: [{ kind: 'addChips', chips: 80 }], cash: 0 })).toBe(
    'refund',
  );
  expect(pegSignal({ hazard: 'leechPeg', ops: [{ kind: 'addMult', milli: 1000 }], cash: 0 })).toBe(
    'refund',
  );
  expect(pegSignal({ hazard: 'crowdGate', ops: [], cash: 0 })).toBe('tap');
  expect(pegSignal({ hazard: 'crowdGate', ops: [{ kind: 'addMult', milli: -150 }], cash: 0 })).toBe(
    'drain',
  );
  expect(pegSignal({ ops: [{ kind: 'mulMult', factorMilli: 750 }], cash: 0 })).toBe('drain');
});

it('marks a fitted rim for softer light without changing the strength or payout signal', () => {
  const flares = createPegFlares([new Vector3(), new Vector3(1, 0, 0)], 0.1, 0.4);
  const mesh = flares.root.children[0] as InstancedMesh;
  const state = mesh.geometry.getAttribute('flareState');
  const rim = { x: 1, y: 0 };
  flares.flare(0, 0xff8040, 1.6, rim, false, 'cash', true);
  flares.flare(1, 0xff8040, 1.6, rim, false, 'cash');
  expect(state.getY(0)).toBe(state.getY(1));
  expect(state.getZ(0)).toBe(state.getZ(1));
  expect(state.getW(0)).toBe(1);
  expect(state.getW(1)).toBe(0);
  flares.clear();
  expect(state.getW(0)).toBe(0);
});

it('shares two layers across a full board and clears both even in reduced motion', () => {
  const flares = createPegFlares(
    Array.from({ length: 72 }, (_, i) => new Vector3(i, 0, 0)),
    0.1,
    0.4,
  );
  const [glass, crown] = flares.root.children as InstancedMesh[];
  const state = glass!.geometry.getAttribute('flareState');
  const rim = crown!.geometry.getAttribute('flareRim');
  expect(crown!.geometry.getAttribute('flareState')).toBe(state);
  const hit = { x: 3, y: 4 };
  for (let i = 0; i < 72; i++) flares.flare(i, 0xff0000, 1, hit, false, 'drain');
  expect(flares.root.children).toHaveLength(2);
  expect(rim.getX(0)).toBeCloseTo(0.6);
  expect(rim.getY(0)).toBeCloseTo(-0.8);
  const loss = state.getZ(0);
  flares.update(0.05, false);
  expect(glass!.material).toMatchObject({ uniforms: { ripples: { value: 0 } } });
  // A secondary flash cannot erase the hit, but the next physical impact can.
  flares.flare(0, 0xffffff, 2);
  expect(state.getZ(0)).toBe(loss);
  flares.flare(0, 0x00ff00, 1, hit, false, 'refund');
  expect(state.getZ(0)).not.toBe(loss);
  expect(state.getZ(1)).toBe(loss);
  flares.clear();
  for (let i = 0; i < 72; i++) {
    expect(state.getX(i)).toBe(1);
    expect(rim.getW(i)).toBe(1);
  }
  flares.flare(71, 0xffffff, 1, hit, true, 'chips');
  flares.update(1, true);
  expect(state.getX(71)).toBe(1);
  expect(rim.getW(71)).toBe(1);
  expect(crown!.material).toMatchObject({ uniforms: { ripples: { value: 1 } } });
});

it('throws the splash from the struck side only, and evenly for light from elsewhere', () => {
  const flares = createPegFlares([new Vector3()], 0.1, 0.4);
  const halo = flares.root.children[0] as InstancedMesh;
  const rim = halo.geometry.getAttribute('flareRim');
  flares.flare(0, 0xffffff, 1, { x: 3, y: 4 });
  expect([rim.getX(0), rim.getY(0)]).toEqual([expect.closeTo(0.6), expect.closeTo(-0.8)]);
  // A pulse during the strike leaves its direction; one after it has none.
  flares.flare(0, 0xffffff, 1.4);
  expect(rim.getX(0)).toBeCloseTo(0.6);
  flares.update(2, true);
  flares.flare(0, 0xffffff, 1);
  expect([rim.getX(0), rim.getY(0)]).toEqual([0, 0]);
});
