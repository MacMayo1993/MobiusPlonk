/**
 * How a PLONK in flight carries itself: it gives when it hits something and rings back, keeps the
 * spin a hit gave it, and turns over with a hop. All of it is read off the path the simulation
 * already drew. Nothing here can move a PLONK's true position or change a score.
 *
 * Lengths are in PLONK radii and time in seconds, so the feel is the same at every board size.
 * Speeds are in the drop's own seconds, so a hit is as hard at 4× as it is in slow motion.
 */

/** Damped spring h(t) = e^(-ζωt)(A cos ω_d t + B sin ω_d t), advanced exactly for any frame time. */
export interface Spring {
  at: number;
  rate: number;
}

export function advanceSpring(spring: Spring, dt: number, omega: number, zeta: number): void {
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega * dt);
  const cos = Math.cos(damped * dt);
  const sin = Math.sin(damped * dt);
  const { at, rate } = spring;
  const b = (rate + zeta * omega * at) / damped;
  spring.at = decay * (at * cos + b * sin);
  spring.rate = decay * (rate * cos - ((omega * omega * at + zeta * omega * rate) / damped) * sin);
}

/** A hit rings for about three swings, then is gone in a third of a second. */
const RING = { omega: 46, zeta: 0.3 } as const;
/** A turn passes flat by some 8 degrees and comes back. */
const TURN = { omega: 24, zeta: 0.7 } as const;
/**
 * A change of speed below this (radii a second) is gravity or a slow roll, not a hit. In play a
 * peg changes a PLONK's speed by about 5 to 20, so a light tap gives a little and a hard one
 * reaches the most.
 */
const HIT_FLOOR = 4;
/**
 * Free fall is 35 radii a second squared. A long or fast frame can hold more of it than the floor.
 * Each speed is an average over its frame, so two of them differ by half of both frames' fall.
 */
const FALL = 1.5 * 35;
const HIT_GIVE = 0.0115;
const MOST_GIVE = 0.17;
/** How much the PLONK widens across the hit as it flattens along it. */
const SPREAD = 0.6;
/** Speed at which the PLONK starts to draw out along its path, and how far it goes. */
const STREAK_FROM = 12;
const STREAK = 0.0045;
const MOST_STREAK = 0.07;
/** The share of its rolling speed a hit gives it at once. */
const GRIP = 0.62;
const MOST_SPIN = 15;
/** How fast a free PLONK drifts back to rolling with its path, per second. */
const ROLL_DRIFT = 1.1;
/** It comes towards the player by this much when it is edge on. */
const HOP = 0.13;
const LEAN_EASE = 12;
/** Turns and rings keep up with a faster drop this far. Past it they would only flicker. */
const MOST_PACE = 2;

export interface ChipMotion {
  /** The turn about its upright axis, radians: 0 shows blue, π red. */
  readonly turn: Spring;
  /** Turn on its own axis as the player sees it, radians a second. */
  spin: number;
  /** The steered lean, eased. */
  lean: number;
  readonly give: Spring;
  /** Direction of the last hit, from what was struck to the PLONK. */
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  /** The seconds of the drop that speed was averaged over. */
  span: number;
  moving: boolean;
  /** Symmetric stretch of the drawn PLONK in the board's plane, and its shift, in radii. */
  xx: number;
  xy: number;
  yy: number;
  shiftX: number;
  shiftY: number;
}

export const createChipMotion = (): ChipMotion => ({
  turn: { at: 0, rate: 0 },
  spin: 0,
  lean: 0,
  give: { at: 0, rate: 0 },
  nx: 0,
  ny: 1,
  vx: 0,
  vy: 0,
  span: 0,
  moving: false,
  xx: 1,
  xy: 0,
  yy: 1,
  shiftX: 0,
  shiftY: 0,
});

/** Show a face at once, with no turn left to finish. */
export function faceAt(motion: ChipMotion, angle: number): void {
  motion.turn.at = angle;
  motion.turn.rate = 0;
}

/** Forget the path so far: a seam crossing or a new launch is a cut, not a hit. */
export function cutPath(motion: ChipMotion): void {
  motion.moving = false;
  motion.vx = motion.vy = 0;
}

const giving = ({ give }: ChipMotion): boolean =>
  Math.abs(give.at) > 0.002 || Math.abs(give.rate) > 0.09;

/** Whether the drawn PLONK still differs from the round one at rest. */
export const ringing = (motion: ChipMotion): boolean =>
  giving(motion) || motion.xx !== 1 || motion.yy !== 1 || motion.xy !== 0;

/** The time a PLONK's turns and rings move on in a frame that showed `played` seconds of its drop. */
export const motionTime = (dt: number, played: number): number =>
  Math.max(dt, Math.min(played, dt * MOST_PACE));

/**
 * Advance one frame of `dt` seconds, which showed `played` seconds of the drop. `dx` and `dy` are
 * how far the PLONK moved since the last one, in radii; `target` is the angle its face is turning
 * to. `still` keeps it round and turns it plainly.
 */
export function stepMotion(
  motion: ChipMotion,
  dt: number,
  played: number,
  dx: number,
  dy: number,
  target: number,
  lean: number,
  still: boolean,
): void {
  if (dt <= 0) return;
  const { give, turn } = motion;
  const time = motionTime(dt, played);
  const vx = played > 0 ? dx / played : 0;
  const vy = played > 0 ? dy / played : 0;
  const speed = Math.hypot(vx, vy);
  // A held impact stops the picture, not the PLONK: keep the speed it had for when it resumes.
  if (speed > 0) {
    if (motion.moving) {
      const jx = vx - motion.vx;
      const jy = vy - motion.vy;
      const hit = Math.hypot(jx, jy);
      if (hit > Math.max(HIT_FLOOR, (FALL * (motion.span + played)) / 2)) {
        const nx = jx / hit;
        const ny = jy / hit;
        // Rolling without slipping on what it struck.
        const roll = clamp(-(vx * ny - vy * nx), MOST_SPIN);
        motion.spin += (roll - motion.spin) * GRIP;
        const depth = Math.min(MOST_GIVE, (hit - HIT_FLOOR) * HIT_GIVE);
        if (depth > give.at) {
          give.at = depth;
          give.rate = 0;
          motion.nx = nx;
          motion.ny = ny;
        }
      }
    }
    motion.vx = vx;
    motion.vy = vy;
    motion.span = played;
    motion.moving = true;
    motion.spin += (clamp(-vx, MOST_SPIN) - motion.spin) * (1 - Math.exp(-ROLL_DRIFT * time));
  }
  motion.lean += (lean - motion.lean) * (1 - Math.exp(-LEAN_EASE * dt));
  if (still) {
    motion.lean = 0;
    faceAt(motion, target);
    round(motion);
    return;
  }
  turn.at -= target;
  advanceSpring(turn, time, TURN.omega, TURN.zeta);
  if (Math.abs(turn.at) < 1e-3 && Math.abs(turn.rate) < 0.02) turn.at = turn.rate = 0;
  turn.at += target;
  if (!giving(motion)) give.at = give.rate = 0;
  // The hit shows at its deepest for the frame it lands on, then rings.
  shape(motion, speed);
  advanceSpring(give, time, RING.omega, RING.zeta);
}

function round(motion: ChipMotion): void {
  motion.give.at = motion.give.rate = 0;
  motion.xx = motion.yy = 1;
  motion.xy = motion.shiftX = motion.shiftY = 0;
}

function shape(motion: ChipMotion, speed: number): void {
  const { nx, ny } = motion;
  const give = motion.give.at;
  const streak = Math.min(MOST_STREAK, Math.max(0, speed - STREAK_FROM) * STREAK);
  const ux = speed > 0 ? motion.vx / speed : 0;
  const uy = speed > 0 ? motion.vy / speed : 0;
  const edge = Math.abs(Math.sin(motion.turn.at));
  const size = edge > 1e-3 ? 1 + HOP * edge : 1;
  const wide = 1 + SPREAD * give - 0.5 * streak;
  const flat = (1 + SPREAD) * give;
  const long = 1.5 * streak;
  motion.xx = size * (wide - flat * nx * nx + long * ux * ux);
  // `+ 0` keeps a round PLONK's pose free of negative zeros.
  motion.xy = size * (long * ux * uy - flat * nx * ny) + 0;
  motion.yy = size * (wide - flat * ny * ny + long * uy * uy);
  // Flattened, its near edge would lift off what it struck. Lean the whole PLONK into it.
  const press = Math.max(0, give);
  motion.shiftX = 0 - nx * press;
  motion.shiftY = 0 - ny * press;
}

/** Write the stretch into a column-major pose. `radius` is the drawn PLONK's, in scene units. */
export function bendPose(elements: number[], motion: ChipMotion, radius: number): void {
  const { xx, xy, yy } = motion;
  for (let c = 0; c < 12; c += 4) {
    const x = elements[c]!;
    const y = elements[c + 1]!;
    elements[c] = xx * x + xy * y;
    elements[c + 1] = xy * x + yy * y;
  }
  elements[12]! += motion.shiftX * radius;
  elements[13]! += motion.shiftY * radius;
}

const clamp = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
