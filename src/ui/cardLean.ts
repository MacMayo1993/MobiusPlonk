const RATE = 11;
const DAMPING = 0.42;
/** Phone tilt, in degrees, that leans the card all the way. */
const FULL_TILT = 20;

const unit = (n: number) => Math.min(1, Math.max(-1, n));

/** A card on a loose spring: it leans toward the hand and rocks as it comes to rest. */
export function createCardLean() {
  let vx = 0;
  let vy = 0;
  const lean = {
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    aim(x: number, y: number): void {
      lean.tx = unit(x);
      lean.ty = unit(y);
    },
    nudge(x: number, y: number): void {
      vx += x;
      vy += y;
    },
    /** Returns whether the card is still moving. */
    update(dt: number): boolean {
      let left = Math.min(dt, 0.1);
      while (left > 0) {
        const h = Math.min(left, 1 / 120);
        left -= h;
        vx += (RATE * RATE * (lean.tx - lean.x) - 2 * DAMPING * RATE * vx) * h;
        vy += (RATE * RATE * (lean.ty - lean.y) - 2 * DAMPING * RATE * vy) * h;
        lean.x += vx * h;
        lean.y += vy * h;
      }
      if (
        Math.abs(lean.tx - lean.x) + Math.abs(lean.ty - lean.y) < 0.002 &&
        Math.abs(vx) + Math.abs(vy) < 0.01
      ) {
        lean.x = lean.tx;
        lean.y = lean.ty;
        vx = vy = 0;
        return false;
      }
      return true;
    },
  };
  return lean;
}

/**
 * Phone tilt as a lean, measured from however the phone is being held. The rest pose drifts after
 * the hand, so a new grip becomes level again within a few seconds.
 */
export function createGrip() {
  let restX: number | undefined;
  let restY = 0;
  let turned: number | undefined;
  return (beta: number, gamma: number, screenAngle: number): { x: number; y: number } => {
    const rad = (screenAngle * Math.PI) / 180;
    const x = gamma * Math.cos(rad) + beta * Math.sin(rad);
    const y = beta * Math.cos(rad) - gamma * Math.sin(rad);
    // Turning the phone, or tipping it past upright, jumps the reading. Take the new pose as rest.
    if (
      restX === undefined ||
      turned !== screenAngle ||
      Math.abs(x - restX) > 60 ||
      Math.abs(y - restY) > 60
    ) {
      restX = x;
      restY = y;
      turned = screenAngle;
    }
    const lean = { x: unit((x - restX) / FULL_TILT), y: unit((y - restY) / FULL_TILT) };
    restX += (x - restX) * 0.01;
    restY += (y - restY) * 0.01;
    return lean;
  };
}
