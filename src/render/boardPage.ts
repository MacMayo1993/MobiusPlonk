import { Matrix4, type Camera } from 'three';

/** Project a DOM page, including its clickable controls, onto the cabinet's front opening. */
export function boardPageProjection(
  worldWidth: number,
  worldHeight: number,
  frontZ: number,
  fit?: (
    page: HTMLElement,
    width: number,
    height: number,
    projectedWidth: number,
    top: number,
    scale: number,
  ) => void,
) {
  const pageToWorld = new Matrix4();
  const clipToScreen = new Matrix4();
  const projection = new Matrix4();
  return (page: HTMLElement, camera: Camera, width: number, height: number): void => {
    const pixelsPerUnit = 0.95 * Math.min(width / worldWidth, height / worldHeight);
    page.style.width = worldWidth * pixelsPerUnit + 'px';
    page.style.height = worldHeight * pixelsPerUnit + 'px';
    pageToWorld
      .makeScale(1 / pixelsPerUnit, -1 / pixelsPerUnit, 1)
      .setPosition(-worldWidth / 2, worldHeight / 2, frontZ);
    // Convert clip coordinates to CSS pixels before the perspective divide, preserving W.
    clipToScreen.set(
      width / 2,
      0,
      0,
      width / 2,
      0,
      -height / 2,
      0,
      height / 2,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    );
    projection
      .copy(clipToScreen)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(pageToWorld);
    // Keep the page on the overlay's own stacking plane. Its x, y and perspective
    // still match the rendered glass at every corner, including while the camera rocks.
    const m = projection.elements;
    m[2] = m[6] = m[8] = m[9] = m[11] = m[14] = 0;
    m[10] = 1;
    projection.multiplyScalar(1 / m[15]);
    page.style.transform = 'matrix3d(' + m.join(',') + ')';
    if (fit) {
      // Measure the narrower projected edge without reading layout back from the DOM.
      const w = worldWidth * pixelsPerUnit;
      const h = worldHeight * pixelsPerUnit;
      const x = (u: number, v: number) => (m[0] * u + m[4] * v + m[12]) / (m[3] * u + m[7] * v + 1);
      const projected = Math.min(x(w, 0) - x(0, 0), x(w, h) - x(0, h));
      fit(page, width, height, projected, m[13], projected / w);
    }
  };
}
