/**
 * Framing for a close-up on one point of the board (the peg showcase). The stage frames the
 * board with a zoom and a pan measured in fractions of the board slot (`Stage.setBoardView`);
 * these helpers find the zoom and pan that bring a point to the middle of the slot.
 */

/**
 * A camera-space point's offset from the camera axis, in viewport pixels at zoom 1 (y up).
 * `halfTan` is tan(fov / 2); `fullHeight` the height of the uncropped frame in pixels.
 */
export function axisOffset(
  x: number,
  y: number,
  z: number,
  halfTan: number,
  fullHeight: number,
  out: { x: number; y: number },
): { x: number; y: number } {
  // Behind or at the camera there is no sensible framing: keep the board centred.
  if (z > -1e-6) {
    out.x = 0;
    out.y = 0;
    return out;
  }
  const perPixel = fullHeight / 2 / halfTan;
  out.x = (x / -z) * perPixel;
  out.y = (y / -z) * perPixel;
  return out;
}

/**
 * The pan that shows a point at `offset` (pixels from the axis at zoom 1, y up) in the middle
 * of the slot, `lift` slot heights above its centre, at the camera zoom `zoom`.
 */
export function focusPan(
  offset: { readonly x: number; readonly y: number },
  zoom: number,
  slotWidth: number,
  slotHeight: number,
  lift: number,
  out: { x: number; y: number },
): { x: number; y: number } {
  out.x = (-zoom * offset.x) / slotWidth;
  out.y = (zoom * offset.y) / slotHeight - lift;
  return out;
}

/** Ease in and out with no jolt at either end (smootherstep). */
export function focusEase(t: number): number {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return u * u * u * (u * (u * 6 - 15) + 10);
}
