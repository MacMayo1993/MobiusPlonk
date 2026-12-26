import { Vector3 } from 'three';
import { expect, it, vi, onTestFinished } from 'vitest';
import { createPopups } from './popups.ts';

it('protects the total and hazard losses during a storm of ordinary hits', () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  class Tag {
    ownerDocument = { defaultView: { Element: Tag } };
    parentNode = null;
    style = {};
    append() {}
    setAttribute() {}
  }
  vi.stubGlobal('document', { createElement: () => new Tag() });
  const popups = createPopups({ flashes: false, popups: true, reducedMotion: false });
  const point = new Vector3();
  popups.total(point, 1234, false);
  popups.score(point, [{ kind: 'addChips', chips: -20 }], 0);
  const protectedNodes = [...popups.root.children];
  for (let i = 0; i < 100; i++) popups.score(point, [{ kind: 'addChips', chips: 8 }], 0);
  expect(popups.root.children.length).toBe(28);
  expect(popups.root.children.slice(0, 2)).toEqual(protectedNodes);
  popups.clear();
  expect(popups.root.children).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});
