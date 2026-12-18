import { Vector3, type Camera, type Object3D } from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { ScoreBox } from './scoreLayout.ts';
import type { DiscsView } from './discsView.ts';

/** Distance from a projected chip centre to the nearest point on a centred label. */
export function touchesBadge(
  dx: number,
  dy: number,
  radius: number,
  width: number,
  height: number,
): boolean {
  const x = Math.max(0, Math.abs(dx) - width / 2);
  const y = Math.max(0, Math.abs(dy) - height / 2);
  return x * x + y * y <= radius * radius;
}

/** CSS2D paints over WebGL. Use the matrices of the frame just drawn, never a forced layout. */
export function createBadgeClearance(badges: ReadonlyMap<number, CSS2DObject>) {
  const sizes = new WeakMap<Element, ResizeObserverSize>();
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const size = entry.borderBoxSize[0];
      if (size && size.inlineSize) sizes.set(entry.target, size);
    }
  });
  const centre = new Vector3();
  const circles: { x: number; y: number; radius: number }[] = [];
  let count = 0;
  let hadScores = false;
  let camera: Camera;
  let halfWidth = 0;
  let halfHeight = 0;

  const collect = (chip: Object3D, radius: number) => {
    centre.setFromMatrixPosition(chip.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    if (centre.z >= 0) return;
    const circle = (circles[count++] ??= { x: 0, y: 0, radius: 0 });
    circle.radius = (radius * halfHeight * camera.projectionMatrix.elements[5]) / -centre.z;
    centre.applyMatrix4(camera.projectionMatrix);
    circle.x = centre.x * halfWidth;
    circle.y = centre.y * halfHeight;
  };

  return {
    observe(element: HTMLElement) {
      observer.observe(element, { box: 'border-box' });
    },
    unobserve(element: HTMLElement) {
      observer.unobserve(element);
    },
    update(
      view: Camera,
      width: number,
      height: number,
      discs: DiscsView,
      scores: readonly ScoreBox[],
    ) {
      if (!badges.size) return;
      const previous = count;
      count = 0;
      camera = view;
      halfWidth = width / 2;
      halfHeight = height / 2;
      discs.forEachFlying(collect);
      if (!count && !previous && !scores.length && !hadScores) return;
      hadScores = scores.length > 0;
      for (const badge of badges.values()) {
        const node = badge.element;
        const size = sizes.get(node);
        centre.setFromMatrixPosition(badge.matrixWorld).project(camera);
        let covered = false;
        for (let i = 0; i < count; i++) {
          const chip = circles[i]!;
          // Allow for rounding and the first frame before the observer reports a size.
          if (
            touchesBadge(
              centre.x * halfWidth - chip.x,
              centre.y * halfHeight - chip.y,
              chip.radius + 1,
              size?.inlineSize ?? 56,
              size?.blockSize ?? 20,
            )
          ) {
            covered = true;
            break;
          }
        }
        if (!covered && scores.length) {
          const x = (centre.x + 1) * halfWidth;
          const y = (1 - centre.y) * halfHeight;
          const w = (size?.inlineSize ?? 56) / 2 + 2;
          const h = (size?.blockSize ?? 20) / 2 + 2;
          for (const b of scores) {
            if (
              x + w > b.left &&
              x - w < b.left + b.width &&
              y + h > b.top &&
              y - h < b.top + b.height
            ) {
              covered = true;
              break;
            }
          }
        }
        if (covered !== node.classList.contains('behind-chip'))
          node.classList.toggle('behind-chip', covered);
      }
    },
  };
}
