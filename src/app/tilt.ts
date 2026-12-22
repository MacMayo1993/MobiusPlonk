import { MAX_TILT, tiltForce } from '../core/index.ts';
import type { SteeringMode } from './settings.ts';

// Express the direction of gravity along the screen's horizontal axis. Projecting
// both angles also avoids a gamma sign flip when the phone tips past vertical.
export function screenLean(beta: number, gamma: number, rotation: number): number {
  const rad = Math.PI / 180;
  const x = Math.sin(gamma * rad) * Math.cos(beta * rad);
  const y = Math.sin(beta * rad);
  const horizontal = x * Math.cos(rotation * rad) + y * Math.sin(rotation * rad);
  return Math.asin(Math.max(-1, Math.min(1, horizontal))) / rad;
}

/** Gentle corrections near neutral, then a stronger pull up to 12% of gravity. */
export function leanForce(degrees: number): number {
  const a = Math.abs(degrees);
  const pull = a <= 3 ? 0 : a <= 5 ? 10 * (a - 3) : a <= 15 ? 20 + 6 * (a - 5) : 80 + 8 * (a - 15);
  return pull ? tiltForce(Math.sign(degrees) * pull) : 0;
}

type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

export function createSteering() {
  let mode: SteeringMode = 'off';
  let status = '';
  let listener: ((text: string, force?: number) => void) | undefined;
  const showReading = () =>
    listener?.(
      status,
      angle !== undefined && neutral !== undefined ? leanForce(angle - neutral) : undefined,
    );
  let generation = 0;
  let permission = false;
  let neutral: number | undefined;
  let rotation: number | undefined;
  let angle: number | undefined;
  let lastReading = -Infinity;
  let pull = 0;
  let touch: number | undefined;
  const arrows = new Set<string>();
  let timeout: number | undefined;
  const fallback = 'Hold either side of the board or use ← →.';
  const notify = (text: string) => {
    status = text;
    showReading();
  };
  const release = () => {
    touch = undefined;
    arrows.clear();
    pull = 0;
  };
  const reset = () => {
    release();
    neutral = angle = undefined;
    lastReading = -Infinity;
  };
  const read = (event: DeviceOrientationEvent) => {
    const { beta, gamma } = event;
    if (
      mode !== 'tilt' ||
      beta === null ||
      gamma === null ||
      !Number.isFinite(beta) ||
      !Number.isFinite(gamma)
    )
      return;
    const screenAngle = window.screen.orientation?.angle ?? window.orientation ?? 0;
    if (screenAngle !== rotation) {
      reset();
      rotation = screenAngle;
    }
    angle = screenLean(beta, gamma, screenAngle);
    neutral ??= angle;
    lastReading = performance.now();
    if (timeout !== undefined) window.clearTimeout(timeout);
    timeout = undefined;
    permission = true;
    notify('Tilt to steer every PLONK in flight. Recenter at your usual grip.');
  };
  const listen = () => {
    window.addEventListener('deviceorientation', read);
    notify('Hold your phone steady to set the center.');
    timeout = window.setTimeout(() => notify('No readings. Tap Tilt to retry. ' + fallback), 2000);
  };

  // Called directly by a settings tap. Never trigger a permission prompt on load.
  async function select(next: SteeringMode, gesture = false) {
    const token = ++generation;
    mode = next;
    reset();
    window.removeEventListener('deviceorientation', read);
    window.clearTimeout(timeout);
    if (next === 'off') return notify('Turn on steering before your next Contract drop.');
    if (next === 'touch')
      return notify('After launch, hold and slide across the board or use ← →.');
    const api = window.DeviceOrientationEvent as OrientationAPI | undefined;
    if (!api || !window.isSecureContext)
      return notify('Tilt needs a supported phone and HTTPS. ' + fallback);
    // A saved Tilt preference may already have permission. Subscribe passively on
    // reopen, even in browsers that also expose requestPermission().
    if (gesture && api.requestPermission && !permission) {
      notify('Waiting for motion access…');
      let granted = false;
      try {
        granted = (await api.requestPermission()) === 'granted';
      } catch {
        // A browser or embedding policy may block the request.
      }
      if (token !== generation) return;
      if (!granted) return notify('Motion access blocked. ' + fallback);
      permission = true;
    }
    listen();
  }

  return {
    select,
    observe(fn?: (text: string, force?: number) => void) {
      listener = fn;
      showReading();
    },
    release,
    reset,
    recenter() {
      neutral = angle;
      pull = 0;
      if (angle !== undefined) notify('Centered here. Tilt left or right to steer.');
      else void select('tilt', true);
    },
    touch(value?: number) {
      touch = value;
    },
    key(key: string, down: boolean) {
      if (down) arrows.add(key);
      else arrows.delete(key);
    },
    update(dt: number): number {
      if (mode === 'off') return 0;
      const keys = Number(arrows.has('ArrowRight')) - Number(arrows.has('ArrowLeft'));
      const sensor =
        angle !== undefined && neutral !== undefined && performance.now() - lastReading <= 1500
          ? leanForce(angle - neutral)
          : 0;
      const target =
        touch !== undefined ? tiltForce(touch * MAX_TILT) : arrows.size ? keys * MAX_TILT : sensor;
      pull += (target - pull) * (1 - Math.exp(-dt / 0.06));
      return tiltForce(pull);
    },
  };
}

/** Capture only a press begun on the open board during a live flight. A release
 * after landing must not click through into a peg inspector or the next drop. */
export function bindSteering(
  board: HTMLElement,
  controls: ReturnType<typeof createSteering>,
  active: () => boolean,
  /** The press steering the flight, in client pixels; null once it lifts. */
  onHold: (at: { readonly x: number; readonly y: number } | null) => void = () => {},
) {
  let held: number | undefined;
  let consumed = false;
  const move = (event: PointerEvent) => {
    if (held !== event.pointerId || !active()) return;
    const { left, width } = board.getBoundingClientRect();
    const offset = (event.clientX - left) / width - 0.5;
    controls.touch(Math.abs(offset) < 0.04 ? 0 : offset / 0.32);
    onHold({ x: event.clientX, y: event.clientY });
  };
  board.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      consumed = false;
      if (!active() || event.target !== board) return;
      consumed = true;
      held = event.pointerId;
      if (event.isTrusted) board.setPointerCapture(held);
      event.preventDefault();
      event.stopImmediatePropagation();
      move(event);
    },
    true,
  );
  board.addEventListener('pointermove', move, true);
  const up = (event: PointerEvent) => {
    if (held !== event.pointerId) return;
    held = undefined;
    controls.touch();
    onHold(null);
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    board.addEventListener(name, up, true);
  board.addEventListener(
    'click',
    (event) => {
      if (consumed && event.detail && event.target === board) {
        consumed = false;
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );
  window.addEventListener('keyup', (event) => controls.key(event.key, false));
  window.addEventListener('blur', () => {
    held = undefined;
    controls.release();
    onHold(null);
  });
}
