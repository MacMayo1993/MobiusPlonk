import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { expect, it, onTestFinished, vi } from 'vitest';
import {
  buildPegs,
  PHYSICS,
  simulateDrop,
  STARTER_CABINET,
  type DropResult,
} from '../core/index.ts';
import { cabinetFrame, drawnDiscRadius } from './coords.ts';
import { createDiscsView } from './discsView.ts';
import { createPlayback } from './playback.ts';

vi.mock('./textures.ts', () => ({ glowTexture: () => new THREE.Texture() }));

function scoreReplay(drop: DropResult, launch = 0, reducedMotion = true) {
  const frame = cabinetFrame(STARTER_CABINET);
  const view = createDiscsView(frame, () => new THREE.Group(), 0.2, {
    reducedMotion,
    popups: true,
    flashes: !reducedMotion,
  });
  // Only the score tab needs DOM nodes in this headless view.
  class NodeStub {
    ownerDocument = { defaultView: { Element: NodeStub } };
    parentNode = null;
    style = {};
    dataset = {};
    hidden = false;
    textContent = '';
    children: NodeStub[] = [];
    setAttribute = vi.fn();
    append(...nodes: NodeStub[]) {
      this.children.push(...nodes);
    }
    visibleText(): string {
      return this.hidden
        ? ''
        : this.textContent + this.children.map((n) => n.visibleText()).join('');
    }
  }
  vi.stubGlobal('document', { createElement: () => new NodeStub() });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const playback = createPlayback(view, STARTER_CABINET);
  playback.start(drop, { onEvent: view.scoreEvent, onFinish: vi.fn() });
  const tag = view.root.children.filter((o) => o instanceof CSS2DObject)[launch]!;
  const label = tag.element as unknown as NodeStub;
  const at = (tick: number) => {
    const dt = (tick - playback.tick()) / PHYSICS.tickHz;
    playback.update(dt);
    view.update(dt);
    expect(tag.visible).toBe(true);
    return [tag.element.dataset.tint, ...label.children.map((n) => n.visibleText())];
  };
  return { at, view, tag };
}

it('keeps the red factor visible after returning to blue, between hits and at landing', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const { at, view, tag } = scoreReplay(drop);
  expect(at(45)).toEqual(['blue', '16 pts', '']);
  expect(at(405)).toEqual(['red', '216 pts', '127×1.70']);
  expect(at(432)).toEqual(['blue', '277 pts', '142×1.95']);
  // A gap of 101 ticks on blue used to hide the earned factor.
  expect(at(533)).toEqual(['blue', '293 pts', '150×1.95']);
  expect(at(758)).toEqual(['blue', '449 pts', '230×1.95']);
  expect(at(drop.ticks)).toEqual(['bank', '1,794 pts', '230×7.80']);
  view.update(0.8);
  expect(tag.visible).toBe(false);
});

it('carries the red launch through blue and back to red without using the paired total', () => {
  const drop = simulateDrop({
    cabinet: STARTER_CABINET,
    seed: 2,
    x: 132,
    crit: true,
    placements: new Map(),
  });
  const { at } = scoreReplay(drop, 1);
  expect(at(262)).toEqual(['red', '20 pts', '8×2.50']);
  expect(at(424)).toEqual(['blue', '261 pts', '95×2.75']);
  expect(at(440)).toEqual(['red', '330 pts', '110×3.00']);
  expect(at(966)).toEqual(['red', '710 pts', '110×6.45']);
  expect(at(985)).toEqual(['bank', '968 pts', '150×6.45']);
  expect(drop.discScores[1]).toEqual({ discId: 1, chips: 150, multMilli: 6450, points: 968 });
  expect(drop.settlement.payout).toBe(1864 + 968);
});

it('keeps a genuine five-digit red factor separate from both point totals', () => {
  const placements = new Map(
    buildPegs(STARTER_CABINET)
      .filter((p) => p.col % 3 === 1)
      .map((p) => [p.id, 'glassPeg'] as const),
  );
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 353, crit: true, placements });
  const { at, tag } = scoreReplay(drop, 1);
  const hit = drop.ledger.find((e) => e.kind === 'contact' && e.discId === 1 && e.tick === 595);
  expect(hit).toMatchObject({
    after: { chips: 8, multMilli: 23_704_456 },
    dropAfter: { chips: 230_596 },
  });
  expect(at(595)).toEqual(['red', '189,636 pts', '8×23,704.456']);
  expect(tag.element.dataset.tier).toBe('3');
});

it('crowns only the Kingmaker recipient at settlement and clears it on reset or expiry', () => {
  const drop = simulateDrop({
    cabinet: STARTER_CABINET,
    seed: 2,
    x: 132,
    crit: true,
    placements: new Map(),
    relics: ['kingmaker'],
  });
  const { at, view } = scoreReplay(drop);
  const crown = view.root.getObjectByName('Kingmaker crown')!;
  at(drop.ticks - 1);
  expect(crown.visible).toBe(false);
  at(drop.ticks);
  expect(crown.visible).toBe(true);
  expect(crown.position.x).toBe(view.positionOf(0)!.x);
  expect(crown.position.x).not.toBe(view.positionOf(1)!.x);
  view.update(0.41);
  expect(crown.visible).toBe(false);
  const reward = drop.ledger.find((e) => e.kind === 'relic' && e.relic === 'kingmaker')!;
  view.scoreEvent(reward);
  view.update(0.01);
  expect(crown.visible).toBe(true);
  view.reset();
  expect(crown.visible).toBe(false);
});

it('caps the airborne brushstroke and resets it across wraps, reduced motion and landings', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const radius = frame.len(drawnDiscRadius(STARTER_CABINET));
  const prefs = { reducedMotion: false, popups: true, flashes: true };
  const factory = vi.fn(() => new THREE.Group());
  const view = createDiscsView(frame, factory, radius, prefs);
  function move(x: number, resting = false) {
    view.sync([{ id: 0, x, y: 50, face: 0, resting }]);
    view.update(1 / 60);
  }
  move(100);
  const trail = view.root.children.find(
    (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.name === 'PLONK trail',
  )!;
  const trailLength = () => {
    const { geometry } = trail;
    const ends = geometry.getAttribute('position');
    return ends.getX(0) - ends.getX(geometry.drawRange.count / 3);
  };
  for (let x = 120; x <= 260; x += 20) move(x);
  const longest = trailLength();
  expect(longest).toBeGreaterThan(3 * radius);
  expect(longest).toBeLessThanOrEqual(6.5 * radius + 1e-6);
  // Slowing down lets the tail catch up over several frames instead of cutting it off.
  move(261);
  expect(trailLength()).toBeLessThan(longest);
  expect(trailLength()).toBeGreaterThan(longest - radius);
  for (let x = 261.02; x < 262; x += 0.02) move(x);
  expect(trailLength()).toBeLessThan(radius);
  move(400);
  expect(trail.geometry.drawRange.count).toBe(0);
  move(410);
  expect(trail.geometry.drawRange.count).toBeGreaterThan(0);
  prefs.reducedMotion = true;
  move(420);
  expect(trail.visible).toBe(false);
  prefs.reducedMotion = false;
  move(430);
  expect(trail.geometry.drawRange.count).toBe(0);
  move(430, true);
  expect(factory).toHaveBeenLastCalledWith(undefined, false);
  expect(trail.visible).toBe(false);
});

it('only protects visible flying chips and follows the rendered rim at Heavy Coin scale', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const view = createDiscsView(frame, () => new THREE.Group(), 0.1, {
    reducedMotion: true,
    popups: false,
    flashes: false,
  });
  view.sync(
    [0, 1, 2, 3].map((id) => ({ id, x: 85 + id * 20, y: 100, face: 0, resting: id === 3 })),
  );
  view.setHidden(1, true);
  view.setScale(1.5);
  const visit = vi.fn();
  view.forEachFlying(visit);
  expect(visit).toHaveBeenCalledTimes(2);
  expect(visit.mock.calls[0]![1]).toBeCloseTo(0.1 * 1.5 * 1.185);
  view.sync([]);
  view.forEachFlying(visit);
  expect(visit).toHaveBeenCalledTimes(2);
});

it('batches landed dies by finish and reuses steady stacks while another chip flies', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const plain = new THREE.MeshBasicMaterial();
  const special = new THREE.MeshBasicMaterial();
  const trim = new THREE.MeshBasicMaterial({ transparent: true });
  const view = createDiscsView(
    frame,
    (finish) => {
      const group = new THREE.Group();
      const face = new THREE.Mesh(geometry, finish === undefined ? plain : special);
      face.position.z = 0.03;
      face.castShadow = true;
      group.add(face, new THREE.Mesh(geometry, trim));
      return group;
    },
    0.2,
    { reducedMotion: false, popups: true, flashes: true },
  );
  const stack = Array.from({ length: 22 }, (_, id) => ({
    id,
    face: (id % 2) as 0 | 1,
    x: 180,
    y: 50,
    resting: true,
  }));
  const extra = { ...stack[0]!, id: 40, finish: 2 };
  const flying = { ...stack[1]!, id: 41, resting: false };
  const batches = () =>
    view.root.children.filter(
      (o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && o.visible,
    );
  const visible = (material: THREE.Material) => {
    let count = 0;
    view.root.traverseVisible((o) => {
      if (o instanceof THREE.Mesh && o.material === material) count++;
    });
    return count;
  };
  view.sync([...stack, extra, flying]);
  // By material: the order of the batches in the scene is no part of the promise.
  const batchOf = (material: THREE.Material) => batches().filter((b) => b.material === material);
  expect(batches()).toHaveLength(2);
  expect(batchOf(plain).map((b) => b.count)).toEqual([22]);
  expect(batchOf(special).map((b) => b.count)).toEqual([1]);
  expect(visible(plain)).toBe(2);
  expect(visible(trim)).toBe(24);
  const first = batchOf(plain)[0]!;
  expect(first.castShadow).toBe(true);
  const matrix = new THREE.Matrix4();
  const z = (i: number) => {
    first.getMatrixAt(i, matrix);
    return matrix.elements[14]!;
  };
  expect(z(0)).toBeCloseTo(view.positionOf(0)!.z + 0.03);
  expect(z(1)).toBeCloseTo(view.positionOf(1)!.z - 0.03);
  expect(view.positionOf(1)!.z).toBeGreaterThan(view.positionOf(0)!.z);
  const version = first.instanceMatrix.version;
  view.sync([...stack, extra, { ...flying, x: 130 }]);
  expect(first.instanceMatrix.version).toBe(version);
  view.setScale(1.25);
  expect(z(0)).toBeCloseTo(view.positionOf(0)!.z + 0.03 * 1.25);
  view.setHidden(0, true);
  expect(first.count).toBe(21);
  view.setHidden(0, false);
  expect(first.count).toBe(22);
  view.sync([{ ...stack[0]!, x: 70 }, stack[1]!]);
  expect(view.positionOf(0)!.z).toBe(view.positionOf(1)!.z);
  expect(batches().map((b) => b.count)).toEqual([2]);
  view.sync([]);
  expect(batches()).toHaveLength(0);
  expect(visible(trim)).toBe(0);
  view.sync([{ ...stack[0]!, resting: false }]);
  expect(visible(plain)).toBe(1);
  expect(batches()).toHaveLength(0);
});

it('bends the double helix behind its chip, resumes it after a rail cut and cools on a loss', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const hit = drop.ledger.find((e) => e.kind === 'contact')!;
  const { view, tag } = scoreReplay(drop, 0, false);
  const score = (chips: number, multMilli = 1000) =>
    view.scoreEvent({ ...hit, after: { chips, multMilli } });
  const move = (x: number, y: number, pull = 0) => {
    view.sync([{ id: 0, x, y, face: 0 }]);
    view.update(1 / 60, pull);
  };
  score(999_999_999);
  expect(tag.element.dataset.tier).toBe('6');
  expect(tag.element.children[0]!.textContent).toBe('999M pts');
  move(160, 100);
  move(160, 113, 1);
  const { geometry } = view.root.getObjectByName('PLONK trail') as THREE.Mesh;
  expect(geometry.drawRange.start).toBeGreaterThan(0);
  expect(geometry.drawRange.count).toBeGreaterThan(0);
  const positions = geometry.getAttribute('position');
  const centerX = (row: number) =>
    [0, 1, 2, 3].reduce((n, k) => n + positions.getX(row * 4 + k), 0) / 4;
  expect(centerX(0)).toBeCloseTo(view.positionOf(0)!.x, 5);
  expect(centerX(1)).toBeGreaterThan(centerX(0));
  move(160, 126, -1);
  expect(centerX(1)).toBeLessThan(centerX(0));
  score(100_000_000, 10_000_000);
  expect(tag.element.dataset.tier).toBe('9');
  expect(tag.element.children[0]!.textContent).toBe('1T pts');
  move(460, 130);
  expect(geometry.drawRange.count).toBe(0);
  move(460, 143);
  expect(geometry.drawRange.count).toBeGreaterThan(0);
  view.scoreEvent({ ...hit, global: true, after: { chips: 1, multMilli: 1000 } });
  expect(tag.element.dataset.tier).toBe('9');
  score(9_999_999);
  move(460, 156);
  expect(geometry.drawRange.start).toBe(0);
  expect(tag.element.dataset.tier).toBe('4');
});

it('lends the two point lights to the strongest airborne chips, clearing reflections on reset', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const { view } = scoreReplay(drop, 0, false);
  const hit = drop.ledger.find((e) => e.kind === 'contact')!;
  const values = [1000, 1e6, 1e9];
  const states = values.map((chips, id) => {
    view.scoreEvent({ ...hit, discId: id, after: { chips, multMilli: 1000 } });
    return { id, x: 150 + id * 120, y: 210, face: 0 as const };
  });
  view.sync(states);
  view.update(0.06);
  const lights = view.root.children.filter(
    (node): node is THREE.PointLight => node instanceof THREE.PointLight,
  );
  const pool = view.root.getObjectByName('Enamel reflected in glass') as THREE.InstancedMesh;
  expect(lights).toHaveLength(2);
  expect(pool.count).toBe(3);
  expect(lights[0]!.position.x).toBe(view.positionOf(2)!.x);
  expect(lights[1]!.position.x).toBe(view.positionOf(1)!.x);
  expect(lights[0]!.intensity).toBeGreaterThan(lights[1]!.intensity);
  view.setHidden(2, true);
  view.sync(states.map((s) => ({ ...s, resting: s.id === 1 })));
  view.update(0.06);
  expect(lights[0]!.position.x).toBe(view.positionOf(0)!.x);
  expect(pool.count).toBe(1);
  view.clearScores();
  expect(pool.visible).toBe(false);
});

it('keeps all score tabs and only the leading helix until crowded play subsides', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const { view } = scoreReplay(drop, 0, false);
  const hit = drop.ledger.find((e) => e.kind === 'contact')!;
  const states = [1, 2, 4, 3].map((n, id) => {
    view.scoreEvent({ ...hit, discId: id, after: { chips: n * 100_000_000, multMilli: 1000 } });
    return { id, x: 140 + id * 85, y: 100, face: 0 as const };
  });
  const reflections = view.root.getObjectByName('Enamel reflected in glass') as THREE.InstancedMesh;
  const move = (count: number, y: number) => {
    view.sync(states.slice(0, count).map((s) => ({ ...s, y })));
    view.update(1 / 60);
    return view.root.children
      .filter(
        (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.visible && o.name === 'PLONK trail',
      )
      .map((o) => o.geometry.drawRange.start > 0);
  };
  move(4, 100);
  expect(move(4, 112)).toEqual([false, false, true, false]);
  expect(view.root.children.filter((o) => o instanceof CSS2DObject && o.visible)).toHaveLength(4);
  expect(reflections.visible).toBe(false);
  view.scoreEvent({ ...hit, discId: 1, after: { chips: 500_000_000, multMilli: 1000 } });
  expect(move(3, 124)).toEqual([false, true, false]);
  expect(move(2, 136)).toEqual([true, true]);
  expect(reflections.count).toBe(2);
  expect(move(3, 148)).toEqual([true, true, true]);
  move(4, 160);
  expect(view.isCrowded()).toBe(true);
  view.clearScores();
  move(4, 172);
  expect(view.isCrowded()).toBe(false);
});

it('draws flying chips one batch per die piece, following each coin, its rim swap and its hiding', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const face = new THREE.CircleGeometry(1, 8);
  const ring = new THREE.TorusGeometry(1, 0.1, 4, 8);
  const plain = new THREE.MeshBasicMaterial({ transparent: true });
  const special = new THREE.MeshBasicMaterial({ transparent: true });
  const lit = new THREE.MeshBasicMaterial({ transparent: true });
  const decal = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const rims = new Map<THREE.Object3D, THREE.Mesh>();
  const view = createDiscsView(
    frame,
    (finish, airborne) => {
      const coin = new THREE.Group();
      const front = new THREE.Mesh(face, finish === undefined ? plain : special);
      front.position.z = 0.03;
      front.castShadow = true;
      const rim = new THREE.Mesh(ring, plain);
      coin.add(front, rim, new THREE.Mesh(face, decal));
      if (airborne) rims.set(coin, rim);
      return coin;
    },
    0.2,
    { reducedMotion: true, popups: false, flashes: false },
  );
  const layer = view.root.getObjectByName('Flying chips')!;
  expect(layer.renderOrder).toBe(50);
  const batches = () =>
    layer.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  const batch = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    batches().find((b) => b.geometry === geometry && b.material === material);
  // The warm-up built every batch a plain chip in flight draws with, and left them hidden.
  expect(batches().length).toBeGreaterThan(0);
  expect(batches().every((b) => !b.visible && b.count === 0)).toBe(true);
  const warm = rims.size;

  const chips = Array.from({ length: 10 }, (_, id) => ({
    id,
    x: 40 + id * 14,
    y: 120,
    face: 0 as const,
  }));
  view.sync([...chips, { id: 20, x: 60, y: 60, face: 0, finish: 2 }]);
  expect(batch(face, plain)!.count).toBe(10);
  expect(batch(face, special)!.count).toBe(1);
  expect(batch(ring, plain)!.count).toBe(11);
  expect(batch(face, decal)!.count).toBe(11);
  expect(batch(face, decal)!.renderOrder).toBe(1);
  expect(batch(face, plain)!.renderOrder).toBe(0);
  expect(batch(face, plain)!.castShadow).toBe(true);
  // The coin's own pieces no longer draw; the batches do.
  let drawn = 0;
  view.root.traverseVisible((o) => {
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material === plain)
      drawn++;
  });
  expect(drawn).toBe(0);
  // Each instance sits where its coin is: the tenth chip, past the first batch's eight.
  const matrix = new THREE.Matrix4();
  const at = new THREE.Vector3();
  batch(face, plain)!.getMatrixAt(9, matrix);
  at.setFromMatrixPosition(matrix);
  expect(at.x).toBeCloseTo(view.positionOf(9)!.x);
  expect(at.z).toBeCloseTo(view.positionOf(9)!.z + 0.03);

  // A score rim swaps one coin's piece to the cut metal: that coin moves batch on the next frame.
  const coin = [...rims.keys()][warm]!;
  rims.get(coin)!.material = lit;
  view.update(0);
  expect(batch(ring, plain)!.count).toBe(10);
  expect(batch(ring, lit)!.count).toBe(1);

  view.setHidden(3, true);
  expect(batch(face, plain)!.count).toBe(9);
  view.setHidden(3, false);
  expect(batch(face, plain)!.count).toBe(10);
  view.sync([{ ...chips[0]!, resting: true }]);
  expect(batches().filter((b) => b.visible)).toHaveLength(0);
});

it('counts a dark-edge launch as a loss from its first points, and only that launch', () => {
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const { view } = scoreReplay(drop, 0, false);
  const launch = drop.ledger.find((e) => e.kind === 'launch')!;
  const hit = drop.ledger.find((e) => e.kind === 'contact')!;
  const label = (debit: boolean) => {
    view.setDebit(debit);
    view.clearScores();
    view.scoreEvent(launch);
    view.scoreEvent({ ...hit, discId: launch.discId, after: { chips: 151, multMilli: 1000 } });
    const tag = view.root.children.find((o): o is CSS2DObject => o instanceof CSS2DObject)!;
    return [tag.element.children[0]!.textContent, 'debit' in tag.element.dataset];
  };
  expect(label(true)).toEqual(['−151 pts', true]);
  expect(label(false)).toEqual(['151 pts', false]);
});

it('draws the same wake at 60 and 120 frames a second', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const radius = frame.len(drawnDiscRadius(STARTER_CABINET));
  const wake = (fps: number) => {
    const prefs = { reducedMotion: false, popups: true, flashes: true };
    const view = createDiscsView(frame, () => new THREE.Group(), radius, prefs);
    for (let i = 0; i <= fps; i++) {
      view.sync([{ id: 0, x: 60 + (480 * i) / fps, y: 50, face: 0, resting: false }]);
      view.update(1 / fps);
    }
    const { geometry } = view.root.getObjectByName('PLONK trail') as THREE.Mesh;
    const ends = geometry.getAttribute('position');
    return ends.getX(0) - ends.getX(geometry.drawRange.count / 3);
  };
  expect(wake(60)).toBeGreaterThan(4 * radius);
  expect(wake(120)).toBeCloseTo(wake(60), 1);
});
