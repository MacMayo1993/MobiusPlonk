import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { createPlayback } from '../playback.ts';
import { cabinetFrame } from '../coords.ts';
import {
  STARTER_CABINET,
  simulateDrop,
  buildPegs,
  DISC_START,
  PARTS,
  itemRarity,
  type LedgerEvent,
  type PartId,
} from '../../core/index.ts';
import { createAccents } from './accents.ts';
import { createCapSettings } from '../cabinetFinish.ts';
import { MAX_STROKES } from './linework.ts';
import { MECHANISM_INK } from './pegMechanisms.ts';
import { liveRelay } from './relicRelay.ts';
import { createWinGlow } from './winGlow.ts';
import { dealOrder } from '../../ui/cardEntrance.ts';
import { mergePath } from '../../ui/metalwork.ts';

const point = (id: number) => new THREE.Vector3(id * 0.4, 0.3, 0.18);
const prefs = () => ({ flashes: true, popups: true, reducedMotion: false });
const contact = (discId = 0): Extract<LedgerEvent, { kind: 'contact' }> => ({
  kind: 'contact',
  discId,
  pegId: discId + 1,
  tick: 0,
  part: null,
  passed: false,
  face: 0,
  ops: [],
  cash: 0,
  after: DISC_START,
});
const nova = (discId: number): LedgerEvent => ({
  ...contact(discId),
  part: 'supernovaPeg',
  novaBursts: [{ pegId: discId + 1, bonusMilli: 500 }],
});
const fixture = () => {
  const settings = prefs();
  const fx = createAccents(settings, point, point, 0.2);
  const geometry = fx.mesh.geometry;
  function frame(dt = 0.05, crowded = false) {
    fx.update(dt, crowded);
    const n = geometry.drawRange.count / 6;
    expect(n).toBeLessThanOrEqual(MAX_STROKES);
    const pose = Array.from(geometry.attributes.position!.array.slice(0, n * 12));
    expect(pose.every(Number.isFinite)).toBe(true);
    return pose;
  }
  return { fx, settings, frame };
};

it('gives every Epic peg a mechanical signature without changing rarity', () => {
  const pegs = (Object.keys(PARTS) as PartId[]).filter((p) => itemRarity('part', p) === 'epic');
  expect(pegs).toHaveLength(6);
  for (const part of pegs) expect(Object.hasOwn(MECHANISM_INK, part)).toBe(true);
});
it('tracks a real detonation through fusion and clears the orbit on landing', () => {
  const { fx, frame } = fixture();
  fx.hit({ ...contact(), part: 'supernovaPeg', pegMemory: 200 });
  expect(frame()).toHaveLength(0);
  fx.hit(nova(1));
  const pose = frame(0.78);
  expect(pose.length).toBeGreaterThan(0);
  fx.hit({
    kind: 'relic',
    tick: 1,
    discId: 0,
    relic: 'violetFusion',
    fusion: { otherId: 1, x: 0, y: 0, face: 1 },
    ops: [],
    cash: 0,
    after: DISC_START,
  });
  const moved = frame();
  expect(Math.max(...moved.filter((_, i) => i % 3 === 0))).toBeLessThan(0.4);
  fx.hit({
    kind: 'bin',
    tick: 2,
    discId: 0,
    row: 'bottom',
    face: 0,
    bin: 0,
    binOps: 0,
    cash: 0,
    ops: [],
    after: DISC_START,
  });
  expect(frame()).toHaveLength(0);
});
it('respects shields and paid drains, and never joins a split across a rail', () => {
  const { fx, frame } = fixture();
  const hit = {
    ...contact(),
    hazard: 'rustPeg' as const,
    ops: [{ kind: 'addChips' as const, chips: -4 }],
  };
  fx.hit({ ...hit, guarded: true });
  fx.hit({ ...hit, reversed: true });
  expect(frame()).toHaveLength(0);
  fx.hit(hit);
  expect(frame().length).toBeGreaterThan(0);
  fx.clear();
  fx.fork(0, 5, point(1));
  expect(frame()).toHaveLength(0);
  fx.fork(1, 2, point(1));
  expect(frame().length).toBeGreaterThan(0);
  fx.clear();
  expect(fx.mesh.visible).toBe(false);
});
it('draws eight different Savant signatures and cancels warnings on a skip', () => {
  const { fx, frame } = fixture();
  const prints = new Set<string>();
  for (const kind of ['loop', 'melt', 'mirror', 'stair', 'proof', 'twin', 'web', 'bell'] as const) {
    fx.print(kind, point(1), point(4));
    const p = frame(0.28);
    expect(p.length).toBeGreaterThan(0);
    prints.add(JSON.stringify(p));
    fx.clear();
  }
  expect(prints.size).toBe(8);
  fx.warn(1, 0xdd8100, 0.5);
  expect(frame().length).toBeGreaterThan(0);
  fx.stopWarnings();
  expect(frame()).toHaveLength(0);
});
it('bounds the stream under six simultaneous PLONKs and clears it for both preferences', () => {
  const { fx, frame, settings } = fixture();
  for (let i = 0; i < 6; i++) fx.hit(nova(i));
  for (let i = 0; i < 100; i++) {
    fx.print('loop', point(0), point(3));
    fx.repair(i % 6, (i + 1) % 6);
    fx.crown(i % 6);
  }
  expect(frame(0.11, true).length).toBeGreaterThan(0);
  settings.flashes = false;
  expect(frame()).toHaveLength(0);
  settings.flashes = true;
  expect(frame()).toHaveLength(0);
  fx.hit(nova(1));
  settings.reducedMotion = true;
  expect(frame()).toHaveLength(0);
});
it('follows two concurrent chains, acknowledges overflow and pays only completed lines', () => {
  const pulse = vi.fn(),
    pay = vi.fn();
  const settings = prefs();
  const relay = liveRelay(
    settings,
    { root: new THREE.Group(), framePosition: () => point(4), pulse },
    point,
    point,
    pay,
  );
  function chain(id: number) {
    relay.hit(contact(id));
    for (const relic of ['twistedRibbon', 'brassResonance'] as const)
      relay.hit({
        kind: 'relic',
        discId: id,
        relic,
        tick: 0,
        ops: [],
        cash: 0,
        after: { ...DISC_START, chips: DISC_START.chips + 10 + id },
      });
  }
  expect(relay.mesh.visible).toBe(false);
  for (let i = 0; i < 6; i++) chain(i);
  relay.update(0.1);
  expect(relay.mesh.visible).toBe(true);
  expect(relay.mesh.children.filter((c) => c.visible)).toHaveLength(2);
  expect(pulse).toHaveBeenCalledTimes(4);
  relay.update(0.3);
  expect(relay.mesh.children.filter((c) => c.visible)).toHaveLength(1);
  expect(relay.mesh.visible).toBe(true);
  relay.update(0.1);
  expect(relay.mesh.visible).toBe(false);
  expect(pay.mock.calls.map((c) => c[1])).toEqual([15, 14]);
  chain(0);
  relay.update(0.1);
  expect(relay.mesh.visible).toBe(true);
  relay.clear();
  expect(relay.mesh.visible).toBe(false);
  relay.update(1);
  expect(pay).toHaveBeenCalledTimes(2);
});
it('only pinches a missed goal, never a win or a temporary bounce', () => {
  const glow = createWinGlow(0.9, 0.5, 6, prefs());
  const fold = () => (glow.mesh.material as THREE.ShaderMaterial).uniforms.fold!.value;
  for (const [win, miss] of [
    [true, false],
    [false, false],
    [false, true],
  ] as const) {
    glow.show([point(1)]);
    glow.update(0.3);
    glow.release(win, miss);
    glow.update(0.21);
    expect(fold() > 0).toBe(miss);
  }
  glow.clear();
  expect(glow.mesh.visible).toBe(false);
});
it('keeps exact final stone poses after an interrupted Endless entrance', () => {
  const caps = createCapSettings(8, 5, 0.2);
  caps.apply(13, 1);
  const final = caps.mesh.instanceMatrix.array.slice();
  caps.update(0.07, false);
  expect(caps.mesh.instanceMatrix.array).not.toEqual(final);
  caps.update(0.02, true);
  expect(caps.mesh.instanceMatrix.array).toEqual(final);
  caps.apply(15, 3);
  caps.update(0.05, false);
  caps.apply(1, 1);
  const fresh = caps.mesh.instanceMatrix.array.slice();
  caps.update(0.3, false);
  expect(caps.mesh.instanceMatrix.array).toEqual(fresh);
});
it('turns a Savant last without reordering the choices, and merges at the destination', () => {
  const [gold, plain, rare] = dealOrder(['legendary', 'common', 'rare']);
  expect(gold!.delay).toBeGreaterThan(rare!.delay);
  expect(rare!.delay).toBeGreaterThan(plain!.delay);
  expect(mergePath(-90, 30, 1, 0, 20)).toEqual({ x: -90, y: 30 });
  expect(mergePath(-90, 30, -1, 0, 20)).toEqual({ x: 0, y: 0 });
  for (const s of [1, -1]) {
    const p = mergePath(-90, 30, s, 1, 20);
    expect(Math.hypot(p.x, p.y)).toBeLessThan(1e-9);
  }
});

it('plays a full six-chip ledger at 1× and 4× without altering any score or carrying a charge forward', () => {
  const cabinet = STARTER_CABINET;
  const frame = cabinetFrame(cabinet);
  const parts: PartId[] = [
    'mobiusKnot',
    'tracingPeg',
    'monolith',
    'ouroboros',
    'compoundPeg',
    'supernovaPeg',
  ];
  const pegs = buildPegs(cabinet);
  const placements = new Map(pegs.map((p) => [p.id, parts[p.id % parts.length]!] as const));
  const drop = simulateDrop({
    cabinet,
    seed: 375,
    placements,
    x: 300,
    discs: 6,
    launchSpacing: 60,
    relics: [
      'savantEuclid',
      'savantMiro',
      'savantGalton',
      'savantMobius',
      'brassResonance',
      'twistedRibbon',
    ],
  });
  const original = JSON.stringify(drop.ledger);
  expect(drop.ledger.filter((e) => e.kind === 'launch')).toHaveLength(6);
  expect(drop.ledger.some((e) => e.kind === 'transfer' && e.novaBursts?.length)).toBe(true);
  for (const speed of [1, 4]) {
    const flying = new Map<number, THREE.Vector3>();
    const fx = createAccents(
      prefs(),
      (id) => frame.toWorld(pegs[id]!.x, pegs[id]!.y),
      (id) => flying.get(id) ?? null,
      0.2,
    );
    const playback = createPlayback(
      {
        sync(states) {
          flying.clear();
          for (const s of states) if (!s.resting) flying.set(s.id, frame.toWorld(s.x, s.y));
        },
      },
      cabinet,
    );
    const seen: LedgerEvent[] = [];
    let peak = 0,
      total = -1;
    playback.setSpeed(speed);
    playback.start(drop, {
      onEvent(e) {
        seen.push(e);
        fx.hit(e);
      },
      onFinish(d) {
        total = d.settlement.payout;
      },
    });
    for (let t = 0; t < 5000 && playback.isPlaying(); t++) {
      playback.update(1 / 60);
      fx.update(1 / 60, flying.size >= 4);
      peak = Math.max(peak, fx.mesh.geometry.drawRange.count / 6);
    }
    fx.update(1, false);
    expect(fx.mesh.visible).toBe(false);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(MAX_STROKES);
    expect(seen).toHaveLength(drop.ledger.length);
    expect(JSON.stringify(drop.ledger)).toEqual(original);
    expect(total).toEqual(drop.settlement.payout);
  }
});
