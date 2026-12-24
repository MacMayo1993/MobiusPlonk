/** The board shows its front between the two edge-on poses. */
const EDGE = Math.PI / 2;
/** A finger can turn the board this far. Letting go decides the rest. */
const REACH = 1.25;
/** Spring rate (1/s) and damping. Slightly under critical, so the board rocks once and settles. */
const RATE = 13;
const DAMPING = 0.8;

/** Radians per second a flick needs, or the turn a slow drag needs, to carry the board over. */
const FLICK = 1.6;
const CARRY = 0.5;

/**
 * Turns the title's board from one place to the next. The board swings edge on, `swap` says to
 * change what it shows, and the new place swings in from the other edge. Angles are radians:
 * negative turns the board to the left, toward the next place.
 */
export function createTitleTurn() {
  let angle = 0;
  let speed = 0;
  let target = 0;
  let held = false;
  let moving = false;
  const reset = () => {
    angle = speed = target = 0;
    held = moving = false;
  };
  return {
    reset,
    angle: () => angle,
    /** Turning or held: the front is not settled, so it takes no taps. */
    busy: () => held || moving,
    /** Follow the finger. `share` is its travel as a share of the screen's width. */
    drag(share: number): void {
      if (target) return;
      held = true;
      // Easy at first and stiffer near the edge.
      angle = REACH * Math.tanh((share * 2.4) / REACH);
    },
    /** Let go. Returns whether the board carries over to another place. */
    release(shareSpeed: number): boolean {
      if (!held) return false;
      held = false;
      moving = true;
      speed = shareSpeed * 2.4;
      const flicked = Math.abs(speed) > FLICK && speed * angle > 0;
      if (flicked || Math.abs(angle) > CARRY) target = Math.sign(angle) * Math.PI;
      return target !== 0;
    },
    /** Start a turn with no finger: 1 for the next place, −1 for the one before. */
    go(step: 1 | -1): boolean {
      if (held || target) return false;
      moving = true;
      target = -step * Math.PI;
      return true;
    },
    /** Returns 1 or −1 on the frame the board is edge on and should show the next place. */
    update(dt: number): 0 | 1 | -1 {
      if (!moving) return 0;
      let swap: 0 | 1 | -1 = 0;
      let left = Math.min(dt, 0.1);
      while (left > 0) {
        const h = Math.min(left, 1 / 120);
        left -= h;
        speed += (RATE * RATE * (target - angle) - 2 * DAMPING * RATE * speed) * h;
        angle += speed * h;
        if (target && Math.abs(angle) >= EDGE) {
          swap = target < 0 ? 1 : -1;
          angle -= target;
          target = 0;
        }
      }
      if (!target && Math.abs(angle) < 0.002 && Math.abs(speed) < 0.02) reset();
      return swap;
    },
  };
}
