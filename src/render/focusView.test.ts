import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { axisOffset, focusEase, focusPan } from './focusView.ts';

/** Frame a camera the way the stage does: zoom, then a view offset that pans in slot fractions. */
function frame(
  camera: THREE.PerspectiveCamera,
  view: { width: number; height: number; cx: number; cy: number; slotW: number; slotH: number },
  zoom: number,
  panX: number,
  panY: number,
) {
  const fullWidth = 2 * Math.max(view.cx, view.width - view.cx);
  const fullHeight = 2 * Math.max(view.cy, view.height - view.cy);
  camera.aspect = view.width / view.height;
  camera.zoom = zoom;
  camera.setViewOffset(
    fullWidth,
    fullHeight,
    fullWidth / 2 - (view.cx + panX * view.slotW),
    fullHeight / 2 - (view.cy + panY * view.slotH),
    view.width,
    view.height,
  );
  return fullHeight;
}

function screen(point: THREE.Vector3, camera: THREE.PerspectiveCamera, w: number, h: number) {
  const ndc = point.clone().project(camera);
  return { x: ((ndc.x + 1) / 2) * w, y: ((1 - ndc.y) / 2) * h };
}

describe('peg showcase framing', () => {
  const view = { width: 400, height: 820, cx: 200, cy: 380, slotW: 380, slotH: 600 };

  it.each([
    [new THREE.Vector3(1.2, -0.7, 0), 2.2, 0],
    [new THREE.Vector3(-2.4, 2.1, 0.05), 2, 0.12],
    [new THREE.Vector3(0.1, 0.4, 0), 1.6, 0.2],
  ])('brings %o to the slot centre at zoom %f, lift %f', (point, zoom, lift) => {
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    camera.position.set(0.3, 0.8, 11);
    camera.lookAt(0, 0.5, 0);
    camera.updateMatrixWorld();
    const fullHeight = frame(camera, view, 1, 0, 0);
    const local = point.clone().applyMatrix4(camera.matrixWorldInverse);
    const halfTan = Math.tan(THREE.MathUtils.degToRad(15));
    const offset = axisOffset(local.x, local.y, local.z, halfTan, fullHeight, { x: 0, y: 0 });
    const pan = focusPan(offset, zoom, view.slotW, view.slotH, lift, { x: 0, y: 0 });
    frame(camera, view, zoom, pan.x, pan.y);
    const at = screen(point, camera, view.width, view.height);
    expect(at.x).toBeCloseTo(view.cx, 6);
    expect(at.y).toBeCloseTo(view.cy - lift * view.slotH, 6);
  });

  it('keeps the board centred for a point behind the camera', () => {
    expect(axisOffset(1, 1, 2, 0.27, 800, { x: 9, y: 9 })).toEqual({ x: 0, y: 0 });
  });

  it('eases from rest to rest', () => {
    expect(focusEase(-1)).toBe(0);
    expect(focusEase(0)).toBe(0);
    expect(focusEase(0.5)).toBeCloseTo(0.5, 12);
    expect(focusEase(1)).toBe(1);
    expect(focusEase(2)).toBe(1);
    // No jolt: the slope is flat at both ends.
    expect(focusEase(0.01) / 0.01).toBeLessThan(0.01);
    expect((1 - focusEase(0.99)) / 0.01).toBeLessThan(0.01);
  });
});
