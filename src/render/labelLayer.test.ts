import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { createLabelLayer } from './labelLayer.ts';

type Style = Record<string, string>;

/** An element whose inline style records every write. */
function fakeElement() {
  const writes: string[] = [];
  const style = new Proxy({} as Style, {
    set(target, key, value: string) {
      writes.push(String(key));
      target[String(key)] = value;
      return true;
    },
  });
  const element = { style, parentNode: null as unknown, setAttribute() {} };
  return { element, style, writes };
}

function fakeLayer() {
  const layer = {
    style: {} as Style,
    appendChild(child: { parentNode: unknown }) {
      child.parentNode = layer;
    },
  };
  return layer;
}

function board(points: [number, number, number][]) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  const tags = points.map(([x, y, z]) => {
    const fake = fakeElement();
    const tag = new CSS2DObject(fake.element as unknown as HTMLElement);
    tag.position.set(x, y, z);
    scene.add(tag);
    return { tag, ...fake };
  });
  return { scene, camera, tags };
}

const numbers = (transform: string) =>
  [...transform.matchAll(/-?[\d.]+/g)].map((m) => Number(m[0]));

it('places labels as CSS2DRenderer does, snapped to device pixels', () => {
  const { scene, camera, tags } = board([
    [1.234, -0.77, 0],
    [-2.5, 1.9, 3],
    [0.3, 0.2, 20], // behind the camera
  ]);
  tags[1]!.tag.center.set(0.5, 1);
  tags[1]!.tag.rotation2D = 0.25;
  const three = new CSS2DRenderer({ element: fakeLayer() as unknown as HTMLElement });
  three.setSize(390, 640);
  three.render(scene, camera);
  const expected = tags.map(({ style }) => ({ ...style }));

  const layer = createLabelLayer(fakeLayer() as unknown as HTMLElement, () => 3);
  layer.setSize(390, 640);
  for (const { style } of tags) for (const key of Object.keys(style)) delete style[key];
  layer.render(scene, camera);

  tags.forEach(({ style }, i) => {
    const want = expected[i]!;
    expect(style.display).toBe(want.display);
    expect(style.zIndex).toBe(String(want.zIndex)); // the DOM turns three's number into this
    if (want.display === 'none') return;
    expect(style.transformOrigin).toBe(want.transformOrigin);
    const got = numbers(style.transform!);
    numbers(want.transform!).forEach((n, k) => {
      expect(got[k]).toBeCloseTo(n, 0);
      expect(Math.abs(got[k]! - n)).toBeLessThanOrEqual(1 / 6 + 1e-9);
    });
    const [, , x, y] = got;
    expect([x! * 3, y! * 3].map((v) => Math.abs(v - Math.round(v)) < 1e-9)).toEqual([true, true]);
  });
  expect(tags[2]!.style.display).toBe('none');
});

it('writes a transform only when the sway crosses a device pixel', () => {
  const { scene, camera, tags } = board([
    [1, 1, 0],
    [-1, -1, 2],
  ]);
  const layer = createLabelLayer(fakeLayer() as unknown as HTMLElement, () => 2);
  layer.setSize(390, 640);
  layer.render(scene, camera);
  for (const { writes } of tags) writes.length = 0;

  // One second of sway moving each label about one CSS pixel: two device pixels at 2x.
  // CSS2DRenderer writes all 60 frames; this writes at the crossings.
  for (let frame = 1; frame <= 60; frame++) {
    camera.position.x = 0.0004 * frame;
    layer.render(scene, camera);
  }
  for (const { writes } of tags) {
    expect(writes.every((w) => w === 'transform')).toBe(true);
    expect(writes.length).toBeLessThanOrEqual(3);
  }
  for (const { writes } of tags) writes.length = 0;
  for (let frame = 0; frame < 30; frame++) layer.render(scene, camera);
  expect(tags.flatMap((t) => t.writes)).toEqual([]);

  camera.position.x = 0.3;
  layer.render(scene, camera);
  expect(tags.map((t) => t.writes)).toEqual([['transform'], ['transform']]);
});

it('hides labels under a hidden parent and keeps the nearest visible label on top', () => {
  const { scene, camera, tags } = board([
    [0, 0, 0],
    [0, 0, 4],
  ]);
  const holder = new THREE.Group();
  const hidden = fakeElement();
  holder.add(new CSS2DObject(hidden.element as unknown as HTMLElement));
  scene.add(holder);
  const layer = createLabelLayer(fakeLayer() as unknown as HTMLElement, () => 1);
  layer.setSize(300, 300);
  layer.render(scene, camera);
  // tags[1] is nearest the camera; the hidden label ties with tags[0] and keeps scene order.
  expect([tags[0]!.style.zIndex, tags[1]!.style.zIndex, hidden.style.zIndex]).toEqual([
    '2',
    '3',
    '1',
  ]);

  holder.visible = false;
  hidden.writes.length = 0;
  layer.render(scene, camera);
  layer.render(scene, camera);
  expect(hidden.style.display).toBe('none');
  expect(hidden.writes).toEqual(['display']);
  expect([tags[0]!.style.zIndex, tags[1]!.style.zIndex]).toEqual(['1', '2']);
});
