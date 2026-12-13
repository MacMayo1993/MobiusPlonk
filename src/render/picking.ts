import * as THREE from 'three';

/**
 * Screen-space peg picking for the workshop: the candidate whose projected centre is nearest
 * the pointer, within `reachPx`. Projection includes the camera's view offset, so this works
 * however the board is framed in the window.
 */
export function nearestPeg(
  camera: THREE.Camera,
  canvas: HTMLElement,
  clientX: number,
  clientY: number,
  candidates: readonly number[],
  positionOf: (pegId: number) => THREE.Vector3 | null,
  reachPx: number,
  useDepth = false,
): number | null {
  const rect = canvas.getBoundingClientRect();
  const point = new THREE.Vector3();
  let best: number | null = null;
  let bestDistance = reachPx * reachPx;
  for (const id of candidates) {
    const pos = positionOf(id);
    if (!pos) continue;
    point
      .copy(pos)
      .setZ(useDepth ? pos.z : 0.2)
      .project(camera);
    const x = rect.left + ((point.x + 1) / 2) * rect.width;
    const y = rect.top + ((1 - point.y) / 2) * rect.height;
    const distance = (x - clientX) * (x - clientX) + (y - clientY) * (y - clientY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = id;
    }
  }
  return best;
}

/** Projected distance in CSS pixels between two world points (used to size the pick reach). */
export function screenDistance(
  camera: THREE.Camera,
  canvas: HTMLElement,
  a: THREE.Vector3,
  b: THREE.Vector3,
): number {
  const rect = canvas.getBoundingClientRect();
  const pa = a.clone().project(camera);
  const pb = b.clone().project(camera);
  const dx = ((pa.x - pb.x) / 2) * rect.width;
  const dy = ((pa.y - pb.y) / 2) * rect.height;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Index of the point whose projected x is nearest `clientX` (choosing a chute by tapping). */
export function nearestByX(
  camera: THREE.Camera,
  canvas: HTMLElement,
  clientX: number,
  points: readonly THREE.Vector3[],
): number {
  const rect = canvas.getBoundingClientRect();
  const point = new THREE.Vector3();
  let best = 0;
  let bestDistance = Infinity;
  points.forEach((world, index) => {
    point.copy(world).project(camera);
    const distance = Math.abs(rect.left + ((point.x + 1) / 2) * rect.width - clientX);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}
