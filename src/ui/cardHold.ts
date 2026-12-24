import { motionArrived, offerCardTilt } from './cardMotion.ts';
import { createCardLean, createGrip } from './cardLean.ts';

const still = () => document.documentElement.dataset.motion === 'reduced';

/**
 * Put a printed plate in the player's hand. It leans after a finger, or the phone itself where
 * the player shares motion, and its light, film and figure shift with the lean.
 */
export function holdCard(host: HTMLElement): void {
  const face = host.querySelector<HTMLElement>('.card-front');
  if (!face) return;
  host.classList.add('is-held');
  const lean = createCardLean();
  const grip = createGrip();
  let pressed: number | null = null;
  let running = false;
  let last = 0;

  function draw(): void {
    const style = face!.style;
    style.setProperty('--yaw', (lean.x * 24).toFixed(2) + 'deg');
    style.setProperty('--pitch', (-lean.y * 20).toFixed(2) + 'deg');
    style.setProperty('--foil-x', (50 + lean.x * 50).toFixed(1) + '%');
    style.setProperty('--foil-y', (50 + lean.y * 50).toFixed(1) + '%');
    style.setProperty('--lean-x', lean.x.toFixed(3));
    style.setProperty('--lean-y', lean.y.toFixed(3));
    style.setProperty('--shine', Math.min(1, Math.hypot(lean.x, lean.y) * 1.6).toFixed(3));
  }
  function frame(now: number): void {
    if (!host.isConnected || still()) {
      running = false;
      lean.aim(0, 0);
      return;
    }
    const moving = lean.update(Math.min(0.05, (now - last) / 1000));
    last = now;
    draw();
    if (moving) requestAnimationFrame(frame);
    else running = false;
  }
  function wake(): void {
    if (running || still()) return;
    running = true;
    last = performance.now();
    face!.classList.add('in-light');
    requestAnimationFrame(frame);
  }
  function follow(event: PointerEvent): void {
    if (still()) return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    lean.aim(
      ((event.clientX - r.left) / r.width) * 2 - 1,
      ((event.clientY - r.top) / r.height) * 2 - 1,
    );
    wake();
  }
  host.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pressed = event.pointerId;
    if (event.isTrusted) host.setPointerCapture(pressed);
    follow(event);
  });
  host.addEventListener('pointermove', (event) => {
    if (event.pointerId === pressed || event.pointerType === 'mouse') follow(event);
  });
  const release = (event: PointerEvent) => {
    if (pressed !== null && event.pointerId !== pressed) return;
    pressed = null;
    lean.aim(0, 0);
    wake();
  };
  for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const)
    host.addEventListener(name, release);

  const tilt = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (!host.isConnected) return window.removeEventListener('deviceorientation', tilt);
    if (beta === null || gamma === null) return;
    motionArrived();
    withdraw?.();
    if (pressed !== null) return;
    const { x, y } = grip(beta, gamma, window.screen.orientation?.angle ?? 0);
    if (Math.abs(x - lean.tx) + Math.abs(y - lean.ty) < 0.02) return;
    lean.aim(x, y);
    wake();
  };
  const withdraw = still()
    ? undefined
    : offerCardTilt(host, () => {
        // Listen afresh: a listener from before the player said yes may stay silent.
        window.removeEventListener('deviceorientation', tilt);
        window.addEventListener('deviceorientation', tilt);
        lean.nudge(7, -3);
        wake();
      });
  // The card is not in the page yet when it is built.
  requestAnimationFrame(() => {
    if (!host.isConnected) return;
    window.addEventListener('deviceorientation', tilt);
    // Caught in the hand: one rock, so the light runs across it.
    lean.nudge(7, -3);
    wake();
  });
}

/** Carry a card from where it lay to where it is held. */
export function liftCard(card: HTMLElement, from: DOMRect): void {
  if (still()) return;
  const to = card.getBoundingClientRect();
  if (!to.width || !from.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  card.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` },
      { transform: `translate(${x * 0.35}px, ${y * 0.35 - 26}px) scale(1.07)`, offset: 0.55 },
      { transform: 'none' },
    ],
    { duration: 380, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' },
  );
}
