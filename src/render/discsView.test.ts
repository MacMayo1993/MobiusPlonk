import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { expect, it, onTestFinished, vi } from 'vitest';
import { PHYSICS, simulateDrop, STARTER_CABINET } from '../core/index.ts';
import { cabinetFrame, drawnDiscRadius } from './coords.ts';
import { createDiscsView } from './discsView.ts';
import { createPlayback } from './playback.ts';

vi.mock('./textures.ts', () => ({ glowTexture: () => new THREE.Texture() }));

it('keeps the red factor visible after returning to blue, between hits and at landing', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const view = createDiscsView(frame, () => new THREE.Group(), 0.2, {
    reducedMotion: true,
    popups: true,
    flashes: false,
  });
  // Only the score tab needs DOM nodes in this headless view.
  class NodeStub {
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
  const drop = simulateDrop({ cabinet: STARTER_CABINET, seed: 1, x: 405, placements: new Map() });
  const playback = createPlayback(view, STARTER_CABINET);
  playback.start(drop, { onEvent: view.scoreEvent, onFinish: vi.fn() });
  const tag = view.root.children.find((o) => o instanceof CSS2DObject)!;
  const label = tag.element as unknown as NodeStub;
  const at = (tick: number) => {
    const dt = (tick - playback.tick()) / PHYSICS.tickHz;
    playback.update(dt);
    view.update(dt);
    expect(tag.visible).toBe(true);
    return [tag.element.dataset.tint, ...label.children.map((n) => n.visibleText())];
  };
  expect(at(45)).toEqual(['blue', '16', '']);
  expect(at(405)).toEqual(['red', '216', '127×1.70']);
  expect(at(432)).toEqual(['blue', '277', '142×1.95']);
  // A gap of 101 ticks on blue used to hide the earned factor.
  expect(at(533)).toEqual(['blue', '293', '150×1.95']);
  expect(at(758)).toEqual(['blue', '449', '230×1.95']);
  expect(at(drop.ticks)).toEqual(['bank', '1,794', '230×7.80']);
  view.update(0.8);
  expect(tag.visible).toBe(false);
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
    (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry.hasAttribute('color'),
  )!;
  const trailLength = () => {
    const { geometry } = trail;
    const ends = geometry.getAttribute('position');
    return ends.getX(0) - ends.getX(geometry.drawRange.count / 3);
  };
  for (let x = 120; x <= 180; x += 20) move(x);
  expect(trailLength()).toBeCloseTo(3 * radius);
  move(181);
  expect(trailLength()).toBeGreaterThan(0);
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
