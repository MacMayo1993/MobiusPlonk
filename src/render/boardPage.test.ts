import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { boardPageProjection } from './boardPage.ts';

it('pins all four page corners to the glass under tilt, zoom and a viewport resize', () => {
  const camera = new PerspectiveCamera(30, 1, 1, 80);
  const page = { style: {} } as HTMLElement;
  const align = boardPageProjection(6, 8, 0.3);
  for (const [width, height, zoom] of [
    [1469, 905, 1.75],
    [390, 844, 1.1],
  ] as const) {
    camera.position.set(1.8, 2, 16);
    camera.lookAt(0, 0, 0);
    camera.rotateZ(0.05);
    camera.zoom = zoom;
    camera.setViewOffset(width + 80, height + 40, 15, 20, width, height);
    camera.updateMatrixWorld();
    align(page, camera, width, height);
    const transform = new Matrix4().fromArray(
      page.style.transform.slice(9, -1).split(',').map(Number),
    );
    for (const u of [0, 1])
      for (const v of [0, 1]) {
        const corner = new Vector3(
          u * parseFloat(page.style.width),
          v * parseFloat(page.style.height),
          0,
        ).applyMatrix4(transform);
        const glass = new Vector3((u - 0.5) * 6, (0.5 - v) * 8, 0.3).project(camera);
        expect(corner.x).toBeCloseTo(((1 + glass.x) * width) / 2, 6);
        expect(corner.y).toBeCloseTo(((1 - glass.y) * height) / 2, 6);
      }
  }
});
