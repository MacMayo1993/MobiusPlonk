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

function scoreReplay(drop: DropResult, launch = 0) {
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
  const { at } = scoreReplay(drop, 1);
  const hit = drop.ledger.find((e) => e.kind === 'contact' && e.discId === 1 && e.tick === 595);
  expect(hit).toMatchObject({
    after: { chips: 8, multMilli: 22_844_500 },
    dropAfter: { chips: 223_716 },
  });
  expect(at(595)).toEqual(['red', '182,756 pts', '8×22,844.5']);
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
