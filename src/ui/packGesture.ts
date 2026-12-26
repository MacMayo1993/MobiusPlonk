import type { PackKind } from '../core/index.ts';
import { BYRNE, packArt } from './packArt.ts';
import { GOLD_INKS, rays, ripple, shower } from './sparkle.ts';

const PACK_INK: Record<PackKind, string> = {
  peg: BYRNE.red,
  relic: BYRNE.blue,
  plonk: BYRNE.yellow,
};

const still = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One native click path for keyboard, tap and a completed horizontal tear.
 * Never charge on pointerdown, a short tug, cancelled touch or vertical scroll. */
export function sealPack(tile: HTMLButtonElement, kind: PackKind) {
  const art = packArt(kind);
  const strip = art.querySelector<SVGGElement>('.pack-strip')!;
  let press: PointerEvent | null = null;
  let suppress = false;
  let fraction = 0;
  tile.title = 'Tap or swipe across to open';
  tile.classList.add('sealed-pack');
  function move(e: PointerEvent) {
    if (!press || press.pointerId !== e.pointerId) return;
    const dx = e.clientX - press.clientX,
      dy = e.clientY - press.clientY;
    if (Math.hypot(dx, dy) > 8) suppress = true;
    fraction =
      Math.abs(dx) > Math.abs(dy)
        ? Math.min(1, Math.abs(dx) / Math.max(40, tile.clientWidth * 0.55))
        : 0;
    if (!still())
      strip.style.transform =
        'translateY(' + -fraction * 7 + 'px) rotate(' + -fraction * 13 + 'deg)';
    // The foil gives a little at the finger as it tears.
    if (fraction > 0.08 && fraction < 1)
      shower({
        x: e.clientX,
        y: art.getBoundingClientRect().top + 6,
        count: 1,
        colours: GOLD_INKS,
        shape: 'foil',
        speed: 130,
        size: 2.6,
        life: 0.7,
      });
  }
  tile.addEventListener('pointerdown', (e) => {
    if (tile.disabled || e.button !== 0 || !e.isPrimary) return;
    press = e;
    suppress = false;
    fraction = 0;
    tile.setPointerCapture(e.pointerId);
  });
  tile.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    tile.addEventListener(type, (e) => {
      if (!press || press.pointerId !== e.pointerId) return;
      if (type === 'pointerup') move(e);
      press = null;
      strip.style.transform = '';
      if (type === 'pointerup' && fraction === 1) tile.click();
    });
  tile.addEventListener(
    'click',
    (e) => {
      if (suppress && e.detail) {
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }
      if (still()) return;
      // The real controls change immediately. The spent wrapper can never intercept a tap.
      const rect = art.getBoundingClientRect();
      const paper = packArt(kind);
      paper.classList.add('spent-wrapper');
      Object.assign(paper.style, {
        left: rect.left + 'px',
        top: rect.top + 'px',
        width: rect.width + 'px',
        height: rect.height + 'px',
      });
      document.body.append(paper);
      const flap = paper.querySelector('.pack-strip')!;
      flap.animate(
        [
          { transform: 'rotate(' + -fraction * 13 + 'deg)' },
          { transform: 'translate(-14px,-30px) rotate(-58deg)', offset: 0.35 },
          { transform: 'translate(-46px,-12px) rotate(-190deg)', opacity: 0 },
        ],
        { duration: 560, fill: 'forwards', easing: 'cubic-bezier(.2,.7,.4,1)' },
      );
      // Light leaves through the tear, and the wrapper's foil goes with it.
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height * 0.12;
      rays(x, y, '#ffd27a', Math.max(150, rect.width * 1.9), 0.8);
      ripple(x, rect.top + rect.height / 2, '#ffe9b8', rect.height * 0.95, 0.5);
      const throwUp = { x, y, angle: -Math.PI / 2, spread: 0.95, wide: rect.width * 0.4 };
      shower({
        ...throwUp,
        count: 34,
        shape: 'foil',
        colours: [PACK_INK[kind], '#fff3cf', ...GOLD_INKS],
        speed: 520,
      });
      shower({ ...throwUp, count: 22, colours: ['#fffbe8', '#ffd873'], speed: 640, life: 0.6 });
      const spent = paper.animate(
        [
          { opacity: 1, transform: 'none', filter: 'brightness(1)' },
          {
            opacity: 1,
            transform: 'scale(1.1,.94)',
            filter: 'brightness(calc(1 + 0.7 * var(--pulse)))',
            offset: 0.16,
          },
          { opacity: 1, transform: 'translateY(-5%) scale(.97,1.05)', offset: 0.34 },
          {
            opacity: 0,
            transform: 'translateY(46%) rotate(7deg) scale(.8)',
            filter: 'brightness(1)',
          },
        ],
        { duration: 560, easing: 'ease-in-out' },
      );
      spent.onfinish = spent.oncancel = () => paper.remove();
    },
    true,
  );
  return art;
}

/** Brush across the fan to bring a card forward. Release to inspect it, never to buy. */
export function mountCardFan(row: HTMLElement) {
  let start: PointerEvent | null = null;
  let lifted: HTMLButtonElement | null = null;
  let swiped = false;
  const lift = (tile: HTMLButtonElement | null) => {
    if (lifted === tile) return;
    lifted?.classList.remove('in-hand');
    lifted = tile;
    lifted?.classList.add('in-hand');
  };
  row.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    swiped = false;
    start = e;
  });
  row.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.pointerId || !(e.buttons & 1)) return;
    if (!swiped && Math.abs(e.clientX - start.clientX) < 8) return;
    if (!swiped) row.setPointerCapture(e.pointerId);
    swiped = true;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('button');
    lift(hit && row.contains(hit) ? hit : null);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    row.addEventListener(type, (e) => {
      // Touch sends lostpointercapture on the original card when the row takes over.
      if (type === 'lostpointercapture' && e.target !== row) return;
      if (!start || start.pointerId !== e.pointerId) return;
      start = null;
      const tile = lifted;
      lift(null);
      if (type === 'pointerup' && tile && swiped) {
        tile.focus({ preventScroll: true });
        tile.click();
      }
    });
  row.addEventListener(
    'click',
    (e) => {
      if (swiped && e.detail) e.stopImmediatePropagation();
    },
    true,
  );
}
