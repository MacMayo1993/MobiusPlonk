import { rebuildCollar } from './metalwork.ts';
import { el } from './dom.ts';
import { GOLD_INKS, middle, ripple, shower } from './sparkle.ts';

const still = () => document.documentElement.dataset.motion === 'reduced';

/**
 * Tilt the painted inner face of any plate (relic, peg, PLONK or motif) toward the pointer, and
 * move its foil and light with it, keeping the hit box, card fan and reorder track flat.
 */
export function rollRelic(host: HTMLElement, event: PointerEvent, shift = 0) {
  if (still() || !event.isPrimary || host.hasAttribute('data-covered')) return;
  const face = host.querySelector<HTMLElement>('.card.is-plate > .card-front');
  if (!face) return;
  const r = host.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const unit = (n: number) => Math.min(1, Math.max(0, n));
  const x = unit((event.clientX - shift - r.left) / r.width),
    y = unit((event.clientY - r.top) / r.height);
  face.style.setProperty('--pitch', (0.5 - y) * 18 + 'deg');
  face.style.setProperty('--yaw', (x - 0.5) * 22 + 'deg');
  face.style.setProperty('--foil-x', x * 100 + '%');
  face.style.setProperty('--foil-y', y * 100 + '%');
  face.classList.add('in-light');
}

export function restRelic(host: HTMLElement) {
  host.querySelector('.in-light')?.classList.remove('in-light');
}

export function handleRelic(host: HTMLElement) {
  const touch = (e: PointerEvent) => rollRelic(host, e);
  host.addEventListener('pointerdown', touch);
  host.addEventListener('pointermove', touch);
  for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'])
    host.addEventListener(event, () => restRelic(host));
}

/** The impression comes from the actual persisted rank, including after undo and resume. */
export function stampRank(holder: HTMLElement, rank: number, strike = false) {
  if (rank <= 0) return;
  const stamp = el('i', 'rank-die', 'I'.repeat(rank));
  stamp.setAttribute('aria-hidden', 'true');
  holder.append(stamp);
  if (!strike || still()) return;
  rebuildCollar(holder, rank);
  const press = el('i', 'brass-press');
  press.setAttribute('aria-hidden', 'true');
  holder.append(press);
  const stroke = press.animate(
    [
      { transform: 'translateY(-160%)', opacity: 0 },
      { transform: 'translateY(-90%)', opacity: 1, offset: 0.15 },
      { transform: 'translateY(0)', offset: 0.31 },
      { transform: 'translateY(0)', offset: 0.49, opacity: 1 },
      { transform: 'translateY(-160%)', opacity: 0 },
    ],
    { duration: 390, easing: 'ease-in-out' },
  );
  stroke.onfinish = stroke.oncancel = () => press.remove();
  window.setTimeout(() => {
    const at = middle(stamp.isConnected ? stamp : null);
    if (!at) return;
    ripple(at.x, at.y, '#ffd873', 54, 0.4);
    shower({ ...at, count: 20, colours: GOLD_INKS, speed: 330 });
  }, 190);
  stamp.animate(
    [
      { transform: 'scale(1.65)', opacity: 0 },
      { transform: 'scale(.83)', opacity: 1, offset: 0.45 },
      { transform: 'none' },
    ],
    { duration: 185, delay: 120, fill: 'backwards' },
  );
  holder.animate(
    [{ transform: 'none' }, { transform: 'translateY(2px) scale(.88)' }, { transform: 'none' }],
    { duration: 150, delay: 70 },
  );
}
